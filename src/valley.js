import * as THREE from 'three'

// One unit is 100 metres. x runs east from the town of Banff, z runs south, y is height above sea level.
const air = `
  const vec3 SUN=vec3(0.9174,0.0819,0.3894);
  vec3 skyColor(vec3 d){
    float h=max(d.y,0.), s=max(dot(d,SUN),0.);
    vec3 c=mix(vec3(.56,.60,.66),vec3(.29,.41,.57),smoothstep(0.,.22,h));
    c=mix(c,vec3(.075,.15,.30),smoothstep(.12,.85,h));
    float low=exp(-h*6.5);
    c+=vec3(.62,.29,.10)*pow(s,5.)*low*.75+vec3(.95,.58,.30)*pow(s,30.)*.22+vec3(1.,.74,.46)*pow(s,220.)*.28+vec3(1.,.9,.7)*pow(s,9000.)*1.4;
    return c;
  }
  // haze that is thick on the valley floor and thin at the peaks
  float hazeTo(vec3 a,vec3 b){
    vec3 v=b-a; float d=length(v), k=.115, y=v.y;
    float f=abs(y)<.01?1.:(1.-exp(-k*y))/(k*y);
    return 1.-exp(-(d*.0095*exp(-k*(a.y-13.))*f*2.3+d*.0019));
  }
  vec3 film(vec3 c){ c*=.94; c=mix(c,.75+.25*(1.-exp(-(c-.75)*4.)),step(.75,c)); c=mix(c,c*c*(3.-2.*c),.6); return mix(vec3(dot(c,vec3(.3,.59,.11))),c,.94)*vec3(1.012,1.,.985)+vec3(.006,.008,.013); }`

export async function loadValley(base, small, onProgress) {
  const meta = await (await fetch(base + 'banff/valley.json')).json()
  const get = async (name, share) => {
    const r = await fetch(base + 'banff/' + name); if (!r.ok) throw new Error(name)
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    onProgress?.(share); return bmp
  }
  const [hb, photo] = await Promise.all([get('height.png', .3), get(small ? 'valley-small.webp' : 'valley.webp', .7)])
  const cv = document.createElement('canvas'); cv.width = hb.width; cv.height = hb.height
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(hb, 0, 0)
  const px = g.getImageData(0, 0, cv.width, cv.height).data, { cols, rows, step, x0, z0 } = meta
  const heights = new Float32Array(cols * rows)
  for (let i = 0; i < heights.length; i++) heights[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 1000
  const height = (x, z) => {
    const c = Math.min(cols - 1.001, Math.max(0, (x - x0) / step)), r = Math.min(rows - 1.001, Math.max(0, (z - z0) / step))
    const a = c | 0, b = r | 0, u = c - a, v = r - b, i = b * cols + a
    return (heights[i] * (1 - u) + heights[i + 1] * u) * (1 - v) + (heights[i + cols] * (1 - u) + heights[i + cols + 1] * u) * v
  }
  return { ...meta, photo, heights, height, x1: x0 + (cols - 1) * step, z1: z0 + (rows - 1) * step }
}

export function makeScene(valley, small, anisotropy) {
  const scene = new THREE.Scene(), k = small ? 2 : 1
  const C = Math.floor((valley.cols - 1) / k) + 1, R = Math.floor((valley.rows - 1) / k) + 1
  const pos = new Float32Array(C * R * 3), uv = new Float32Array(C * R * 2)
  for (let r = 0, i = 0; r < R; r++) for (let c = 0; c < C; c++, i++) {
    pos[i * 3] = valley.x0 + c * k * valley.step; pos[i * 3 + 1] = valley.heights[r * k * valley.cols + c * k]; pos[i * 3 + 2] = valley.z0 + r * k * valley.step
    uv[i * 2] = (c * k + .5) / valley.cols; uv[i * 2 + 1] = (r * k + .5) / valley.rows
  }
  const idx = new Uint32Array((C - 1) * (R - 1) * 6)
  for (let r = 0, n = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
    const a = r * C + c, b = a + C
    // split each square along its flatter diagonal, so ridges stay sharp
    if (Math.abs(pos[a * 3 + 1] - pos[(b + 1) * 3 + 1]) < Math.abs(pos[(a + 1) * 3 + 1] - pos[b * 3 + 1])) { idx[n++] = a; idx[n++] = b; idx[n++] = b + 1; idx[n++] = a; idx[n++] = b + 1; idx[n++] = a + 1 }
    else { idx[n++] = a; idx[n++] = b; idx[n++] = a + 1; idx[n++] = a + 1; idx[n++] = b; idx[n++] = b + 1 }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1))
  const map = new THREE.Texture(valley.photo)
  map.flipY = false; map.anisotropy = anisotropy; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true
  const land = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { map: { value: map } },
    vertexShader: 'varying vec3 w;varying vec2 t;void main(){w=position;t=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D map;varying vec3 w;varying vec2 t;${air}
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 c=texture2D(map,t).rgb; float d=length(w-cameraPosition);
        // the photo is 10 m a pixel; near the camera, break it up at the scale of trees and scree
        float near=exp(-d*.045);
        float g=n2(w.xz*22.)*.5+n2(w.xz*47.+w.y*20.)*.5-.5;
        c*=1.+g*near*.75;
        vec3 v=(w-cameraPosition)/d;
        c=mix(c,skyColor(normalize(vec3(v.x,max(v.y,.015),v.z)))*vec3(.93,.96,1.),hazeTo(cameraPosition,w));
        gl_FragColor=vec4(film(c),1.);
      }`
  }))
  land.frustumCulled = false; scene.add(land)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
    fragmentShader: `varying vec3 d;${air}void main(){gl_FragColor=vec4(film(skyColor(normalize(d))),1.);}`
  }))
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky)
  return scene
}
