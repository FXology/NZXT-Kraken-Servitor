// The gauge's skull as a real 3D model.
//
// The shape is a signed distance field sculpted on top of the picture, so every feature
// sits where it was painted. The picture then gives the bone its colour and fine relief.
// Units: 100 picture pixels. The origin is the picture's (628, 250), y is up, z faces you.

import * as THREE from 'three'

const { sqrt, min, max, abs, hypot, PI, sin, cos } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const BOX = [428, 48, 400, 390]                                  // where bone.webp sits in the picture
const LENS = [0.99, -0.21]
const EYE = [-0.89, -0.22]

const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
const smax = (a, b, k) => -smin(-a, -b, k)
function ball (x, y, z, cx, cy, cz, rx, ry, rz) {
  x -= cx; y -= cy; z -= cz
  const a = sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2)
  const b = sqrt((x / rx / rx) ** 2 + (y / ry / ry) ** 2 + (z / rz / rz) ** 2)
  return b < 1e-6 ? -min(rx, ry, rz) : a * (a - 1) / b
}
function bar (x, y, z, ax, ay, az, bx, by, bz, r0, r1 = r0) {
  const dx = bx - ax; const dy = by - ay; const dz = bz - az
  const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz))
  return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - r0 - (r1 - r0) * t
}

export function bone (px, y, z) {
  const right = px > 0
  const x = abs(px)
  let d = ball(x, y, z, 0, 0.18, -0.55, 1.71, 1.58, 1.95)                       // braincase
  d = smin(d, ball(x, y, z, 0, 0.42, 0.2, 1.38, 1.12, 1.14), 0.5)              // forehead
  d = smax(d, -(y + 0.72 + 0.12 * z), 0.35)                                     // flat underneath
  d = smax(d, -ball(x, y, z, 2.0, 0.22, 0.25, 0.42, 0.62, 0.75), 0.35)          // temple
  d = smin(d, ball(x, y, z, 0, -0.98, 0.66, 0.95, 0.95, 1.0), 0.28)             // upper jaw
  d = smin(d, bar(x, y, z, 1.22, -0.62, 0.86, 0.78, -0.98, 1.16, 0.2, 0.2), 0.22)   // cheek
  d = smin(d, bar(x, y, z, 1.2, -0.56, 0.86, 1.56, -0.55, 0.2, 0.19, 0.15), 0.24)
  d = smin(d, bar(x, y, z, 1.56, -0.55, 0.2, 1.6, -0.42, -0.95, 0.12, 0.1), 0.1)    // arch to the ear
  d = smin(d, bar(x, y, z, 1.4, -0.5, 0.72, 1.44, 0.12, 0.78, 0.15, 0.15), 0.26)   // outer rim of the socket
  if (right) {                                                                  // brows: the lens lifts the right one
    d = smin(d, bar(x, y, z, 0.2, 0.2, 1.32, 0.75, 0.5, 1.22, 0.15, 0.17), 0.2)
    d = smin(d, bar(x, y, z, 0.75, 0.5, 1.22, 1.45, 0.36, 0.72, 0.17, 0.14), 0.2)
    d = smax(d, -ball(x, y, z, LENS[0], LENS[1], 1.35, 0.64, 0.62, 0.95), 0.08)
  } else {
    d = smin(d, bar(x, y, z, 0.18, 0.17, 1.36, 0.8, 0.31, 1.27, 0.16, 0.19), 0.2)
    d = smin(d, bar(x, y, z, 0.8, 0.31, 1.27, 1.42, 0.12, 0.84, 0.19, 0.16), 0.32)
    d = smax(d, -ball(x, y, z, 0.93, -0.19, 1.35, 0.53, 0.37, 0.95), 0.1)       // eye socket
  }
  d = smin(d, bar(x, y, z, 0, 0.16, 1.38, 0, -0.1, 1.62, 0.17, 0.12), 0.14)     // bridge of the nose
  d = smin(d, bar(x, y, z, 0.16, -0.1, 1.44, 0.42, -0.72, 1.44, 0.1, 0.13), 0.12)   // sides of the nose
  d = smax(d, -ball(x, y, z, 0.165, -0.68, 1.6, 0.19, 0.26, 0.75), 0.05)         // nose holes
  d = smax(d, -ball(x, y, z, 0.06, -0.42, 1.6, 0.14, 0.34, 0.75), 0.05)
  d = smin(d, max(abs(x) - 0.012, abs(y + 0.6) - 0.34, z - 1.36, 1.0 - z), 0.05)     // the wall between them
  d = smin(d, ball(x, y, z, 0, -0.93, 1.6, 0.07, 0.07, 0.1), 0.1)
  d = smax(d, -ball(x, y, z, 1.02, -1.08, 1.5, 0.2, 0.3, 0.36), 0.18)           // hollow cheek
  d = smin(d, bar(x, y, z, 0.7, -1.2, 1.12, 0.74, -1.5, 1.05, 0.17, 0.13), 0.14)      // corners of the jaw
  d = smin(d, ball(x, y, z, 0.32, -1.26, 1.42, 0.2, 0.2, 0.16), 0.16)           // swelling over the tooth roots
  d = smax(d, -(y + 1.62 - 0.26 * clamp((0.62 - x) / 0.14)), 0.08)
  return d
}

// Surface nets: one vertex per crossed cell, one quad per crossed edge. Each vertex also learns
// how open its surroundings are (ao) and whether the painter could see it (seen).
function sculpt (sdf, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1; const ny = Math.ceil((y1 - y0) / h) + 1; const nz = Math.ceil((z1 - z0) / h) + 1
  const at = (i, j, k) => i + nx * (j + ny * k)
  const v = new Float32Array(nx * ny * nz).fill(NaN)
  const B = 4                                                     // skip blocks that are nowhere near the surface
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = sdf(x0 + (i + B / 2) * h, y0 + (j + B / 2) * h, z0 + (k + B / 2) * h)
    const near = abs(c) < h * B * 1.6
    for (let c2 = k; c2 < min(nz, k + B); c2++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) v[at(a, b, c2)] = near ? sdf(x0 + a * h, y0 + b * h, z0 + c2 * h) : c
  }
  const cell = new Int32Array(v.length).fill(-1)
  const points = []; const normals = []; const info = []; const index = []
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const c = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0
    for (let b = 0; b < 8; b++) { c[b] = v[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))]; if (c[b] < 0) inside++ }
    if (!inside || inside === 8) continue
    let n = 0; let px = 0; let py = 0; let pz = 0
    for (const [a, b] of edges) {
      if (c[a] < 0 === c[b] < 0) continue
      const t = c[a] / (c[a] - c[b])
      px += (a & 1) + t * ((b & 1) - (a & 1)); py += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); pz += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++
    }
    cell[at(i, j, k)] = points.length / 3
    const x = x0 + (i + px / n) * h; const y = y0 + (j + py / n) * h; const z = z0 + (k + pz / n) * h
    const e = 0.012
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z); let gy = sdf(x, y + e, z) - sdf(x, y - e, z); let gz = sdf(x, y, z + e) - sdf(x, y, z - e)
    const l = hypot(gx, gy, gz) || 1
    gx /= l; gy /= l; gz /= l
    let shut = 0
    for (const [s, w] of [[0.05, 1.4], [0.12, 1], [0.25, 0.7], [0.45, 0.5]]) shut += w * clamp((s - sdf(x + gx * s, y + gy * s, z + gz * s)) / s)
    let seen = 1
    for (let q = z + 0.06; q < 1.95 && seen > 0; q += 0.09) seen = min(seen, clamp(sdf(x + gx * 0.03, y + gy * 0.03, q) / 0.03 + 1))
    points.push(x, y, z); normals.push(gx, gy, gz); info.push(clamp(1 - shut / 2.6), seen)
  }
  const quad = (a, b, d, e, flip) => { if (min(a, b, d, e) >= 0) index.push(...(flip ? [a, d, b, a, e, d] : [a, b, d, a, d, e])) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0
    if (s !== v[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !s)
    if (s !== v[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !s)
    if (s !== v[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !s)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2))
  g.setIndex(index)
  return g
}

const withInfo = (g, ao = 1, seen = 1) => { const n = g.attributes.position.count; const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = ao; a[i * 2 + 1] = seen } g.setAttribute('info', new THREE.BufferAttribute(a, 2)); return g }

function tooth (w, h, d) {
  const g = new THREE.SphereGeometry(1, 28, 20)
  const p = g.attributes.position
  const f = (a, e) => Math.sign(a) * abs(a) ** e
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i), 0.62) * w / 2 * (1 - 0.1 * p.getY(i)), f(p.getY(i), 0.66) * h / 2, f(p.getZ(i), 0.75) * d / 2)
  g.computeVertexNormals()
  return withInfo(g, 0.95)
}

export async function buildSkull ({ art = new URL('art/', import.meta.url).href, detail = 0.03 } = {}) {
  const loader = new THREE.TextureLoader()
  const load = async (name, color, repeat) => {
    const t = await loader.loadAsync(art + name)
    if (color) t.colorSpace = THREE.SRGBColorSpace
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  }
  const [front, relief, tile, picture] = await Promise.all([load('bone.webp', true), load('bone-relief.webp'), load('bone-tile.webp', true, true), load('skull.webp', true)])

  // Bone or metal: the picture projected from the front where the painter could see it, a repeating piece elsewhere.
  function aged ({ tint = 0xffffff, paint = 1, bump = 1, metal = 0, source = front, ...rest }) {
    const m = new THREE.MeshPhysicalMaterial({ ...rest })
    const own = { front: { value: source }, relief: { value: relief }, tile: { value: tile }, tint: { value: new THREE.Color(tint) }, paint: { value: paint }, bump: { value: bump }, metal: { value: metal }, dyed: { value: 0 }, tone: { value: new THREE.Color() } }
    m.userData.dye = own
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, own)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 info; varying vec2 vInfo; varying vec3 vSpot, vOut; uniform mat4 toSkull;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info; vSpot = (toSkull * vec4(position, 1.)).xyz; vOut = mat3(toSkull) * normal;')
      shader.uniforms.toSkull = m.userData.toSkull ??= { value: new THREE.Matrix4() }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vInfo; varying vec3 vSpot, vOut; uniform sampler2D front, relief, tile; uniform vec3 tint, tone; uniform float paint, bump, metal, dyed; uniform mat3 normalMatrix;
          float painted; vec2 spot;
          vec3 around(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; p *= .78;
            return texture2D(tile, p.zy).rgb * w.x + texture2D(tile, p.xz).rgb * w.y + texture2D(tile, p.xy).rgb * w.z; }`)
        .replace('#include <map_fragment>', `
          vec3 o = normalize(vOut);
          spot = vec2((vSpot.x * 100. + ${628 - BOX[0]}.) / ${BOX[2]}., 1. - (${250 - BOX[1]}. - vSpot.y * 100.) / ${BOX[3]}.);
          vec4 seenByPainter = texture2D(front, spot);
          painted = paint * vInfo.y * smoothstep(.1, .45, o.z) * smoothstep(.3, .95, seenByPainter.a);
          vec3 other = around(vSpot, o);
          other = mix(other, vec3(pow(dot(other, vec3(.33)) * 1.7, 2.2)), metal);
          other *= mix(.72, 1.08, smoothstep(.1, .7, texture2D(tile, vSpot.zy * .21 + vSpot.xx * .13).g * 1.1));
          diffuseColor.rgb = mix(other * tint, seenByPainter.rgb, painted);
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, mix(.74, 1., metal)) * mix(.16, 1., smoothstep(.12, .62, vInfo.x));
          diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.3, .59, .11)) * tone, dyed);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + (.45 - dot(diffuseColor.rgb, vec3(.33))) * .35, .08, 1.);')
        .replace('#include <normal_fragment_maps>', `vec2 r = (texture2D(relief, spot).xy - .5) * 2. * painted;
          float t0 = dot(around(vSpot, o), vec3(.33)); vec2 dt = vec2(dFdx(t0), dFdy(t0));
          normal = normalize(normal + normalMatrix * vec3(r, 0.) * bump * .9 - vec3(dt, 0.) * (1. - painted) * bump * 2.2);`)
        .replace('#include <aomap_fragment>', `float open = vInfo.x;
          reflectedLight.indirectDiffuse *= open * open; reflectedLight.indirectSpecular *= open * open; float deep = smoothstep(.3, .85, open); reflectedLight.directDiffuse *= mix(.05, 1., deep); reflectedLight.directSpecular *= deep;`)
    }
    return m
  }

  const boneStuff = aged({ roughness: 0.62, metalness: 0, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffd9a8), clearcoat: 0.12, clearcoatRoughness: 0.55 })
  const steel = aged({ metal: 1, tint: 0x9a948c, paint: 0.85, bump: 0.8, source: picture, roughness: 0.42, metalness: 0.3, envMapIntensity: 2.4 })
  const dark = aged({ metal: 1, tint: 0x6a655f, paint: 0, bump: 0.6, roughness: 0.4, metalness: 0.6, envMapIntensity: 2 })
  const brass = aged({ metal: 1, tint: 0xd8a04e, paint: 0, bump: 0.8, roughness: 0.34, metalness: 0.9, envMapIntensity: 1.9 })

  const group = new THREE.Group()
  const add = (g, m, parent = group) => {
    if (!g.attributes.info) withInfo(g)
    const mesh = new THREE.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  // materials are shared, so geometry is baked into skull space
  const place = (g, x, y, z) => g.translate(x, y, z)

  add(sculpt(bone, [-1.95, -1.72, -2.7], [1.95, 1.95, 1.95], detail), boneStuff)
  for (const [x, y, w, h, z, a] of [[-0.46, -1.47, 0.215, 0.36, 1.5, -0.42], [-0.19, -1.45, 0.31, 0.42, 1.6, -0.14], [0.15, -1.45, 0.31, 0.42, 1.6, 0.12], [0.42, -1.46, 0.2, 0.36, 1.51, 0.4]]) {
    add(place(tooth(w, h, 0.24).rotateY(a), x, y, z), boneStuff)
  }

  // --- the lens: housing, rings, clamps, glowing iris behind curved glass
  const spin = (profile, n = 72) => { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), n).rotateX(PI / 2); g.computeVertexNormals(); return g }
  const [lx, ly] = LENS
  add(place(spin([[0.71, 0.55], [0.71, 0.98], [0.69, 1.02], [0.655, 1.04]]), lx, ly, 0), steel)
  add(place(spin([[0.655, 1.02], [0.655, 1.2], [0.63, 1.24], [0.595, 1.24], [0.58, 1.2]]), lx, ly, 0), steel)
  const barrel = new THREE.Group(); group.add(barrel)              // the part that slides when it focuses
  add(place(spin([[0.585, 1.12], [0.585, 1.38], [0.565, 1.42], [0.525, 1.43], [0.5, 1.4], [0.49, 1.34]]), lx, ly, 0), steel, barrel)
  add(place(spin([[0.5, 1.36], [0.455, 1.3], [0.44, 1.12], [0.43, 1.02]]), lx, ly, 0), dark, barrel)
  add(place(new THREE.TorusGeometry(0.578, 0.013, 10, 90), lx, ly, 1.4), brass, barrel)
  add(place(new THREE.TorusGeometry(0.445, 0.016, 10, 90), lx, ly, 1.33), brass, barrel)
  for (const a of [PI / 2, 0.02, PI, -PI / 2 - 0.1]) {
    add(place(new THREE.BoxGeometry(0.12, 0.15, 0.1).translate(0.62, 0, 0).rotateZ(a), lx, ly, 1.24), steel)
    add(place(new THREE.CylinderGeometry(0.028, 0.032, 0.04, 6).rotateX(PI / 2).translate(0.62, 0, 0).rotateZ(a), lx, ly, 1.3), brass)
  }
  for (let i = 0; i < 24; i++) if (i % 6) add(place(new THREE.SphereGeometry(0.017, 8, 6).translate(0.622, 0, 0).rotateZ(i / 24 * 2 * PI), lx, ly, 1.24), brass)

  const eyeStuff = (px, py, r, size) => new THREE.ShaderMaterial({   // the painted glow, on a disc that can look around
    uniforms: { map: { value: picture }, power: { value: 1 }, hot: { value: 0 }, dye: { value: new THREE.Color(1, 0.1, 0.03) }, look: { value: new THREE.Vector2() }, wide: { value: 1 }, shut: { value: 0 } },
    vertexShader: `varying vec2 v; void main(){ v = position.xy / ${size.toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 v; uniform sampler2D map; uniform float power, hot, wide, shut; uniform vec3 dye; uniform vec2 look;
      void main(){ float r = dot(v, v); vec2 q = v * .96 * mix(wide, 1., r) - look * .3 * (1. - r);
        vec3 c = texture2D(map, vec2((${px - BOX[0]}. + q.x * ${r}.) / ${BOX[2]}., 1. - (${py - BOX[1]}. - q.y * ${r}.) / ${BOX[3]}.)).rgb;
        float L = max(c.r, max(c.g, c.b)); vec3 core = mix(dye, mix(vec3(.85, .96, 1.), vec3(1., .92, .53), smoothstep(-.4, .4, dye.r - dye.b)), .85);
        c = mix(c, L * mix(dye, core, smoothstep(.6, 1., L)), hot);                 // hot: how much of the painted blue is replaced by dye
        c *= power * 1.35;
        float best = -9., second = -9., id = 0.;                    // seven steel blades close over it
        for (int i = 0; i < 7; i++) { float a = float(i) * .8976 + shut * .9; float e = dot(v, vec2(cos(a), sin(a))); if (e > best) { second = best; best = e; id = float(i); } else second = max(second, e); }
        float e = best - (1. - shut) * 1.08;
        vec3 steel = vec3(.1, .1, .105) * (.55 + .5 * fract(id * .37 + .2)) * (.6 + .7 * best) * mix(.3, 1., smoothstep(0., .05, best - second)) + mix(vec3(.05, .13, .18), dye * .18 + .02, hot) * power * exp(-e * e / .002);
        c = mix(c, steel, smoothstep(-.02, .02, e));
        gl_FragColor = vec4(c * smoothstep(1.05, .9, r), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const irisStuff = eyeStuff(727, 272, 43, 0.45)
  add(new THREE.CircleGeometry(0.45, 64), irisStuff, barrel).position.set(lx, ly, 1.1)
  const cap = new THREE.SphereGeometry(0.62, 48, 24, 0, 2 * PI, 0, Math.asin(0.45 / 0.62)).rotateX(PI / 2)
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 })
  const dome = add(cap, glass, barrel)
  dome.position.set(lx, ly, 1.33 - 0.62 * cos(Math.asin(0.45 / 0.62))); dome.castShadow = false

  // --- the small eye deep in the other socket
  const [ex, ey] = EYE
  add(place(spin([[0.47, 0.42], [0.49, 0.58], [0.45, 0.62], [0.4, 0.66], [0.36, 0.64], [0.34, 0.56], [0.25, 0.56], [0.24, 0.68], [0.21, 0.72], [0.15, 0.72], [0.13, 0.66]]), ex, ey, 0), dark)
  add(place(new THREE.TorusGeometry(0.36, 0.014, 8, 60), ex, ey, 0.655), steel)
  add(place(new THREE.TorusGeometry(0.17, 0.014, 8, 60), ex, ey, 0.73), brass)
  for (let i = 0; i < 6; i++) add(place(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 6).rotateX(PI / 2).translate(0.3, 0, 0).rotateZ(i * PI / 3 + 0.3), ex, ey, 0.6), brass)
  const smallStuff = eyeStuff(540, 272, 14, 0.15)
  add(new THREE.CircleGeometry(0.15, 40), smallStuff).position.set(ex, ey, 0.7)
  const lamp = new THREE.PointLight(0x2bb4ff, 0.3, 0, 2); lamp.position.set(lx + 0.05, ly + 0.1, 1.95)
  const inner = new THREE.PointLight(0x2bb4ff, 0.015, 0, 2); inner.position.set(ex, ey, 0.95)
  group.add(lamp, inner)
  return { group, barrel, paints: { bone: boneStuff, steel, brass }, iris: irisStuff.uniforms, pupil: smallStuff.uniforms, lamp, inner }
}

export function studio (renderer) {                              // soft boxes for the metal and glass to reflect
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x0b0a09)
  const panel = (x, y, z, w, h, color, power) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
  panel(-2.5, 5, 5, 4, 2.4, 0xfff0dc, 9); panel(5, 2, 3, 1.2, 4, 0xcfe0ff, 3); panel(-6, 0, 1, 1.4, 5, 0xffd9b0, 2.5); panel(0, -5, 3, 5, 1.5, 0x9a6a3a, 1.2); panel(0, 3, -6, 6, 2, 0xffe2c0, 2)
  const maker = new THREE.PMREMGenerator(renderer)
  const map = maker.fromScene(room, 0.03).texture
  maker.dispose()
  return map
}
