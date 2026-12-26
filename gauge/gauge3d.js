// The whole gauge as real 3D geometry: a test pass.
//
// Everything is modelled in the coordinates of the picture (x right, y down, 1254 wide), so
// each part can take its colour from the spot where it was painted. `at()` turns that into
// 3D units: 100 picture pixels each, y up, z towards you.

import * as THREE from 'three'
import { buildSkull, studio } from './skull3d.js'
import { drawDigits } from './digits.js'

const { PI, min, max, sin, cos, hypot, sqrt } = Math
const at = (x, y, z = 0) => new THREE.Vector3((x - 622) / 100, (627 - y) / 100, z / 100)

// Three ways to share the space. `glass` stretches the tubes, `skull` and `cap` are sizes.
export const LAYOUTS = {
  B: { skull: 1.4, top: 80, cap: 1.3, gap: 266, y: 440, glass: 4.6, mask: [235, 470] },
  C: { skull: 1.72, top: 78, cap: 1.3, gap: 266, y: 556, glass: 3.0, mask: [262, 520] },
  D: { skull: 1.3, top: 78, cap: 1.58, gap: 318, y: 404, glass: 2.75, mask: [240, 446] }
}
// Glowing green while cool, yellow when warm, red when hot. The second pair of numbers: getting warm, too hot.
const RANGE = { liquid: [15, 65, 40, 56], gpu: [20, 95, 62, 86], cpu: [20, 100, 65, 92] }
function heatColor (name, t) {
  const [, , warm, hot] = RANGE[name]
  const h = (t - warm) / (hot - warm)
  const step = (a, b) => { const x = min(1, max(0, (h - a) / (b - a))); return x * x * (3 - 2 * x) }
  return new THREE.Color(0.02, 1, 0.012).lerp(new THREE.Color(1, 0.62, 0.005), step(0, 0.36)).lerp(new THREE.Color(1, 0.018, 0.004), step(0.5, 0.9))
}
const TUBES = [['liquid', 368], ['gpu', 628], ['cpu', 888]]      // where the picture has them

const NOISE = `
  float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }`

export async function buildGauge (renderer, { layout = 'C', art = new URL('art/', import.meta.url).href } = {}) {
  const L = LAYOUTS[layout]
  const picture = await new THREE.TextureLoader().loadAsync(art + 'machine.webp')
  picture.colorSpace = THREE.SRGBColorSpace
  picture.anisotropy = 8
  const shade = { value: null }                                  // how open each spot is, measured below
  const group = new THREE.Group()

  // Worn metal. Front faces take the painted colour, everything else a speckled metal of the same kind.
  function metal ({ color, paint = 1, bright = 1, ribs = 0, ...rest }) {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.55, envMapIntensity: 1.6, ...rest })
    const own = { picture: { value: picture }, base: { value: new THREE.Color(color) }, paint: { value: paint }, bright: { value: bright }, ribs: { value: ribs }, shade }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, own)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 spot; varying vec2 vSpot; varying vec3 vSpace, vOut; varying vec2 vRun;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot; vSpace = (modelMatrix * vec4(position, 1.)).xyz; vOut = normal; vRun = uv;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vSpot, vRun; varying vec3 vSpace, vOut; uniform sampler2D picture, shade; uniform vec3 base; uniform float paint, bright, ribs; ${NOISE}
          float open;`)
        .replace('#include <map_fragment>', `
          float wear = noise(vSpace * 14.) * .55 + noise(vSpace * 37.) * .45;
          vec3 plain = base * mix(.55, 1.2, smoothstep(.2, .6, wear));
          vec3 seen = texture2D(picture, vec2(vSpot.x, 1. - vSpot.y)).rgb;
          float use = vSpot.x < 0. ? 0. : paint * smoothstep(.12, .5, normalize(vOut).z);
          diffuseColor.rgb = mix(plain, seen, use) * bright;
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .78);
          open = texture2D(shade, vSpace.xy / 14. + .5).r;
          if (ribs > 0.) diffuseColor.rgb *= mix(.35, 1.15, smoothstep(-.7, .5, sin(vRun.x * ribs)));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + (.5 - wear) * .5, .12, 1.);')
        .replace('#include <normal_fragment_maps>', `float h = use > .5 ? dot(seen, vec3(.33)) : wear * .25;
          normal = normalize(normal - vec3(dFdx(h), dFdy(h), 0.) * 1.1);`)
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= open * open; reflectedLight.indirectSpecular *= open * open;
          reflectedLight.directDiffuse *= mix(.12, 1., open); reflectedLight.directSpecular *= open * open;`)
    }
    return m
  }
  const brass = metal({ color: 0xb07c36, bright: 1.55, metalness: 0.4, envMapIntensity: 2 })
  const plainBrass = metal({ color: 0xb98540, paint: 0, envMapIntensity: 2 })
  const steel = metal({ color: 0x77736e, bright: 2.1, metalness: 0.4, envMapIntensity: 2.2 })
  const copper = metal({ color: 0x9c4a2a, paint: 0, roughness: 0.32 })
  const rubber = metal({ color: 0x2a2928, paint: 0, metalness: 0.15, roughness: 0.55, ribs: 1 })
  const shield = metal({ color: 0x8a5f26, bright: 0.8 })
  const back = metal({ color: 0x1a1918, bright: 0.32, metalness: 0.2, roughness: 0.7 })
  const darkSteel = metal({ color: 0x24211e, paint: 0, metalness: 0.4, roughness: 0.6 })
  const black = new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.5 })

  const add = (g, m, parent = group) => {
    const p = g.attributes.position
    if (!g.attributes.spot) g.setAttribute('spot', new THREE.BufferAttribute(new Float32Array(p.count * 2).fill(-1), 2))
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2))
    const mesh = new THREE.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  // Geometry arrives in picture pixels (y down). `move` says where it goes, `from` where its paint is.
  function put (g, m, move = (x, y) => [x, y], from = (x, y) => [x, y], size = 1) {
    const p = g.attributes.position
    const spot = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i); const y = p.getY(i)
      const [a, b] = from(x, y); const [c, d] = move(x, y)
      spot[i * 2] = a / 1254; spot[i * 2 + 1] = b / 1254
      const v = at(c, d, p.getZ(i) * size)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.setAttribute('spot', new THREE.BufferAttribute(spot, 2))
    if (g.index) for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i); g.index.setX(i, g.index.getX(i + 1)); g.index.setX(i + 1, a) }  // y was flipped
    else for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) { const o = i * a.itemSize + k; const t = a.array[o]; a.array[o] = a.array[o + a.itemSize]; a.array[o + a.itemSize] = t }
    g.computeVertexNormals()
    return add(g, m)
  }
  const turned = (profile, deep = 0.62, sides = 72) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides).scale(1, 1, deep)
  const box = (x, y, w, h, r) => { const s = new THREE.Shape(); s.moveTo(x - w + r, y - h); s.lineTo(x + w - r, y - h); s.quadraticCurveTo(x + w, y - h, x + w, y - h + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x - w + r, y + h); s.quadraticCurveTo(x - w, y + h, x - w, y + h - r); s.lineTo(x - w, y - h + r); s.quadraticCurveTo(x - w, y - h, x - w + r, y - h); return s }
  const slab = (shape, depth, bevel, z) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, z)
  // A picture frame: a profile (0 = outer edge, 1 = inner edge, and height) swept around two rounded boxes.
  function framed (outer, inner, profile) {
    const loop = ([x, y, w, h, r]) => {
      const out = []
      for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 10; i++) { const t = (a + i / 10) * PI / 2; out.push([x + sx * (w - r) + r * cos(t), y + sy * (h - r) + r * sin(t)]) }
      return out
    }
    const a = loop(outer); const b = loop(inner); const n = a.length; const p = []; const index = []
    profile.forEach(([f, z], j) => { for (let i = 0; i < n; i++) p.push(a[i][0] + (b[i][0] - a[i][0]) * f, a[i][1] + (b[i][1] - a[i][1]) * f, z); if (j) for (let i = 0; i < n; i++) { const u = (j - 1) * n + i; const v = (j - 1) * n + (i + 1) % n; index.push(u, v, v + n, u, v + n, u + n) } })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index)
    return g
  }
  const ball = (x, y, z, r, flat = 0.6) => new THREE.SphereGeometry(r, 20, 14).scale(1, 1, flat).translate(x, y, z)
  const hose = (points, r, m, mirror) => {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y, z = -70]) => at(mirror ? 1256 - x : x, y, z)))
    const g = new THREE.TubeGeometry(path, 160, r / 100, 14)
    if (m === rubber) { const long = path.getLength() * 100 / (r * 0.8) * PI; const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * long) }
    return add(g, m)
  }

  // --- the three tubes
  const row = y => y < 928 ? min(y, 566) - 424 : y < 950 ? y - 786 : y < 1012 ? 164 + (y - 950) * L.glass : 164 + 62 * L.glass + y - 1012
  const tubes = {}
  TUBES.forEach(([name, cx], i) => {
    const nx = 628 + (i - 1) * L.gap
    const move = (x, y) => [nx + x * L.cap, L.y + row(y) * L.cap]
    const from = (x, y) => [cx + x, y]
    const part = (g, m) => put(g, m, move, from, L.cap)
    const whole = (g, m, cy) => put(g, m, (x, y) => [nx + x * L.cap, L.y + (row(cy) + y - cy) * L.cap], from, L.cap)   // moved, but not stretched
    part(turned([[0, 425], [21, 425], [22, 456], [28, 460], [66, 466], [70, 480], [86, 484], [91, 488], [91, 503]]), brass)
    part(turned([[91, 502], [100, 504], [103, 508], [103, 555], [100, 560], [86, 562], [86, 566]]), brass)
    for (const x of [-78, 78]) part(ball(x, 533, 40, 12), brass)
    for (const x of [-62, -40, 40, 62]) part(new THREE.CylinderGeometry(8, 8, 16, 8).translate(x, 478, 42 - Math.abs(x) * 0.25), brass)
    part(framed([0, 982, 108, 54, 11], [0, 981, 77, 38, 9], [[0, 10], [0, 48], [0.06, 54], [0.16, 57], [0.62, 57], [0.72, 53], [0.84, 47], [0.94, 45], [1, 40], [1, 4]]), brass)
    for (const x of [-92, 92]) for (const y of [943, 1021]) whole(ball(x, y, 56, 9, 0.7), brass, y)
    part(turned([[88, 1034], [86, 1040], [84, 1054], [60, 1058], [58, 1064], [58, 1084], [40, 1088]]), brass)
    part(new THREE.PlaneGeometry(170, 92).translate(0, 981, 6), black)

    const [x0, y0] = move(-78, 942); const [x1, y1] = move(78, 1020)
    // the glass on top, a dark display with the number below, a brass bar between them
    const split = y1 - min((x1 - x0) * 0.84, (y1 - y0) * 0.62)
    const w = (x1 - x0) / 100; const h = (split - y0) / 100
    const middle = at((x0 + x1) / 2, (y0 + split) / 2)
    const plain = [(x, y) => [nx + x * L.cap, split + y * L.cap], (x, y) => [cx + x, 926 + y]]
    put(slab(box(0, 0, 84, 7, 3), 30, 5, 14), brass, ...plain, L.cap)
    for (const x of [-68, 0, 68]) put(ball(x, 0, 48, 6, 0.8), brass, ...plain, L.cap)
    const fluid = new THREE.ShaderMaterial({
      uniforms: { level: { value: 0.4 }, color: { value: new THREE.Color(0x22ff1a) }, time: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform float level, time; uniform vec3 color; ${NOISE}
        void main(){ float x = v.x * 2. - 1.; float top = level + .008 * sin(x * 5. + time * 2.) + .02 * x * x;
          float d = top - v.y; if (d < 0.) discard;
          float round_ = sqrt(max(0., 1. - x * x)); float cloud = noise(vec3(v * vec2(4., 7.) + vec2(0., -time * .15), time * .1));
          float vein = 1. - abs(2. * noise(vec3(v * vec2(3., 3.) + cloud * 1.2 + vec2(0., -time * .3), 7. + time * .15)) - 1.);   // energy moving through it
          vec3 c = color * (.2 + .6 * round_) * (.55 + .6 * cloud) + (color + .06) * (pow(vein, 8.) * .8 + .1) * (.9 + .1 * sin(time * 2.1)) + (color * .7 + .12) * exp(-d * 55.);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`
    })
    const liquid = add(new THREE.CylinderGeometry(w / 2, w / 2, h, 40, 1, true, -PI / 2, PI).scale(1, 1, 0.3), fluid); liquid.position.copy(middle).setZ(0.08 * L.cap); liquid.castShadow = false
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = Math.round(512 * (y1 - split) / (x1 - x0))
    const face = new THREE.CanvasTexture(canvas); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8
    const digits = add(new THREE.PlaneGeometry(w, (y1 - split) / 100), new THREE.MeshBasicMaterial({ map: face, toneMapped: false })); digits.position.copy(at((x0 + x1) / 2, (split + y1) / 2)).setZ(0.2 * L.cap); digits.castShadow = false
    const pane = add(new THREE.CylinderGeometry(w / 2, w / 2, h, 40, 1, true, -PI / 2, PI).scale(1, 1, 0.34), new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.08, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.55 }))
    pane.position.copy(middle).setZ(0.12 * L.cap); pane.castShadow = false
    const glow = new THREE.PointLight(0x22ff1a, 1.5, 5, 2); glow.position.copy(middle).add(new THREE.Vector3(0, -h * 0.3, 1.1)); group.add(glow)
    tubes[name] = {
      set (temp) {
        const [low, high] = RANGE[name]; const color = heatColor(name, temp); const value = Math.round(temp)
        fluid.uniforms.level.value = min(0.96, max(0.05, (temp - low) / (high - low))); fluid.uniforms.color.value.copy(color); glow.color.copy(color)
        const c = canvas.getContext('2d')
        const paint = white => `#${color.clone().lerp(new THREE.Color(1, 1, 1), white).getHexString()}`
        c.fillStyle = '#020402'; c.fillRect(0, 0, 512, canvas.height)
        drawDigits(c, String(value), 256, canvas.height * 0.52, 440, canvas.height * 0.84, { lit: paint(0.02), core: paint(0.3), off: paint(0) + '1c', glow: 30 })
        face.needsUpdate = true
      },
      fluid
    }
  })

  // --- breathing canisters
  for (const side of [-1, 1]) {
    const cx = side < 0 ? 468 : 781
    const k = 1.2
    const tilt = new THREE.Euler(0.15, side * 0.55, 0)
    const move = (x, y) => [628 + side * L.mask[0] + x * k, L.mask[1] + y * k]
    const from = (x, y) => [cx + x, 373 + y]
    const drum = turned([[54, -40], [54, 4], [51, 8], [51, 26], [54, 30], [53, 44], [50, 48], [42, 46], [41, 30], [0, 30]], 1, 56).rotateX(PI / 2)
    put(drum.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tilt)), steel, move, from, k)
    for (let i = -3; i <= 3; i++) put(new THREE.BoxGeometry(5, 2 * sqrt(40 * 40 - (i * 11) ** 2), 12).translate(i * 11, 0, 38).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tilt)), steel, move, from, k)
    const nut = 628 + side * L.gap
    hose([[nut, L.y + 14, 0], [nut, L.y - 8, 0], [nut * 0.6 + (628 + side * L.mask[0]) * 0.4, min(L.y - 22, L.mask[1] + 40), -4], [628 + side * L.mask[0], L.mask[1] + 20, -10]], 15, copper)
  }

  // --- the machine behind: plate, rays, shields, hoses, pipes
  put(new THREE.CircleGeometry(640, 96).translate(622, 627, -130), back)
  put(slab(box(628, 760, 440, 390, 30), 20, 8, -125), darkSteel)
  for (const y of [560, 760, 960]) for (const x of [240, 1016]) put(ball(x, y, -96, 10), steel)
  const rays = [[555, 28, 572, 95], [510, 36, 540, 110], [462, 50, 510, 135], [420, 76, 490, 155], [375, 102, 470, 176], [352, 148, 460, 196]]
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 8).translate(...at(628, 60, -60).toArray()), plainBrass)
  for (const [x0, y0, x1, y1] of rays) for (const m of [false, true]) hose([[x0, y0, -60], [(x0 + x1) / 2, (y0 + y1) / 2, -60], [x1, y1, -60]], 9, plainBrass, m)
  const edge = [[343, 127], [352, 180], [370, 222], [390, 228], [390, 250], [354, 274], [345, 350], [328, 352], [262, 385], [197, 350], [200, 318], [255, 200], [262, 172], [300, 152]]
  const lamps = new THREE.MeshBasicMaterial({ color: 0x35c8ff })
  for (const m of [false, true]) {
    const x = v => m ? 1256 - v : v
    const s = new THREE.Shape(); edge.forEach(([a, b], i) => i ? s.lineTo(x(a), b) : s.moveTo(x(a), b))
    const face = slab(s, 16, 9, -45)
    put(face, shield, (a, b) => [a, b], (a, b) => [a, b])
    for (const a of [262, 288, 314]) { const g = new THREE.CapsuleGeometry(5.5, 58, 6, 12).rotateZ(m ? 0.24 : -0.24).scale(1, -1, 0.5).translate(x(a), 284, -18); put(g, lamps).castShadow = false }
    for (const [a, b, r] of [[280, 188, 13], [355, 239, 11], [212, 326, 11], [233, 355, 16]]) put(ball(x(a), b, -14, r), brass)
    hose([[250, 205], [150, 310], [92, 440], [60, 570], [52, 700], [75, 820], [110, 920]], 19, rubber, m)
    for (const o of [-29, -10, 10, 29]) hose([[300, 392 + o * 0.4, -80], [215 + o * 0.8, 415 + o * 0.6, -70], [184 + o, 500, -62], [180 + o, 580, -58], [142 + o, 710, -55], [165 + o, 800, -58], [182 + o, 884, -60], [215 + o, 1010, -75]], 10.5, rubber, m)
    hose([[232, 356, -50], [150, 420, -50], [96, 520, -50], [72, 640, -50], [80, 745, -50], [104, 830, -50], [150, 930, -50], [240, 1030, -60]], 9, plainBrass, m)
    for (const [a, b, w, h] of [[183, 572, 38, 16], [142, 716, 42, 18], [178, 884, 34, 17]]) put(slab(box(x(a), b, w, h, 5), 16, 5, -52), brass)
    put(turned([[26, -10], [24, 8], [16, 14], [0, 14]], 1, 40).rotateX(PI / 2).translate(x(97), 782, -36), brass)
    hose([[395, 300, -70], [380, 350, -50], [340, 400, -50], [345, 470, -60]], 14, rubber, m)
  }

  // --- the servitor
  const skull = await buildSkull({ art })
  skull.group.scale.setScalar(L.skull)
  skull.group.position.copy(at(628, L.top + (250 - 72) * L.skull, 85 * L.cap - 160 * L.skull))   // teeth just in front of the middle tube
  group.add(skull.group)

  // --- how open is each spot? Look at the depth from the front and compare every point with its surroundings.
  {
    const N = 512
    const eye = new THREE.OrthographicCamera(-7, 7, 7, -7, 0, 20); eye.position.z = 10
    const target = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType })
    const scene = new THREE.Scene(); scene.add(group)
    scene.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main(){ vec4 p = modelMatrix * vec4(position, 1.); z = p.z; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying float z; void main(){ gl_FragColor = vec4(z + 4., 0., 0., 1.); }' })
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye)
    const raw = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(target, 0, 0, N, N, raw); renderer.setRenderTarget(null)
    const z = new Float32Array(N * N); for (let i = 0; i < z.length; i++) z[i] = raw[i * 4]
    const soft = (a, r) => {                                     // three box blurs are as good as a gaussian
      for (let pass = 0; pass < 3; pass++) for (const [s, t] of [[1, N], [N, 1]]) {
        const b = new Float32Array(a.length)
        for (let j = 0; j < N; j++) { let sum = 0; for (let k = -r; k <= r; k++) sum += a[j * t + min(N - 1, max(0, k)) * s]; for (let i = 0; i < N; i++) { b[j * t + i * s] = sum / (2 * r + 1); sum += a[j * t + min(N - 1, i + r + 1) * s] - a[j * t + max(0, i - r) * s] } }
        a = b
      }
      return a
    }
    const levels = [[2, 1.5], [5, 0.9], [12, 0.45]].map(([r, w]) => [soft(z, r), w])
    const out = new Uint8Array(N * N * 4)
    for (let i = 0; i < z.length; i++) { let shut = 0; for (const [b, w] of levels) shut += max(0, b[i] - z[i]) * w; out[i * 4] = 255 / (1 + shut * 1.6); out[i * 4 + 3] = 255 }
    shade.value = new THREE.DataTexture(out, N, N); shade.value.magFilter = shade.value.minFilter = THREE.LinearFilter; shade.value.needsUpdate = true
    target.dispose(); scene.remove(group)
  }
  return { group, skull, tubes, layout: L }
}

export { studio }
