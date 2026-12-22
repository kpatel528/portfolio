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

// Every game is scored out of 100.
export const beatScore = (hits, presses, beats) => Math.round(100 * hits / Math.max(beats, presses)) // extra presses cost points
export const guessScore = (right, rounds) => Math.round(100 * right / rounds)
