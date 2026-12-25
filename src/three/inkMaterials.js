import * as THREE from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

/**
 * Teach a built-in material to start as blank paper and be shaded in with
 * pencil hatching, bottom to top. `shade` is shared by a whole object group.
 *
 * Paper is a hole in the canvas: it still writes depth, so it hides the lines
 * behind it, but the page background shows through.
 */
export function makeHatched(material, shade) {
  material.polygonOffset = true
  material.polygonOffsetFactor = 1.5
  material.polygonOffsetUnits = 2
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFill = shade.fill
    shader.uniforms.uSpan = shade.span
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vInkY;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvInkY = (modelMatrix * vec4(transformed, 1.0)).y;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vInkY;\nuniform float uFill;\nuniform vec2 uSpan;',
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (uFill < 0.999) {
          float h = clamp((vInkY - uSpan.x) / max(uSpan.y - uSpan.x, 0.001), 0.0, 1.0);
          float cover = clamp((uFill * 1.7 - h) / 0.7, 0.0, 1.0);
          float stripe = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0) - 0.5) * 2.0;
          float hatch = smoothstep(stripe - 0.18, stripe + 0.18, cover * 1.36 - 0.18);
          gl_FragColor = vec4(gl_FragColor.rgb * hatch, hatch);
        }`,
      )
  }
  material.customProgramCacheKey = () => 'hatched'
  return material
}

/** Polylines in, one fat-line object out; `setProgress` moves the pen. */
export function makeInk(polylines) {
  const segments = []
  for (const line of polylines) {
    for (let i = 1; i < line.length; i++) {
      segments.push(...line[i - 1], ...line[i])
    }
  }
  const geometry = new LineSegmentsGeometry()
  geometry.setPositions(segments)
  const material = new LineMaterial({
    linewidth: 1.35,
    transparent: true,
    depthWrite: false,
    // Segments overlap at their round caps. Touch each pixel once, or a
    // translucent line turns into a string of beads.
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  })
  const object = new LineSegments2(geometry, material)
  const count = segments.length / 6
  geometry.instanceCount = 0
  object.visible = false
  return {
    object,
    material,
    count,
    setProgress(p) {
      const n = Math.round(THREE.MathUtils.clamp(p, 0, 1) * count)
      geometry.instanceCount = n
      object.visible = n > 0
    },
  }
}

/** What is on the laptop: the question the whole machine room exists for. */
export function makeScreenTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8

  const draw = () => {
    const c = canvas.getContext('2d')
    c.fillStyle = '#10141c'
    c.fillRect(0, 0, 1024, 640)
    c.fillStyle = '#1b2230'
    c.fillRect(0, 0, 1024, 64)
    ;['#c0574c', '#d0b27c', '#6b9c79'].forEach((color, i) => {
      c.fillStyle = color
      c.beginPath()
      c.arc(44 + i * 36, 32, 11, 0, 7)
      c.fill()
    })
    c.font = "500 40px 'IBM Plex Mono', monospace"
    c.fillStyle = '#8ba3c7'
    c.fillText('SELECT', 56, 144)
    c.fillStyle = '#e8edf5'
    c.fillText('count(*)', 226, 144)
    c.fillStyle = '#8ba3c7'
    c.fillText('FROM', 56, 200)
    c.fillStyle = '#e8edf5'
    c.fillText('events', 178, 200)
    c.font = "700 116px 'DM Sans', sans-serif"
    c.fillStyle = '#f0c987'
    c.fillText('10,000,000+', 52, 372)
    c.font = "500 34px 'IBM Plex Mono', monospace"
    c.fillStyle = '#8b98ad'
    c.fillText('answered in <3s', 56, 432)
    ;[34, 52, 44, 70, 62, 88, 76, 104, 96, 122].forEach((h, i) => {
      c.fillStyle = i === 9 ? '#f0c987' : '#3f5679'
      c.fillRect(56 + i * 92, 604 - h, 64, h)
    })
    texture.needsUpdate = true
  }
  draw()
  document.fonts?.ready.then(draw)
  return texture
}
