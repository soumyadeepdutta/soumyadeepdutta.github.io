/**
 * The camera storyboard. Each shot frames a subject (world-space `target`,
 * `size` = [width, height] that must fit) from an orbit angle in degrees.
 * Where the subject sits on screen is decided by `frame` in deskScene.js, so
 * the same shots work on a wide and a narrow page.
 *
 * `HERO_AZIMUTH` must match CAM_AZ in tools/blender/build_desk.py: the pen
 * strokes on round parts are drawn for that angle.
 */
const HERO_AZIMUTH = 28

export const SHOTS = {
  desk: { target: [-0.12, 1.25, 0], size: [4.85, 4.2], az: HERO_AZIMUTH, el: 21 },
  under: { target: [-0.5, -1.2, 0], size: [6.6, 7.2], az: 24, el: 12 },
  ingest: { target: [-3.2, -4.15, 0], size: [3.6, 3.4], az: 30, el: 20 },
  catalog: { target: [-1.15, -4.35, 0], size: [3.5, 2.9], az: 24, el: 17 },
  store: { target: [1.75, -4.25, 0], size: [3.6, 3.2], az: 20, el: 15 },
  query: { target: [4.3, -4.15, 0], size: [3.2, 3.1], az: 26, el: 13 },
  whole: { target: [0.25, -1.55, 0], size: [12.6, 9.8], az: HERO_AZIMUTH, el: 15 },
}

/** Drawn by the pen on landing, in this order. */
export const DESK_GROUPS = [
  'floor', 'desk', 'laptop', 'mug', 'books', 'letter', 'lamp', 'plant', 'cloud',
]

/** Drawn by the scroll: each appears as the camera travels toward its shot. */
export const UNDER_GROUPS = {
  cables: 'under',
  deck: 'under',
  belt: 'ingest',
  ingest: 'ingest',
  catalog: 'catalog',
  stamp: 'catalog',
  store: 'store',
  pipe: 'query',
  query: 'query',
}
