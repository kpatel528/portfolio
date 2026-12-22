import * as THREE from 'three'

// Mount Aspiring / Tititea, New Zealand. One unit is 100 metres: x runs east from the summit, z runs south, y is height above sea level.
const NEAR = 60, KM = 10, TILES = 12, CELLS = 128, FAR = 240
const air = `
  const vec3 SUN=vec3(.2418,.7071,-.6645);
  vec3 skyColor(vec3 d){
    float h=max(d.y,0.), s=max(dot(d,SUN),0.);
    vec3 c=mix(vec3(.70,.79,.87),vec3(.36,.56,.80),smoothstep(0.,.20,h));
    c=mix(c,vec3(.13,.29,.56),smoothstep(.10,.75,h));
    return c+vec3(1.,.93,.8)*(pow(s,8.)*.10+pow(s,90.)*.22+pow(s,3000.)*2.);
  }
  // thin mountain air: a little blue with distance, a little more in the valley floors
  float hazeTo(vec3 a,vec3 b){
    vec3 v=b-a; float d=length(v), k=.07, y=v.y, f=abs(y)<.01?1.:(1.-exp(-k*y))/(k*y);
    return 1.-exp(-(d*.0052*exp(-k*(a.y-8.))*f+d*.0016));
  }
  vec3 film(vec3 c){ c=mix(c,.8+.2*(1.-exp(-(c-.8)*5.)),step(.8,c)); return mix(c,c*c*(3.-2.*c),.42); }`

const heightsFrom = async (url, n) => {
  const r = await fetch(url); if (!r.ok) throw new Error(url)
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const cv = document.createElement('canvas'); cv.width = cv.height = n
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0)
  const px = g.getImageData(0, 0, n, n).data, h = new Float32Array(n * n)
  for (let i = 0; i < h.length; i++) h[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 1000
  return h
}
const picture = async (url, size) => {
  const r = await fetch(url); if (!r.ok) throw new Error(url)
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : {}) })
}

export async function loadValley(base, small, onProgress) {
  const at = base + 'aspiring/', n = TILES * CELLS + 1, m = 1201
  let done = 0; const step = p => p.then(v => { onProgress?.(++done / 4); return v })
  const [places, near, far, nearPhoto, farPhoto] = await Promise.all([fetch(at + 'places.json').then(r => r.json()), step(heightsFrom(at + 'near.png', n)), step(heightsFrom(at + 'far.png', m)), step(picture(at + 'near.webp', small && 1536)), step(picture(at + 'far.webp', small && 2048))])
  const height = (x, z) => {
    const c = Math.min(n - 1.001, Math.max(0, (x + NEAR) / KM * CELLS)), r = Math.min(n - 1.001, Math.max(0, (z + NEAR) / KM * CELLS)), a = c | 0, b = r | 0, u = c - a, v = r - b, i = b * n + a
    return (near[i] * (1 - u) + near[i + 1] * u) * (1 - v) + (near[i + n] * (1 - u) + near[i + n + 1] * u) * v
  }
  return { at, places, n, m, near, far, nearPhoto, farPhoto, height, x0: -NEAR, x1: NEAR, z0: -NEAR, z1: NEAR }
}

function grid(cells, vertex, skirt, keep) {
  const N = cells + 1, rim = skirt ? N * 4 : 0, pos = new Float32Array((N * N + rim) * 3), idx = []
  for (let r = 0, i = 0; r < N; r++) for (let c = 0; c < N; c++, i += 3) { const p = vertex(c, r); pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2] }
  const y = i => pos[i * 3 + 1]
  for (let r = 0; r < cells; r++) for (let c = 0; c < cells; c++) {
    if (keep && !keep(c, r)) continue
    const a = r * N + c, b = a + N
    // split each square along its flatter diagonal, so ridges stay sharp
    if (Math.abs(y(a) - y(b + 1)) < Math.abs(y(a + 1) - y(b))) idx.push(a, b, b + 1, a, b + 1, a + 1); else idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  if (skirt) { // a short curtain round the edge hides hairline gaps between neighbours
    let k = N * N
    const side = (f, flip) => { for (let i = 0; i < N; i++, k++) { const s = f(i); pos[k * 3] = pos[s * 3]; pos[k * 3 + 1] = pos[s * 3 + 1] - skirt; pos[k * 3 + 2] = pos[s * 3 + 2]; if (i) { const p = f(i - 1); flip ? idx.push(p, s, k - 1, s, k, k - 1) : idx.push(p, k - 1, s, s, k - 1, k) } } }
    side(i => i); side(i => (N - 1) * N + i, true); side(i => i * N, true); side(i => i * N + N - 1)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.computeBoundingSphere(); return g
}

export function makeScene(valley, small, anisotropy) {
  const scene = new THREE.Scene(), { near, far, n, m } = valley
  const texture = bmp => { const t = new THREE.Texture(bmp); t.flipY = false; t.anisotropy = anisotropy; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t }
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true
  const material = (map, span) => new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: map }, span: { value: span }, fine: { value: blank }, corner: { value: new THREE.Vector2() }, mixIn: { value: 0 } },
    vertexShader: 'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D map,fine;uniform float span,mixIn;uniform vec2 corner;varying vec3 w;${air}
      float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 c=texture2D(map,w.xz/(2.*span)+.5).rgb; float d=length(w-cameraPosition);
        if(mixIn>0.) c=mix(c,texture2D(fine,(w.xz-corner)/${KM}.).rgb,mixIn);
        // below the photo's own one-metre detail, a little grain so close ground is not smeared
        float g=n2(w.xz*170.+w.y*90.)*.6+n2(w.xz*390.)*.4-.5;
        c*=1.+g*.30*exp(-d*.16);
        vec3 v=(w-cameraPosition)/d;
        c=mix(c,skyColor(normalize(vec3(v.x,max(v.y,.01),v.z))),hazeTo(cameraPosition,w));
        gl_FragColor=vec4(film(c),1.);
      }`
  })
  const mNear = texture(valley.nearPhoto), mFar = texture(valley.farPhoto)
  // everything beyond the middle 12 km, with a hole where the detailed tiles go
  const kf = small ? 4 : 2, C = (m - 1) / kf, lo = 450 / kf, hi = 750 / kf
  const rest = new THREE.Mesh(grid(C, (c, r) => [c * kf * .4 - FAR, far[r * kf * m + c * kf], r * kf * .4 - FAR], 0, (c, r) => !(c >= lo && c < hi && r >= lo && r < hi)), material(mFar, FAR))
  rest.frustumCulled = false; scene.add(rest)

  const tiles = []
  for (let r = 0; r < TILES; r++) for (let c = 0; c < TILES; c++) {
    const mat = material(mNear, NEAR); mat.uniforms.corner.value.set(c * KM - NEAR, r * KM - NEAR)
    const mesh = new THREE.Mesh(undefined, mat); mesh.matrixAutoUpdate = false; scene.add(mesh)
    tiles.push({ r, c, x: (c + .5) * KM - NEAR, z: (r + .5) * KM - NEAR, mesh, mat, shapes: {}, state: 'far' })
  }
  const shape = (t, k) => t.shapes[k] ||= grid(CELLS / k, (c, r) => { const i = t.c * CELLS + c * k, j = t.r * CELLS + r * k; return [i / CELLS * KM - NEAR, near[j * n + i], j / CELLS * KM - NEAR] }, .5 * k)

  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
    fragmentShader: `varying vec3 d;${air}void main(){gl_FragColor=vec4(film(skyColor(normalize(d))),1.);}`
  }))
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky)

  const reach = small ? 20 : 32, bias = small ? 2 : 1
  let busy = 0
  function update(p, dt = 0) {
    for (const t of tiles) {
      t.d = Math.hypot(Math.max(0, Math.abs(p.x - t.x) - KM / 2), Math.max(0, Math.abs(p.z - t.z) - KM / 2))
      const g = shape(t, bias * (t.d < 14 ? 1 : t.d < 34 ? 2 : 4)); if (t.mesh.geometry !== g) t.mesh.geometry = g
      const u = t.mat.uniforms
      if (t.state === 'ready') u.mixIn.value = Math.min(1, u.mixIn.value + dt * 2.5)
      if (t.d > reach * 1.4 && t.state === 'ready') { u.mixIn.value = 0; u.fine.value.image.close?.(); u.fine.value.dispose(); u.fine.value = blank; t.state = 'far' }
    }
    // fetch the nearest missing photographs first
    while (busy < 5) {
      const t = tiles.filter(t => t.state === 'far' && t.d < reach).sort((a, b) => a.d - b.d)[0]; if (!t) break
      t.state = 'loading'; busy++
      picture(`${valley.at}t${t.r}_${t.c}.webp`, small && 768).then(b => { const x = texture(b); x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; t.mat.uniforms.fine.value = x; t.state = 'ready' }, () => { t.state = 'failed' }).finally(() => { busy-- })
    }
    return busy
  }
  return { scene, update }
}
