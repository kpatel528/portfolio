import * as THREE from 'three'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const FLOOR = 16, CRUISE = 62

// Free flight that always moves forward, plus a smooth autopilot.
export function makeFlight(camera, canvas, ground, boostButton) {
  const s = { on: false, yaw: 0, pitch: 0, roll: 0, speed: CRUISE, auto: null }
  const pos = camera.position, keys = new Set(), stick = { x: 0, y: 0 }
  let held = null, fast = false
  const steer = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'fast', ShiftRight: 'fast' }

  addEventListener('keydown', e => {
    if (!s.on || !steer[e.code] || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.target.closest?.('#panel')) return
    keys.add(steer[e.code]); if (e.code.startsWith('Arrow')) e.preventDefault()
    if (steer[e.code] !== 'fast') s.auto = null
  })
  addEventListener('keyup', e => keys.delete(steer[e.code]))
  const drop = () => { held = null; stick.x = stick.y = 0; fast = false; canvas.classList.remove('held') }
  addEventListener('blur', () => { keys.clear(); drop() })
  canvas.addEventListener('pointerdown', e => {
    if (!s.on || held) return
    held = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held')
  })
  canvas.addEventListener('pointermove', e => {
    if (held?.id !== e.pointerId) return
    stick.x = clamp((e.clientX - held.x) / 130, -1, 1); stick.y = clamp((e.clientY - held.y) / 130, -1, 1)
    if (Math.hypot(stick.x, stick.y) > .08) s.auto = null
  })
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (held?.id === e.pointerId) drop() })
  boostButton.addEventListener('pointerdown', e => { fast = true; boostButton.setPointerCapture(e.pointerId) })
  for (const n of ['pointerup', 'pointercancel']) boostButton.addEventListener(n, () => { fast = false })

  const face = () => camera.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ')
  const anglesTo = (from, to) => {
    const d = to.clone().sub(from).normalize()
    return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(d.y) }
  }
  const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

  function flyTo(from, look, instant, done) {
    const end = anglesTo(from, look)
    keys.clear(); drop()
    if (instant) { pos.copy(from); s.yaw = end.yaw; s.pitch = end.pitch; s.roll = 0; s.auto = null; face(); done?.(); return }
    const dist = pos.distanceTo(from)
    s.auto = { t: 0, time: clamp(dist / 420, 2.5, 8), a: pos.clone(), b: from.clone(), lift: clamp(dist * .09, 0, 170), yaw: s.yaw, pitch: s.pitch, end, done }
  }

  function step(dt) {
    if (s.auto) {
      const a = s.auto; a.t = Math.min(1, a.t + dt / a.time)
      const k = a.t ** 3 * (a.t * (a.t * 6 - 15) + 10)
      pos.lerpVectors(a.a, a.b, k); pos.y += Math.sin(k * Math.PI) * a.lift
      pos.y = Math.max(pos.y, ground.height(pos.x, pos.z) + FLOOR)
      // look along the route in the middle, at the landmark at the end
      const way = a.b.clone().sub(a.a), along = way.length() > 300 ? Math.atan2(-way.x, -way.z) : a.end.yaw
      const early = clamp(a.t / .3, 0, 1), late = clamp((a.t - .65) / .35, 0, 1), sm = v => v * v * (3 - 2 * v)
      s.yaw = turn(turn(a.yaw, along, sm(early)), a.end.yaw, sm(late))
      s.pitch = a.pitch + (a.end.pitch - a.pitch) * k; s.roll *= .92; face()
      if (a.t === 1) { s.auto = null; a.done?.() }
      return
    }
    if (!s.on) return
    const tx = clamp((keys.has('right') - keys.has('left')) + stick.x, -1, 1)
    const ty = clamp((keys.has('up') - keys.has('down')) - stick.y, -1, 1)
    s.yaw -= tx * .95 * dt
    s.pitch = clamp(s.pitch + ty * .75 * dt, -.6, .5)
    if (!ty) s.pitch *= Math.exp(-dt * .5)
    s.roll += (-tx * .32 - s.roll) * (1 - Math.exp(-dt * 4))
    s.speed += ((fast || keys.has('fast') ? CRUISE * 3.4 : CRUISE) - s.speed) * (1 - Math.exp(-dt * 2.5))
    const c = Math.cos(s.pitch)
    pos.x -= Math.sin(s.yaw) * c * s.speed * dt; pos.y += Math.sin(s.pitch) * s.speed * dt; pos.z -= Math.cos(s.yaw) * c * s.speed * dt
    // turn gently back at the edges
    const W = ground.width / 2 + 60
    pos.x = clamp(pos.x, -W, W); pos.z = clamp(pos.z, -ground.length - 260, 260)
    if ((pos.z <= -ground.length - 259 && Math.cos(s.yaw) > 0) || (pos.z >= 259 && Math.cos(s.yaw) < 0)) s.speed *= Math.exp(-dt * 6)
    const low = ground.height(pos.x, pos.z) + FLOOR
    if (pos.y < low) { pos.y += (low - pos.y) * (1 - Math.exp(-dt * 9)); pos.y = Math.max(pos.y, low - FLOOR + 5); if (s.pitch < 0) s.pitch *= Math.exp(-dt * 4) }
    pos.y = Math.min(pos.y, 420)
    face()
  }
  return { state: s, step, flyTo, stop() { keys.clear(); drop() } }
}
