import { ADVERTS, beatError, beatScore, guessScore, overlap, TOLERANCE_MS } from './rules.js'
import { bestOf, MAX, onScore, record, total } from './scores.js'

const base = import.meta.env.BASE_URL
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
// words and controls on the left, the thing itself and its score on the right
function shell(kind, title, text) {
  const cell = (n, name) => { const v = el('b', { textContent: '–' }); return [el('div', { className: n }, el('span', { textContent: name }), v), v] }
  const [a, now] = cell('now', 'This try'), [b, best] = cell('best', 'Your best'), [c, all] = cell('all', 'All games')
  const board = el('div', { className: 'score' }, a, b, c)
  const tell = el('div', { className: 'tell' }, el('h3', { textContent: title }), el('p', { textContent: text })), stage = el('div', { className: 'stage' }, board)
  onScore(() => { best.textContent = bestOf(kind) ?? '–'; all.textContent = `${total()} / ${MAX}` })
  const live = p => { now.textContent = p ?? '–' }
  return { box: el('div', { className: 'game ' + kind }, tell, stage), tell, stage, live, done: p => { live(p); return record(kind, p) ? ' That’s your best so far.' : '' } }
}
const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })

// ---- Sun: outline the filament
async function trace(root) {
  const { box, tell, stage, live, done } = shell('trace', 'Play: trace the filament', 'Draw around the dark thread in the middle of this real telescope image. The closer you match our AI, the more points you get.')
  const cv = el('canvas', { width: 491, height: 547 }), g = cv.getContext('2d')
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Close-up of the Sun with a dark filament running down and left from the centre')
  const check = el('button', { className: 'main', textContent: 'Score it', disabled: true }), clear = el('button', { textContent: 'Start again' })
  const say = el('p', { className: 'say' }); say.setAttribute('aria-live', 'polite')
  stage.append(cv); tell.append(el('div', { className: 'row' }, check, clear), say); root.append(box)
  const [photo, maskImg] = await Promise.all([image(base + 'data/filament.png'), image(base + 'data/filament-mask.png')])
  const W = cv.width, H = cv.height
  const read = draw => { const c = el('canvas', { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }); draw(x); const d = x.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 127; return m }
  const truth = read(x => x.drawImage(maskImg, 0, 0, W, H))
  const tint = el('canvas', { width: W, height: H })
  { const x = tint.getContext('2d'), d = x.createImageData(W, H); truth.forEach((v, i) => { if (v) d.data.set([240, 190, 90, 150], i * 4) }); x.putImageData(d, 0, 0) }
  let pts = [], id = null, shown = false
  const path = x => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)) }
  function draw() {
    g.drawImage(photo, 0, 0, W, H); if (shown) g.drawImage(tint, 0, 0)
    if (pts.length > 1) { path(g); if (id === null) g.closePath(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke() }
  }
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height] }
  const reset = () => { pts = []; shown = false; check.disabled = true; say.textContent = ''; live(); draw() }
  cv.addEventListener('pointerdown', e => { if (id !== null) return; reset(); id = e.pointerId; cv.setPointerCapture(id); pts = [at(e)] })
  cv.addEventListener('pointermove', e => { if (e.pointerId === id) { pts.push(at(e)); draw() } })
  const end = e => { if (e.pointerId !== id) return; id = null; check.disabled = pts.length < 8; draw() }
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end)
  clear.onclick = reset
  check.onclick = () => {
    const mine = read(x => { x.fillStyle = '#fff'; path(x); x.closePath(); x.fill() })
    const pct = Math.round(overlap(mine, truth) * 100); shown = true; draw()
    const note = done(pct); check.disabled = true
    say.textContent = (pct >= 50 ? `${pct} points. Over 50 counts as finding the same filament as our AI.` : `${pct} points. You need more than 50 to count as finding it. Thin shapes are unforgiving.`) + note
  }
  draw()
}

// ---- Rehab: press on the beat
function beat(root) {
  const BEATS = 10
  const { box, tell, stage, live, done } = shell('beat', 'Play: keep the beat', `Press the moment the light turns blue, ${BEATS} times. Tap it or use the space bar. Every press inside a tenth of a second scores 10.`)
  const bpm = el('input', { type: 'range', min: 40, max: 120, step: 10, value: 60 }), out = el('span', { textContent: '60 beats a minute' })
  bpm.oninput = () => { out.textContent = `${bpm.value} beats a minute` }
  const pad = el('button', { className: 'lamp', textContent: 'Start' }), say = el('p', { className: 'say' })
  say.setAttribute('aria-live', 'polite')
  tell.append(el('label', {}, out, bpm), say); stage.append(pad); root.append(box)
  let run = null, frame, until = 0
  const paint = (c, now, ms) => { pad.className = 'lamp ' + c; until = now + ms }
  function start() {
    const gap = 60000 / bpm.value
    run = { t0: performance.now() + gap, gap, beat: -1, hits: new Set(), total: 0, sum: 0 }
    bpm.disabled = true; pad.textContent = 'Get ready'; say.textContent = ''; live(0); frame = requestAnimationFrame(loop)
  }
  function finish() {
    const r = run; run = null; cancelAnimationFrame(frame); bpm.disabled = false; pad.className = 'lamp'; pad.textContent = 'Go again'
    if (!r.total) { live(); say.textContent = 'No presses that time.'; return }
    const p = beatScore(r.hits.size, r.total, BEATS), note = done(p)
    say.textContent = `${p} points. ${r.hits.size} of ${BEATS} beats hit, ${Math.round(r.sum / r.total)} ms out on average.${note}`
  }
  function loop() {
    if (!run) return
    if (!pad.isConnected || document.hidden) return finish()
    const now = performance.now(), n = Math.floor((now - run.t0) / run.gap)
    if (n >= BEATS) return finish()
    if (n > run.beat) { run.beat = n; pad.textContent = `${n + 1} of ${BEATS}`; paint('blue', now, 90) }
    else if (now > until) pad.className = 'lamp'
    frame = requestAnimationFrame(loop)
  }
  function press(e) {
    if (!run) return start()
    const now = performance.now(), since = e.timeStamp - run.t0
    if (since < -run.gap / 2) return
    const err = beatError(((since % run.gap) + run.gap) % run.gap, run.gap)
    run.total++; run.sum += err
    const ok = err <= TOLERANCE_MS; if (ok) run.hits.add(Math.round(since / run.gap)); live(beatScore(run.hits.size, run.total, BEATS))
    paint(ok ? 'green' : 'red', now, 140); say.textContent = `${ok ? 'On the beat' : 'Off the beat'}, ${Math.round(err)} ms out.`
  }
  pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.focus(); press(e) })
  pad.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) press(e) } })
  pad.addEventListener('keyup', e => { if (e.code === 'Space') e.preventDefault() })
  pad.addEventListener('click', e => { if (e.detail === 0) press(e) }) // screen readers
}

// ---- Market: will it beat the group?
function guess(root, market) {
  const ROUNDS = 5
  const { box, tell, stage, live, done } = shell('guess', 'Play: beat the market', 'This is 40 days of a real company’s price. Over the next week, did it do better than the average of all 102 companies? Five charts, 20 points each.')
  const cv = el('canvas', { width: 900, height: 360 }), g = cv.getContext('2d')
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Price chart of the last 40 trading days, company hidden')
  const yes = el('button', { textContent: 'Better' }), no = el('button', { textContent: 'Worse' }), next = el('button', { className: 'main', textContent: 'Next chart', hidden: true })
  const say = el('p', { className: 'say' }); say.setAttribute('aria-live', 'polite')
  stage.append(cv); tell.append(el('div', { className: 'row' }, yes, no, next), say); root.append(box)
  let deck, i, right
  const pct = v => `${v < 0 ? '−' : '+'}${Math.abs(v)}%`
  function draw(p) {
    const lo = Math.min(...p), hi = Math.max(...p), W = 900, H = 360
    const X = k => 20 + k / (p.length - 1) * 860, Y = v => 330 - (v - lo) / (hi - lo || 1) * 300
    g.clearRect(0, 0, W, H); g.beginPath(); g.moveTo(20, H); p.forEach((v, k) => g.lineTo(X(k), Y(v))); g.lineTo(880, H); g.fillStyle = '#2a4566'; g.fill()
    g.beginPath(); p.forEach((v, k) => k ? g.lineTo(X(k), Y(v)) : g.moveTo(X(k), Y(v))); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#eef3f8'; g.stroke()
  }
  const round = () => { yes.hidden = no.hidden = false; next.hidden = true; say.textContent = `Chart ${i + 1} of ${ROUNDS}.`; draw(deck[i].p) }
  function fresh() { deck = market.games.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]); i = right = 0; next.textContent = 'Next chart'; live(0); round() }
  function answer(up) {
    const q = deck[i], beatIt = q.stock > q.avg, ok = beatIt === up; if (ok) right++; live(guessScore(right, ROUNDS))
    yes.hidden = no.hidden = true; next.hidden = false; i++
    let t = `${ok ? 'Right' : 'Wrong'}. This was ${q.t} on ${q.d}: ${pct(q.stock)}, against ${pct(q.avg)} for the average.`
    if (i === ROUNDS) { t += ` You scored ${guessScore(right, ROUNDS)}. Flipping a coin gets 50 on average, and my model did no better.` + done(guessScore(right, ROUNDS)); next.textContent = 'Play again' }
    say.textContent = t; next.focus({ preventScroll: true })
  }
  yes.onclick = () => answer(true); no.onclick = () => answer(false)
  next.onclick = () => i === ROUNDS ? fresh() : round()
  fresh()
}

// ---- Job Radar: keep or skip
function jobs(root) {
  const { box, tell, stage, live, done } = shell('jobs', 'Play: be the radar', 'You want an internship, a co-op or a new-grad role. You live in Canada and speak English. Keep the adverts worth applying to and skip the rest. Ten adverts, 10 points each.')
  const what = el('h4'), where = el('p', { className: 'where' }), text = el('p')
  const card = el('div', { className: 'advert' }, what, where, text)
  const keep = el('button', { textContent: 'Keep' }), skip = el('button', { textContent: 'Skip' }), next = el('button', { className: 'main', textContent: 'Next advert', hidden: true })
  const say = el('p', { className: 'say' }); say.setAttribute('aria-live', 'polite')
  stage.append(card, el('div', { className: 'row' }, keep, skip, next), say); tell.append(el('p', { className: 'small', textContent: 'The adverts are made up. The answers come from Job Radar’s own rules.' })); root.append(box)
  let deck, i, right
  function round() {
    const a = deck[i]; keep.hidden = skip.hidden = false; next.hidden = true; card.className = 'advert'
    what.textContent = a.title; where.textContent = a.place; text.textContent = a.text; say.textContent = `Advert ${i + 1} of ${deck.length}.`
  }
  function fresh() { deck = ADVERTS.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]); i = right = 0; next.textContent = 'Next advert'; live(0); round() }
  function answer(kept) {
    const a = deck[i], ok = a.keep === kept; if (ok) right++; i++
    live(guessScore(right, deck.length)); card.className = 'advert ' + (a.keep ? 'kept' : 'skipped'); keep.hidden = skip.hidden = true; next.hidden = false
    let t = `${ok ? 'Right' : 'Wrong'}, ${a.keep ? 'keep' : 'skip'} it. ${a.why}`
    if (i === deck.length) { t += ` You scored ${guessScore(right, deck.length)}. That was only ten.` + done(guessScore(right, deck.length)); next.textContent = 'Play again' }
    say.textContent = t; next.focus({ preventScroll: true })
  }
  keep.onclick = () => answer(true); skip.onclick = () => answer(false)
  next.onclick = () => i === deck.length ? fresh() : round()
  fresh()
}

export function mountGame(node, market) {
  if (node.childElementCount) return
  const kind = node.dataset.game
  if (kind === 'beat') beat(node)
  if (kind === 'jobs') jobs(node)
  if (kind === 'guess' && market) guess(node, market)
  if (kind === 'trace') trace(node).catch(() => { node.textContent = 'The solar image didn’t load. Reload the page to try again.' })
}
