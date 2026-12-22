import { mountGame } from './games.js'
import { drawProfile } from './profile.js'

const $ = id => document.getElementById(id), root = document.documentElement, base = import.meta.env.BASE_URL
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

// a little film grain, so gradients look like a photograph
{
  const c = document.createElement('canvas'); c.width = c.height = 192
  const g = c.getContext('2d'), d = g.createImageData(192, 192)
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 110; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 }
  g.putImageData(d, 0, 0); root.style.setProperty('--grain', `url(${c.toDataURL()})`)
}

async function page() {
  const market = await fetch(base + 'data/market.json').then(r => r.ok ? r.json() : null).catch(() => null)
  document.querySelectorAll('[data-game]').forEach(n => mountGame(n, market))
  if (market) drawProfile($('profile'), market); else document.querySelector('.wide').hidden = true
  const photos = await fetch(base + 'photos/photos.json').then(r => r.ok ? r.json() : []).catch(() => [])
  if (!photos.length) return
  for (const p of photos) {
    const f = document.createElement('figure'), i = new Image(), c = document.createElement('figcaption')
    i.src = base + 'photos/' + p.file; i.alt = p.alt || p.caption || ''; i.loading = 'lazy'; c.textContent = p.caption || ''; f.append(i); if (p.caption) f.append(c)
    document.querySelector('.photos').append(f)
  }
  $('photos').hidden = false
}

// Each gap in the page is one slow camera move: from, to, looking at, lens.
const SHOTS = [
  { a: [-52, 20.5, 1], b: [-38, 18.6, 2], look: [60, 21, 40], look2: [60, 20, 40], lens: 40 },
  { a: [-26, 29, -27], b: [-14, 26, -20], look: [58, 21, 48], look2: [58, 20, 48], lens: 36 },
  { a: [52, 23, -4], b: [41, 26, -13], look: [6, 23, -58], look2: [4, 24, -58], lens: 36 },
  { a: [118, 30, 12], b: [106, 34, 26], look: [48, 19, 34], look2: [42, 19, 36], lens: 36 },
  { a: [-96, 38, 34], b: [-82, 31, 25], look: [20, 17, -2], look2: [22, 17, -2], lens: 40 }
]

async function film() {
  const small = matchMedia('(pointer: coarse)').matches
  const THREE = await import('three')
  const { loadValley, makeScene } = await import('./valley.js')
  const { makeFlight } = await import('./flight.js')
  const holder = $('film'), canvas = holder.querySelector('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace // the photograph is already developed
  const valley = await loadValley(base, small || renderer.capabilities.maxTextureSize < 4096)
  const scene = makeScene(valley, small, Math.min(8, renderer.capabilities.getMaxAnisotropy()))
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 2000), eye = new THREE.Vector3(), aim = new THREE.Vector3(), target = new THREE.Vector3(), to = new THREE.Vector3()
  const flight = makeFlight(camera, holder, valley, $('boost'))
  const views = [...document.querySelectorAll('[data-view]')]
  let ratio = Math.min(devicePixelRatio, small ? 1.5 : 2), slow = 0, shot = -1, dirty = true

  const lens = f => { camera.fov = innerWidth < innerHeight ? f * 1.45 : f; camera.updateProjectionMatrix() }
  const size = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; lens(flight.state.on ? 48 : SHOTS[Math.max(0, shot)].lens); dirty = true }
  size(); addEventListener('resize', size)

  const names = valley.places.map(p => { const n = document.createElement('span'); n.textContent = p.name; $('labels').append(n); return { n, at: new THREE.Vector3(p.x, valley.height(p.x, p.z) + .3, p.z) } })
  const v = new THREE.Vector3()
  // a name is hidden when a mountain stands in front of it
  const blocked = at => { for (let i = 1; i < 28; i++) { const k = i / 28, x = camera.position.x + (at.x - camera.position.x) * k, z = camera.position.z + (at.z - camera.position.z) * k; if (valley.height(x, z) > camera.position.y + (at.y - camera.position.y) * k + .25) return true } return false }
  const place = () => names.forEach(({ n, at }) => {
    v.copy(at).project(camera); const seen = v.z < 1 && Math.abs(v.x) < 1 && v.y < .9 && v.y > -.68 && camera.position.distanceTo(at) < 170 && !blocked(at)
    n.hidden = !seen; if (seen) n.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(-50%,-100%)`
  })

  // which gap is on screen, and how far through it we are
  function follow(now, dt) {
    let best = -1, t = 0
    views.forEach((n, i) => { const r = n.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && best < 0) { best = i; t = i ? (innerHeight - r.top) / (innerHeight + r.height) : -r.top / r.height } })
    if (best < 0) return false
    const s = SHOTS[best], cut = best !== shot
    if (still) t = .5
    eye.fromArray(s.a).lerp(to.fromArray(s.b), t); target.fromArray(s.look).lerp(to.fromArray(s.look2), t)
    if (!still) { eye.x += Math.sin(now * .05) * .9; eye.y += Math.sin(now * .037) * .3 }
    if (cut) { shot = best; camera.position.copy(eye); aim.copy(target); lens(s.lens); dirty = true }
    else { const k = 1 - Math.exp(-dt * 3.5); camera.position.lerp(eye, k); aim.lerp(target, k) }
    camera.up.set(0, 1, 0); camera.lookAt(aim)
    return !still || dirty
  }

  let last = performance.now()
  const loop = now => {
    requestAnimationFrame(loop)
    const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now
    let drawn
    if (flight.state.on) { flight.step(dt); drawn = true } else drawn = follow(now / 1000, dt)
    if (!drawn) { slow = 0; return }
    if (raw < .5) { slow = raw > .03 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && ratio > .75) { ratio = Math.max(.75, ratio * .75); slow = 0; size() } }
    renderer.render(scene, camera); dirty = false
    if (flight.state.on) place()
  }
  follow(0, 0); renderer.render(scene, camera); holder.classList.add('ready'); requestAnimationFrame(loop)

  let back = 0
  const land = () => { flight.state.on = false; flight.stop(); shot = -1; root.classList.remove('flying'); $('cockpit').hidden = true; scrollTo({ top: back, behavior: 'instant' }); $('fly').focus({ preventScroll: true }) }
  $('fly').hidden = false
  $('fly').onclick = () => {
    back = scrollY; root.classList.add('flying'); $('cockpit').hidden = false
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); flight.begin(e.y, e.x); lens(48); $('land').focus({ preventScroll: true })
  }
  $('land').onclick = land
  addEventListener('keydown', e => { if (e.key === 'Escape' && flight.state.on) land() })
  canvas.addEventListener('webglcontextlost', () => { if (flight.state.on) land(); holder.classList.remove('ready'); $('fly').hidden = true })
  if (import.meta.env.DEV || location.hash === '#debug') window.__film = { camera, flight, valley, renderer }
}

page().catch(console.error)
film().catch(e => console.warn('Showing the still photograph instead:', e))
