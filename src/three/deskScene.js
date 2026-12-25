import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelUrl from '../assets/scene/desk.glb?url'
import inkUrl from '../assets/scene/deskInk.json?url'
import { STORY } from '../utils/introChoreography'
import { createRenderer, disposeScene, observeResize } from '../utils/threeSetup'
import { makeHatched, makeInk, makeScreenTexture } from './inkMaterials'
import { PALETTE } from './palette'
import { DESK_GROUPS, SHOTS, UNDER_GROUPS } from './shots'

const FOV = 22
const NARROW = 960
const rad = THREE.MathUtils.degToRad
const { clamp, lerp, damp, smoothstep } = THREE.MathUtils

// Machine room layout, from tools/blender/build_desk.py.
const BELT_Y = -5.4 + 0.74
const BELT_FROM = -3.5
const BELT_TO = 1.15
const GATE_X = -1.15
const PACKET_GAP = 0.6
const PACKET_SPEED = 0.62

// The pen performs once per visit; coming back to the page finds it done.
let drawnThisVisit = false

/**
 * Setup shares the main thread with the intro, so it is done in small pieces
 * with room for a frame between them.
 */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 12))

/** Where a subject sits on screen, in viewport pixels. */
function frameFor(name, w, h) {
  if (w > NARROW) {
    return name === 'whole'
      ? { cx: w * 0.665, cy: h * 0.53, w: w * 0.66, h: h * 0.84 }
      : { cx: w * 0.68, cy: h * 0.54, w: w * 0.56, h: h * 0.78 }
  }
  return { cx: w * 0.5, cy: h * 0.36, w: w * 0.96, h: h * 0.46 }
}

/**
 * The desk and the machine room under it, on one canvas.
 *
 * `root` holds the page content that scrolls over the canvas. Elements marked
 * data-shot="name" drive the camera; data-hotspot="group" elements inside the
 * desk shot are pinned to that object.
 */
export async function createDeskScene({ canvas, stage, root, reduced, onSelect }) {
  const [gltf, inkData] = await Promise.all([
    new GLTFLoader().loadAsync(modelUrl),
    fetch(inkUrl).then((r) => {
      if (!r.ok) throw new Error(`desk ink: ${r.status}`)
      return r.json()
    }),
  ])

  await breathe()
  const renderer = createRenderer(canvas, { stencil: true, antialias: true })
  // Reading shader logs forces a GPU sync per program; only useful in dev.
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  let pixelRatio = Math.min(window.devicePixelRatio, 2)
  renderer.setPixelRatio(pixelRatio)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 220)

  await breathe()

  // ---- light ---------------------------------------------------------------
  const hemi = new THREE.HemisphereLight()
  const key = new THREE.DirectionalLight()
  key.position.set(-9, 16, 14)
  key.target.position.set(0.3, -1.6, 0)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 3
  key.shadow.normalBias = 0.03
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 4, far: 42 })
  const rim = new THREE.DirectionalLight()
  rim.position.set(10, 5, -4)
  const lamp = new THREE.SpotLight(0xffc67a, 0, 6, 0.95, 0.8, 1.4)
  lamp.position.set(-1.02, 2.38, 0.2)
  lamp.target.position.set(-0.55, 1.46, 0.35)
  scene.add(hemi, key, key.target, rim, lamp, lamp.target)

  // ---- groups: solid meshes plus their pen strokes ---------------------------
  const screenTexture = makeScreenTexture()
  const groups = {}
  const meshes = []

  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o) => o.isMesh && meshes.push(o))
  for (const mesh of meshes) {
    const [name, materialName] = mesh.name.split('__')
    groups[name] ??= {
      name,
      object: new THREE.Group(),
      box: new THREE.Box3(),
      shade: { fill: { value: 0 }, span: { value: new THREE.Vector2() } },
      materials: [],
      lift: 0,
      draw: -1,
    }
    const g = groups[name]
    mesh.material.dispose()
    const material =
      materialName === 'screen'
        ? new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false })
        : new THREE.MeshStandardMaterial({ roughness: 0.78 })
    mesh.material = makeHatched(material, g.shade)
    mesh.castShadow = !['floor', 'deck', 'cloud', 'stamp', 'cables'].includes(name)
    mesh.receiveShadow = name !== 'cloud'
    g.materials.push([materialName, material])
    g.box.expandByObject(mesh)
    g.object.add(mesh)
  }
  for (const g of Object.values(groups)) {
    await breathe()
    g.shade.span.value.set(g.box.min.y, g.box.max.y)
    g.ink = makeInk(inkData.ink[g.name] ?? [])
    g.object.add(g.ink.object)
    g.object.visible = false
    scene.add(g.object)
  }

  // ---- things that move ------------------------------------------------------
  const packetCount = Math.floor((BELT_TO - BELT_FROM) / PACKET_GAP) + 1
  const packets = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.2, 0.2, 0.2),
    new THREE.MeshStandardMaterial({ roughness: 0.5 }),
    packetCount,
  )
  const curve = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const down = curve(inkData.down)
  const up = curve(inkData.up)
  const PULSES = 9
  const pulses = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.075, 14, 10),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    PULSES * 2,
  )
  packets.frustumCulled = pulses.frustumCulled = false
  packets.visible = pulses.visible = false
  scene.add(packets, pulses)

  const steam = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.62),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color() } },
      vertexShader:
        'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vUv; uniform float uTime, uAlpha; uniform vec3 uColor;
        float wisp(float x0, float k){
          float x = x0 + sin(vUv.y * 6.0 - uTime * 1.1 + k) * 0.10 * vUv.y;
          return smoothstep(0.055, 0.0, abs(vUv.x - x));
        }
        void main(){
          float fade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
          float a = (wisp(0.36, 0.0) + wisp(0.6, 2.1)) * fade * uAlpha;
          gl_FragColor = vec4(uColor, a);
        }`,
    }),
  )
  steam.position.set(0.72, 2.08, 0.36)
  steam.rotation.y = rad(SHOTS.desk.az)
  scene.add(steam)

  // ---- theme -----------------------------------------------------------------
  const rawColor = new THREE.Color()
  const packetColor = new THREE.Color()
  let inkRest = 0.3
  let lampPower = 0

  function setTheme() {
    const p = PALETTE[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark']
    hemi.color.setHex(p.hemi[0])
    hemi.groundColor.setHex(p.hemi[1])
    hemi.intensity = p.hemi[2]
    key.color.setHex(p.key[0])
    key.intensity = p.key[1]
    rim.color.setHex(p.fill[0])
    rim.intensity = p.fill[1]
    lampPower = p.lamp
    inkRest = p.inkRest
    rawColor.setHex(p.raw)
    packetColor.setHex(p.packet)
    steam.material.uniforms.uColor.value.setHex(p.ink)
    const answer = new THREE.Color(p.answer)
    // Colours must exist before the shaders compile, or they compile twice.
    for (let i = 0; i < packetCount; i++) packets.setColorAt(i, rawColor)
    packets.instanceColor.needsUpdate = true
    for (let i = 0; i < PULSES * 2; i++) {
      pulses.setColorAt(i, i < PULSES ? packetColor : answer)
    }
    pulses.instanceColor.needsUpdate = true
    for (const g of Object.values(groups)) {
      g.ink.material.color.setHex(p.ink)
      for (const [name, material] of g.materials) {
        const spec = p.materials[name]
        if (!spec || spec.screen) continue
        material.color.setHex(spec.color)
        material.metalness = spec.metalness ?? 0
        material.roughness = spec.roughness ?? 0.78
        material.side = spec.side ?? THREE.FrontSide
        material.emissive.setHex(spec.emissive ?? 0)
        material.emissiveIntensity = spec.emissiveIntensity ?? 1
      }
    }
    dirty = true
  }

  // ---- layout: where each shot lives on the page -------------------------------
  let width = 1
  let height = 1
  let stops = []
  let hotspots = []

  function layout() {
    const rect = stage.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    width = rect.width
    height = rect.height
    renderer.setSize(width, height, false)
    camera.aspect = width / height

    const top = root.getBoundingClientRect().top
    stops = [...root.querySelectorAll('[data-shot]')].map((el) => {
      const r = el.getBoundingClientRect()
      const y = r.top - top
      const name = el.dataset.shot
      const at = Math.max(0, y + r.height / 2 - height / 2)
      const frame =
        name === 'desk'
          ? { cx: r.left - rect.left + r.width / 2, cy: y + r.height / 2, w: r.width * (width > NARROW ? 1 : 0.88), h: r.height }
          : frameFor(name, width, height)
      return { name, at, frame, pose: poseFor(SHOTS[name], frame) }
    })
    const hero = root.querySelector('[data-shot="desk"]')?.closest('section')
    hotspots = [...root.querySelectorAll('[data-hotspot]')].map((el) => {
      const box = groups[el.dataset.hotspot].box
      const [ax, ay, az] = (el.dataset.at ?? '0.5 1 0.5').split(' ').map(Number)
      return {
        el,
        heroLeft: hero.getBoundingClientRect().left - rect.left,
        point: new THREE.Vector3(
          lerp(box.min.x, box.max.x, ax),
          lerp(box.min.y, box.max.y, ay),
          lerp(box.min.z, box.max.z, az),
        ),
      }
    })
    dirty = true
  }

  function poseFor(shot, frame) {
    const pixelsPerUnit = Math.min(frame.w / shot.size[0], frame.h / shot.size[1])
    return {
      target: new THREE.Vector3(...shot.target),
      az: shot.az,
      el: shot.el,
      dist: height / pixelsPerUnit / 2 / Math.tan(rad(FOV / 2)),
      ox: width / 2 - frame.cx,
      oy: height / 2 - frame.cy,
    }
  }

  // ---- state -------------------------------------------------------------------
  let dirty = true
  let visible = false
  let raf = 0
  let last = 0
  let time = 0
  let scroll = null
  let playAt = null
  let finished = false
  let hover = null
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
  const target = new THREE.Vector3()
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const v = new THREE.Vector3()

  // Pen schedule: time per object grows with ink, but not in proportion, so
  // small things still read and the desk does not take all day.
  const weights = DESK_GROUPS.map((n) => Math.sqrt(groups[n].ink.count))
  const total = weights.reduce((a, b) => a + b, 0)
  let cursor = 0
  const schedule = DESK_GROUPS.map((name, i) => {
    const duration = (weights[i] / total) * STORY.desk.drawSeconds
    const start = cursor
    cursor += duration
    return { name, start, duration }
  })
  const playLength = cursor + STORY.desk.shadeAfter + STORY.desk.shadeSeconds

  function setGroup(g, draw, fill) {
    if (g.draw === draw && g.shade.fill.value === fill) return
    if (g.shade.fill.value !== fill) renderer.shadowMap.needsUpdate = true
    g.draw = draw
    g.shade.fill.value = fill
    g.object.visible = draw > 0
    g.ink.setProgress(draw)
    g.ink.material.opacity = lerp(1, inkRest, fill)
    dirty = true
  }

  function finish() {
    playAt ??= time - playLength
    finished = true
    drawnThisVisit = true
    root.dataset.deskDrawn = 'true'
    dirty = true
  }

  function updateDesk() {
    const t = finished ? Infinity : playAt === null ? -1 : time - playAt
    for (const s of schedule) {
      const draw = clamp((t - s.start) / s.duration, 0, 1)
      const shadeStart = s.start + s.duration + STORY.desk.shadeAfter
      setGroup(groups[s.name], draw, smoothstep(t, shadeStart, shadeStart + STORY.desk.shadeSeconds))
    }
    if (!finished && t >= playLength) finish()
  }

  function updateCamera(dt) {
    const rootTop = root.getBoundingClientRect().top
    const wanted = -rootTop
    if (scroll === null || reduced) scroll = wanted
    // Follow the page exactly until the desk is centred, then ease.
    const first = stops[0]
    scroll =
      wanted <= first.at ? wanted : damp(Math.max(scroll, first.at), wanted, 9, dt)
    if (Math.abs(scroll - wanted) > 0.3) dirty = true
    else scroll = wanted

    let i = stops.findIndex((s) => s.at > scroll)
    if (i < 0) i = stops.length
    const b = stops[Math.min(i, stops.length - 1)]
    const a = stops[Math.max(0, i - 1)]
    // Hold on each shot, travel between them.
    let k = a === b ? 0 : clamp((scroll - a.at) / (b.at - a.at), 0, 1)
    k = reduced ? Math.round(k) : THREE.MathUtils.smootherstep(k, 0.12, 0.88)

    pointer.sx = damp(pointer.sx, pointer.x, 5, dt)
    pointer.sy = damp(pointer.sy, pointer.y, 5, dt)
    if (Math.abs(pointer.sx - pointer.x) + Math.abs(pointer.sy - pointer.y) > 0.002) dirty = true

    const p = a.pose
    const q = b.pose
    // Before the desk is centred it scrolls with the page like any element.
    const slide = Math.min(scroll, first.at)
    const az = rad(lerp(p.az, q.az, k) + pointer.sx * 5)
    const el = rad(lerp(p.el, q.el, k) - pointer.sy * 3)
    const dist = Math.exp(lerp(Math.log(p.dist), Math.log(q.dist), k))
    const oyA = a === first ? p.oy + slide : p.oy
    const oyB = b === first ? q.oy + slide : q.oy
    target.lerpVectors(p.target, q.target, k)
    camera.position.set(
      target.x + Math.sin(az) * Math.cos(el) * dist,
      target.y + Math.sin(el) * dist,
      target.z + Math.cos(az) * Math.cos(el) * dist,
    )
    camera.lookAt(target)
    camera.setViewOffset(width, height, lerp(p.ox, q.ox, k), lerp(oyA, oyB, k), width, height)
    camera.updateMatrixWorld()

    // The scroll draws the machine room: each machine arrives with its shot.
    const names = stops.map((s) => s.name)
    for (const [group, shot] of Object.entries(UNDER_GROUPS)) {
      const n = names.indexOf(shot)
      if (n < 1) continue
      const from = stops[n - 1].at
      const at = reduced
        ? scroll >= (from + stops[n].at) / 2 ? 1 : 0
        : clamp((scroll - from) / (stops[n].at - from), 0, 1)
      setGroup(groups[group], smoothstep(at, 0.15, 0.68), smoothstep(at, 0.55, 0.95))
    }
    return scroll > first.at + height * 0.12
  }

  function updateMotion(dt, below) {
    const belt = groups.belt.shade.fill.value
    const gate = groups.catalog.shade.fill.value
    const cables = groups.cables.shade.fill.value
    const answers = groups.query.shade.fill.value
    packets.visible = belt > 0.6
    pulses.visible = cables > 0.6

    if (packets.visible) {
      const travel = (time * PACKET_SPEED) % PACKET_GAP
      for (let i = 0; i < packetCount; i++) {
        const x = BELT_FROM + i * PACKET_GAP + travel
        const stamped = x > GATE_X && gate > 0.5
        const drop = clamp(1 - (x - BELT_FROM) / 0.3, 0, 1)
        const seed = Math.floor((time * PACKET_SPEED) / PACKET_GAP) - i
        dummy.position.set(x, BELT_Y + 0.1 + (stamped ? 0 : 0.03) + drop * drop * 0.28, 0)
        if (stamped) dummy.rotation.set(0, 0, 0)
        else dummy.rotation.set(Math.sin(seed * 9) * 0.35, Math.sin(seed * 5) * 1.2, Math.sin(seed * 7) * 0.35)
        dummy.scale.setScalar(x > BELT_TO ? 0 : stamped ? 1 : 0.82)
        dummy.updateMatrix()
        packets.setMatrixAt(i, dummy.matrix)
        packets.setColorAt(i, color.copy(stamped ? packetColor : rawColor))
      }
      packets.instanceMatrix.needsUpdate = true
      packets.instanceColor.needsUpdate = true
      // The stamp lands as each packet reaches the middle of the gate.
      const phase = ((GATE_X - BELT_FROM - travel) / PACKET_GAP) % 1
      const near = Math.min(phase, 1 - phase)
      groups.stamp.object.position.y = -0.17 * smoothstep(0.24 - near, 0, 0.24) * gate
    }

    if (pulses.visible) {
      dummy.rotation.set(0, 0, 0)
      for (let i = 0; i < PULSES * 2; i++) {
        const isAnswer = i >= PULSES
        const t = ((i % PULSES) / PULSES + time * (isAnswer ? 0.09 : 0.06)) % 1
        ;(isAnswer ? up : down).getPoint(t, dummy.position)
        dummy.scale.setScalar(isAnswer ? answers : 1)
        dummy.updateMatrix()
        pulses.setMatrixAt(i, dummy.matrix)
      }
      pulses.instanceMatrix.needsUpdate = true
    }

    // Nothing else on the desk moves until the drawing is finished.
    const settled = finished ? 1 : 0
    const alive = steam.material.uniforms
    alive.uAlpha.value = reduced ? 0.35 * settled : damp(alive.uAlpha.value, 0.4 * settled, 2, dt)
    alive.uTime.value = time
    lamp.intensity = reduced
      ? lampPower * groups.lamp.shade.fill.value
      : damp(lamp.intensity, lampPower * groups.lamp.shade.fill.value, 5, dt)
    if (!reduced && finished) {
      groups.cloud.object.position.y = Math.sin(Math.max(0, time - playAt - playLength) * 0.7) * 0.05
    }
    for (const name of ['laptop', 'books', 'letter']) {
      const g = groups[name]
      const want = hover === name && finished && !below ? 1 : 0
      g.lift = reduced ? want : damp(g.lift, want, 12, dt)
      g.object.position.y = g.lift * 0.09
      g.ink.material.linewidth = 1.35 + g.lift * 0.9
      if (finished) g.ink.material.opacity = lerp(inkRest, 1, g.lift)
    }
  }

  function placeHotspots(below) {
    const show = finished && !below
    root.dataset.hotspots = show ? 'true' : 'false'
    if (!show) return
    const rootTop = root.getBoundingClientRect().top
    // Canvas pixels to hero pixels: the hero starts at the top of the root.
    const sticky = stage.getBoundingClientRect().top - rootTop
    for (const h of hotspots) {
      v.copy(h.point).project(camera)
      const x = ((v.x + 1) / 2) * width - h.heroLeft
      const y = ((1 - v.y) / 2) * height + sticky
      h.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
  }

  // Drop resolution before dropping frames.
  let slow = 0
  function watchFrameRate(dt) {
    slow = dt > 0.026 && dt < 0.2 ? slow + 1 : Math.max(0, slow - 1)
    if (slow > 45 && pixelRatio > 1) {
      pixelRatio = Math.max(1, pixelRatio * 0.8)
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(width, height, false)
      slow = 0
    }
  }

  function frame(now) {
    raf = 0
    if (!visible) return
    const dt = last ? Math.min((now - last) / 1000, 0.25) : 0.016
    if (last) watchFrameRate((now - last) / 1000)
    last = now
    time += dt
    if (stops.length) {
      updateDesk()
      const below = updateCamera(dt)
      // Scrolled past, or arrived lower down the page: never leave the machine
      // room hanging under a half-drawn desk.
      if (below && !finished) finish()
      updateMotion(dt, below)
      // With reduced motion the picture only changes when the page does.
      if (dirty || !reduced) {
        dirty = false
        renderer.render(scene, camera)
        placeHotspots(below)
      }
    }
    raf = requestAnimationFrame(frame)
  }

  // ---- pointer -----------------------------------------------------------------
  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const hit = new THREE.Vector3()

  function pick(event) {
    if (!finished || event.target.closest?.('a, button, p, h1, h2')) return null
    const r = stage.getBoundingClientRect()
    ndc.set(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2)
    raycaster.setFromCamera(ndc, camera)
    let best = null
    let bestDistance = Infinity
    for (const name of ['laptop', 'books', 'letter']) {
      if (!raycaster.ray.intersectBox(groups[name].box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d < bestDistance) [best, bestDistance] = [name, d]
    }
    return root.dataset.hotspots === 'true' ? best : null
  }

  function onPointerMove(event) {
    if (event.pointerType !== 'mouse') return
    if (!reduced && finished) {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1
    }
    const spot = event.target.closest?.('[data-hotspot]')?.dataset.hotspot
    const picked = spot ?? pick(event)
    if (picked !== hover) {
      hover = picked
      root.style.cursor = picked ? 'pointer' : ''
      dirty = true
    }
  }
  function onClick(event) {
    const picked = pick(event)
    if (picked) onSelect?.(picked)
  }
  function onFocus(event) {
    hover = event.target.closest?.('[data-hotspot]')?.dataset.hotspot ?? null
    dirty = true
  }
  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('click', onClick)
  root.addEventListener('focusin', onFocus)

  setTheme()
  const unobserveStage = observeResize(stage, layout)
  const unobserveRoot = observeResize(root, layout)
  // Compile shaders and upload geometry now, a group at a time, so the pen
  // never stutters. The canvas stays hidden until the scene is ready.
  camera.position.set(0, -2, 90)
  camera.lookAt(0, -2, 0)
  for (const extra of [steam, packets, pulses]) await renderer.compileAsync(extra, camera, scene)
  for (const g of Object.values(groups)) {
    await breathe()
    g.object.visible = true
    g.ink.setProgress(1)
    await renderer.compileAsync(g.object, camera, scene)
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    g.ink.setProgress(0)
    g.object.visible = false
  }
  await breathe()
  packets.visible = pulses.visible = true
  renderer.render(scene, camera)
  packets.visible = pulses.visible = false
  renderer.clear()
  dirty = true

  return {
    setTheme,
    /** Start the pen. */
    play() {
      if (playAt === null) playAt = time
      if (reduced || drawnThisVisit) finish()
      dirty = true
    },
    setVisible(next) {
      visible = next
      last = 0
      if (visible && !raf) raf = requestAnimationFrame(frame)
    },
    dispose() {
      visible = false
      cancelAnimationFrame(raf)
      unobserveStage()
      unobserveRoot()
      root.removeEventListener('pointermove', onPointerMove)
      root.removeEventListener('click', onClick)
      root.removeEventListener('focusin', onFocus)
      root.style.cursor = ''
      delete root.dataset.deskDrawn
      delete root.dataset.hotspots
      key.shadow.map?.dispose()
      disposeScene(scene, renderer)
    },
  }
}
