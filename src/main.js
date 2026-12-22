import { mountGame } from './games.js'
import { drawProfile } from './profile.js'
import { mountTally } from './scores.js'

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

// The flyover is heavy, so nothing for it is downloaded until someone asks.
async function film() {
  const small = matchMedia('(pointer: coarse)').matches
  const [THREE, { loadValley, makeScene }, { makeFlight }] = await Promise.all([import('three'), import('./valley.js'), import('./flight.js')])
  const holder = $('film'), renderer = new THREE.WebGLRenderer({ canvas: holder.querySelector('canvas'), antialias: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace // the photograph is already developed
  const valley = await loadValley(base, small || renderer.capabilities.maxTextureSize < 4096)
  const scene = makeScene(valley, small, Math.min(8, renderer.capabilities.getMaxAnisotropy()))
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 2000), v = new THREE.Vector3()
  const flight = makeFlight(camera, holder, valley, $('boost'))
  let ratio = Math.min(devicePixelRatio, small ? 1.5 : 2), slow = 0, last = 0
  const size = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 68 : 48; camera.updateProjectionMatrix() }
  size(); addEventListener('resize', size)

  const names = valley.places.map(p => { const n = document.createElement('span'); n.textContent = p.name; $('labels').append(n); return { n, at: new THREE.Vector3(p.x, valley.height(p.x, p.z) + .3, p.z) } })
  // a name is hidden when a mountain stands in front of it
  const blocked = at => { for (let i = 1; i < 28; i++) { const k = i / 28, x = camera.position.x + (at.x - camera.position.x) * k, z = camera.position.z + (at.z - camera.position.z) * k; if (valley.height(x, z) > camera.position.y + (at.y - camera.position.y) * k + .25) return true } return false }
  const place = () => names.forEach(({ n, at }) => {
    v.copy(at).project(camera); const seen = v.z < 1 && Math.abs(v.x) < 1 && v.y < .9 && v.y > -.68 && camera.position.distanceTo(at) < 170 && !blocked(at)
    n.hidden = !seen; if (seen) n.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%)`
  })
  function loop(now) {
    if (!flight.state.on) return
    requestAnimationFrame(loop)
    const raw = (now - last) / 1000; last = now
    if (raw < .5) { slow = raw > .03 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && ratio > .75) { ratio = Math.max(.75, ratio * .75); slow = 0; size() } }
    flight.step(Math.min(.05, Math.max(0, raw))); renderer.render(scene, camera); place()
  }
  if (import.meta.env.DEV || location.hash === '#debug') window.__film = { camera, flight, valley, renderer }
  return { flight, start() { camera.position.set(-52, 22, 1); flight.begin(-1.9, -.04); last = performance.now(); requestAnimationFrame(loop) } }
}

let ready, back = 0
const land = f => { f.flight.state.on = false; f.flight.stop(); root.classList.remove('flying'); $('cockpit').hidden = $('film').hidden = true; scrollTo({ top: back, behavior: 'instant' }); $('fly').focus({ preventScroll: true }) }
$('fly').onclick = async () => {
  const words = $('fly').textContent; $('fly').disabled = true; $('fly').textContent = 'Loading the valley…'
  try {
    ready ||= film().then(f => { $('land').onclick = () => land(f); addEventListener('keydown', e => { if (e.key === 'Escape' && f.flight.state.on) land(f) }); return f })
    const f = await ready
    back = scrollY; $('film').hidden = $('cockpit').hidden = false; root.classList.add('flying'); f.start(); $('land').focus({ preventScroll: true }); $('fly').textContent = words
  } catch (e) { console.warn(e); $('fly').textContent = 'The flyover can’t run in this browser' ; return }
  $('fly').disabled = false
}

page().catch(console.error)
