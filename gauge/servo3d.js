// A floating servitor skull that checks three gauges curved around the frame. A test pass.
//
// 3D units, the round screen is about 5.5 in radius, y up, z towards you.

import * as THREE from 'three'
import { buildSkull, studio } from './skull3d.js'
import { workshop, LIQUID, RANGE, heatColor, fullness, display } from './parts3d.js'

const { PI, min, max, sin, cos, sqrt, abs, hypot, exp } = Math
const RAD = PI / 180
const polar = (r, a) => [r * cos(a * RAD), r * sin(a * RAD)]
const smooth = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

// Where each gauge sits on the frame (degrees, 0 = right, 90 = top), and where its name is painted in the picture.
const PLACES = { liquid: [150, 368], gpu: [30, 628], cpu: [270, 888] }
const SPAN = 57                                                   // half of each gauge's part of the frame
const BLADES = 7                                                  // per side of a number

// ring: 'tubes' (curved glass), 'blades' (rows of radial lamps) or 'turned' (tubes, numbers follow the curve)
export async function buildServo (renderer, { ring = 'tubes', art = new URL('art/', import.meta.url).href } = {}) {
  const { metal, measure } = await workshop(renderer, art)
  const group = new THREE.Group()
  const brass = metal({ color: 0xa9783a, paint: 0, metalness: 0.7, roughness: 0.36, envMapIntensity: 2.1 })
  const old = metal({ color: 0x5b4327, paint: 0, metalness: 0.7, roughness: 0.42, envMapIntensity: 1.9 })
  const label = metal({ color: 0xb07c36, bright: 1.7, metalness: 0.35, envMapIntensity: 1.6 })
  const iron = metal({ color: 0x3b3733, paint: 0, metalness: 0.5, roughness: 0.55 })
  const back = metal({ color: 0x191b20, paint: 0, metalness: 0.35, roughness: 0.65 })
  const loose = { brass: metal({ color: 0xb98540, paint: 0, envMapIntensity: 2, still: false }), steel: metal({ color: 0x55504a, paint: 0, metalness: 0.7, roughness: 0.38, envMapIntensity: 2.2, still: false }), rubber: metal({ color: 0x35322f, paint: 0, metalness: 0.15, roughness: 0.5, ribs: 1, still: false }), copper: metal({ color: 0x9c4a2a, paint: 0, roughness: 0.32, still: false }) }

  const add = (g, m, parent = group, shadow = true) => {
    const p = g.attributes.position
    if (!g.attributes.spot) g.setAttribute('spot', new THREE.BufferAttribute(new Float32Array(p.count * 2).fill(-1), 2))
    const mesh = new THREE.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = shadow
    parent.add(mesh)
    return mesh
  }
  const turned = (profile, n = 160) => new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(PI / 2)
  const bolt = (r, a, z, size = 0.1, m = brass) => add(new THREE.SphereGeometry(size, 18, 12).scale(1, 1, 0.6).translate(...polar(r, a), z), m)
  const rounded = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, PI / 2, PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, PI, PI * 1.5); return s }
  const slab = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 12 })

  // --- the frame: a brass rim outside and inside, a dark channel between them, a deep dark bowl behind
  add(turned([[4.9, -0.5], [4.98, 0.12], [5.04, 0.26], [5.14, 0.3], [5.2, 0.24], [5.24, 0.3], [5.5, 0.3], [5.66, 0.1], [5.7, -0.6]].reverse()), old)
  add(turned([[4.0, -0.9], [4.02, 0.02], [4.07, 0.16], [4.17, 0.18], [4.26, 0.08], [4.3, -0.5]].reverse()), old)
  add(turned([[4.2, -0.42], [5.0, -0.42]].reverse()), iron)
  add(turned([[0, -4.3], [1.6, -4.2], [2.7, -3.8], [3.5, -3], [4.05, -1.6], [4.12, -0.6]].reverse()), back)
  for (let i = 0; i < 24; i++) {
    const a = i * 15 + 7.5
    const rib = new THREE.BoxGeometry(2.3, i % 2 ? 0.05 : 0.11, 0.24, 1, 1, 1).rotateY(0.62).translate(2.75, 0, -3.5).rotateZ(a * RAD)
    add(rib, back)
  }
  add(turned([[1.42, -4.2], [1.42, -4.02], [1.5, -3.96], [1.6, -4.02], [1.6, -4.2]].reverse()), iron)
  for (let i = 0; i < 36; i++) if (![30, 150, 270].some(a => abs(((i * 10 + 5 - a + 540) % 360) - 180) < 15)) bolt(5.37, i * 10 + 5, 0.3, 0.075)

  // --- three gauges
  const gauges = {}
  const lamps = []
  for (const [name, [angle, painted]] of Object.entries(PLACES)) {
    const turn = ring === 'turned' ? (name === 'cpu' ? 0 : angle - 90) : 0
    const holder = new THREE.Group()
    holder.position.set(...polar(name === 'cpu' ? 4.12 : 3.9, angle), name === 'cpu' ? 0.6 : 0.3)
    holder.rotation.z = turn * RAD
    group.add(holder); holder.updateMatrixWorld()
    const W = 1.22; const H = 0.95
    const place = g => g.applyMatrix4(holder.matrixWorld)
    const frame = rounded(W, H, 0.16); frame.holes.push(rounded(W - 0.19, H - 0.17, 0.08))
    add(place(slab(frame, 0.34, 0.07).translate(0, 0, 0.1)), brass)
    add(place(slab(rounded(W - 0.04, H - 0.04, 0.14), 1.2, 0.02).translate(0, 0, -1.2)), iron)
    for (const x of [-1, 1]) for (const y of [-1, 1]) add(place(new THREE.SphereGeometry(0.085, 16, 12).scale(1, 1, 0.7).translate(x * (W - 0.1), y * (H - 0.09), 0.52)), brass)
    const face = display((H - 0.15) / (W - 0.17))
    const screen = add(place(new THREE.PlaneGeometry(2 * (W - 0.17), 2 * (H - 0.15)).translate(0, 0, 0.12)), new THREE.MeshBasicMaterial({ map: face.map, toneMapped: false }), group, false)

    // the name plate keeps the lettering of the picture
    const plate = slab(rounded(0.84, 0.235, 0.06), 0.2, 0.05)
    const p = plate.attributes.position; const spot = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) { spot[i * 2] = (painted + p.getX(i) * 102) / 1254; spot[i * 2 + 1] = (533 - p.getY(i) * 102) / 1254 }
    plate.setAttribute('spot', new THREE.BufferAttribute(spot, 2))
    add(place(plate.translate(0, H + 0.15, 0.34)), label)

    // the gauge grows out of both sides of the number, along the frame
    const from = ring === 'turned' ? 17.5 : name === 'cpu' ? 17.5 : 17
    const uniforms = { level: { value: 0.4 }, color: { value: new THREE.Color() }, time: { value: 0 }, dark: { value: 0 } }
    const mats = []
    for (const dir of [-1, 1]) {
      const a = t => angle + dir * (from + (SPAN - from) * t)
      add(new THREE.BoxGeometry(0.86, 0.16, 0.62).translate(4.63, 0, 0.02).rotateZ(a(1.012) * RAD), brass)
      bolt(4.42, a(1.012), 0.35, 0.07); bolt(4.84, a(1.012), 0.35, 0.07)
      if (ring === 'blades') {
        for (let i = 0; i < BLADES; i++) {
          const shape = new THREE.Shape(); [[4.3, 0], [4.42, 0.15], [4.6, 0.13], [4.66, 0.19], [4.72, 0.13], [4.86, 0.16], [5.02, 0], [4.86, -0.16], [4.72, -0.13], [4.66, -0.19], [4.6, -0.13], [4.42, -0.15]].forEach(([x, y], k) => k ? shape.lineTo(x, y) : shape.moveTo(x, y))
          for (const [core, k] of [[0, 1], [1, 0.62]]) {
            const m = new THREE.MeshBasicMaterial()
            add(slab(shape, 0.1, 0.04).translate(-4.66, 0, 0.02 + core * 0.1).scale(k + 0.12 * core, k, 1).translate(4.66, 0, 0).rotateZ(a((i + 0.55) / BLADES) * RAD), m, group, false)
            mats.push([m, (i + 0.5) / BLADES, core])
          }
        }
      } else {
        // a bent tube: u runs along it away from the number, v across it
        const tube = (r, flat, m) => {
          const N = 90; const K = 18; const pos = []; const uv = []; const index = []
          for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) {
            const b = k / K * PI; const [x, y] = polar(4.64 - r * cos(b), a(i / N))
            pos.push(x, y, r * sin(b) * flat); uv.push(i / N, k / K)
            if (i < N && k < K) { const o = i * (K + 1) + k; dir > 0 ? index.push(o, o + 1, o + K + 1, o + 1, o + K + 2, o + K + 1) : index.push(o, o + K + 1, o + 1, o + 1, o + K + 1, o + K + 2) }
          }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals()
          return add(g, m, group, false)
        }
        tube(0.29, 1, new THREE.ShaderMaterial({
          uniforms,
          side: THREE.DoubleSide,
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
        tube(0.345, 1, new THREE.MeshPhysicalMaterial({ color: 0, roughness: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.7 }))
        for (const t of [0.25, 0.5, 0.75]) add(new THREE.TorusGeometry(0.36, 0.035, 10, 28, PI).rotateX(PI / 2).translate(4.64, 0, 0).rotateZ(a(t) * RAD), brass)
      }
      // little marks on the inner rim
      for (let i = 0; i <= 10; i++) add(new THREE.BoxGeometry(i % 5 ? 0.09 : 0.17, 0.03, 0.03).translate(4.12, 0, 0.2).rotateZ(a(i / 10 * 0.98) * RAD), iron)
    }
    const glows = [-1, 1].map(dir => { const l = new THREE.PointLight(0xffffff, 1, 6, 2); l.position.set(...polar(4.3, angle + dir * 30), 1); group.add(l); return l })
    const own = new THREE.PointLight(0xffffff, 1, 5, 2); own.position.copy(holder.position).setZ(1.3); group.add(own)
    lamps.push(uniforms)
    gauges[name] = {
      at: holder.position.clone().setZ(0.65),
      half: new THREE.Vector3(cos(turn * RAD), sin(turn * RAD), 0).multiplyScalar(W - 0.25),
      up: new THREE.Vector3(-sin(turn * RAD), cos(turn * RAD), 0).multiplyScalar(H - 0.25),
      hot: 0,
      set (temp) {
        const [, , warm, hot] = RANGE[name]; this.hot = smooth(0.55, 0.9, (temp - warm) / (hot - warm))
        const color = heatColor(name, temp); const level = min(1, max(0.06, fullness(name, temp)))
        uniforms.level.value = level; uniforms.color.value.copy(color)
        for (const [m, t, core] of mats) { const on = smooth(t - 0.06, t + 0.03, level); m.color.copy(color).lerp(new THREE.Color(1, 1, 1), 0.2 * on * core).multiplyScalar(0.03 + 0.02 * core + (0.75 + 0.6 * core) * on) }
        for (const l of glows) { l.color.copy(color); l.intensity = 2.2 * level + 0.4 }
        own.color.copy(color); own.intensity = 0.8
        face.show(temp, color)
      },
      screen
    }
  }
  measure(group)

  // --- the servitor: skull, breathing canisters, cog halo, antennas, loose cables, a purity seal
  const skull = await buildSkull({ art })
  const head = new THREE.Group(); head.add(skull.group); group.add(head)
  const S = 1.24
  skull.group.scale.setScalar(S)
  const part = (g, m) => add(g, m, skull.group)
  for (const side of [-1, 1]) {
    const drum = new THREE.LatheGeometry([[0, 0.3], [0.41, 0.3], [0.42, 0.46], [0.5, 0.48], [0.53, 0.44], [0.54, 0.3], [0.51, 0.26], [0.51, 0.08], [0.54, 0.04], [0.54, -0.4], [0.4, -0.5], [0, -0.52]].reverse().map(([r, z]) => new THREE.Vector2(r, z)), 56).rotateX(PI / 2)
    const seat = new THREE.Matrix4().compose(new THREE.Vector3(side * 1.5, -1.16, 0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, side * 0.62, 0)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.92))
    part(drum.applyMatrix4(seat), loose.steel)
    for (let i = -3; i <= 3; i++) part(new THREE.BoxGeometry(0.05, 2 * sqrt(0.16 - (i * 0.11) ** 2), 0.12).translate(i * 0.11, 0, 0.38).applyMatrix4(seat), loose.steel)
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.5, -1.5, 0.3], [1.35, -1.85, 0.2], [0.9, -1.85, 0], [0.5, -1.45, -0.3]].map(([x, y, z]) => new THREE.Vector3(side * x, y, z))), 40, 0.11, 12), loose.copper)
  }
  const cog = new THREE.Shape(); const TEETH = 18
  for (let i = 0; i < TEETH; i++) for (const [r, o] of [[1.98, 0], [1.98, 0.42], [2.24, 0.52], [2.24, 0.86]]) { const a = (i + o) / TEETH * 2 * PI; i + o ? cog.lineTo(r * cos(a), r * sin(a)) : cog.moveTo(r * cos(a), r * sin(a)) }
  const hole = new THREE.Path(); hole.absarc(0, 0, 1.72, 0, 2 * PI, true); cog.holes.push(hole)
  part(slab(cog, 0.16, 0.05).translate(0, 0.16, -1.15), loose.brass)
  for (const [x, z, h, lean] of [[-1.42, -1.1, 1.5, 0.1], [-1.62, -0.9, 1.05, 0.16]]) {
    const at = (g, y) => g.translate(0, y, 0).rotateZ(lean).translate(x, 0.5, z)
    part(at(new THREE.CylinderGeometry(0.02, 0.045, h, 10), h / 2), loose.steel); part(at(new THREE.SphereGeometry(0.06, 14, 10), h), loose.brass); part(at(new THREE.CylinderGeometry(0.09, 0.12, 0.28, 14), 0.05), loose.brass)
  }
  part(new THREE.CylinderGeometry(0.62, 0.42, 0.36, 40).translate(0, -1.2, -0.55), loose.steel)
  part(new THREE.CylinderGeometry(0.46, 0.34, 0.3, 40).translate(0, -1.48, -0.55), loose.brass)

  const cables = []
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 2 * PI + 0.35; const long = [0.85, 0.65, 1.0, 0.75, 1.1, 0.7, 0.95, 0.8, 0.6][i]; const r = [0.075, 0.05, 0.065][i % 3]
    const N = 34; const path = t => new THREE.Vector3(cos(a) * (0.27 + 0.2 * t), -1.55 - long * t, -0.55 + sin(a) * (0.27 + 0.16 * t))
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(path)), N, r, 10)
    const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, u.getX(k) * long * 60)
    const mesh = part(g, i % 3 === 1 ? loose.copper : loose.rubber)
    const tip = part(new THREE.CylinderGeometry(r * 1.5, r * 0.5, 0.2, 12).translate(...path(1.03).toArray()), loose.brass)
    cables.push({ long, phase: i * 1.7, parts: [mesh, tip].map(m => ({ m, rest: m.geometry.attributes.position.array.slice() })) })
  }
  const paper = document.createElement('canvas'); paper.width = 96; paper.height = 320
  { const c = paper.getContext('2d'); c.fillStyle = '#c9b184'; c.fillRect(0, 0, 96, 320); c.fillStyle = 'rgba(70,40,15,.25)'; c.fillRect(0, 0, 6, 320); c.fillRect(90, 0, 6, 320); c.fillStyle = '#33200f'; for (let y = 70, i = 0; y < 300; y += 15, i++) for (let x = 14; x < 78;) { const w = 5 + (i * 7 + x * 3) % 12; c.fillRect(x, y, min(w, 82 - x), 4); x += w + 5 } }
  const text = new THREE.CanvasTexture(paper); text.colorSpace = THREE.SRGBColorSpace
  const strips = [[1.6, 0.1, 0.95], [1.76, -0.12, 0.75]].map(([x, tilt, long]) => { const m = part(new THREE.PlaneGeometry(0.3, long, 1, 12).translate(0, -long / 2, 0).rotateZ(tilt).translate(x, -1.62, 0.62 - x * 0.1), new THREE.MeshStandardMaterial({ map: text, side: THREE.DoubleSide, roughness: 0.9 })); return { long, phase: x * 9, parts: [{ m, rest: m.geometry.attributes.position.array.slice() }], top: -1.62 } })
  part(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 24).rotateX(PI / 2).translate(1.66, -1.6, 0.56), new THREE.MeshPhysicalMaterial({ color: 0x8e1410, roughness: 0.35, clearcoat: 0.5 }))

  // --- its gaze: a fan of light that sweeps over the number it is reading
  const eye = new THREE.Vector3(0.99, -0.21, 1.42)
  const light = { time: { value: 0 }, power: { value: 1 }, color: { value: new THREE.Color(0x46c8ff) } }
  const fan = new THREE.BufferGeometry(); fan.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); fan.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); fan.setIndex([0, 1, 2, 1, 3, 2])
  const beam = new THREE.Mesh(fan, new THREE.ShaderMaterial({
    uniforms: light, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 v; varying vec3 q; void main(){ v = uv; q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; varying vec3 q; uniform float time, power; uniform vec3 color; ${LIQUID}
      void main(){ float dust = .55 + .9 * noise(q * 3.2 + vec3(0., -time * .5, time * .3)); float edge = smoothstep(0., .12, v.x) * smoothstep(1., .88, v.x);
        float a = (.75 * pow(1. - v.y, 1.4) + .16) * dust * edge + .5 * exp(-(1. - v.y) * 30.);
        gl_FragColor = vec4(color * a * power, 1.); }`
  }))
  beam.frustumCulled = false; group.add(beam)
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: beam.material.vertexShader, fragmentShader: 'varying vec2 v; varying vec3 q; uniform float power; uniform vec3 color; void main(){ float y = abs(v.y - .5) * 2.; float a = (exp(-y * y * 60.) * 1.2 + .16 * exp(-y * y * 5.)) * smoothstep(0., .08, v.x) * smoothstep(1., .92, v.x); gl_FragColor = vec4(mix(color, vec3(1.), exp(-y * y * 120.) * .7) * a * power, 1.); }' }))
  group.add(line)
  const spill = new THREE.PointLight(0x46c8ff, 0, 5, 2); group.add(spill)
  const lift = new THREE.PointLight(0x2f7dff, 14, 9, 2); lift.position.set(0, -0.4, -3.2); group.add(lift)          // cold light in the bowl, so the head stands out

  const CALM = new THREE.Color(0x46c8ff); const ANGRY = new THREE.Color(0xff2a10)
  const ORDER = [null, 'liquid', 'gpu', 'cpu']
  const HOLD = 2.5                                                // seconds on each
  const BEAT = 2 * PI / (HOLD * ORDER.length)                     // all swaying fits a whole number of times into one round
  const pose = name => {
    if (!name) return [0, 0]
    const g = gauges[name].at
    return [name === 'cpu' ? -0.1 : 0.56 * Math.sign(g.x), name === 'cpu' ? 0.4 : -0.3]
  }
  function frame (time, only) {                                   // everything follows from the time, so a clip is repeatable
    const step = Math.floor(time / HOLD); const t = time - step * HOLD
    const now = only !== undefined ? only : ORDER[step % 4]; const last = only !== undefined ? only : ORDER[(step + 3) % 4]
    const k = smooth(0, 0.75, t); const over = 0.06 * sin(min(1, t / 1.1) * PI) * (1 - k * 0.4)
    const [a, b] = [pose(last), pose(now)]
    const yaw = a[0] + (b[0] - a[0]) * (k + over); const pitch = a[1] + (b[1] - a[1]) * (k + over)
    head.position.set(0.12 * sin(time * BEAT) + yaw * 0.18, 0.2 + 0.13 * sin(time * BEAT * 2) - pitch * 0.25, 0.35 + 0.1 * sin(time * BEAT + 2))
    head.rotation.set(pitch + 0.02 * sin(time * BEAT * 2 + 1), yaw + 0.03 * sin(time * BEAT), 0.035 * sin(time * BEAT + 1) - yaw * 0.12)
    skull.iris.look.value.set(yaw * 0.8, -pitch * 0.8); skull.pupil.look.value.copy(skull.iris.look.value)
    for (const { long, phase, parts, top = -1.55 } of [...cables, ...strips]) {
      for (const { m, rest } of parts) {
        const p = m.geometry.attributes.position
        for (let i = 0; i < p.count; i++) { const f = max(0, top - rest[i * 3 + 1]) / long; const w = f * f * 0.16; p.setXYZ(i, rest[i * 3] + w * sin(time * BEAT * 3 + phase - f) - yaw * 0.3 * f * f, rest[i * 3 + 1], rest[i * 3 + 2] + w * 0.7 * cos(time * BEAT * 2 + phase) + f * long * Math.tan(pitch)) }
        p.needsUpdate = true
      }
    }
    for (const u of lamps) u.time.value = time
    const on = now ? (only !== undefined ? 1 : smooth(0.55, 0.8, t) * smooth(HOLD, HOLD - 0.25, t)) : 0
    const upset = now ? gauges[now].hot * smooth(0.6, 1, only !== undefined ? 1 : t) * (only !== undefined ? 1 : smooth(HOLD, HOLD - 0.3, t)) : 0      // a bad reading turns its eyes red
    skull.iris.hot.value = skull.pupil.hot.value = upset
    for (const c of [light.color.value, spill.color, skull.lamp.color, skull.inner.color]) c.copy(CALM).lerp(ANGRY, upset)
    beam.visible = line.visible = on > 0; spill.intensity = 2.5 * on
    if (on) {
      const g = gauges[now]; head.updateMatrixWorld(true)
      const from = skull.group.localToWorld(eye.clone()); const sweep = only !== undefined ? 0.25 : cos((t - 0.6) * 3.4)
      const mid = g.at.clone().addScaledVector(g.up, sweep)
      const dir = g.half.clone().normalize()
      const p = fan.attributes.position
      ;[from.clone().addScaledVector(dir, -0.1), from.clone().addScaledVector(dir, 0.1), mid.clone().sub(g.half), mid.clone().add(g.half)].forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z)); p.needsUpdate = true
      line.position.copy(mid).setZ(mid.z + 0.1); line.scale.set(g.half.length() * 2, 0.42, 1); line.rotation.z = Math.atan2(dir.y, dir.x)
      spill.position.copy(mid).setZ(1.2)
      light.power.value = on * (0.9 + 0.1 * sin(time * 31)); light.time.value = time
    }
    return now
  }
  return { group, skull, gauges, frame }
}

export { studio }
