// The market chart, drawn like the outline of a mountain range.
const NS = 'http://www.w3.org/2000/svg'
const add = (p, tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; p.append(e); return e }

export function drawProfile(box, market) {
  const day = d => Date.parse(d + 'T00:00Z'), t0 = day(market.dates[0]), t1 = day(market.dates.at(-1)), top = Math.max(...market.swing)
  function draw() {
    const W = box.clientWidth; if (!W) return
    const small = W < 640, H = small ? 300 : Math.min(460, W * .4), base = H - 30, head = small ? 40 : 62
    const X = t => (t - t0) / (t1 - t0) * W, Y = v => base - v / top * (base - head)
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.setAttribute('aria-hidden', 'true')
    const pts = market.dates.map((d, i) => `${X(day(d)).toFixed(1)},${Y(market.swing[i]).toFixed(1)}`)
    add(svg, 'path', { d: `M0,${base}L${pts.join('L')}L${W},${base}Z`, fill: '#274039' })
    for (let y = 1990; y <= 2025; y += small ? 10 : 5) add(svg, 'text', { x: X(Date.UTC(y, 0)), y: H - 6, 'text-anchor': 'middle' }, y)
    const show = small ? ['1987', '2008', '2020'] : ['1987', '2001', '2008', '2020', '2025']
    for (const c of market.crashes) {
      if (!show.includes(c.date.slice(0, 4))) continue
      const x = X(day(c.date)), near = market.swing.filter((_, i) => Math.abs(X(day(market.dates[i])) - x) < (small ? 24 : 58)), y = Y(Math.max(...near)) - 14
      const last = x > W - 60, first = x < 50, a = last ? 'end' : first ? 'start' : 'middle', px = last ? W : first ? 0 : x
      const when = new Date(c.date + 'T00:00Z').toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      add(svg, 'text', { x: px, y: y - 18, 'text-anchor': a }, small ? c.date.slice(0, 4) : when)
      add(svg, 'text', { x: px, y, 'text-anchor': a, style: 'font-weight:600' }, small ? `−${Math.abs(c.drop)}%` : `−${Math.abs(c.drop)}% in a day`)
    }
    box.replaceChildren(svg)
  }
  const ro = new ResizeObserver(draw); ro.observe(box)
}
