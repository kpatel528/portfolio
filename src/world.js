import * as THREE from 'three'
import { ROW, rowForDate } from './rules.js'

const SKY = { low: '#f0714a', high: '#7c1c26', haze: '#d9573a' }

const skyGLSL = `
  vec3 skyColor(vec3 d){
    vec3 low=vec3(.87,.17,.07), high=vec3(.13,.012,.024), haze=vec3(.68,.1,.045);
    float h=clamp(d.y,0.,1.);
    vec3 c=mix(haze,high,pow(h,.55));
    float s=max(dot(d,normalize(vec3(0.,.07,-1.))),0.);
    c+=low*pow(s,9.)*.75+vec3(1.,.5,.2)*pow(s,60.)*.45;
    return c;
  }`

export function makeWorld(ground, market, small) {
  const scene = new THREE.Scene()
  const live = []
  const L = ground.length

  // sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${skyGLSL}void main(){gl_FragColor=vec4(skyColor(normalize(d)),1.);#include <colorspace_fragment>\n}`.replace('#include', '\n#include')
  }))
  sky.renderOrder = -2
  scene.add(sky)

  // sun
  const sunAt = new THREE.Vector3(0, 330, -L - 1500)
  const sun = new THREE.Mesh(new THREE.SphereGeometry(760, 64, 48), new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec3 p,n,v;void main(){p=normalize(position);vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: `varying vec3 p,n,v;uniform float t;
      float h(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5453);}
      float no(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){
        float mu=max(dot(n,v),0.);
        float g=no(p*70.+t*.05)*.5+no(p*150.-t*.04)*.35+no(p*28.)*.35;
        vec3 q=p*3.2+vec3(no(p*7.),no(p*7.+9.),0.)*.55;
        float band=abs(no(q+4.)-.5), gate=smoothstep(.56,.72,no(p*4.+20.));
        float fil=(1.-smoothstep(.004,.022,band))*gate;
        float plage=smoothstep(.6,1.,no(p*5.+40.)*.6+no(p*13.)*.3+no(p*31.)*.25)*g;
        vec3 c=mix(vec3(.95,.2,.05),vec3(1.,.72,.42),pow(mu,.55));
        c*=.78+.34*g; c=mix(c,vec3(.36,.04,.02),fil*.8); c+=plage*.3;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  sun.position.copy(sunAt)
  scene.add(sun)
  live.push(t => { sun.material.uniforms.t.value = t })

  // hills
  const per = small ? 2 : 3, skip = small ? 2 : 1
  const cols = ground.lanes * per + 1, rows = Math.floor((ground.rows - 1) / skip) + 1
  const pos = new Float32Array(cols * rows * 3), year = new Float32Array(cols * rows)
  const yearOf = market.dates.map(d => { const t = new Date(d + 'T00:00Z'), y = t.getUTCFullYear(); return y - 1985 + (t - Date.UTC(y, 0)) / 31557600000 })
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const x = (c / (cols - 1) - .5) * (ground.lanes + 1) * 11, z = -r * skip * ROW
    pos[i * 3] = x; pos[i * 3 + 1] = ground.height(x, z); pos[i * 3 + 2] = z
    year[i] = yearOf[r * skip]
  }
  const idx = new Uint32Array((cols - 1) * (rows - 1) * 6)
  for (let r = 0, k = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const a = r * cols + c, b = a + cols
    idx.set([a, a + 1, b, a + 1, b + 1, b], k); k += 6
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('year', new THREE.BufferAttribute(year, 1))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.computeVertexNormals()
  const hills = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'attribute float year;varying vec3 w,n;varying float y;void main(){w=position;n=normal;y=year;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 w,n;varying float y;${skyGLSL}
      void main(){
        vec3 N=normalize(n);if(N.y<0.)N=-N;
        vec3 view=normalize(w-cameraPosition);float dist=length(w-cameraPosition);
        float land=smoothstep(.4,3.,w.y);
        float sunward=max(dot(N,normalize(vec3(.35,.34,-.87))),0.);
        float up=clamp(w.y/95.,0.,1.);
        vec3 shade=mix(vec3(.005,.034,.05),vec3(.018,.055,.075),N.y);
        vec3 lit=mix(vec3(.42,.055,.03),vec3(1.,.38,.16),up);
        vec3 c=shade+lit*pow(sunward,1.35)*1.05;
        float e=fract(y+.5)-.5, wy=fwidth(y);
        c=mix(c,vec3(1.,.62,.4),(1.-smoothstep(wy*.6,wy*1.7,abs(e)))*.55*exp(-dist*.0016));
        float hl=w.y/12.; float wh=fwidth(hl);
        c*=1.-.32*(1.-smoothstep(wh*.5,wh*1.4,abs(fract(hl+.5)-.5)))*exp(-dist*.004);
        vec3 r=reflect(view,vec3(0.,1.,0.));
        vec3 sea=mix(vec3(.006,.03,.042),skyColor(r)*.55,pow(1.-max(r.y,0.),5.));
        c=mix(sea,c,land);
        float f=1.-exp(-pow(dist*.00062,1.6));
        gl_FragColor=vec4(mix(c,skyColor(normalize(vec3(view.x,max(view.y,.0),view.z)))*.92,f),1.);
        #include <colorspace_fragment>
      }`
  }))
  scene.add(hills)

  // open sea around the data
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 w;void main(){vec4 m=modelMatrix*vec4(position,1.);w=m.xyz;gl_Position=projectionMatrix*viewMatrix*m;}',
    fragmentShader: `varying vec3 w;${skyGLSL}void main(){
      vec3 v=normalize(w-cameraPosition);float d=length(w-cameraPosition);vec3 r=reflect(v,vec3(0.,1.,0.));
      vec3 c=mix(vec3(.006,.03,.042),skyColor(r)*.55,pow(1.-max(r.y,0.),5.));
      float f=1.-exp(-pow(d*.00062,1.6));
      gl_FragColor=vec4(mix(c,skyColor(normalize(vec3(v.x,0.,v.z)))*.92,f),1.);
      #include <colorspace_fragment>
      }`
  }))
  sea.position.set(0, -1.5, -L / 2)
  scene.add(sea)

  scene.fog = new THREE.FogExp2(SKY.haze, .00055)
  scene.add(new THREE.HemisphereLight('#ff9a70', '#0f2a33', 1.6))
  const key = new THREE.DirectionalLight('#ffd0a0', 3)
  key.position.set(.35, .4, -.87)
  scene.add(key)

  const zOf = day => -rowForDate(market.dates, day) * ROW
  const places = {}

  // rehab: a metronome with the board's lamp
  {
    const g = new THREE.Group(), x = 70, z = zOf('1995-06-01')
    const body = new THREE.Mesh(new THREE.CylinderGeometry(13, 34, 120, 4, 1).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: '#fff1df', roughness: .7, flatShading: true, emissive: '#c9a88c', emissiveIntensity: .5 }))
    body.position.y = 60
    const slot = new THREE.Mesh(new THREE.BoxGeometry(9, 84, 1), new THREE.MeshStandardMaterial({ color: '#0f2a33' }))
    slot.position.set(0, 66, 16.6); slot.rotation.x = -.124
    const arm = new THREE.Group(); arm.position.set(0, 22, 27)
    const rod = new THREE.Mesh(new THREE.BoxGeometry(1.8, 120, 1.8), new THREE.MeshStandardMaterial({ color: '#e5482b' })); rod.position.y = 60
    const lampMat = new THREE.MeshBasicMaterial({ color: '#2f7de0' })
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 16), lampMat); lamp.position.y = 98
    arm.add(rod, lamp); g.add(body, slot, arm)
    const y = Math.max(...[-30, 0, 30].flatMap(a => [-30, 0, 30].map(b => ground.height(x + a, z + b)))) - 8
    g.position.set(x, y, z); scene.add(g)
    const on = new THREE.Color('#7fb8ff'), off = new THREE.Color('#15406f')
    live.push((t, still) => { // 60 beats a minute, the firmware's default
      arm.rotation.z = still ? .2 : Math.sin(t * Math.PI) * .42
      lampMat.color.copy(!still && (t + .5) % 1 < .12 ? on : off)
    })
    places.rehab = { name: 'the rehab trainer', at: new THREE.Vector3(x, y + 70, z), from: new THREE.Vector3(x + 55, y + 88, z + 215), sign: 'Rehab trainer', label: new THREE.Vector3(x, y + 155, z) }
  }

  // market: yearly loop totals as rings to fly through
  {
    const mat = new THREE.MeshStandardMaterial({ color: '#fff0dc', roughness: .35, metalness: .1, emissive: '#ffd9b0', emissiveIntensity: .62 })
    const pts = []
    for (let y = 2004; y <= 2013; y++) {
      const r = 46 * market.rings[y], z = zOf(`${y}-07-01`)
      let h = 0
      for (let a = -r; a <= r; a += 8) h = Math.max(h, ground.height(a, z))
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 1.7, 12, 72), mat)
      m.position.set(0, h + r + 6, z); scene.add(m); pts.push(m.position)
    }
    const p = pts[0]
    places.market = { name: 'the market rings', at: pts[3].clone(), from: new THREE.Vector3(-150, p.y + 48, p.z + 150), sign: 'Market shape', label: new THREE.Vector3(0, p.y + 72, p.z) }
  }
  places.solar = { name: 'the Sun', at: sunAt.clone(), from: new THREE.Vector3(0, 150, -L - 60), label: null }

  const crashes = market.crashes.map(c => {
    const z = zOf(c.date)
    let x = 0, top = 0
    for (let a = -160; a <= 160; a += 11) { const h = ground.height(a, z); if (h > top) { top = h; x = a } }
    const when = new Date(c.date + 'T00:00Z').toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    return { at: new THREE.Vector3(x, top + 14, z), text: `${when}\naverage stock ${String(c.drop).replace('-', '−')}% in a day` }
  })
  return { scene, places, crashes, tick: (t, still) => live.forEach(f => f(t, still)) }
}
