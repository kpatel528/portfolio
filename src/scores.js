// Best score in each game, kept in this browser only.
const KEY = 'krish-portfolio-scores', GAMES = { trace: 'Trace the filament', guess: 'Beat the market', beat: 'Keep the beat' }
let best = {}
try { best = JSON.parse(localStorage.getItem(KEY)) || {} } catch { /* storage is blocked, so scores last until the page closes */ }
const watchers = []
export const total = () => Object.keys(GAMES).reduce((s, k) => s + (best[k] || 0), 0)
export const bestOf = k => best[k]
export const onScore = f => { watchers.push(f); f() }
export function record(k, points) {
  const isBest = best[k] === undefined || points > best[k]
  if (isBest) { best[k] = points; try { localStorage.setItem(KEY, JSON.stringify(best)) } catch { /* see above */ } }
  watchers.forEach(f => f()); return isBest
}

export function mountTally(list, verdict) {
  onScore(() => {
    const played = Object.keys(GAMES).filter(k => best[k] !== undefined).length
    list.replaceChildren(...[...Object.entries(GAMES).map(([k, n]) => [n, best[k] === undefined ? 'Not played' : `${best[k]} / 100`]), ['Total', `${total()} / 300`]].flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d] }))
    if (!played) return
    const t = total()
    verdict.textContent = played < 3 ? `${3 - played} more to play.` : t >= 220 ? 'That’s a very good score. We should talk.' : t >= 140 ? 'A solid score. These problems are harder than they look.' : 'Tough, isn’t it? That’s why I found them interesting.'
  })
}
