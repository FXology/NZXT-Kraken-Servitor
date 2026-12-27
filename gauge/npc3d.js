// Greybox test: three big cylinders with liquid, and a little servo skull that lives between
// them. The skull is only simple shapes for now. How it behaves is in npc.js.

import * as THREE from 'three'
import { createNpc, project, TUBE, EYE } from './npc.js'
import { drawDigits } from './digits.js'
import { RANGE, heatColor, fullness } from './parts3d.js'

const { PI, abs, min, max, sin, cos, exp, hypot, atan2, random, round } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const rnd = (a, b) => a + random() * (b - a)
const NAMES = ['liquid', 'gpu', 'cpu']
const BLUE = new THREE.Color(0x35c8ff); const RED = new THREE.Color(0xff2a10)
const FONT = '"Saira", system-ui, sans-serif'

export async function createNpcScene (canvas) {
  await document.fonts?.load(`700 40px ${FONT}`).catch(() => {})
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(1); renderer.autoClear = false
  renderer.shadowMap.enabled = true
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d12)
  const camera = new THREE.PerspectiveCamera(2 * atan2(5, hypot(EYE.y, EYE.z)) * 180 / PI, 1, 1, 60)
  camera.position.set(0, EYE.y, EYE.z); camera.lookAt(0, 0, 0)

  const grey = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, flatShading: true, ...more })
  const mesh = (geo, mat, parent = scene, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m }
  const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return { pen: c.getContext('2d'), map, w, h } }

  // ------------------------------------------------------------------ the room

  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-4, 9, 11); key.castShadow = true
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 }); Object.assign(key.shadow, { bias: -0.001, normalBias: 0.04, radius: 5 })
  scene.add(key, new THREE.HemisphereLight(0x9fb2d8, 0x20222a, 0.9))
  const tiles = paper(256, 256); tiles.pen.fillStyle = '#3a3f4b'; tiles.pen.fillRect(0, 0, 256, 256); tiles.pen.strokeStyle = '#2a2e38'; tiles.pen.lineWidth = 8; tiles.pen.strokeRect(0, 0, 256, 256)
  tiles.map.wrapS = tiles.map.wrapT = THREE.RepeatWrapping; tiles.map.repeat.set(12, 12)
  mesh(new THREE.PlaneGeometry(30, 30), grey(0xffffff, { map: tiles.map })).position.z = -5

  // ------------------------------------------------------------------ the three cylinders

  const [LOW, HIGH] = TUBE.glass; const R = TUBE.r
  const curved = (r, h, arc, y) => new THREE.CylinderGeometry(r, r, h, 32, 1, true, -arc / 2, arc).translate(0, y, 0)
  const brain = createNpc(); const { me } = brain
  const body = new THREE.CylinderGeometry(R - 0.09, R - 0.09, 1, 48, 24).translate(0, 0.5, 0)
  const tubes = brain.tubes.map((t, i) => {
    const group = new THREE.Group(); group.position.x = t.x; scene.add(group)
    const front = new THREE.Group(); front.rotation.y = atan2(-t.x, EYE.z); group.add(front)      // the number and the name turn towards you
    mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.6, 32).translate(0, HIGH + 0.3, 0), grey(0x7d828d), group)
    mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.16, 2.4, 32).translate(0, LOW - 1.2, 0), grey(0x7d828d), group)
    const u = { color: { value: new THREE.Color() }, level: { value: 0 }, tilt: { value: new THREE.Vector2() }, chop: { value: 0 }, time: { value: 0 }, seed: { value: i * 7.3 }, scan: { value: new THREE.Vector2() }, eye: { value: new THREE.Color() } }
    const wave = 'float top(vec2 p){ float s = level + dot(tilt, p) + chop * .09 * sin(p.x * 5. + time * 9.) * cos(p.y * 4. - time * 7.) + .012 * sin(p.x * 4. + time * 2.); return clamp(s, -3.2, 1.98); }'
    const liquid = mesh(body, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, vertexShader: `uniform float level, chop, time; uniform vec2 tilt; varying vec3 p, n, e; varying float s; ${wave}
        void main(){ p = position; s = top(p.xz); p.y = mix(${LOW.toFixed(2)}, s, position.y); n = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(p, 1.); e = -v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 color; uniform float time, seed; varying vec3 p, n, e; varying float s;
        float hash(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1)) + seed) * 43758.5); }
        void main(){ vec3 N = normalize(n); float f = abs(dot(N, normalize(e))); bool cap = p.y > s - .002 && N.y > .7; float a = atan(p.x, p.z);
          vec2 q = vec2(a * 5., p.y * 3. - time * .9); vec2 c = floor(q); vec2 d = fract(q) - .5 - .25 * vec2(hash(c) - .5, hash(c + 9.) - .5); float b = step(.82, hash(c + 3.)) * smoothstep(.16, .1, length(d));
          vec3 k = color * (.45 + .55 * f) * (1. + .9 * exp(-(s - p.y) * 5.)) + color * b * .6;
          gl_FragColor = cap ? vec4(color * 1.5 + .12, .9) : vec4(k, .8);
          #include <colorspace_fragment>
        }`
    }), group, false)
    liquid.renderOrder = 1; liquid.frustumCulled = false
    const glass = mesh(new THREE.CylinderGeometry(R, R, HIGH - LOW, 48, 1, true).translate(0, (HIGH + LOW) / 2, 0), new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, vertexShader: 'varying vec3 p, n, e; void main(){ p = position; n = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(p, 1.); e = -v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: `uniform vec2 scan; uniform vec3 eye; varying vec3 p, n, e;
        void main(){ vec3 N = normalize(n); float f = 1. - abs(dot(N, normalize(e))); float shine = smoothstep(.05, 0., abs(N.x + .62)) * .35 + smoothstep(.02, 0., abs(N.x - .7)) * .25;
          float d = p.y - scan.x; float line = scan.y * (exp(-abs(d) * 38.) * 1.3 + (d > 0. ? exp(-d * 2.4) * .3 : 0.) * (.75 + .25 * sin(p.y * 60.)));
          float a = f * f * .4 + shine; vec3 c = vec3(.75, .85, 1.) * a + eye * line; gl_FragColor = vec4(c / max(a + line, .001), min(1., a + line));
          #include <colorspace_fragment>
        }`
    }), group, false)
    glass.renderOrder = 3
    const plate = paper(512, 384); const arc = 1.72
    const number = mesh(curved(R + 0.02, 384 / 512 * arc * (R + 0.02), arc, TUBE.number), new THREE.MeshBasicMaterial({ map: plate.map }), front, false); number.renderOrder = 2
    const name = paper(512, 128); name.pen.fillStyle = '#e9edf5'; name.pen.font = `700 104px ${FONT}`; name.pen.textAlign = 'center'; name.pen.textBaseline = 'middle'; name.pen.fillText(t.name, 256, 70)
    mesh(curved(R + 0.115, 0.56, 0.56 * 4 / (R + 0.115), HIGH + 0.3), new THREE.MeshBasicMaterial({ map: name.map, transparent: true }), front, false).renderOrder = 2
    const lamp = new THREE.PointLight(0xffffff, 14, 7, 1.8); lamp.position.set(0, 0.2, 1.7); group.add(lamp)
    return { ...t, key: NAMES[i], group, u, plate, lamp, shown: null, text: '' }
  })

  // ------------------------------------------------------------------ the skull, only simple shapes

  const skull = new THREE.Group(); skull.scale.setScalar(1.2); skull.rotation.order = 'YXZ'; scene.add(skull)
  const bone = grey(0xcfc9ba); const dark = grey(0x14151a); const steel = grey(0x5c626e, { metalness: 0.3 })
  mesh(new THREE.IcosahedronGeometry(0.6, 2).scale(1, 0.94, 1.12).translate(0, 0.14, -0.08), bone, skull)
  mesh(new THREE.CylinderGeometry(0.4, 0.27, 0.42, 7).scale(1, 1, 0.8).translate(0, -0.3, 0.26), bone, skull)
  mesh(new THREE.BoxGeometry(0.92, 0.12, 0.2).translate(0, 0.27, 0.42), bone, skull)                                             // brow
  mesh(new THREE.ConeGeometry(0.09, 0.17, 3).translate(0, -0.17, 0.59), dark, skull, false)                                       // nose
  for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(0.075, 0.12, 0.06).translate((i - 2) * 0.09, -0.52, 0.5 - abs(i - 2) * 0.02), bone, skull)
  const jaw = new THREE.Group(); jaw.position.set(0, -0.42, 0.02); skull.add(jaw)
  mesh(new THREE.BoxGeometry(0.5, 0.13, 0.48).translate(0, -0.22, 0.24), bone, jaw)
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.075, 0.09, 0.06).translate((i - 1.5) * 0.095, -0.13, 0.46), bone, jaw)
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 8).rotateZ(PI / 2).translate(s * 0.6, 0.02, -0.02), steel, skull)
  mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.42, 5).translate(-0.6, 0.32, -0.05), steel, skull)
  const tip = mesh(new THREE.SphereGeometry(0.05, 8, 6).translate(-0.6, 0.55, -0.05), new THREE.MeshBasicMaterial(), skull, false)
  const eyes = [[0.26, 0.04, 0.5, 0.27], [-0.25, 0.04, 0.5, 0.17]].map(([x, y, z, r]) => {                                        // a big lens and a small eye
    const eye = new THREE.Group(); eye.position.set(x, y, z); skull.add(eye)
    mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.16, 14).rotateX(PI / 2), r > 0.2 ? steel : dark, eye)
    const lens = mesh(new THREE.CircleGeometry(r * 0.82, 24).translate(0, 0, 0.085), new THREE.MeshBasicMaterial(), eye, false)
    const pupil = mesh(new THREE.CircleGeometry(r * 0.36, 16).translate(0, 0, 0.09), new THREE.MeshBasicMaterial({ color: 0x04121c }), eye, false)
    const glint = mesh(new THREE.CircleGeometry(r * 0.13, 10).translate(0, 0, 0.095), new THREE.MeshBasicMaterial({ color: 0xffffff }), eye, false)
    const lid = mesh(new THREE.PlaneGeometry(2 * r, 2 * r).translate(0, r, 0), new THREE.MeshStandardMaterial({ color: 0x3a3e48, roughness: 0.8 }), eye, false); lid.position.z = 0.1
    return { eye, lens, pupil, glint, lid, r }
  })
  const lampEye = new THREE.PointLight(0xffffff, 3, 3.5, 1.8); lampEye.position.set(0.2, 0, 1.1); skull.add(lampEye)
  const cables = [[-0.22, -0.36, -0.3, 6], [0.05, -0.4, -0.42, 8], [0.27, -0.36, -0.25, 5]].map(([x, y, z, n]) => ({ root: new THREE.Vector3(x, y, z), dots: Array.from({ length: n }, () => ({ p: new THREE.Vector3(), o: new THREE.Vector3() })), fresh: true }))
  const links = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 6), steel, 19); links.frustumCulled = false; links.castShadow = true; scene.add(links)

  // ------------------------------------------------------------------ the scanning beam: a real fan of light from the lens to the glass

  const RAYS = 28; const fanGeo = new THREE.BufferGeometry()
  fanGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 1) * 6 * 3), 3)); fanGeo.setAttribute('far', new THREE.BufferAttribute(new Float32Array((RAYS + 1) * 6), 1))
  const fanU = { color: { value: new THREE.Color() }, on: { value: 0 }, time: { value: 0 } }
  const fan = mesh(fanGeo, new THREE.ShaderMaterial({
    uniforms: fanU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float far; varying float f; void main(){ f = far; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 color; uniform float on, time; varying float f; void main(){ gl_FragColor = vec4(color * on * (.16 + .5 * pow(1. - f, 3.) + .12 * smoothstep(.93, 1., f)) * (.85 + .15 * sin(f * 40. - time * 30.)), 1.); }'
  }), scene, false); fan.frustumCulled = false; fan.renderOrder = 4
  function drawFan () {
    const b = me.beam; fan.visible = b.on > 0.02; if (!fan.visible) return
    const from = skull.localToWorld(new THREE.Vector3(0.26, 0.04, 0.62)); const x = TUBE.x[b.tube]; const mid = atan2(from.x - x, from.z); const P = fanGeo.attributes.position; const F = fanGeo.attributes.far
    const point = k => { const a = mid + (k / RAYS * 2 - 1) * 1.02; return [x + (R + 0.01) * sin(a), b.h, (R + 0.01) * cos(a)] }
    let n = 0
    for (let k = 0; k < RAYS; k++) for (const q of [[from.x, from.y, from.z, 0], [...point(k), 1], [...point(k + 1), 1]]) { P.setXYZ(n, q[0], q[1], q[2]); F.setX(n++, q[3]) }
    fanGeo.setDrawRange(0, n); P.needsUpdate = F.needsUpdate = true
  }

  // ------------------------------------------------------------------ dust, steam and cold breath

  const POOL = 140; const bits = []; const bitGeo = new THREE.InstancedBufferGeometry()
  bitGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); bitGeo.setIndex([0, 1, 2, 0, 2, 3])
  const where = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4); const how = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4); bitGeo.setAttribute('where', where); bitGeo.setAttribute('how', how)
  const cloud = mesh(bitGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader: 'attribute vec4 where, how; varying vec2 u; varying vec4 h; void main(){ u = position.xy; h = how; vec4 v = modelViewMatrix * vec4(where.xyz, 1.); v.xy += position.xy * where.w; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec2 u; varying vec4 h; void main(){ float r = length(u); gl_FragColor = vec4(h.rgb, h.a * smoothstep(1., .3, r)); }'
  }), scene, false); cloud.frustumCulled = false; cloud.renderOrder = 5
  const puff = b => { if (bits.length < POOL) bits.push({ age: 0, ...b }) }

  // ------------------------------------------------------------------ what it says, drawn flat on the screen

  const flat = new THREE.Scene(); const flatCam = new THREE.OrthographicCamera(-5, 5, 5, -5, -1, 1)
  const note = paper(768, 192); const bubble = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: note.map, transparent: true, depthTest: false })); flat.add(bubble)
  const tail = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, depthTest: false })); tail.frustumCulled = false; tail.renderOrder = -1; flat.add(tail)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false })); flat.add(ring); let knock = 1
  const talk = { text: '', w: 1, h: 0.9, x: 0, y: 3, show: 0, fresh: true }
  function write (text, big, color) {
    const { pen, w, h } = note; pen.clearRect(0, 0, w, h); pen.font = `800 118px ${FONT}`; const wide = min(w - 16, max(pen.measureText(text).width + 84, 150))
    const x = (w - wide) / 2; pen.fillStyle = '#fff'; pen.beginPath(); pen.roundRect(x, 10, wide, h - 20, 46); pen.fill(); pen.fillStyle = color; pen.beginPath(); pen.roundRect(x + 9, 19, wide - 18, h - 38, 38); pen.fill()
    pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(text, w / 2, h / 2 + 8, w - 60); note.map.needsUpdate = true
    talk.h = big ? 1.25 : 0.95; talk.w = talk.h * wide / h
  }
  function drawTalk (dt) {
    const b = me.bubble; const on = b.left > 0 && b.text
    if (on && (b.text !== talk.text || talk.red !== me.angry)) { talk.text = b.text; talk.red = me.angry; write(b.text, b.big, me.angry ? '#b3140a' : '#0c2c46') }
    if (on && talk.show < 0.05) talk.fresh = true
    talk.show += ((on ? 1 : 0) - talk.show) * (1 - exp(-dt * 16)); bubble.visible = tail.visible = talk.show > 0.35; if (!bubble.visible) return
    const s = project(me.pos); const r = 1.05 * s.k; const hw = talk.w / 2; const hh = talk.h / 2; let best = null; let least = 1e9
    for (let i = 0; i < 32; i++) {                               // the best free spot next to its head: inside the circle and not over the numbers
      const a = i / 32 * 2 * PI; let x = s.x + sin(a) * (r + hw); let y = s.y + cos(a) * (r + hh * 0.9)
      const room = 4.75; for (let k = 0; k < 6; k++) { const out = hypot(abs(x) + hw, abs(y) + hh) - room; if (out > 0) { const l = hypot(x, y) || 1; x -= x / l * out; y -= y / l * out } }
      const over = max(0, 1 - hypot((x - s.x) / (r + hw * 0.8), (y - s.y) / (r + hh * 0.6))); const cost = over * 14 + max(0, -0.6 - (y - hh)) * 8 + hypot(x - s.x, y - s.y) * 0.35 - (y - s.y) * 0.25 + (talk.fresh ? 0 : hypot(x - talk.x, y - talk.y) * 0.6)
      if (cost < least) { least = cost; best = { x, y } }
    }
    const k = talk.fresh ? 1 : 1 - exp(-dt * 9); talk.fresh = false; talk.x += (best.x - talk.x) * k; talk.y += (best.y - talk.y) * k
    const pop = talk.show; bubble.position.set(talk.x, talk.y, 0); bubble.scale.set(talk.h * note.w / note.h * pop, talk.h * pop, 1)
    const dx = s.x - talk.x; const dy = s.y - talk.y; const l = hypot(dx, dy) || 1; const reach = min(l - r * 0.75, hypot(dx, dy)); const P = tail.geometry.attributes.position
    P.setXYZ(0, talk.x - dy / l * 0.2, talk.y + dx / l * 0.2, 0); P.setXYZ(1, talk.x + dy / l * 0.2, talk.y - dx / l * 0.2, 0); P.setXYZ(2, talk.x + dx / l * max(0, reach), talk.y + dy / l * max(0, reach), 0); P.needsUpdate = true; tail.material.opacity = pop
  }

  // ------------------------------------------------------------------ every frame

  const eyeColor = new THREE.Color(); const v = new THREE.Vector3(); const w = new THREE.Vector3(); const up = new THREE.Vector3(0, 1, 0); const m4 = new THREE.Matrix4(); const q4 = new THREE.Quaternion(); let size = 0
  function run (dt) {
    for (const [i, t] of tubes.entries()) {
      const b = brain.tubes[i]
      if (b.temp == null) t.shown = null; else t.shown = t.shown == null ? b.temp : t.shown + (b.temp - t.shown) * (1 - exp(-dt * 2.5))
      const [, , warm, hot] = RANGE[t.key]; b.heat = t.shown == null ? 0 : max(0, (t.shown - warm) / (hot - warm)); b.y = -0.42 + (t.shown == null ? 0 : 2.3 * clamp(fullness(t.key, t.shown)))
    }
    brain.step(dt)

    // cables hang and swing
    skull.position.set(me.pos.x, me.pos.y + brain.bob(), me.pos.z); skull.rotation.set(me.pitch.x, me.yaw.x, -me.roll.x); skull.updateMatrixWorld(true); let n = 0
    for (const c of cables) {
      const root = v.copy(c.root).applyMatrix4(skull.matrixWorld); const step = 0.13
      if (c.fresh || c.dots[0].p.distanceTo(root) > 1.5) { c.dots.forEach((d, k) => { d.p.copy(root); d.p.y -= k * step; d.o.copy(d.p) }); c.fresh = false }
      for (const d of c.dots) { w.copy(d.p); d.p.x += (d.p.x - d.o.x) * 0.93; d.p.y += (d.p.y - d.o.y) * 0.93 - 9 * dt * dt; d.p.z += (d.p.z - d.o.z) * 0.93; d.o.copy(w) }
      for (let r = 0; r < 4; r++) { c.dots[0].p.copy(root); for (let k = 1; k < c.dots.length; k++) { const a = c.dots[k - 1].p; const b = c.dots[k].p; w.subVectors(b, a).setLength(step); b.copy(a).add(w) } }
      if (me.sit) for (const d of c.dots) d.p.y = max(d.p.y, TUBE.top + 0.05)
      for (let k = 1; k < c.dots.length; k++) { const a = c.dots[k - 1].p; const b = c.dots[k].p; w.subVectors(b, a); const l = w.length() || 1e-4; q4.setFromUnitVectors(up, w.divideScalar(l)); links.setMatrixAt(n++, m4.compose(root.addVectors(a, b).multiplyScalar(0.5), q4, new THREE.Vector3(1, l * 1.1, 1))); v.copy(c.root).applyMatrix4(skull.matrixWorld) }
    }
    links.count = n; links.instanceMatrix.needsUpdate = true

    // puffs
    for (const f of brain.fx.splice(0)) {
      if (f.kind === 'ring') { knock = 0; const s = project(me.pos); ring.position.set(s.x, s.y, 0); continue }
      const at = f.to || f.from
      for (let i = 0; i < f.n; i++) { const a = rnd(0, 2 * PI); const s = f.kind === 'steam' ? 0.7 : 1; puff({ x: at.x, y: at.y - (f.to ? 0 : 0.6), z: at.z, vx: cos(a) * s, vy: sin(a) * s * 0.7 + 0.3, vz: rnd(-0.2, 0.8), size: 0.06, grow: f.kind === 'steam' ? 0.45 : 0.2, life: rnd(0.4, 0.9), c: [0.85, 0.88, 0.95], a: 0.5 }) }
    }
    if (me.blow) for (let i = 0; i < 2; i++) { v.set(0, -0.45, 0.7).applyMatrix4(skull.matrixWorld); w.set(rnd(-0.25, 0.25), rnd(-0.2, 0.25), 1).transformDirection(skull.matrixWorld); puff({ x: v.x, y: v.y, z: v.z, vx: w.x * 4.5, vy: w.y * 4.5, vz: w.z * 4.5, size: 0.07, grow: 0.6, life: rnd(0.35, 0.6), c: [0.6, 0.9, 1], a: 0.55 }) }
    if (me.angry && random() < dt * 9) { const t = tubes.reduce((a, b) => brain.tubes[b.i].heat > brain.tubes[a.i].heat ? b : a); puff({ x: t.x + rnd(-1, 1), y: TUBE.top + 0.1, z: rnd(0.4, 1), vx: rnd(-0.2, 0.2), vy: rnd(0.8, 1.5), vz: 0, size: 0.15, grow: 0.5, life: rnd(0.8, 1.4), c: [0.9, 0.85, 0.82], a: 0.35 }) }
    for (let i = bits.length; i--;) { const b = bits[i]; if ((b.age += dt) > b.life) { bits.splice(i, 1); continue } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const k = exp(-dt * 2); b.vx *= k; b.vy *= k; b.vz *= k; b.size += b.grow * dt }
    knock = min(1, knock + dt * 2.2)
  }

  function draw (dt, px) {
    if (px !== size) { size = px; renderer.setSize(px, px, false) }
    run(dt)
    eyeColor.copy(BLUE).lerp(RED, me.red); const power = clamp(me.power.x, 0, 1.2)
    jaw.rotation.x = 0.42 * me.jaw.x
    for (const e of eyes) { e.lens.material.color.copy(eyeColor).multiplyScalar(0.08 + 0.92 * power); const k = e.r * 0.42; e.pupil.position.set(me.eyeX.x * k, -me.eyeY.x * k, 0); e.pupil.scale.setScalar(clamp(1.55 - 0.55 * me.wide.x, 0.6, 1.5)); e.glint.position.set(me.eyeX.x * k + e.r * 0.2, -me.eyeY.x * k + e.r * 0.22, 0); e.lens.scale.setScalar(clamp(me.wide.x, 0.8, 1.15)); const shut = clamp(me.lid.x); e.lid.visible = shut > 0.03; e.lid.scale.y = -shut * 0.98 || -0.001; e.lid.position.y = e.r * 0.98 + 0 }
    tip.material.color.copy(eyeColor).multiplyScalar(0.3 + 0.7 * (sin(me.time * (me.angry ? 14 : 3)) > 0 ? power : 0)); lampEye.color.copy(eyeColor); lampEye.intensity = 3 * power * (1 - clamp(me.lid.x))
    for (const [i, t] of tubes.entries()) {
      const b = brain.tubes[i]; const color = t.shown == null ? new THREE.Color(0.05, 0.3, 0.05) : heatColor(t.key, t.shown); const u = t.u
      u.color.value.copy(color); u.level.value = b.y; u.tilt.value.set(b.wave.x.x, b.wave.z.x); u.chop.value = b.wave.chop; u.time.value = me.time; u.eye.value.copy(eyeColor); u.scan.value.set(me.beam.h, me.beam.tube === i ? me.beam.on : 0)
      t.lamp.color.copy(color); t.lamp.position.y = min(b.y, 1); t.lamp.intensity = b.heat > 0.8 ? 14 + 8 * sin(me.time * 7) : 11
      const text = t.shown == null ? '--' : String(round(options.fahrenheit ? t.shown * 1.8 + 32 : t.shown)); const css = `#${color.getHexString()}`
      if (t.text !== text + css) { t.text = text + css; const { pen, w, h, map } = t.plate; pen.fillStyle = '#05070a'; pen.fillRect(0, 0, w, h); pen.strokeStyle = '#8b919c'; pen.lineWidth = 14; pen.strokeRect(7, 7, w - 14, h - 14); drawDigits(pen, text, w / 2, h / 2, w - 60, h - 60, { lit: css, off: 'rgba(255,255,255,.045)', core: `#${color.clone().lerp(new THREE.Color(1, 1, 1), 0.45).getHexString()}`, glow: 26 }); map.needsUpdate = true }
    }
    fanU.color.value.copy(eyeColor); fanU.on.value = me.beam.on; fanU.time.value = me.time; drawFan()
    bits.forEach((b, i) => { where.setXYZW(i, b.x, b.y, b.z, b.size); const k = b.age / b.life; how.setXYZW(i, ...b.c, b.a * min(1, k * 8) * (1 - k)) }); bitGeo.instanceCount = bits.length; where.needsUpdate = how.needsUpdate = true
    drawTalk(dt); ring.visible = knock < 1; ring.scale.setScalar(0.4 + 2.2 * knock); ring.material.opacity = 0.7 * (1 - knock)
    renderer.clear(); renderer.render(scene, camera); renderer.clearDepth(); renderer.render(flat, flatCam)
  }

  const options = { fahrenheit: false }
  function set (stats) { NAMES.forEach((name, i) => { const s = stats?.[name]; brain.tubes[i].temp = Number.isFinite(s?.temp) ? s.temp : null; brain.tubes[i].load = clamp(s?.load || 0) }) }
  return { options, set, draw, run, brain, get mood () { return me.mood }, actions: brain.actions, do: brain.do }
}
