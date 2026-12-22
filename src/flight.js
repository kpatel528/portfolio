const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const FLOOR = 1.6, CRUISE = 3.4 // hundreds of metres, and hundreds of metres a second

// Free flight over the valley: always moving forward, never into the ground.
export function makeFlight(camera, surface, valley, boost) {
  const s = { on: false, yaw: 0, pitch: 0, roll: 0, speed: CRUISE }, keys = new Set(), stick = { x: 0, y: 0 }, pos = camera.position
  let held = null, fast = false
  const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'fast', ShiftRight: 'fast' }
  addEventListener('keydown', e => { if (!s.on || !map[e.code] || e.ctrlKey || e.metaKey || e.altKey) return; keys.add(map[e.code]); if (e.code.startsWith('Arrow')) e.preventDefault() })
  addEventListener('keyup', e => keys.delete(map[e.code]))
  const drop = () => { held = null; stick.x = stick.y = 0; surface.classList.remove('held') }
  const stop = () => { keys.clear(); fast = false; drop() }
  addEventListener('blur', stop)
  surface.addEventListener('pointerdown', e => { if (!s.on || held) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY }; surface.setPointerCapture(e.pointerId); surface.classList.add('held') })
  surface.addEventListener('pointermove', e => { if (held?.id !== e.pointerId) return; stick.x = clamp((e.clientX - held.x) / 150, -1, 1); stick.y = clamp((e.clientY - held.y) / 150, -1, 1) })
  for (const n of ['pointerup', 'pointercancel']) { surface.addEventListener(n, e => { if (held?.id === e.pointerId) drop() }); boost.addEventListener(n, () => { fast = false }) }
  boost.addEventListener('pointerdown', e => { fast = true; boost.setPointerCapture(e.pointerId) })

  return {
    state: s, stop,
    begin(yaw, pitch) { Object.assign(s, { on: true, yaw, pitch, roll: 0, speed: CRUISE }) },
    step(dt) {
      let tx = clamp((keys.has('right') - keys.has('left')) + stick.x, -1, 1)
      const ty = clamp((keys.has('up') - keys.has('down')) - stick.y, -1, 1)
      // near the edge of the photographs, lean back towards the middle
      const mx = (valley.x0 + valley.x1) / 2, mz = (valley.z0 + valley.z1) / 2
      const out = Math.max(Math.abs(pos.x - mx) / ((valley.x1 - valley.x0) / 2), Math.abs(pos.z - mz) / ((valley.z1 - valley.z0) / 2))
      if (out > .72) { const home = Math.atan2(-(mx - pos.x), -(mz - pos.z)), d = Math.atan2(Math.sin(home - s.yaw), Math.cos(home - s.yaw)), k = clamp((out - .72) / .13, 0, 1); tx = tx * (1 - k) - clamp(d, -1, 1) * k }
      s.yaw -= tx * .55 * dt; s.pitch = clamp(s.pitch + ty * .5 * dt, -.55, .45)
      if (!ty) s.pitch *= Math.exp(-dt * .35)
      s.roll += (-tx * .3 - s.roll) * (1 - Math.exp(-dt * 2.2))
      s.speed += ((fast || keys.has('fast') ? CRUISE * 3.5 : CRUISE) - s.speed) * (1 - Math.exp(-dt * 1.6))
      const c = Math.cos(s.pitch) * s.speed * dt
      pos.x = clamp(pos.x - Math.sin(s.yaw) * c, valley.x0 + 12, valley.x1 - 12); pos.z = clamp(pos.z - Math.cos(s.yaw) * c, valley.z0 + 12, valley.z1 - 12); pos.y += Math.sin(s.pitch) * s.speed * dt
      const ahead = valley.height(pos.x - Math.sin(s.yaw) * 5, pos.z - Math.cos(s.yaw) * 5), low = Math.max(valley.height(pos.x, pos.z), ahead) + FLOOR
      if (pos.y < low) { pos.y += (low - pos.y) * (1 - Math.exp(-dt * 2.6)); if (s.pitch < 0) s.pitch *= Math.exp(-dt * 3) }
      pos.y = clamp(pos.y, valley.height(pos.x, pos.z) + .5, 55)
      camera.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ')
    }
  }
}
