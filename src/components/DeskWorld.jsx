import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useReducedMotion } from 'motion/react'
import styles from './DeskWorld.module.css'
import { STORY, onLandingStart } from '../utils/introChoreography'
import { navigateTyped } from '../utils/viewTransitions'

/** Where each object on the desk leads. Hero renders the matching links. */
const DESTINATIONS = {
  laptop: '#quiet',
  books: '/blog',
  letter: '#contact',
}

function hasWebGL() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

/**
 * One 3D scene behind the hero and the machine-room story. The canvas is
 * sticky and decorative; every word lives in the HTML that scrolls over it.
 * `data-scene` on the root is "loading", "ready" or "flat" (no WebGL, or the
 * model failed to load), and the hero falls back to the pen sketch when flat.
 */
export default function DeskWorld({ children }) {
  const rootRef = useRef(null)
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const reduced = !!useReducedMotion()
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate
  const [status, setStatus] = useState(() => (hasWebGL() ? 'loading' : 'flat'))

  useEffect(() => {
    if (status === 'flat') return undefined
    const root = rootRef.current
    const stage = stageRef.current
    let disposed = false
    let api = null
    const cleanups = []

    const onSelect = (name) => {
      const to = DESTINATIONS[name]
      if (to.startsWith('#')) document.querySelector(to)?.scrollIntoView()
      else navigateTyped(navigateRef.current, to, '/')
    }

    import('../three/deskScene')
      .then(({ createDeskScene }) =>
        disposed
          ? null
          : createDeskScene({ canvas: canvasRef.current, stage, root, reduced, onSelect }),
      )
      .then((scene) => {
        if (!scene) return
        if (disposed) {
          scene.dispose()
          return
        }
        api = scene
        setStatus('ready')

        const visibility = new IntersectionObserver(([entry]) =>
          scene.setVisible(entry.isIntersecting),
        )
        visibility.observe(root)

        const theme = new MutationObserver(() => scene.setTheme())
        theme.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme'],
        })
        cleanups.push(() => visibility.disconnect(), () => theme.disconnect())

        // Act 4: the pen starts once the headline has landed and the desk
        // is on screen, whichever comes last.
        let timer
        let seen
        const start = () => {
          seen = new IntersectionObserver(
            ([entry]) => {
              if (!entry.isIntersecting) return
              seen.disconnect()
              scene.play()
            },
            { threshold: 0.35 },
          )
          seen.observe(root.querySelector('[data-shot="desk"]'))
        }
        const unsubscribe = reduced
          ? (start(), () => {})
          : onLandingStart(() => {
              timer = window.setTimeout(start, STORY.desk.drawAt * 1000)
            })
        cleanups.push(unsubscribe, () => window.clearTimeout(timer), () => seen?.disconnect())
      })
      .catch((error) => {
        console.error('Desk scene unavailable, using the sketch instead.', error)
        if (!disposed) setStatus('flat')
      })

    return () => {
      disposed = true
      cleanups.forEach((fn) => fn())
      api?.dispose()
    }
    // The scene is built once; "ready" and "flat" are outcomes, not inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced])

  return (
    <div ref={rootRef} className={styles.world} data-scene={status}>
      <div ref={stageRef} className={styles.stage} aria-hidden="true">
        {status !== 'flat' && <canvas ref={canvasRef} className={styles.canvas} />}
      </div>
      <div className={styles.content}>{children(status)}</div>
    </div>
  )
}
