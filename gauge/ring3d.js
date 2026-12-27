// The ring: a servitor skull bolted into a round brass frame, nothing on it hangs loose. Glass tubes run along the
// frame: CPU on the left, GPU on the right, liquid at the bottom. The head covers the top.
//
// 3D units, the round screen is about 5.5 in radius, y up, z towards you.

import * as THREE from 'three'
import { buildSkull } from './skull3d.js'
import { workshop, LIQUID, heatColor, fullness, display } from './parts3d.js'
import { bringAlive } from './live3d.js'

const { PI, min, max, sin, cos, sqrt, round } = Math
const RAD = PI / 180
const polar = (r, a) => [r * cos(a * RAD), r * sin(a * RAD)]

// The middle of each gauge's arc (degrees, 0 = right, 90 = top), and the middle of its number.
const PLACES = { cpu: [180, -3.38, 0], gpu: [0, 3.38, 0], liquid: [270, 0, -3.56] }
const SPAN = 42                                                   // half an arc
const NAME = 16.5                                                 // half the arc of a name plate, the tubes start behind it
const TUBE = 4.6                                                  // how far out the tubes run
const HEAD = { size: 1.42, y: 2.08, z: 1.25 }

// The letters of the names, one unit high: [width, outline, holes, extra piece]. Heavy strokes with
// cut corners, flared ends and a thorn in the middle, like the digits on the displays.
const LETTERS = (() => {
  const w = 0.74; const s = 0.26; const t = 0.2; const c = 0.2; const k = 0.07; const f = 0.09; const h = 0.15              // width, upright, crossbar, corner, inner corner, flare
  const o = 1 - t; const thorn = [[0, 0.42], [-0.07, 0.5], [0, 0.58]]; const nroht = [...thorn].reverse()
  const inner = [[s, t + k], [s, o - k], [s + k, o], [w - s - k, o], [w - s, o - k], [w - s, t + k], [w - s - k, t], [s + k, t]]
  const left = [[c, 0], [0, c], ...thorn, [0, 1 - c], [c, 1], [w - c, 1], [w, 1 - c]]
  const bowl = [[w - s, 0.7], [w - s, o - k], [w - s - k, o], [s + k, o], [s, o - k], [s, t + k], [s + k, t], [w - s - k, t], [w - s, t + k]]
  const stem = [[-f, 1], [0, 1 - h], ...nroht, [0, h], [-f, 0]]
  return {
    C: [w, [...left, [w + 0.04, 0.62], ...bowl, [w - s, 0.3], [w + 0.04, 0.38], [w, c], [w - c, 0]]],
    G: [w, [...left, [w + 0.04, 0.64], ...bowl, [w - s, 0.37], [0.34, 0.37], [0.4, 0.55], [w + 0.05, 0.55], [w, 0.48], [w, c], [w - c, 0]]],
    P: [w, [...stem, [s + f, 0], [s, h], [s, 0.33], [w - c, 0.33], [w, 0.33 + c], [w, 1 - c], [w - c, 1]], [[[s, 0.52], [s, o], [w - s - k, o], [w - s, o - k], [w - s, 0.52 + k], [w - s - k, 0.52]]]],
    U: [w, [[-f, 1], [0, 1 - h], ...nroht, [0, c], [c, 0], [w - c, 0], [w, c], [w, 0.42], [w + 0.07, 0.5], [w, 0.58], [w, 1 - h], [w + f, 1], [w - s - 0.04, 1], [w - s, 1 - h], [w - s, t + k], [w - s - k, t], [s + k, t], [s, t + k], [s, 1 - h], [s + 0.04, 1]]],
    L: [0.62, [...stem, [0.6, 0], [0.66, 0.4], [0.5, t], [s, t], [s, 1 - h], [s + f, 1]]],
    I: [s, [...stem, [s + f, 0], [s, h], [s, 0.42], [s + 0.07, 0.5], [s, 0.58], [s, 1 - h], [s + f, 1]]],
    D: [w, [...stem, [w - c, 0], [w, c], [w, 1 - c], [w - c, 1]], [[[s, t], [s, o], [w - s - k, o], [w - s, o - k], [w - s, t + k], [w - s - k, t]]]],
    Q: [w, [...left, [w, c], [w - c, 0]], [inner], [[0.36, 0.34], [0.54, 0.34], [w + 0.1, -0.03], [w - 0.16, -0.03]]]
  }
})()

export async function buildRing (renderer, { art = new URL('art/', import.meta.url).href } = {}) {
  const { metal, measure } = await workshop(renderer, art)
  const group = new THREE.Group()
  const brass = metal({ color: 0xa9783a, paint: 0, metalness: 0.7, roughness: 0.36, envMapIntensity: 2.1 })
  const old = metal({ color: 0x5b4327, paint: 0, metalness: 0.7, roughness: 0.42, envMapIntensity: 1.9 })
  const letter = metal({ color: 0xf0d9a6, paint: 0, bright: 1.7, metalness: 0.15, roughness: 0.45, envMapIntensity: 1.2 })
  const dark = metal({ color: 0x15120f, paint: 0, metalness: 0.4, roughness: 0.6 })
  const iron = metal({ color: 0x3b3733, paint: 0, metalness: 0.5, roughness: 0.55 })
  const wall = metal({ color: 0x5a5f6a, paint: 0, metalness: 0.5, roughness: 0.55, rust: 0.7 })
  const steel = metal({ color: 0x918b82, paint: 0, metalness: 0.7, roughness: 0.38, envMapIntensity: 2.2 })
  const halo = metal({ color: 0x7a5526, paint: 0, metalness: 0.75, roughness: 0.46, envMapIntensity: 1.9 })
  const rubber = metal({ color: 0x55514d, paint: 0, metalness: 0.15, roughness: 0.5, ribs: 1 })
  const copper = metal({ color: 0xb85a34, paint: 0, envMapIntensity: 2, roughness: 0.32 })
  const lamps = new THREE.MeshBasicMaterial({ color: 0x35c8ff })

  const add = (g, m, parent = group, shadow = true) => {
    const p = g.attributes.position
    if (!g.attributes.spot) g.setAttribute('spot', new THREE.BufferAttribute(new Float32Array(p.count * 2).fill(-1), 2))
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2))
    const mesh = new THREE.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = shadow
    parent.add(mesh)
    return mesh
  }
  const turned = (profile, n = 160) => new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(PI / 2)
  const bolt = (r, a, z, size = 0.1, m = brass) => add(new THREE.SphereGeometry(size, 18, 12).scale(1, 1, 0.6).translate(...polar(r, a), z), m)
  // A box with round corners. Its sides have many points, so it can be bent.
  const rounded = (w, h, r) => {
    const points = []
    for (const [cx, cy, a] of [[w - r, h - r, 0], [r - w, h - r, 1], [r - w, r - h, 2], [w - r, r - h, 3]]) {
      for (let i = 0; i <= 5; i++) { const t = (a + i / 5) * PI / 2; points.push(new THREE.Vector2(cx + r * cos(t), cy + r * sin(t))) }
      const from = points.at(-1); const to = a === 0 ? [r - w, h] : a === 1 ? [-w, r - h] : a === 2 ? [w - r, -h] : [w, h - r]
      for (let i = 1; i < 12; i++) points.push(new THREE.Vector2(from.x + (to[0] - from.x) * i / 12, from.y + (to[1] - from.y) * i / 12))
    }
    return new THREE.Shape(points)
  }
  const slab = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 12 })

  // --- the frame: a brass rim outside and inside, a dark channel between them, a steel wall behind
  add(turned([[5.0, -0.5], [5.06, 0.12], [5.12, 0.28], [5.2, 0.32], [5.26, 0.26], [5.3, 0.32], [5.5, 0.32], [5.66, 0.1], [5.7, -0.6]].reverse()), old)
  add(turned([[3.82, -0.9], [3.84, 0.04], [3.89, 0.2], [3.99, 0.22], [4.08, 0.12], [4.12, -0.5]].reverse()), old)
  add(turned([[4.0, -0.5], [5.1, -0.5]].reverse()), iron)
  add(new THREE.CircleGeometry(3.95, 96).translate(0, 0, -0.75), wall)
  for (let i = 0; i < 36; i++) { const a = i * 10 + 5; if (![0, 180, 270].some(b => Math.abs(((a - b + 540) % 360) - 180) < NAME + 2)) bolt(5.4, a, 0.32, 0.075) }

  // --- three gauges
  const tubes = {}
  for (const [name, [angle, ox, oy]] of Object.entries(PLACES)) {
    // the number, in a straight rectangle
    const W = 1.24; const H = 0.97
    const place = g => g.translate(ox, oy, 0.42)
    const rectangle = (w, h) => new THREE.Shape([[w, h], [-w, h], [-w, -h], [w, -h]].map(q => new THREE.Vector2(...q)))
    const frame = rectangle(W, H); frame.holes.push(rectangle(W - 0.18, H - 0.16))
    add(place(slab(frame, 0.34, 0.06).translate(0, 0, 0.1)), brass)
    add(place(slab(rectangle(W - 0.04, H - 0.04), 1.2, 0.02).translate(0, 0, -1.2)), iron)
    for (const x of [-1, 1]) for (const y of [-1, 1]) add(place(new THREE.SphereGeometry(0.085, 16, 12).scale(1, 1, 0.7).translate(x * (W - 0.1), y * (H - 0.09), 0.52)), brass)
    const face = display((H - 0.14) / (W - 0.16))
    add(place(new THREE.PlaneGeometry(2 * (W - 0.16), 2 * (H - 0.14)).translate(0, 0, 0.12)), new THREE.MeshBasicMaterial({ map: face.map, toneMapped: false }), group, false)

    // the name, in big raised letters on the edge of the circle
    const band = (inside, outside, half, z, depth, bevel, m) => {
      const shape = new THREE.Shape(); shape.absarc(0, 0, outside, (angle - half) * RAD, (angle + half) * RAD, false); shape.absarc(0, 0, inside, (angle + half) * RAD, (angle - half) * RAD, true)
      add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 60 }).translate(0, 0, z), m)
    }
    band(4.7, 5.6, NAME, 0.1, 0.38, 0.05, brass); band(4.77, 5.46, NAME - 2.2, 0.3, 0.25, 0.01, dark)
    for (const dir of [-1, 1]) for (const r of [4.86, 5.38]) bolt(r, angle + dir * (NAME - 1.1), 0.52, 0.06)
    const word = name.toUpperCase(); const upright = name !== 'liquid'                                                 // letters on the sides stand one above the other, not sideways
    const size = upright ? 0.64 : 0.56; const gap = upright ? 0.14 : 0.13; const middle = upright ? 5.06 : 5.1
    const steps = [...word].map(l => upright ? size : LETTERS[l][0] * size); const long = steps.reduce((a, b) => a + b + gap, -gap)
    let run = -long / 2
    ;[...word].forEach((l, i) => {
      const [wide, outline, holes = [], extra] = LETTERS[l]; const at = run + steps[i] / 2; run += steps[i] + gap
      const flip = name === 'gpu' ? -1 : 1                       // which way round the circle the word is read
      const where = angle + flip * at / middle / RAD; const turn = upright ? 0 : where + 90
      const shape = new THREE.Shape(outline.map(q => new THREE.Vector2(...q))); for (const q of holes) shape.holes.push(new THREE.Path(q.map(v => new THREE.Vector2(...v))))
      for (const one of [shape, extra && new THREE.Shape(extra.map(q => new THREE.Vector2(...q)))]) {
        if (one) add(new THREE.ExtrudeGeometry(one, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelOffset: -0.015, bevelSegments: 2 }).translate(-wide / 2, -0.5, 0).scale(size, size, 1).rotateZ(turn * RAD).translate(...polar(middle, where), 0.55), letter)
      }
    })

    // the tubes grow out of both sides of the number, along the frame
    const uniforms = { level: { value: 0.4 }, color: { value: new THREE.Color() }, time: { value: 0 } }
    for (const dir of [-1, 1]) {
      const a = t => angle + dir * (NAME + 1.6 + (SPAN - NAME - 1.6) * t)
      add(new THREE.BoxGeometry(1.06, 0.2, 0.7).translate(TUBE, 0, 0.04).rotateZ(a(1.02) * RAD), brass)
      bolt(4.3, a(1.02), 0.41, 0.075); bolt(4.9, a(1.02), 0.41, 0.075)
      const tube = (r, m) => {                                     // a bent tube: u runs along it away from the number, v across it
        const N = 90; const K = 18; const pos = []; const uv = []; const index = []
        for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) {
          const b = k / K * PI; const [x, y] = polar(TUBE - r * cos(b), a(i / N))
          pos.push(x, y, r * sin(b)); uv.push(i / N, k / K)
          if (i < N && k < K) { const o = i * (K + 1) + k; dir > 0 ? index.push(o, o + 1, o + K + 1, o + 1, o + K + 2, o + K + 1) : index.push(o, o + K + 1, o + 1, o + 1, o + K + 1, o + K + 2) }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals()
        return add(g, m, group, false)
      }
      tube(0.41, new THREE.ShaderMaterial({
        uniforms, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 v; uniform float level, time; uniform vec3 color; ${LIQUID}
          void main(){ float x = cos(v.y * 3.14159); float top = level + .012 * sin(x * 3. + time * 2.4) - .03 * x * x;
            float d = top - v.x; float round_ = sqrt(max(0., 1. - x * x));
            vec3 c = vec3(.006, .009, .008) * (.4 + round_);
            if (d > 0.) c = liquid(color, vec2(x * .5 + ${dir}., v.x * 3.2 + ${dir * 4}.), round_, exp(-d * 34.), time);
            else c += color * .28 * exp(d * 22.);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`
      }))
      tube(0.47, new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.7 }))
      for (const t of [0, 0.25, 0.5, 0.75]) add(new THREE.TorusGeometry(0.485, t ? 0.04 : 0.06, 10, 28, PI).rotateX(PI / 2).translate(TUBE, 0, 0).rotateZ(a(t) * RAD), brass)
    }
    const light = (r, a, z, power, far) => { const l = new THREE.PointLight(0xffffff, power, far, 2); l.position.set(...polar(r, a), z); group.add(l); return l }
    const glows = [-1, 1].map(dir => light(4.2, angle + dir * 28, 1.1, 1, 6)); const own = light(3.6, angle, 1.5, 0.8, 5)
    let shown = ''
    tubes[name] = {
      /** Temperature in °C, or null if unknown. `words` replaces the number on the display. */
      set (temp, words = temp == null ? '--' : String(round(temp))) {
        const color = temp == null ? new THREE.Color(0.05, 0.3, 0.05) : heatColor(name, temp)
        uniforms.level.value = temp == null ? 0.05 : min(0.99, max(0.05, fullness(name, temp))); uniforms.color.value.copy(color)
        for (const l of [...glows, own]) l.color.copy(color)
        const id = words + color.getHexString()                  // the display is only painted again when something changed
        if (id !== shown) { shown = id; face.show(words, color) }
      },
      shine (power, time) { uniforms.time.value = time; for (const l of glows) l.intensity = power * (0.4 + 1.8 * uniforms.level.value); own.intensity = 0.8 * power }
    }
  }
  for (const a of [45, 135, 225, 315]) for (const s of [-1, 0, 1]) add(new THREE.CapsuleGeometry(0.045, 0.42, 6, 10).rotateZ(PI / 2).translate(TUBE, s * 0.13, -0.36).rotateZ(a * RAD), lamps, group, false)

  // --- the machine it is built into. Everything here is in the units of the frame.
  const box = (x, y, z, w, h, d, m, turn = 0, r = 0.06) => add(slab(rounded(w / 2, h / 2, r), d, 0.035).rotateZ(turn * RAD).translate(x, y, z), m)
  const rivet = (x, y, z, size = 0.07, m = brass) => add(new THREE.SphereGeometry(size, 16, 10).scale(1, 1, 0.6).translate(x, y, z), m)
  const hex = (x, y, z, size = 0.15, m = brass) => { add(new THREE.CylinderGeometry(size * 1.35, size * 1.35, 0.06, 24).rotateX(PI / 2).translate(x, y, z), iron); add(new THREE.CylinderGeometry(size, size * 1.08, 0.16, 6).rotateX(PI / 2).translate(x, y, z + 0.08), m) }
  const rod = (from, to, r, m, sides = 28) => { const a = new THREE.Vector3(...from); const d = new THREE.Vector3(...to).sub(a); return add(new THREE.CylinderGeometry(r, r, d.length(), sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(...a.addScaledVector(d, 0.5).toArray()), m) }
  const pipe = (points, r, m, ribs = 0) => { const path = new THREE.CatmullRomCurve3(points.map(q => new THREE.Vector3(...q))); const g = new THREE.TubeGeometry(path, 90, r, 14); if (ribs) { const long = path.getLength() * ribs; const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * long) } return add(g, m) }

  box(0, -1.2, -0.72, 3.5, 3.9, 0.22, iron, 0, 0.2)                 // a mounting plate on the wall, and two beams across
  for (const x of [-1.55, 1.55]) for (const y of [-2.7, -1.75, -0.8, 0.15]) rivet(x, y, -0.45, 0.075)
  for (const y of [0.05, -1.95]) { const w = 2 * sqrt(3.75 ** 2 - y * y); box(0, y, -0.55, w, 0.52, 0.2, steel); for (const k of [0.17, -0.17]) box(0, y + k, -0.42, w, 0.1, 0.16, steel); for (let i = 0; i < 9; i++) rivet((i - 4) * w / 9.5, y, -0.31, 0.06) }

  const cog = new THREE.Shape(); const TEETH = 22                  // a piece of a cog in the open top of the ring, bolted on
  const teeth = []; for (let i = 0; i < 9; i++) for (const [r, o] of [[3.3, 0], [3.3, 0.42], [3.62, 0.52], [3.62, 0.86]]) teeth.push([r, i + o]); teeth.push([3.3, 9], [3.3, 9.4])
  for (let i = 0; i <= 24; i++) teeth.push([2.2, 9.4 * (1 - i / 24)])
  const turn = o => PI / 2 + (o - 4.7) / TEETH * 2 * PI
  teeth.forEach(([r, o], i) => { const a = turn(o); i ? cog.lineTo(r * cos(a), r * sin(a)) : cog.moveTo(r * cos(a), r * sin(a)) })
  add(slab(cog, 0.2, 0.06).translate(0, 1.9, 0.12), halo)
  for (let i = 0; i < 6; i++) { const a = turn(0.5 + i * 1.68); hex(3.02 * cos(a), 1.9 + 3.02 * sin(a), 0.39, 0.1) }

  for (const side of [-1, 1]) {
    const at = (x, y, z) => [side * x, y, z]
    box(...at(2.86, 2.72, -0.3), 0.62, 1.0, 1.05, steel, side * -22, 0.1); box(...at(2.76, 2.7, 0.72), 0.44, 0.72, 0.12, brass, side * -22, 0.08); hex(...at(2.76, 2.7, 0.92), 0.13)          // clamps at the temples
    // a piston from each number to the upper jaw
    rod(at(2.2, 0.14, 0.42), at(1.0, 0.14, 0.6), 0.15, steel); rod(at(2.2, 0.14, 0.42), at(1.76, 0.14, 0.486), 0.24, copper); for (const k of [2.12, 1.76]) rod(at(k + 0.05, 0.14, 0.42 + (2.15 - k) * 0.15), at(k - 0.06, 0.14, 0.437 + (2.15 - k) * 0.15), 0.3, brass)
    box(...at(1.32, 0.12, 0.42), 0.34, 0.66, 0.42, brass, 0, 0.08); rivet(...at(1.32, 0.34, 0.9), 0.065); rivet(...at(1.32, -0.1, 0.9), 0.065)
    // breathing canister on a bracket, with a pipe into the number at the bottom
    const drum = new THREE.LatheGeometry([[0, 0.3], [0.41, 0.3], [0.42, 0.46], [0.5, 0.48], [0.53, 0.44], [0.54, 0.3], [0.51, 0.26], [0.51, 0.08], [0.54, 0.04], [0.54, -0.4], [0.4, -0.5], [0, -0.52]].reverse().map(([r, z]) => new THREE.Vector2(r, z)), 56).rotateX(PI / 2)
    const seat = new THREE.Matrix4().compose(new THREE.Vector3(...at(1.84, -1.66, 0.55)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, side * 0.3, 0)), new THREE.Vector3(1.15, 1.15, 1.15))
    add(drum.applyMatrix4(seat), steel)
    for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(0.05, 2 * sqrt(0.16 - (i * 0.11) ** 2), 0.12).translate(i * 0.11, 0, 0.38).applyMatrix4(seat), steel)
    box(...at(1.84, -1.66, -0.4), 1.5, 0.5, 0.5, brass, side * 38); for (const k of [-0.64, 0.64]) rivet(...at(1.84 + k * 0.79, -1.66 + k * 0.62, 0.16), 0.07)
    pipe([at(1.84, -2.1, 0.5), at(1.84, -2.6, 0.46), at(1.8, -2.95, 0.42), at(1.55, -3.2, 0.4), at(1.1, -3.22, 0.4)], 0.13, copper)
    rod(at(1.84, -2.2, 0.5), at(1.84, -2.38, 0.5), 0.2, brass); rod(at(1.3, -3.22, 0.4), at(1.44, -3.22, 0.4), 0.2, brass)
    // hoses along the inside of the frame, held by clips
    for (const [r, thick, m] of [[3.62, 0.13, rubber], [3.32, 0.13, rubber], [3.06, 0.08, copper]]) pipe([...Array(9)].map((_, i) => { const [x, y] = polar(r, 200 + i * 6.4); return at(-x, y, -0.3) }), thick, m, m === rubber ? 34 : 0)
    for (const a of [207, 226, 243]) { const [x, y] = polar(3.36, a); box(-side * x, y, -0.28, 0.86, 0.2, 0.24, brass, side < 0 ? a - 180 : 360 - a); for (const r of [3.02, 3.7]) { const [u, v] = polar(r, a); rivet(-side * u, v, 0.02, 0.05) } }
    for (const [r, thick] of [[3.55, 0.12], [3.28, 0.12]]) pipe([...Array(6)].map((_, i) => { const [x, y] = polar(r, 160 - i * 5); return at(-x, y, -0.35) }), thick, rubber, 34)
  }
  box(0, -0.66, 0.1, 2.0, 0.48, 0.95, brass, 0, 0.1)                 // the skull rests on a block, on five rigid pipes
  for (const x of [-0.78, 0, 0.78]) hex(x, -0.69, 1.12, 0.1)
  for (let i = -2; i <= 2; i++) rod([i * 0.3, -0.9, 0.42], [i * 0.3, -2.62, 0.42], i % 2 ? 0.1 : 0.125, i % 2 ? copper : steel)
  for (const y of [-1.38, -2.1]) { box(0, y, 0.3, 1.66, 0.2, 0.32, brass); for (const x of [-0.72, 0.72]) rivet(x, y, 0.68, 0.06) }

  const skull = await buildSkull({ art })
  skull.group.scale.setScalar(HEAD.size); skull.group.position.set(0, HEAD.y, HEAD.z); group.add(skull.group)

  for (const x of [-1.6, 1.6]) { const warm = new THREE.PointLight(0xffd9a8, 9, 6, 2); warm.position.set(x, -1.5, 2.6); group.add(warm) }                     // the metal below the skull should not drown in its shadow
  for (const x of [-2.9, 2.9]) { const cold = new THREE.PointLight(0x2f7dff, 3, 5, 2); cold.position.set(x, 1.7, 0.5); group.add(cold) }                      // cold light behind the skull, so it stands out
  measure(group)
  return { group, skull, tubes, lamps }
}

/** The ring as it runs on the cooler. */
export const createRing3d = (canvas, { art } = {}) => bringAlive(canvas, {
  build: renderer => buildRing(renderer, { art }),
  spots: { cpu: [-0.95, -0.5], gpu: [0.95, -0.5], liquid: [0, -1] },    // where to look to see each number
  view: { away: 64, half: 5.56, yaw: 0.07, pitch: 0.03 }, glow: 1
})
