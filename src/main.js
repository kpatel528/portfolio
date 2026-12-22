import { makeGround } from './rules.js'
import { mountGame } from './games.js'

const $ = id => document.getElementById(id), root = document.documentElement
const base = import.meta.env.BASE_URL
const still = matchMedia('(prefers-reduced-motion: reduce)')
let market, film, open = null

const loadMarket = async () => {
  const [m, b] = await Promise.all([fetch(base + 'data/market.json'), fetch(base + 'data/terrain.bin')])
  if (!m.ok || !b.ok) throw new Error('data missing')
  market = await m.json()
  return new Uint8Array(await b.arrayBuffer())
}

const mountText = () => document.querySelectorAll('#text [data-game]').forEach(n => mountGame(n, market))

function showText() {
  if (open) shut(false)
  root.classList.remove('film', 'titled'); $('toggle').textContent = film ? 'Fly instead' : 'Text version'; $('toggle').hidden = !film
  film?.pause(); mountText()
}
function showFilm(title) {
  if (!film) return
  root.classList.add('film'); root.classList.toggle('titled', title); $('toggle').textContent = 'Text version'
  $('hud').hidden = title; $('boost').hidden = title || !matchMedia('(pointer: coarse)').matches
  scrollTo(0, 0); film.play(!title)
}

function show(id) {
  const src = document.querySelector(`#text [data-project="${id}"]`).cloneNode(true)
  src.querySelectorAll('[data-game]').forEach(n => n.replaceChildren())
  src.querySelector('h2').id = 'panel-title'
  $('panel-body').replaceChildren(src); src.querySelectorAll('[data-game]').forEach(n => mountGame(n, market))
  $('panel').hidden = false; $('panel').scrollTop = 0; $('near').hidden = true; $('hud').hidden = true; $('boost').hidden = true
  open = id; film.hold(true); $('close').focus({ preventScroll: true })
}
function shut(resume = true) {
  const id = open; open = null; $('panel').hidden = true; $('panel-body').replaceChildren()
  if (resume) { film.hold(false); $('hud').hidden = false; $('boost').hidden = !matchMedia('(pointer: coarse)').matches; document.querySelector(`[data-fly="${id}"]`)?.focus({ preventScroll: true }) }
}

async function start() {
  const bytes = await loadMarket()
  const THREE = await import('three')
  const { makeWorld } = await import('./world.js')
  const { makeFlight } = await import('./flight.js')
  const canvas = $('film'), small = matchMedia('(pointer: coarse)').matches
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const ground = makeGround(bytes, market.lanes.length, market.vmax)
  const world = makeWorld(ground, market, small)
  const camera = new THREE.PerspectiveCamera(58, 1, 1, 12000)
  const flight = makeFlight(camera, canvas, ground, $('boost'))
  const opening = () => { camera.position.set(-30, 92, -120); flight.state.yaw = 0; flight.state.pitch = -.02; flight.state.roll = 0; camera.rotation.set(-.02, 0, 0, 'YXZ') }
  opening()

  let last = 0, held = false, id = 0, fresh = 0
  let ratio = Math.min(devicePixelRatio, small ? 1.5 : 2), slow = 0
  const size = () => {
    fresh = 0
    const w = innerWidth, h = innerHeight, side = open && w > 900 ? Math.min(560, w) : 0
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 58
    if (side) camera.setViewOffset(w, h, side / 2, 0, w, h); else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }
  size(); addEventListener('resize', size)

  // labels are HTML so they stay sharp
  const labels = [...world.crashes.map(c => ({ ...c, far: 520 })), ...Object.values(world.places).filter(p => p.label).map(p => ({ at: p.label, text: p.sign, far: 1100, place: true }))]
    .map(l => { const n = document.createElement('span'); n.textContent = l.text; if (l.place) n.className = 'place'; n.hidden = true; $('labels').append(n); return { ...l, n } })
  const v = new THREE.Vector3()
  const place = () => {
    for (const l of labels) {
      const d = camera.position.distanceTo(l.at); v.copy(l.at).project(camera)
      const seen = !open && !root.classList.contains('titled') && d < l.far && d > 20 && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1
      l.n.hidden = !seen
      if (seen) { l.n.style.opacity = Math.min(1, (l.far - d) / (l.far * .25)); l.n.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%)` }
    }
  }

  let near = null, lastYear = '', lastBelow = ''
  const hud = () => {
    const r = Math.max(0, Math.min(market.dates.length - 1, Math.round(ground.rowOf(camera.position.z)))), y = market.dates[r].slice(0, 4)
    if (y !== lastYear) $('year').textContent = lastYear = y
    const l = Math.round(ground.laneOf(camera.position.x)), listed = l >= 0 && l < ground.lanes ? bytes[r * ground.lanes + l] : 0
    const b = camera.position.z < -ground.length - 20 ? 'Past the end of the data' : listed ? `Over ${market.lanes[l]}, ${Math.round((listed - 1) / 254 * market.vmax * 100)}% yearly swing` : l >= 0 && l < ground.lanes ? `${market.lanes[l]} has not listed yet` : 'Open sea'
    if (b !== lastBelow) $('below').textContent = lastBelow = b
    let n = null
    if (!open && !flight.state.auto) for (const [id, p] of Object.entries(world.places)) if (camera.position.distanceTo(id === 'solar' ? p.from : p.at) < (id === 'solar' ? 420 : 210)) n = id
    if (n !== near) { near = n; $('near').hidden = !n; if (n) $('near').textContent = `Open ${world.places[n].name}` }
  }

  const loop = now => {
    id = requestAnimationFrame(loop)
    // hold the picture still behind an open project, so the timing game stays accurate
    if (held && !flight.state.auto && ++fresh > 3) { last = now; return }
    const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now
    // drop resolution if the machine can't keep up
    if (raw < .5) { slow = raw > .03 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && ratio > .75) { ratio = Math.max(.75, ratio * .75); slow = 0; size() } }
    if (!held || flight.state.auto) flight.step(dt)
    world.tick(now / 1000, still.matches); renderer.render(world.scene, camera); place()
    if (flight.state.on) hud()
  }
  film = {
    play(fly) { flight.state.on = fly; held = false; fresh = 0; last = performance.now(); cancelAnimationFrame(id); id = requestAnimationFrame(loop) },
    pause() { cancelAnimationFrame(id); flight.state.on = false; flight.state.auto = null; flight.stop() },
    hold(h) { held = h; flight.state.on = !h; if (h) { near = null; flight.stop() } size() },
    opening, near: () => near,
    go(where) {
      if (open) shut()
      if (where === 'contact') return show('contact')
      const p = world.places[where]; $('live').textContent = `Flying to ${p.name}`
      flight.flyTo(p.from, p.at, still.matches, () => show(where))
    }
  }
  if (import.meta.env.DEV || location.hash === '#debug') window.__film = { camera, flight, world, renderer }

  document.querySelectorAll('[data-fly]').forEach(b => { b.onclick = () => film.go(b.dataset.fly) })
  $('near').onclick = () => near && show(near)
  $('close').onclick = () => shut()
  $('go').onclick = () => { showFilm(false); $('go').blur() }
  $('read').onclick = () => { showText(); scrollTo(0, 0) }
  $('toggle').onclick = () => { if (root.classList.contains('film')) { showText(); scrollTo(0, 0) } else showFilm(false) }
  document.querySelector('.name').onclick = e => { e.preventDefault(); if (open) shut(); film.opening(); showFilm(true) }
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) shut(); if (e.code === 'KeyE' && near && !open) show(near) })
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); film.pause(); film = null; showText() })
  await document.fonts?.ready
  if (still.matches) showText(); else showFilm(true)
}

start().catch(e => { console.error(e); film = null; showText() })
