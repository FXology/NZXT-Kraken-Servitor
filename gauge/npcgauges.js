// The gauges for the greybox test, as simple shapes: a ring of liquid tubes with sections, or
// three big cylinders. Both give back the same things: per gauge its uniforms, its lamp and how
// to write its number, and for all of them the liquid level and where the scanning beam lands.

import * as THREE from 'three'
import { drawDigits } from './digits.js'
import { EYE } from './npcplaces.js'

const { PI, abs, min, max, sin, cos, atan2, sqrt, round } = Math
const FONT = '"Saira", system-ui, sans-serif'
const uniforms = seed => ({ color: { value: new THREE.Color() }, tilt: { value: new THREE.Vector2() }, chop: { value: 0 }, time: { value: 0 }, seed: { value: seed }, scan: { value: new THREE.Vector2() }, eye: { value: new THREE.Color() } })
const PASS = 'varying vec2 u; varying vec3 p, n, e; void main(){ u = uv; p = position; n = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(p, 1.); e = -v.xyz; gl_Position = projectionMatrix * v; }'
const digits = (pen, text, x, y, w, h, lit, core) => drawDigits(pen, text, x, y, w, h, { lit, core, off: 'rgba(255,255,255,.045)', glow: 26 })

// ------------------------------------------------------------------ the ring

const EACH = 4                                                     // sections on each side of a number

export function ringGauges ({ scene, mesh, grey, paper, place, options }) {
  const { r: R, half, plate: P, angle, mid, label } = place; const GLASS = 0.52; const LIQUID = 0.45
  const hole = [P.wide / 2 / R + 0.035, P.high / 2 / R + 0.035, P.high / 2 / R + 0.035]                                        // half of what a number plate takes from its arc
  const steel = grey(0x7d828d); const dark = grey(0x22262f)
  mesh(new THREE.TorusGeometry(4.88, 0.07, 8, 96), steel, scene, false).position.z = -0.1                                                     // the rim goes all the way round, also past the open top

  /** A plate that follows the ring: its outer edge exactly, its inner edge a little. x, y from -0.5 to 0.5. */
  const bend = (i, x, y) => {
    const along = i ? y * P.high : x * P.wide; const out = i ? 0.5 + (i === 1 ? x : -x) : 0.5 - y; const a = along / P.out; const b = along * 0.93; const curve = 6 - sqrt(36 - b * b)
    const across = P.out * cos(a) * out + (P.in - curve) * (1 - out); const side = P.out * sin(a) * out + b * (1 - out)
    return i === 0 ? [side, -across] : [i === 1 ? across : -across, side]
  }
  const tubes = label.map((name, i) => {
    const u = { ...uniforms(i * 7.3), fill: { value: new Array(EACH * 2).fill(0) }, lim: { value: Array.from({ length: EACH * 2 }, () => new THREE.Vector2()) } }
    const step = (half - hole[i]) / EACH; const start = mid[i] - half; const group = new THREE.Group(); scene.add(group)
    for (let k = 0; k < EACH * 2; k++) {                          // how low and how high each section reaches: its liquid rises between the two
      const s = k < EACH ? -1 : 1; const n = k % EACH; const ys = []
      for (let q = 0; q <= 6; q++) for (const r of [R - LIQUID, R + LIQUID]) ys.push(r * sin(mid[i] + s * (hole[i] + step * (n + q / 6))))
      u.lim.value[k].set(min(...ys), max(...ys))
    }
    const which = `float d = atan(p.y * ${cos(mid[i]).toFixed(6)} - p.x * ${sin(mid[i]).toFixed(6)}, p.x * ${cos(mid[i]).toFixed(6)} + p.y * ${sin(mid[i]).toFixed(6)}); float q = (abs(d) - ${hole[i].toFixed(5)}) / ${step.toFixed(5)}; if (q < 0. || q >= ${EACH}.) discard; int k = int(q) + (d > 0. ? ${EACH} : 0);`
    const liquid = (side, code) => new THREE.ShaderMaterial({
      uniforms: u, side, transparent: true, vertexShader: PASS, fragmentShader: `uniform vec3 color; uniform float time, seed, chop, fill[${EACH * 2}]; uniform vec2 tilt, lim[${EACH * 2}]; varying vec2 u; varying vec3 p, n, e;
        float hash(vec2 c){ return fract(sin(dot(c, vec2(41.3, 289.1)) + seed) * 43758.5); }
        void main(){ ${which} float f = fill[k]; if (f < .015) discard; float at = ${mid[i].toFixed(5)} + (d > 0. ? 1. : -1.) * (${hole[i].toFixed(5)} + (floor(q) + .5) * ${step.toFixed(5)});
          vec2 c = p.xy - ${R.toFixed(2)} * vec2(cos(at), sin(at)); float top = f > .985 ? 99. : mix(lim[k].x, lim[k].y, f) + (tilt.x * c.x * 1.6 + tilt.y * p.z * 1.6 + chop * .07 * sin(c.x * 9. + time * 9.) + .012 * sin(c.x * 7. + p.z * 5. + time * 2.4)) * smoothstep(0., .15, f) * smoothstep(1., .85, f);
          float below = top - p.y; if (below < 0.) discard; vec3 N = normalize(n); float face = abs(dot(N, normalize(e)));
          ${code}
          #include <colorspace_fragment>
        }`
    })
    const pipe = (r, a = 24) => new THREE.TorusGeometry(R, r, a, 110, half * 2).rotateZ(start)
    mesh(new THREE.RingGeometry(R - 0.6, R + 0.6, 60, 1, start - 0.02, half * 2 + 0.04), dark, group, false).position.z = -0.62
    const back = mesh(pipe(LIQUID), liquid(THREE.BackSide, 'gl_FragColor = vec4(color * mix(.55, 1.5, exp(-below * 6.)) + .1 * exp(-below * 6.), .95);'), group, false); back.renderOrder = 1
    const front = mesh(pipe(LIQUID), liquid(THREE.FrontSide, `vec2 g = vec2(p.x * 6., p.y * 6. - time * 1.3); vec2 b = floor(g); vec2 m = fract(g) - .5 - .3 * vec2(hash(b) - .5, hash(b + 9.) - .5); float bubble = step(.86, hash(b + 3.)) * smoothstep(.17, .1, length(m)) * smoothstep(.02, .1, below);
          gl_FragColor = vec4(color * (.5 + .55 * face) * (1. + .8 * exp(-below * 7.)) + color * bubble * .6, .8);`), group, false); front.renderOrder = 2
    const glass = mesh(pipe(GLASS), new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, vertexShader: PASS, fragmentShader: `uniform vec2 scan; uniform vec3 eye; varying vec2 u; varying vec3 p, n, e;
        void main(){ ${which} vec3 N = normalize(n); float f = 1. - abs(dot(N, normalize(e))); float shine = smoothstep(.09, 0., length(N.xy - vec2(-.3, .5))) * .3 + smoothstep(.06, .0, abs(length(p.xy) - ${(R + 0.26).toFixed(2)})) * .16 * step(0., p.z);
          float v = .5 ${place.turn[i] > 0 ? '+' : '-'} .5 * d / ${half.toFixed(5)}; float far = (v - scan.x) * ${(half * 2 * R).toFixed(3)}; float line = scan.y * (exp(-abs(far) * 24.) * 1.2 + exp(-abs(far) * 2.4) * .25);
          float a = f * f * .38 + shine; vec3 c = vec3(.75, .85, 1.) * a + eye * line; gl_FragColor = vec4(c / max(a + line, .001), min(1., a + line));
          #include <colorspace_fragment>
        }`
    }), group, false); glass.renderOrder = 4
    for (const s of [-1, 1]) for (let k = 0; k <= EACH; k++) {     // metal rings between the sections, a cap at the end
      const a = mid[i] + s * (hole[i] + step * k); const end = k === EACH; const c = mesh(new THREE.CylinderGeometry(end ? 0.62 : 0.56, end ? 0.62 : 0.56, end ? 0.2 : 0.08, 24), steel, group, false)
      c.position.set(R * cos(a), R * sin(a), 0); c.rotation.z = a
    }

    // the number plate: a bent box with a screen on it
    const frame = new THREE.Group(); group.add(frame); const edge = []
    for (const [ax, ay, bx, by] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let k = 0; k < 12; k++) edge.push(new THREE.Vector2(...bend(i, (ax + (bx - ax) * k / 12) / 2, (ay + (by - ay) * k / 12) / 2)))
    mesh(new THREE.ExtrudeGeometry(new THREE.Shape(edge), { depth: 1.15, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.55), steel, frame, false)
    const page = i ? paper(512, round(512 * P.high / (P.out - P.in))) : paper(600, round(600 * (P.out - P.in) / P.wide))
    const screen = new THREE.PlaneGeometry(1, 1, 16, 16); const pos = screen.attributes.position
    for (let k = 0; k < pos.count; k++) { const [x, y] = bend(i, pos.getX(k) * 0.93, pos.getY(k) * 0.93); pos.setXYZ(k, x, y, 0.665) }
    mesh(screen, new THREE.MeshBasicMaterial({ map: page.map }), frame, false).renderOrder = 3
    const lamp = new THREE.PointLight(0xffffff, 11, 6, 1.8); lamp.position.set(3.4 * cos(mid[i]), 3.4 * sin(mid[i]), 1.7); group.add(lamp)
    const write = (text, css, core) => {
      const { pen, w, h, map } = page; const head = i ? h * 0.2 : h * 0.19; pen.fillStyle = '#05070a'; pen.fillRect(0, 0, w, h); pen.fillStyle = '#dfe5ef'; pen.font = `800 ${head * 0.98}px ${FONT}`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(name, w / 2, head * 0.66)
      digits(pen, text, w / 2, head + (h - head) / 2, w - 56, h - head - 34, css, core); map.needsUpdate = true
    }
    const inward = [-cos(mid[i]), -sin(mid[i])]
    const move = (b, time) => { const k = -0.07 * b.bump * cos(time * 40); frame.position.set(inward[0] * k, inward[1] * k, 0) }        // shakes when the skull bumps into it
    return { u, lamp, write, move }
  })

  function level (i, full) {                                       // fills the sections one after another, and says where the liquid ends
    const list = tubes[i].u.fill.value; const whole = options.fill === 'end'; const up = place.turn[i] > 0
    for (let k = 0; k < EACH; k++) {                               // k counts away from the number
      const [low, high] = up ? [k, EACH + k] : [EACH + k, k]
      list[low] = whole ? full * EACH * 2 - (EACH - 1 - k) : full * EACH - k; list[high] = whole ? full * EACH * 2 - EACH - k : full * EACH - k
    }
    for (let k = 0; k < list.length; k++) list[k] = min(1, max(0, list[k]))
    const gap = hole[i] / half / 2; return whole ? full < 0.5 ? full * 2 * (0.5 - gap) : 0.5 + gap + (full * 2 - 1) * (0.5 - gap) : 0.5 + gap + full * (0.5 - gap)
  }
  function beam (i, v) {                                           // across the tube, or across the number plate
    const a = angle(i, v); const [c, s] = [cos(a), sin(a)]; const onPlate = abs(a - mid[i]) < hole[i]
    return k => { if (onPlate) { const r = P.in + (P.out - P.in) * (k + 1) / 2; return [r * c, r * s, 0.69] } const r = R + (GLASS + 0.01) * sin(k * PI / 2); return [r * c, r * s, (GLASS + 0.01) * cos(k * PI / 2)] }
  }
  return { tubes, level, beam }
}

// ------------------------------------------------------------------ three big cylinders

export function cylinderGauges ({ scene, mesh, grey, paper, place }) {
  const [LOW, HIGH] = place.glass; const R = place.r
  const curved = (r, h, arc, y) => new THREE.CylinderGeometry(r, r, h, 32, 1, true, -arc / 2, arc).translate(0, y, 0)
  const body = new THREE.CylinderGeometry(R - 0.09, R - 0.09, 1, 48, 24).translate(0, 0.5, 0)
  const tubes = place.x.map((x, i) => {
    const group = new THREE.Group(); group.position.x = x; scene.add(group)
    const front = new THREE.Group(); front.rotation.y = atan2(-x, EYE.z); group.add(front)      // the number and the name turn towards you
    mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.6, 32).translate(0, HIGH + 0.3, 0), grey(0x7d828d), group)
    mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.16, 2.4, 32).translate(0, LOW - 1.2, 0), grey(0x7d828d), group)
    const u = { ...uniforms(i * 7.3), level: { value: 0 } }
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
    const number = mesh(curved(R + 0.02, 384 / 512 * arc * (R + 0.02), arc, place.number), new THREE.MeshBasicMaterial({ map: plate.map }), front, false); number.renderOrder = 2
    const name = paper(512, 128); name.pen.fillStyle = '#e9edf5'; name.pen.font = `700 104px ${FONT}`; name.pen.textAlign = 'center'; name.pen.textBaseline = 'middle'; name.pen.fillText(place.label[i], 256, 70)
    mesh(curved(R + 0.115, 0.56, 0.56 * 4 / (R + 0.115), HIGH + 0.3), new THREE.MeshBasicMaterial({ map: name.map, transparent: true }), front, false).renderOrder = 2
    const lamp = new THREE.PointLight(0xffffff, 14, 7, 1.8); lamp.position.set(0, 0.2, 1.7); group.add(lamp)
    const write = (text, css, core) => { const { pen, w, h, map } = plate; pen.fillStyle = '#05070a'; pen.fillRect(0, 0, w, h); pen.strokeStyle = '#8b919c'; pen.lineWidth = 14; pen.strokeRect(7, 7, w - 14, h - 14); digits(pen, text, w / 2, h / 2, w - 60, h - 60, css, core); map.needsUpdate = true }
    const move = b => { u.level.value = b.y; lamp.position.y = min(b.y, 1) }
    return { u, lamp, write, move }
  })
  const level = (i, full) => -0.42 + 2.3 * full
  const beam = (i, v, from) => { const mid = atan2(from.x - place.x[i], from.z); return k => { const a = mid + k * 1.02; return [place.x[i] + (R + 0.01) * sin(a), v, (R + 0.01) * cos(a)] } }
  return { tubes, level, beam }
}
