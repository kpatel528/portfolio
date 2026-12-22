import { mountGame } from './games.js'
import { drawProfile } from './profile.js'
import { FLIGHT_SECONDS, reached } from './rules.js'
import { bestOf, mountTally, onScore, record } from './scores.js'

const $ = id => document.getElementById(id), root = document.documentElement, base = import.meta.env.BASE_URL

async function page() {
  const market = await fetch(base + 'data/market.json').then(r => r.ok ? r.json() : null).catch(() => null)
  document.querySelectorAll('[data-game]').forEach(n => mountGame(n, market))
  if (market) drawProfile($('profile'), market); else $('profile').hidden = true
  mountTally($('tally'), $('verdict'))
  const photos = await fetch(base + 'photos/photos.json').then(r => r.ok ? r.json() : []).catch(() => [])
  if (!photos.length) return
  for (const p of photos) {
    const f = document.createElement('figure'), i = new Image(), c = document.createElement('figcaption')
    i.src = base + 'photos/' + p.file; i.alt = p.alt || p.caption || ''; i.loading = 'lazy'; c.textContent = p.caption || ''; f.append(i); if (p.caption) f.append(c)
    document.querySelector('.photos').append(f)
  }
  $('photos').hidden = false
}

// The flight is heavy, so nothing for it is downloaded until someone asks.
async function film() {
  const small = matchMedia('(pointer: coarse)').matches
  const [THREE, { loadValley, makeScene }, { makeFlight }] = await Promise.all([import('three'), import('./valley.js'), import('./flight.js')])
  const holder = $('film'), renderer = new THREE.WebGLRenderer({ canvas: holder.querySelector('canvas'), antialias: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace // the photograph is already developed
  const valley = await loadValley(base, small || renderer.capabilities.maxTextureSize < 4096)
  const { scene, update } = makeScene(valley, small, Math.min(8, renderer.capabilities.getMaxAnisotropy()))
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 2000), v = new THREE.Vector3()
  const flight = makeFlight(camera, holder, valley, $('boost'))
  let ratio = Math.min(devicePixelRatio, small ? 1.5 : 2), slow = 0, last = 0
  const size = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 68 : 48; camera.updateProjectionMatrix() }
  size(); addEventListener('resize', size)

  // the game: reach five places in 90 seconds
  const targets = valley.places.map(p => { const n = document.createElement('span'), b = document.createElement('b'), km = document.createElement('i'); b.append(p.name, km); n.append(b); $('labels').append(n); return { ...p, n, km, at: new THREE.Vector3(p.x, valley.height(p.x, p.z) + .3, p.z), got: false } })
  let left = 0, points = 0, over = true
  const words = t => { if ($('task').textContent !== t) $('task').textContent = t }
  const fresh = () => { left = FLIGHT_SECONDS; points = 0; over = false; $('again').hidden = true; for (const t of targets) { t.got = false; t.n.className = '' } }
  const finish = () => { over = true; const best = record('fly', points); $('again').hidden = false; words(`${points === 100 ? `All five, with ${Math.ceil(left)} seconds to spare.` : 'Time’s up.'} ${points} points.${best ? ' That’s your best so far.' : ''}`) }
  function play(dt) {
    const p = camera.position
    let near = null
    for (const t of targets) {
      const d = Math.hypot(t.x - p.x, t.z - p.z); t.km.textContent = t.got ? 'reached' : `${(d / 10).toFixed(1)} km`
      if (over || t.got) continue
      if (reached(t, p.x, p.z)) { t.got = true; t.n.className = 'got'; points += 20 } else if (!near || d < near.d) near = { t, d }
    }
    if (over) return
    left = Math.max(0, left - dt); $('clock').textContent = Math.ceil(left); $('points').textContent = points
    if (points === 100 || !left) return finish()
    const turn = Math.atan2(-(near.t.x - p.x), -(near.t.z - p.z)) - flight.state.yaw, a = Math.atan2(Math.sin(turn), Math.cos(turn))
    words(`Next: ${near.t.name}, ${Math.abs(a) < .3 ? 'straight ahead' : Math.abs(a) > 2.4 ? 'behind you' : a > 0 ? 'to your left' : 'to your right'}`)
  }
  $('again').onclick = () => { begin(); $('land').focus({ preventScroll: true }) }

  const place = () => targets.forEach(({ n, at }) => {
    v.copy(at).project(camera); const seen = v.z < 1 && Math.abs(v.x) < 1 && v.y < .8 && v.y > -.68
    n.hidden = !seen; if (seen) n.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%)`
  })
  function loop(now) {
    if (!flight.state.on) return
    requestAnimationFrame(loop)
    const raw = (now - last) / 1000, dt = Math.min(.05, Math.max(0, raw)); last = now
    if (raw < .5) { slow = raw > .03 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && ratio > .75) { ratio = Math.max(.75, ratio * .75); slow = 0; size() } }
    flight.step(dt); update(camera.position, dt); play(dt); renderer.render(scene, camera); place()
  }
  const begin = () => { camera.position.set(-36, 27, 24); flight.begin(-.95, 0); fresh() }
  if (import.meta.env.DEV || location.hash === '#debug') window.__film = { camera, flight, valley, renderer, targets, play, get left() { return left } }
  return {
    flight,
    // wait for the sharp photographs around the starting point, but never for long
    async start() { begin(); const t = performance.now(); while (update(camera.position, 1) && performance.now() - t < 5000) await new Promise(r => setTimeout(r, 60)) },
    go() { last = performance.now(); requestAnimationFrame(loop) }
  }
}

let ready, back = 0
const land = f => { f.flight.state.on = false; f.flight.stop(); root.classList.remove('flying'); $('cockpit').hidden = $('film').hidden = true; scrollTo({ top: back, behavior: 'instant' }); $('fly').focus({ preventScroll: true }) }
onScore(() => { const b = bestOf('fly'); $('flybest').textContent = b === undefined ? '' : `Your best: ${b} out of 100` })
$('fly').onclick = async () => {
  const words = $('fly').textContent; $('fly').disabled = true; $('fly').textContent = 'Loading the mountains…'
  try {
    ready ||= film().then(f => { $('land').onclick = () => land(f); addEventListener('keydown', e => { if (e.key === 'Escape' && f.flight.state.on) land(f) }); return f })
    const f = await ready
    await f.start(); back = scrollY; $('film').hidden = $('cockpit').hidden = false; root.classList.add('flying'); f.go(); $('land').focus({ preventScroll: true }); $('fly').textContent = words
  } catch (e) { console.warn(e); $('fly').textContent = 'The flight can’t run in this browser'; return }
  $('fly').disabled = false
}

page().catch(console.error)
