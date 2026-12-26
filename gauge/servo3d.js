// A personal servo skull: it hovers in front of a rusted steel wall and projects the PC's
// temperatures as a hologram.
//
// It has no cursor to play with, so it reacts to the PC: it idles, blinks, focuses and nods
// off while things are calm, jumps when the load spikes, and panics when something overheats.
//
// 3D units, the round screen is about 5.5 in radius, y up, z towards you.

import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildSkull, studio } from './skull3d.js'
import { workshop, NOISE, RANGE, heatColor } from './parts3d.js'
import { drawDigits } from './digits.js'

const { PI, min, max, sin, cos, tan, sqrt, abs, exp, random, round } = Math
const RAD = PI / 180
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const rnd = (a, b) => a + random() * (b - a)
const pick = list => list[random() * list.length | 0]
const S = (x = 0) => ({ x, v: 0 })
const spring = (s, to, k, c, dt) => { s.v += ((to - s.x) * k - s.v * c) * dt; s.x += s.v * dt }
const polar = (r, a) => [r * cos(a * RAD), r * sin(a * RAD)]

// The numbers hang in a curve along the bottom of the screen: x, y, lean in degrees.
const PLACES = { liquid: [-2.5, -2.42, -13], gpu: [0, -3.06, 0], cpu: [2.5, -2.42, 13] }
const NAMES = Object.keys(PLACES)
const HOME = 1.5                                                  // how high the skull hovers
const SIZE = 1.42
const TEETH = 18
const POOL = 260

// --- the wall: riveted plates, a pointed arch, pipes, all of it rusted
function buildWall (metal) {
  const group = new THREE.Group()
  const steel = metal({ color: 0x59636c, paint: 0, metalness: 0.62, roughness: 0.44, envMapIntensity: 1.7, rust: 1 })
  const arch = metal({ color: 0x6b7178, paint: 0, metalness: 0.62, roughness: 0.42, envMapIntensity: 1.7, rust: 0.85 })
  const pipe = metal({ color: 0x54361f, paint: 0, metalness: 0.7, roughness: 0.42, envMapIntensity: 1.6, rust: 0.7 })
  const parts = new Map([[steel, []], [arch, []], [pipe, []]])
  const add = (g, m) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); parts.get(m).push(g) }
  const slab = (points, depth, bevel, z) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p => new THREE.Vector2(...p))), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 }).translate(0, 0, z)
  const rivet = (x, y, z, r, m = steel) => add(new THREE.SphereGeometry(r, 14, 10).scale(1, 1, 0.65).translate(x, y, z), m)
  const plate = (x0, y0, x1, y1, z, every = 0.72) => {
    const g = 0.035; const c = 0.16; x0 += g; y0 += g; x1 -= g; y1 -= g
    add(slab([[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]], 0.2, 0.06, z), steel)
    const nx = max(1, round((x1 - x0 - 0.5) / every)); const ny = max(1, round((y1 - y0 - 0.5) / every))
    for (let i = 0; i <= nx; i++) for (const y of [y0 + 0.25, y1 - 0.25]) rivet(mix(x0 + 0.25, x1 - 0.25, i / nx), y, z + 0.27, 0.075)
    for (let i = 1; i < ny; i++) for (const x of [x0 + 0.25, x1 - 0.25]) rivet(x, mix(y0 + 0.25, y1 - 0.25, i / ny), z + 0.27, 0.075)
  }
  add(new THREE.PlaneGeometry(16, 16).translate(0, 0, -4), steel)
  const column = (x0, x1, z, ...ys) => ys.slice(1).forEach((y, i) => plate(x0, ys[i], x1, y, z + (i * 7 % 3) * 0.05))
  column(-6.8, -3.5, -3.5, -6.5, -2.9, 0.7, 3.3, 6.8); column(3.5, 6.8, -3.5, -6.5, -3.6, -0.5, 2.3, 6.8)          // outside the arch
  column(-3.5, -1.2, -3.95, -6.5, -3, 0.2, 3, 6.8); column(-1.2, 1.2, -3.88, -6.5, -4, -1, 2.2, 6.8); column(1.2, 3.5, -3.95, -6.5, -2.2, 1.1, 6.8)
  const lancet = (w, shift = 0.95) => {                            // one side goes up, both meet in a point
    const R = w + shift; const top = Math.acos(shift / R); const side = Array.from({ length: 21 }, (_, i) => { const t = top * i / 20; return [R * cos(t) - shift, 0.4 + R * sin(t)] })
    return [[w, -6.5], ...side, ...side.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [-w, -6.5]]
  }
  const rib = (w0, w1, depth, z) => add(slab([...lancet(w0), ...lancet(w1).reverse()], depth, 0.09, z), arch)
  rib(4.05, 3.35, 0.45, -3.6); rib(3.45, 3.2, 0.3, -3.75); rib(4.22, 3.95, 0.25, -3.6)
  { const line = lancet(3.7); for (let i = 1; i < line.length - 2; i++) { const [a, b] = [line[i], line[i + 1]]; if (i % 2) rivet((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -3.04, 0.11, arch) } for (let y = -5.6; y < 0.2; y += 0.8) for (const x of [-3.7, 3.7]) rivet(x, y, -3.04, 0.11, arch) }
  for (const [x, r] of [[-5, 0.24], [-4.5, 0.13], [4.95, 0.2], [5.4, 0.2]]) {
    add(new THREE.CylinderGeometry(r, r, 14, 24).translate(x, 0, -2.95), pipe)
    for (const y of [-3.4, 0.2, 2.9]) { add(new THREE.CylinderGeometry(r * 1.35, r * 1.35, 0.34, 24).translate(x, y + x * 0.1, -2.95), pipe); add(new THREE.BoxGeometry(r * 3.4, 0.2, 0.2).translate(x, y + x * 0.1, -3.1), pipe) }
  }
  for (const [m, list] of parts) {
    const g = mergeGeometries(list); g.setAttribute('spot', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2))
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh)
  }
  return group
}

// --- the hologram: three numbers made of light, each with a fainter copy behind it for depth
function buildHologram () {
  const group = new THREE.Group()
  const numbers = NAMES.map((name, i) => {
    const [x, y, lean] = PLACES[name]
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 480
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
    const own = { map: { value: map }, time: { value: 0 }, power: { value: 0 }, glitch: { value: 0 }, reveal: { value: 0 }, seed: { value: i * 3.7 } }
    const material = ghost => new THREE.ShaderMaterial({
      uniforms: own, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D map; uniform float time, power, glitch, reveal, seed; ${NOISE}
        void main(){
          float beat = floor(time * 18.); float row = floor(v.y * 26. + hash(vec3(beat, seed, 1.)) * 3.);
          float slip = step(1. - glitch * .6, hash(vec3(row, beat, seed))) * (hash(vec3(row, beat, seed + 7.)) - .5) * .34 * glitch;
          vec2 u = v + vec2(slip + .0025 * sin(v.y * 50. + time * 8.), 0.); float split = .004 + .03 * glitch * glitch;
          vec3 c = vec3(texture2D(map, u + vec2(split, 0.)).r, texture2D(map, u).g, texture2D(map, u - vec2(split, 0.)).b);
          c *= .84 + .16 * sin(v.y * 188. - time * 5.);                                           // lines
          c *= 1. + .5 * exp(-pow((fract(v.y * .5 - time * .16 + seed) - .5) * 9., 2.));          // a brighter band climbs through it
          float shown = smoothstep(reveal, reveal - .03, v.y); float edge = exp(-pow((v.y - reveal) * 34., 2.)) * step(.001, reveal) * step(reveal, 1.02);
          c = c * shown + c * edge * 3.;
          vec2 q = (v - vec2(.5, .56)) * vec2(2.05, 2.1); float shade = ${ghost ? '0.' : '.62'} * smoothstep(1.05, .35, length(q)) * shown;                  // darker behind the digits, so they read
          float flick = 1. - .5 * glitch * step(.72, hash(vec3(beat, seed, 5.)));
          gl_FragColor = vec4(c * power * flick * ${ghost ? '.2' : '1.25'}, shade * power);
        }`
    })
    const card = new THREE.Group(); card.position.set(x, y, -0.05 * x * x); card.rotation.set(-0.06, -0.07 * x, lean * RAD); group.add(card)
    const sheet = new THREE.PlaneGeometry(2.42, 2.42 * 480 / 512)
    const back = new THREE.Mesh(sheet, material(true)); back.position.set(0, 0.03, -0.5); back.renderOrder = 5
    const front = new THREE.Mesh(sheet, material(false)); front.renderOrder = 6; card.add(back, front)
    const lamp = new THREE.PointLight(0x22ff1a, 0, 7, 2); lamp.position.set(x * 0.9, y + 0.5, -0.9); group.add(lamp)
    const c = canvas.getContext('2d')
    const show = (text, color) => {
      const paint = white => `#${color.clone().lerp(new THREE.Color(1, 1, 1), white).getHexString()}`
      c.fillStyle = '#000'; c.fillRect(0, 0, 512, 480)
      drawDigits(c, text, 256, 188, 452, 330, { lit: paint(0.03), core: paint(0.32), off: paint(0) + '12', glow: 26 })
      c.font = '700 74px Saira, sans-serif'; c.fontStretch = 'expanded'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.letterSpacing = '6px'
      c.fillStyle = c.shadowColor = paint(0.3); c.shadowBlur = 14; c.fillText(name.toUpperCase(), 259, 438); c.shadowBlur = 0
      map.needsUpdate = true
    }
    return { name, own, card, lamp, show, side: [x * 0.28, 0.95], temp: null, was: null, shown: 0, load: 0, heat: 0, drawn: '' }
  })
  return { group, numbers }
}

async function buildHead (metal, art) {
  const skull = await buildSkull({ art })
  const head = new THREE.Group(); head.add(skull.group)
  skull.group.scale.setScalar(SIZE)
  const loose = o => metal({ paint: 0, still: false, ...o })
  const brass = loose({ color: 0x8f6630, metalness: 0.7, roughness: 0.36, envMapIntensity: 2.1 })
  const steel = loose({ color: 0x55504a, metalness: 0.7, roughness: 0.38, envMapIntensity: 2.2 })
  const rubber = loose({ color: 0x35322f, metalness: 0.15, roughness: 0.5, ribs: 1 })
  const copper = loose({ color: 0x9c4a2a, roughness: 0.32 })
  const add = (g, m, parent = skull.group) => {
    if (!g.attributes.spot) g.setAttribute('spot', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2))
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh
  }

  // --- breathing canisters, with a fire behind the grille that shows when it runs hot
  const furnace = new THREE.MeshBasicMaterial({ color: 0 })
  for (const side of [-1, 1]) {
    const drum = new THREE.LatheGeometry([[0, 0.3], [0.41, 0.3], [0.42, 0.46], [0.5, 0.48], [0.53, 0.44], [0.54, 0.3], [0.51, 0.26], [0.51, 0.08], [0.54, 0.04], [0.54, -0.4], [0.4, -0.5], [0, -0.52]].reverse().map(([r, z]) => new THREE.Vector2(r, z)), 56).rotateX(PI / 2)
    const seat = new THREE.Matrix4().compose(new THREE.Vector3(side * 1.5, -1.16, 0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, side * 0.62, 0)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.92))
    add(drum.applyMatrix4(seat), steel)
    add(new THREE.CircleGeometry(0.4, 40).translate(0, 0, 0.31).applyMatrix4(seat), furnace).castShadow = false
    for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(0.045, 2 * sqrt(0.16 - (i * 0.11) ** 2), 0.045).translate(i * 0.11, 0, 0.37).applyMatrix4(seat), steel)
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.5, -1.5, 0.3], [1.35, -1.85, 0.2], [0.9, -1.85, 0], [0.5, -1.45, -0.3]].map(([x, y, z]) => new THREE.Vector3(side * x, y, z))), 40, 0.11, 12), copper)
  }

  // --- the cog halo, which ticks like a clock
  const shape = new THREE.Shape()
  for (let i = 0; i < TEETH; i++) for (const [r, o] of [[1.98, 0], [1.98, 0.42], [2.24, 0.52], [2.24, 0.86]]) { const a = (i + o) / TEETH * 2 * PI; i + o ? shape.lineTo(r * cos(a), r * sin(a)) : shape.moveTo(r * cos(a), r * sin(a)) }
  shape.holes.push(new THREE.Path().absarc(0, 0, 1.72, 0, 2 * PI, true))
  const cog = new THREE.Group(); cog.position.set(0, 0.16, -1.15); skull.group.add(cog)
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelOffset: -0.05, bevelSegments: 3 }), brass, cog)
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.07, 14, 10).scale(1, 1, 0.6).translate(...polar(1.86, i * 60 + 10), 0.22), steel, cog)

  // --- antennas with a signal lamp
  const mast = new THREE.Group(); mast.position.set(-1.45, 0.5, -1); skull.group.add(mast)
  const signal = new THREE.MeshBasicMaterial({ color: 0 })
  for (const [x, z, h, lean] of [[0, -0.1, 1.5, 0.1], [-0.2, 0.1, 1.05, 0.16]]) {
    const at = (g, y) => g.translate(0, y, 0).rotateZ(lean).translate(x, 0, z)
    add(at(new THREE.CylinderGeometry(0.02, 0.045, h, 10), h / 2), steel, mast); add(at(new THREE.CylinderGeometry(0.09, 0.12, 0.28, 14), 0.05), brass, mast)
    add(at(new THREE.SphereGeometry(0.065, 14, 10), h), signal, mast).castShadow = false
  }
  add(new THREE.CylinderGeometry(0.62, 0.42, 0.36, 40).translate(0, -1.2, -0.55), steel)
  add(new THREE.CylinderGeometry(0.46, 0.34, 0.3, 40).translate(0, -1.48, -0.55), brass)

  // --- loose cables and a purity seal, which swing behind every movement
  const swinging = []
  const swing = (meshes, top, long, phase, soft) => swinging.push({ top, long, phase, soft, parts: meshes.map(m => ({ p: m.geometry.attributes.position, rest: m.geometry.attributes.position.array.slice() })) })
  const ends = []
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 2 * PI + 0.35; const long = [0.85, 0.65, 1.0, 0.75, 1.1, 0.7, 0.95, 0.8, 0.6][i]; const r = [0.075, 0.05, 0.065][i % 3]
    const path = t => new THREE.Vector3(cos(a) * (0.27 + 0.2 * t), -1.55 - long * t, -0.55 + sin(a) * (0.27 + 0.16 * t))
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(path)), 34, r, 10)
    const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, u.getX(k) * long * 60)
    swing([add(g, i % 3 === 1 ? copper : rubber), add(new THREE.CylinderGeometry(r * 1.5, r * 0.5, 0.2, 12).translate(...path(1.03).toArray()), brass)], -1.55, long, i * 1.7, 0.7)
    ends.push(path(1.1))
  }
  const paper = document.createElement('canvas'); paper.width = 96; paper.height = 320
  const c = paper.getContext('2d'); c.fillStyle = '#c9b184'; c.fillRect(0, 0, 96, 320); c.fillStyle = 'rgba(70,40,15,.25)'; c.fillRect(0, 0, 6, 320); c.fillRect(90, 0, 6, 320); c.fillStyle = '#33200f'
  for (let y = 70, i = 0; y < 300; y += 15, i++) for (let x = 14; x < 78;) { const w = 5 + (i * 7 + x * 3) % 12; c.fillRect(x, y, min(w, 82 - x), 4); x += w + 5 }
  const text = new THREE.CanvasTexture(paper); text.colorSpace = THREE.SRGBColorSpace
  for (const [x, tilt, long] of [[1.6, 0.1, 0.55], [1.76, -0.12, 0.42]]) swing([add(new THREE.PlaneGeometry(0.3, long, 1, 12).translate(0, -long / 2, 0).rotateZ(tilt).translate(x, -1.62, 0.62 - x * 0.1), new THREE.MeshStandardMaterial({ map: text, side: THREE.DoubleSide, roughness: 0.9 }))], -1.62, long, x * 9, 1.4)
  add(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 24).rotateX(PI / 2).translate(1.66, -1.6, 0.56), new THREE.MeshPhysicalMaterial({ color: 0x8e1410, roughness: 0.35, clearcoat: 0.5 }))
  // --- the projector under its jaw
  const lens = new THREE.MeshBasicMaterial({ color: 0 })
  const aim = new THREE.Matrix4().makeRotationX(0.75).setPosition(0, -1.66, 0.3)
  const ring = (r, d, z) => new THREE.CylinderGeometry(r, r, d, 32).rotateX(PI / 2).translate(0, 0, z).applyMatrix4(aim)
  add(ring(0.27, 0.5, 0), steel); add(ring(0.32, 0.1, 0.14), brass); add(ring(0.3, 0.09, 0.27), brass)
  add(new THREE.CircleGeometry(0.21, 32).translate(0, 0, 0.32).applyMatrix4(aim), lens).castShadow = false
  const source = new THREE.Vector3(0, 0, 0.34).applyMatrix4(aim)
  return { head, skull, cog, mast, signal, furnace, swinging, ends, lens, source }
}

export async function createServo (canvas, { art = new URL('art/', import.meta.url).href } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(1)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  const { metal, measure } = await workshop(renderer, art)
  const wall = buildWall(metal)
  measure(wall)
  await document.fonts.load('700 74px Saira').catch(() => {})
  const { group: hologram, numbers: gauges } = buildHologram()
  const body = await buildHead(metal, art)
  const { head, skull, cog } = body

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x000000)
  scene.environment = studio(renderer)
  scene.environmentIntensity = 0.42
  const key = new THREE.DirectionalLight(0xfff3e2, 3)
  key.position.set(-4, 8, 10)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 })
  Object.assign(key.shadow, { bias: -0.001, normalBias: 0.06, radius: 3 })
  const graze = new THREE.PointLight(0xdfe9f5, 17, 11, 2); graze.position.set(-4.4, 5.2, -1.3)    // skims over the wall, so rivets and plates stand out
  const graze2 = new THREE.PointLight(0xffc890, 9, 9, 2); graze2.position.set(5, 1.2, -1.7)
  const cold = new THREE.DirectionalLight(0x8fb4ff, 1.1); cold.position.set(8, 3, -2)
  const warm = new THREE.DirectionalLight(0xffb878, 0.8); warm.position.set(-8, -1, 1)
  const bowl = new THREE.PointLight(0x6fa0d8, 9, 9, 2)                                           // a little cold light on the wall, so that the head stands out
  const under = new THREE.PointLight(0xff5a1c, 0, 7, 2)                                           // the heat from below
  scene.add(wall, head, hologram, key, cold, warm, graze, graze2, bowl, under)
  const camera = new THREE.PerspectiveCamera(2 * Math.atan(5.56 / 20) * 180 / PI, 1, 8, 32)
  camera.position.z = 20

  // faint rays that leave the projector and fade before they reach the numbers
  const glow = { color: { value: new THREE.Color() }, power: { value: 0 }, time: { value: 0 } }
  const fan = new THREE.BufferGeometry(); const RAYS = 40
  fan.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 1) * 6), 3))
  fan.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: RAYS + 1 }, (_, i) => [i / RAYS, 0, i / RAYS, 1]).flat(), 2))
  fan.setIndex(Array.from({ length: RAYS }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat())
  const rays = new THREE.Mesh(fan, new THREE.ShaderMaterial({
    uniforms: glow, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float power, time; uniform vec3 color; ${NOISE}
      void main(){ float ray = noise(vec3(v.x * 26., time * .5, 1.)) * noise(vec3(v.x * 9., time * .3, 4.)) * 2.4; gl_FragColor = vec4(color * power * ray * pow(1. - v.y, 1.7) * .5 * smoothstep(0., .1, v.x) * smoothstep(1., .9, v.x), 1.); }`
  }))
  rays.frustumCulled = false; scene.add(rays)

  // --- steam and sparks
  const data = new Float32Array(POOL * 4); const spot = new Float32Array(POOL * 3)
  const cloud = new THREE.BufferGeometry()
  cloud.setAttribute('position', new THREE.BufferAttribute(spot, 3).setUsage(THREE.DynamicDrawUsage)); cloud.setAttribute('data', new THREE.BufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage))
  const dust = new THREE.Points(cloud, new THREE.ShaderMaterial({
    uniforms: { px: { value: 640 } }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 data; varying vec4 d; uniform float px; void main(){ d = data; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = data.x * px * projectionMatrix[1][1] / -p.z; }',
    fragmentShader: `varying vec4 d; ${NOISE}
      void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard;
        if (d.z < .5) { float n = noise(vec3(p * 1.8 + d.w * 20., d.w * 9. + r)) * .6 + noise(vec3(p * 4. + d.w * 50., d.w)) * .4; float a = d.y * smoothstep(1., .1, r) * smoothstep(.15, .8, n + .25);
          vec3 c = mix(vec3(.34, .37, .4), vec3(.75, .22, .09), fract(d.w) * step(1., d.w)); gl_FragColor = vec4(c * a, a); }
        else { float a = d.y * (exp(-r * r * 22.) * 3. + exp(-r * r * 5.) * .45); gl_FragColor = vec4(mix(vec3(1., .3, .05), vec3(1., .8, .45), exp(-r * r * 30.)) * a, 0.); } }`
  }))
  dust.frustumCulled = false; scene.add(dust)

  const film = new EffectComposer(renderer, new THREE.WebGLRenderTarget(640, 640, { type: THREE.HalfFloatType, samples: 4 }))
  film.addPass(new RenderPass(scene, camera))
  film.addPass(new UnrealBloomPass(new THREE.Vector2(640, 640), 0.2, 0.45, 0.7))
  film.addPass(new OutputPass())

  // ------------------------------------------------------------------ what it does

  const options = { fahrenheit: false }
  const pool = []; let later = []
  let time = 0; let size = 0
  const me = {
    x: S(), y: S(HOME - 1.5), z: S(), yaw: S(), pitch: S(0.5), roll: S(), gx: S(), gy: S(), wantX: 0, wantY: 0, turn: 0, nod: 0, lean: 0, lift: 0, near: 0,
    lid: S(1), lidWant: 0, blink: 0, wide: S(1), wideWant: 1, slide: S(), slideWant: 0, power: S(), powerWant: 1, small: 1,
    cog: S(), cogTo: 0, cogSpeed: 0, tick: 1, mast: S(), lagX: S(), lagZ: S(),
    holo: S(), holoWant: 0, glitch: 0, reveal: -1, hx: S(), hy: S(), hr: S(),
    heat: 0, load: 0, red: 0, angry: false, busy: 0, next: 2.5, nextBlink: 3, breath: 2, quiet: 0, startle: 0, mood: 'Waking up', known: false
  }
  const wait = (s, f) => later.push([time + s, f])
  const say = text => { me.mood = text }
  const look = (x, y, follow = 0.6) => { me.wantX = clamp(x, -1, 1); me.wantY = clamp(y, -1, 1); wait(0.14, () => { me.turn = me.wantX * 0.42 * follow; me.nod = me.wantY * 0.3 * follow }) }   // eyes first, then the head
  const blink = (long = 0.13) => { me.blink = long }
  const spawn = p => { if (pool.length < POOL) pool.push({ age: 0, seed: random(), vx: 0, vy: 0, vz: 0, ...p }) }
  const world = (x, y, z) => skull.group.localToWorld(new THREE.Vector3(x, y, z))

  function steam (side, power) {
    const n = 2 + round(power * 12)
    for (let i = 0; i < n; i++) {
      wait(i * 0.035, () => {
        const p = world(side * 1.72, -1.2, 0.95)
        spawn({ kind: 0, x: p.x + rnd(-0.12, 0.12), y: p.y + rnd(-0.12, 0.12), z: p.z, vx: side * rnd(0.5, 1.4) * (0.5 + power * 1.6), vy: rnd(-0.5, 0.3) * (0.5 + power), vz: rnd(0.3, 0.9) * (0.4 + power), size: rnd(0.35, 0.6), grow: rnd(0.8, 1.4) * (0.7 + power * 0.7), life: rnd(0.9, 1.7), a: 0.16 + 0.26 * power })
      })
    }
  }
  function sparks (p, n, power = 1) {
    for (let i = 0; i < n; i++) { const a = rnd(0, 2 * PI); const v = rnd(0.6, 4.2) * power; spawn({ kind: 1, x: p.x, y: p.y, z: p.z, vx: v * cos(a), vy: v * sin(a) + 1, vz: rnd(-0.4, 1.6), size: rnd(0.08, 0.17), life: rnd(0.25, 0.9), a: 1 }) }
  }
  const sparkCable = n => sparks(world(...pick(body.ends).toArray()), n, 0.7)
  const redraw = (delay = 0) => { me.reveal = -delay }              // the hologram builds up again from below
  const jolt = p => { me.glitch = max(me.glitch, 0.55 * p); me.y.v += 1.6 * p; me.pitch.v -= 1.8 * p; me.roll.v += pick([-1, 1]) * 0.9 * p; me.mast.v += 5 * p }

  // Small habits, one at a time
  const HABITS = [
    [3, () => { look(rnd(-0.12, 0.12), rnd(-0.1, 0.1)); say('Looking at you') }],
    [3, () => { const s = pick([-1, 1]); look(s * rnd(0.6, 1), rnd(-0.5, 0.4)); say('Glancing around'); if (random() < 0.5) wait(rnd(0.7, 1.2), () => look(-s * rnd(0.4, 0.9), rnd(-0.4, 0.3))) }],
    [3, () => {                                                    // the lens hunts for focus
      say('Focusing'); look(rnd(-0.3, 0.3), rnd(-0.2, 0.2), 0.3)
      ;[[0, 0.55, 1.2], [0.35, 0.25, 0.86], [0.6, 0.42, 1.08], [0.85, 0.34, 1], [1.8, 0, 1]].forEach(([t, lid, slide], i) => wait(t, () => { me.lidWant = lid; me.slideWant = i === 4 ? 0 : (slide - 1) * 0.55; me.wideWant = i === 4 ? 1 : slide }))
    }],
    [2, () => { me.lean = pick([-1, 1]) * rnd(0.12, 0.2); look(0, 0.05, 0.3); say('Tilting its head'); wait(rnd(1.4, 2.4), () => { me.lean = 0 }) }],
    [2, () => { steam(-1, 0.12); steam(1, 0.12); me.lift = -0.16; me.nod = 0.1; say('Sighing'); wait(1.1, () => { me.lift = 0; me.nod = 0 }) }],
    [2, () => { me.cogTo += 2 * PI / TEETH * 5; me.mast.v += 3; blink(); say('Turning its cog') }],
    [1.5, () => { say('Glitching'); for (let i = 0; i < 5; i++) wait(i * 0.07, () => { me.small = i % 2 ? 1 : 0.15; me.yaw.v += rnd(-1, 1) * 0.5 }); wait(0.36, () => { me.small = 1; blink() }); me.glitch = 0.5; if (random() < 0.5) wait(0.1, () => sparkCable(7)) }],
    [1.5, () => { say('Refreshing the hologram'); look(0, 0.9, 0.7); me.glitch = 0.45; wait(0.25, () => redraw()); wait(1.6, () => look(0, 0)) }],
    [1.5, () => { const g = pick(gauges); look(g.side[0] * 0.9, g.side[1] * 0.9, 0.8); say(`Glancing at the ${label(g)}`) }]
  ]
  const label = g => g.name === 'liquid' ? 'liquid' : g.name.toUpperCase()
  const hottest = () => gauges.reduce((a, b) => b.heat > a.heat ? b : a)

  function doze () {                                               // nods off, then catches itself
    me.busy = 6.2; say('Nodding off'); me.wantX = 0; me.wantY = 0.6; me.turn = 0; me.nod = 0.34; me.lift = -0.35; me.lean = 0.08; me.lidWant = 0.75; me.powerWant = 0.3; me.holoWant = 0.6
    wait(2.6, () => { me.lidWant = 1 })
    wait(4.6, () => { me.lidWant = 0; me.powerWant = me.holoWant = 1; me.nod = me.lift = me.lean = 0; jolt(1); me.startle = 1; steam(-1, 0.2); steam(1, 0.2); look(0, 0); say('Catching itself'); wait(0.4, blink); wait(0.75, blink) })
  }
  function rage () {                                               // something is too hot
    me.angry = true; later = []; me.busy = 2; me.next = 0; me.small = 1; me.slideWant = 0; me.wideWant = 1; say('Overheating')
    blink(0.24); jolt(1.1); me.lean = 0; me.lift = 0.05; me.powerWant = me.holoWant = 1; me.glitch = 1
    wait(0.2, () => { me.startle = 1.4; me.near = 1; me.nod = 0.1; me.turn = 0; me.wantX = 0; me.wantY = 0.1; me.lidWant = 0.2; steam(-1, 1); steam(1, 1); sparks(world(0, 2.2, -1), 26); for (let i = 0; i < 4; i++) wait(i * 0.13, () => sparkCable(8)) })
  }
  function calm () {                                               // cool again: shut down, breathe out, restart
    me.angry = false; later = []; me.busy = 3.6; me.next = 0.4; say('Cooling down, restarting')
    me.near = 0; me.nod = 0.3; me.lift = -0.3; me.powerWant = 0; me.lidWant = 1; me.wantX = 0; me.wantY = 0.4; me.turn = 0; me.glitch = 0.8; redraw(1.7)
    for (let i = 0; i < 3; i++) wait(0.2 + i * 0.35, () => { steam(-1, 0.55 - i * 0.15); steam(1, 0.55 - i * 0.15) })
    ;[[1.5, 0.6], [1.58, 0.05], [1.75, 0.8], [1.83, 0.1], [2, 1]].forEach(([t, p]) => wait(t, () => { me.powerWant = p; me.power.x = p }))
    wait(2.05, () => { me.lidWant = 0; me.nod = me.lift = 0; me.startle = 0.5; look(0, 0); me.cogTo += 2 * PI / TEETH * 3; wait(0.35, blink) })
  }

  function decide () {
    if (me.angry) {
      me.next = rnd(0.8, 1.9)
      const hot = hottest()
      ;[
        () => { const s = pick([-1, 1]); steam(s, 1); wait(0.25, () => steam(-s, 1)); me.roll.v += s * 0.8; say('Venting steam') },
        () => { look(hot.side[0], hot.side[1], 0.6); say(`${label(hot)[0].toUpperCase() + label(hot).slice(1)} is too hot`); wait(0.7, () => look(0, 0.1)) },
        () => { look(0, 0.12, 0.8); me.lidWant = 0.45; me.near = 1.25; say('Glaring'); wait(0.8, () => { me.lidWant = 0.2; me.near = 1 }) },
        () => { for (let i = 0; i < 6; i++) wait(i * 0.08, () => { me.yaw.v += (i % 2 ? -1 : 1) * 1.5 }); sparkCable(14); wait(0.2, () => sparkCable(10)); say('Shaking') }
      ][random() * 4 | 0]()
      return
    }
    me.next = rnd(1.8, 4.6) * mix(1, 0.5, max(me.heat, me.load * 0.6))
    if (me.quiet > 70) { me.quiet = 0; me.next = 7; return doze() }
    let roll = random() * HABITS.reduce((s, h) => s + h[0], 0)
    HABITS.find(h => (roll -= h[0]) < 0)[1]()
  }

  function live (dt) {
    time += dt
    for (let i = later.length; i--;) if (later[i] && later[i][0] <= time) later.splice(i, 1)[0][1]()

    if (!me.holoWant && time > 0.8 && !me.angry) { me.holoWant = 1; redraw(0.3) }      // it wakes first, then switches the hologram on

    // --- the readings
    let heat = 0
    for (const g of gauges) {
      if (g.temp == null) { g.heat = 0; continue }
      g.shown += (g.temp - g.shown) * min(1, dt * 2.5)
      const [, , warm_, hot] = RANGE[g.name]
      g.heat = clamp((g.shown - warm_) / (hot - warm_))
      heat = max(heat, g.heat)
      if (abs(g.temp - g.was) > 7) { me.glitch = max(me.glitch, 0.35); if (!me.angry && me.busy <= 0) { look(g.side[0] * 0.9, g.side[1] * 0.9, 0.8); me.next = 2.2; say(`Watching the ${label(g)} ${g.temp > g.was ? 'rise' : 'fall'}`) } g.was = g.temp }
    }
    me.heat += (heat - me.heat) * min(1, dt * 2)
    const load = max(...gauges.map(g => g.load))
    me.load += (load - me.load) * min(1, dt * 3)
    if (!me.angry && me.heat > 0.7) rage()
    else if (me.angry && me.heat < 0.5) calm()
    me.red += ((me.angry && me.blink < 0.12 ? 1 : me.angry ? me.red : me.power.x < 0.2 ? 0 : me.red) - me.red) * min(1, dt * 14)   // changes colour behind a blink
    me.quiet = load < 0.12 && me.heat < 0.3 ? me.quiet + dt : 0
    me.startle *= exp(-dt * 2.2)
    me.glitch = max(me.angry ? 0.16 + 0.22 * max(0, sin(time * 2.3) * sin(time * 0.9)) : 0, me.glitch * exp(-dt * 3.2))
    me.reveal = min(1.1, me.reveal + dt * (me.reveal < 0 ? 1 : 1.5))
    me.busy -= dt
    if (me.busy <= 0 && (me.next -= dt) <= 0) decide()
    if ((me.nextBlink -= dt) <= 0) { if (me.busy <= 0) { blink(); if (random() < 0.25) wait(0.26, blink) } me.nextBlink = rnd(2.2, 6) }
    me.blink -= dt
    if ((me.breath -= dt) <= 0) { const p = 0.05 + 0.12 * me.heat; if (!me.angry) { steam(-1, p); steam(1, p) } me.breath = rnd(4, 5) * mix(1, 0.4, me.heat) }

    // --- the body floats, everything on it is on springs
    const rough = me.angry ? 1 : 0
    const calmly = 1 - 0.55 * rough
    spring(me.x, 0.14 * sin(time * 0.61) * calmly + me.turn * 0.3, 14, 5, dt)
    spring(me.y, HOME + 0.15 * sin(time * 1.15) * calmly + me.lift, 14, 5, dt)
    spring(me.z, 0.3 + 0.12 * sin(time * 0.83) + me.near * 1.7, me.near ? 60 : 12, me.near ? 9 : 5, dt)
    spring(me.yaw, me.turn + 0.05 * sin(time * 0.47), 34, 8.5, dt)
    spring(me.pitch, me.nod + 0.03 * sin(time * 1.15 + 0.9), 34, 8.5, dt)
    spring(me.roll, me.lean + 0.03 * sin(time * 0.71 + 1), 30, 7.5, dt)
    if (rough) { me.x.v += rnd(-1, 1) * 0.22; me.y.v += rnd(-1, 1) * 0.18; me.roll.v += rnd(-1, 1) * 0.1 }           // trembling
    spring(me.lagX, me.x.x + me.yaw.x * 0.9, 26, 2.6, dt); spring(me.lagZ, me.z.x - me.pitch.x * 1.2, 26, 2.6, dt)
    spring(me.mast, 0.012 * sin(time * 2.7), 260, 5, dt)
    spring(me.gx, me.wantX - me.yaw.x * 1.1, 300, 26, dt); spring(me.gy, me.wantY - me.pitch.x * 1.1, 300, 26, dt)
    spring(me.lid, me.blink > 0 ? 1 : max(0, me.lidWant - me.startle * 0.3), me.blink > 0 ? 1500 : 380, me.blink > 0 ? 75 : 32, dt)
    spring(me.wide, me.wideWant - 0.12 * me.startle, 120, 14, dt); spring(me.slide, me.slideWant + 0.12 * rough, 160, 15, dt)
    spring(me.power, me.powerWant, 120, 20, dt); spring(me.holo, me.holoWant, 60, 14, dt)
    spring(me.hx, me.x.x * 0.45 + me.yaw.x * 0.35, 20, 6, dt); spring(me.hy, (me.y.x - HOME) * 0.4, 20, 6, dt); spring(me.hr, me.yaw.x * 0.22, 20, 6, dt)   // the hologram drags a little behind
    me.cogSpeed += ((rough ? 3.4 : 0) - me.cogSpeed) * min(1, dt * 1.4)
    if ((me.tick -= dt) <= 0) { me.tick = mix(1, 0.35, max(me.load, me.heat)); if (!rough) me.cogTo += 2 * PI / TEETH / 2 }
    me.cogTo += me.cogSpeed * dt
    spring(me.cog, me.cogTo, 320, 15, dt)

    // --- heat shows
    if (me.heat > 0.35 && random() < dt * 14 * me.heat) { spawn({ kind: 1, x: rnd(-4.4, 4.4), y: rnd(-5, -2), z: rnd(-2.6, 0.6), vx: rnd(-0.3, 0.3), vy: rnd(0.9, 2.3), ember: true, size: rnd(0.06, 0.13), life: rnd(1.6, 3.4), a: 0.8 }) }
    if (rough && random() < dt * 1.6) sparkCable(5 + random() * 8 | 0)
    if (rough && random() < dt * 3) sparks(world(...polar(2.2, rnd(30, 150)), -1), 4, 0.8)

    for (let i = pool.length; i--;) {
      const p = pool[i]
      if ((p.age += dt) > p.life) { pool.splice(i, 1); continue }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      if (p.kind === 0) { const k = exp(-dt * 1.7); p.vx *= k; p.vz *= k; p.vy = p.vy * k + 0.9 * dt; p.size += p.grow * dt } else if (p.ember) p.vx += sin(time * 3 + p.seed * 9) * 0.8 * dt
      else p.vy -= 7 * dt
    }
  }

  const BLUE = new THREE.Color(0x2bb4ff); const RED = new THREE.Color(0xff2a10)
  const DEEP = new THREE.Color(0x6fa0d8); const ALARM = new THREE.Color(0xff1c08)
  function pose () {
    head.position.set(me.x.x, me.y.x, me.z.x); head.rotation.set(me.pitch.x, me.yaw.x, me.roll.x)
    cog.rotation.z = -me.cog.x; body.mast.rotation.z = me.mast.x
    head.updateMatrixWorld(true)
    const shine = max(0, me.power.x) * (1 + 0.6 * me.startle + 0.05 * sin(time * 2.1) + me.red * 0.35 * (0.5 + 0.5 * sin(time * 9)))
    skull.iris.look.value.set(me.gx.x, -me.gy.x); skull.pupil.look.value.copy(skull.iris.look.value)
    skull.iris.hot.value = skull.pupil.hot.value = me.red
    skull.iris.power.value = shine; skull.pupil.power.value = shine * me.small * (me.blink > 0 ? 0.2 : 1)
    skull.iris.shut.value = clamp(me.lid.x); skull.iris.wide.value = me.wide.x; skull.barrel.position.z = me.slide.x * 0.7
    skull.lamp.color.copy(BLUE).lerp(RED, me.red); skull.inner.color.copy(skull.lamp.color)
    skull.lamp.intensity = 0.3 * shine * (1 - 0.8 * clamp(me.lid.x)) * (1 + me.red); skull.inner.intensity = 0.015 * shine * me.small
    body.signal.color.copy(me.angry ? RED : BLUE).multiplyScalar(me.angry ? (sin(time * 14) > 0 ? 1.6 : 0.05) : (time % 2.4 < 0.12 ? 1.5 : 0.04))
    body.furnace.color.setRGB(1, 0.2, 0.03).multiplyScalar(smooth(0.25, 1, me.heat) * (1 + 0.5 * me.red) * (0.85 + 0.15 * sin(time * 7)))
    under.position.set(me.x.x, me.y.x - 3.3, 1.4); under.intensity = 10 * smooth(0.45, 1, me.heat) * (0.85 + 0.15 * sin(time * 11) * sin(time * 7.3))
    const turn = time * 4.2 * me.red                                // the alarm light runs round the wall
    bowl.color.copy(DEEP).lerp(ALARM, me.red); bowl.intensity = 9 + 34 * me.red; bowl.position.set(2.7 * me.red * cos(turn), 1.4 + 2.7 * me.red * sin(turn), -2.1)

    const swayX = me.lagX.x - (me.x.x + me.yaw.x * 0.9); const swayZ = me.lagZ.x - (me.z.x - me.pitch.x * 1.2); const hang = tan(me.pitch.x); const side = tan(me.roll.x)
    for (const { top, long, phase, soft, parts } of body.swinging) for (const { p, rest } of parts) {
      for (let i = 0; i < p.count; i++) {
        const o = i * 3; const f = max(0, top - rest[o + 1]) / long; const w = f * f * 0.1 * soft
        p.setXYZ(i, rest[o] + w * sin(time * 1.9 + phase - f) + swayX * f * f * soft * 0.8 + side * f * long * 0.8, rest[o + 1], rest[o + 2] + w * 0.7 * cos(time * 1.4 + phase) + swayZ * f * f * 0.5 * soft + f * long * hang)
      }
      p.needsUpdate = true
    }

    hologram.position.set(me.hx.x, me.hy.x, 2.1); hologram.rotation.y = me.hr.x
    camera.position.set(0.7 * sin(time * 0.21), 0.35 * sin(time * 0.17 + 1), 20); camera.lookAt(0, 0, 0)
    const worst = hottest(); const holo = max(0, me.holo.x)
    for (const g of gauges) {
      const color = g.temp == null ? new THREE.Color(0.05, 0.3, 0.05) : heatColor(g.name, g.shown)
      const alarm = smooth(0.7, 0.8, g.heat); const beat = 0.5 - 0.5 * cos(time * 6.3)                               // a number that is too hot throbs
      g.own.time.value = time; g.own.glitch.value = clamp(me.glitch * (0.6 + 0.4 * alarm) + alarm * 0.08); g.own.reveal.value = me.reveal
      g.own.power.value = holo * (0.96 + 0.04 * sin(time * 23)) * (1 + alarm * (0.35 - 0.5 * beat))
      g.card.scale.setScalar(1 + alarm * (0.06 + 0.07 * (1 - beat)))
      const lit = holo * clamp(me.reveal) * (1 - 0.5 * me.glitch * abs(sin(time * 91.7)))
      g.lamp.color.copy(color); g.lamp.intensity = 3.2 * lit * (1 + alarm * (1.2 - beat))
      const words = g.temp == null ? '--' : String(round(options.fahrenheit ? g.shown * 1.8 + 32 : g.shown))
      const id = words + color.getHexString()
      if (id !== g.drawn) { g.drawn = id; g.show(words, color) }
    }
    const beamColor = worst.temp == null ? new THREE.Color(0.02, 1, 0.012) : heatColor(worst.name, worst.shown)
    body.lens.color.copy(beamColor).lerp(new THREE.Color(1, 1, 1), 0.3).multiplyScalar(1.5 * holo)
    glow.color.value.copy(beamColor); glow.power.value = holo * (1 - 0.6 * me.glitch * abs(sin(time * 91.7))); glow.time.value = time
    const from = skull.group.localToWorld(body.source.clone()); const to = new THREE.Vector3(); const ray = fan.attributes.position
    for (let i = 0; i <= RAYS; i++) { const t = i / RAYS * 2 - 1; to.set(t * 3.5, -1.75 - 0.75 * (1 - t * t), 0); hologram.localToWorld(to); ray.setXYZ(2 * i, from.x + t * 0.16, from.y, from.z); ray.setXYZ(2 * i + 1, to.x, to.y, to.z) }
    ray.needsUpdate = true

    pool.sort((a, b) => a.kind - b.kind)
    pool.forEach((p, i) => {
      const t = p.age / p.life
      spot.set([p.x, p.y, p.z], i * 3)
      data.set([p.size, p.a * (p.kind ? 1 - t * t : smooth(0, 0.15, t) * (1 - t)), p.kind, p.kind ? p.seed : p.seed * 0.5 + (me.red > 0.5 ? 1 : 0)], i * 4)
    })
    cloud.setDrawRange(0, pool.length); cloud.attributes.position.needsUpdate = cloud.attributes.data.needsUpdate = true
  }

  let carry = 0
  const run = dt => { for (carry += min(dt, 0.1); carry >= 1 / 60; carry -= 1 / 60) live(1 / 60) }
  return {
    options,
    run,
    get mood () { return me.mood },
    get angry () { return me.angry },

    /** Temperatures in °C, loads 0 to 1. Leave out or pass null for what is unknown. */
    set (stats) {
      const before = max(...gauges.map(g => g.load))
      for (const g of gauges) {
        const s = stats[g.name] ?? {}
        if (!Number.isFinite(s.temp)) g.temp = null
        else { if (g.temp == null) g.shown = g.was = s.temp; g.temp = s.temp }
        g.load = Number.isFinite(s.load) ? clamp(s.load) : 0
      }
      if (me.known && !me.angry && max(...gauges.map(g => g.load)) - before > 0.3) {                                   // a sudden load makes it jump
        const g = gauges[2].load > gauges[1].load ? gauges[2] : gauges[1]
        me.quiet = 0; me.startle = 1; me.powerWant = me.holoWant = 1; me.lidWant = 0; me.lift = me.lean = 0; jolt(0.9); steam(-1, 0.35); steam(1, 0.35); sparkCable(12)
        look(g.side[0] * 0.8, g.side[1] * 0.8, 0.7); me.next = 1.8; me.cogTo += 2 * PI / TEETH * 4; say(`Load spike on the ${label(g)}`)
      }
      me.known = true
    },

    draw (dt, px) {
      if (size !== px) { size = px; renderer.setSize(px, px, false); film.setSize(px, px); dust.material.uniforms.px.value = px / 2 }
      run(dt)
      pose()
      film.render()
    }
  }
}
