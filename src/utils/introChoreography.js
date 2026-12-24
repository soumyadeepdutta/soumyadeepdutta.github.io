/**
 * The landing storyboard: every beat from first paint to a settled hero.
 * Tune the story here; components only read these values.
 *
 * Act 1  Signature   the pen sketches the cloud; the name writes in beside it
 * Act 2  Arrival     the name flies into the nav and the pill opens
 * Act 3  Headline    hero copy settles quickly and then holds still
 * Act 4  The desk    the same pen draws the desk in 3D, object by object, and
 *                    each object is shaded in once its lines are down. Nothing
 *                    else on screen moves until the drawing is finished.
 * Act 5  Under it    from here the scroll holds the pen: the camera sinks
 *                    through the floor and draws the machine room as it goes
 *                    (camera stops live in src/three/shots.js).
 *
 * Seconds unless the name says ms.
 */

import { spring } from './motionTokens'

export const STORY = {
  signature: {
    /** The pen waits for fonts and a smooth run of frames, up to this long. */
    calmCapMs: 1400,
    /** Cloud pen, in cloud viewBox units per second. */
    pen: {
      speed: 360,
      start: 0.12,
      groups: {
        // Accents begin just before the outline closes, looser and quicker.
        accent: { pause: -0.2, overlap: 0.8, speed: 150, minDuration: 0.26 },
      },
    },
    /** Hold on the finished drawing before the name arrives. */
    holdAfterDraw: 0.12,
    emergeMs: 680,
    dissolveMs: 460,
    lockupMs: 700,
  },

  arrival: {
    /** Name flight into the nav; advance on the visual end, not spring rest. */
    flyMs: Math.round(spring.fly.visualDuration * 1000),
    pillExpandMs: Math.round(spring.fly.visualDuration * 1000),
    /** Hero starts once the pill is this far through its expand. */
    landingAtProgress: 0.8,
  },

  headline: {
    stagger: 0.08,
  },

  desk: {
    /** The pen reaches the desk this long after landing. */
    drawAt: 0.35,
    captionAfterDraw: 0.1,
    /** Line work for the whole 3D desk, split between objects by ink. */
    drawSeconds: 3.4,
    /** Each object is shaded in this long after its own last stroke. */
    shadeAfter: 0.05,
    shadeSeconds: 0.9,
    /** Flat sketch pen (no WebGL), in desk viewBox units per second. */
    pen: {
      speed: 1000,
      minDuration: 0.1,
      overlap: 0.15,
      /** Pen-lift between objects: desk → laptop → mug → books. */
      pause: 0.12,
    },
    /** Note text starts this long before the last stroke ends. */
    textLeadIn: 0.2,
  },

  /** Hard cap: never keep the splash up longer than this. */
  safetyCapMs: 7000,
}

export const PILL_EXPAND_MS = STORY.arrival.pillExpandMs
export const LANDING_DELAY_MS = Math.round(
  PILL_EXPAND_MS * STORY.arrival.landingAtProgress,
)

/**
 * Calls back once fonts are in and a few frames in a row arrive on time, i.e.
 * the page's own start-up work is done. Returns a cancel function.
 */
export function whenCalm(callback) {
  let raf = 0
  let done = false
  const finish = () => {
    if (done) return
    stop()
    callback()
  }
  const cap = window.setTimeout(finish, STORY.signature.calmCapMs)
  const stop = () => {
    done = true
    window.clearTimeout(cap)
    cancelAnimationFrame(raf)
  }
  let last = 0
  let streak = 0
  const watch = (now) => {
    streak = last && now - last < 40 ? streak + 1 : 0
    last = now
    if (streak >= 5) finish()
    else raf = requestAnimationFrame(watch)
  }
  Promise.resolve(document.fonts?.ready).then(() => {
    if (!done) raf = requestAnimationFrame(watch)
  })
  return stop
}

let landingStarted = false
const listeners = new Set()

/** Fired by the nav when the intro hands over to the page. */
export function startLanding() {
  if (landingStarted) return
  landingStarted = true
  listeners.forEach((cb) => {
    try {
      cb()
    } catch {
      /* ignore subscriber errors */
    }
  })
  listeners.clear()
}

/** Subscribe once; runs immediately if the landing already started. */
export function onLandingStart(callback) {
  if (landingStarted) {
    callback()
    return () => {}
  }
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}
