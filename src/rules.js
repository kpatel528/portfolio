// Small pure rules, kept apart so they can be tested without a browser.

// Same check as PORTD_IRQHandler in SEH_Project.c: distance to the closer beat.
export const TOLERANCE_MS = 100
export function beatError(sinceBeat, interval) {
  return sinceBeat > interval / 2 ? interval - sinceBeat : sinceBeat
}

// Overlap between two masks: shared pixels over all marked pixels.
export function overlap(a, b) {
  let both = 0, any = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) both++
    if (a[i] || b[i]) any++
  }
  return any ? both / any : 0
}

const ease = t => t * t * (3 - 2 * t)
export const LANE = 11, ROW = 4.2, HEIGHT = 85

// Terrain bytes: 0 = not listed yet, 1..255 = 60-day volatility from 0 to vmax.
export function makeGround(bytes, lanes, vmax) {
  const rows = bytes.length / lanes
  const at = (r, l) => {
    if (r < 0 || r >= rows || l < 0 || l >= lanes) return 0
    const v = bytes[r * lanes + l]
    return v ? 2 + ((v - 1) / 254) * vmax * HEIGHT : 0
  }
  const laneOf = x => x / LANE + (lanes - 1) / 2
  const rowOf = z => -z / ROW
  function height(x, z) {
    const l = laneOf(x), r = rowOf(z), l0 = Math.floor(l), r0 = Math.floor(r)
    const fl = ease(l - l0), fr = r - r0
    const a = at(r0, l0) * (1 - fl) + at(r0, l0 + 1) * fl
    const b = at(r0 + 1, l0) * (1 - fl) + at(r0 + 1, l0 + 1) * fl
    return a * (1 - fr) + b * fr
  }
  return { rows, lanes, height, laneOf, rowOf, width: lanes * LANE, length: rows * ROW }
}

export function rowForDate(dates, day) {
  const i = dates.findIndex(d => d >= day)
  return i < 0 ? dates.length - 1 : i
}
