// A servo-skull: sculpted bone, a hinged jaw, one lens eye and metal implants.
//
// The bone is a signed distance field (blended ellipsoids and capsules) turned into a
// mesh when the page loads, so its shape is just the numbers in `upper` and `lower`.
// Units: the skull is about 2 tall, faces +z, and x > 0 is the viewer's right.

import * as THREE from 'three'

const { sqrt, min, max, abs, hypot, PI, sin, cos } = Math

// ---- distance functions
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
  const t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)))
  return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - r0 - (r1 - r0) * t
}

const dome = (x, y, z) => smin(ball(x, y, z, 0, 0.4, -0.2, 0.69, 0.64, 0.84), ball(x, y, z, 0, 0.36, 0.24, 0.55, 0.47, 0.42), 0.25)

function upper (x, y, z) {
  x = abs(x)
  let d = dome(x, y, z)
  d = smin(d, ball(x, y, z, 0, -0.27, 0.4, 0.31, 0.36, 0.3), 0.16)              // upper jaw
  d = smin(d, ball(x, y, z, 0, -0.5, 0.42, 0.29, 0.15, 0.27), 0.08)             // gum line
  d = smin(d, bar(x, y, z, 0.47, -0.12, 0.45, 0.3, -0.32, 0.52, 0.125, 0.09), 0.1) // cheekbone
  d = smin(d, bar(x, y, z, 0.52, -0.13, 0.4, 0.67, -0.1, -0.14, 0.07, 0.05), 0.07) // arch to the ear
  d = smin(d, bar(x, y, z, 0.47, -0.08, 0.46, 0.5, 0.2, 0.42, 0.07, 0.08), 0.1)  // outer rim of the socket
  d = smax(d, -ball(x, y, z, 0.8, 0.08, 0.22, 0.2, 0.3, 0.3), 0.14)             // temple hollow
  d = smin(d, bar(x, y, z, 0.09, 0.12, 0.68, 0.46, 0.25, 0.5, 0.075, 0.085), 0.09) // brow
  d = smax(d, -ball(x, y, z, 0.265, 0.0, 0.7, 0.185, 0.17, 0.34), 0.05)         // eye socket
  d = smin(d, bar(x, y, z, 0, 0.1, 0.63, 0, -0.07, 0.72, 0.06, 0.045), 0.06)     // nose bridge
  d = smax(d, -ball(x, y, z, 0.042, -0.28, 0.74, 0.062, 0.1, 0.24), 0.03)        // nose hole
  d = smax(d, -ball(x, y, z, 0, -0.2, 0.76, 0.055, 0.12, 0.2), 0.03)
  d = smax(d, -ball(x, y, z, 0.42, -0.45, 0.5, 0.11, 0.15, 0.2), 0.08)          // hollow cheek
  return d
}

function lower (x, y, z) {
  x = abs(x)
  let d = bar(x, y, z, 0, -0.97, 0.5, 0.22, -0.95, 0.4, 0.1)                     // front
  d = smin(d, bar(x, y, z, 0.22, -0.95, 0.4, 0.5, -0.78, -0.04, 0.1, 0.095), 0.12) // side, lower edge
  d = smin(d, bar(x, y, z, 0, -0.85, 0.48, 0.2, -0.85, 0.4, 0.085), 0.14)        // gum line
  d = smin(d, bar(x, y, z, 0.2, -0.85, 0.4, 0.42, -0.72, 0.08, 0.085, 0.07), 0.14)
  d = smin(d, bar(x, y, z, 0.5, -0.76, -0.05, 0.575, -0.25, -0.12, 0.1, 0.06), 0.16) // up to the hinge
  d = smin(d, bar(x, y, z, 0.47, -0.7, 0.06, 0.55, -0.34, 0.02, 0.06, 0.045), 0.12)
  d = smin(d, ball(x, y, z, 0, -1.0, 0.54, 0.2, 0.11, 0.11), 0.16)              // chin
  return d
}

// Steel cap over one side of the skull, following the bone 0.03 above it.
const cap = (x, y, z) => smax(
  smax(dome(x, y, z) - 0.035, -(dome(x, y, z) + 0.03), 0.01),
  max(-0.06 - x + 0.1 * sin(y * 9), 0.27 - y + 0.12 * max(0, -z), -(1.35 - z - y)), 0.012)

// Naive surface nets: one vertex per crossed cell, one quad per crossed edge.
function sculpt (sdf, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1; const ny = Math.ceil((y1 - y0) / h) + 1; const nz = Math.ceil((z1 - z0) / h) + 1
  const at = (i, j, k) => i + nx * (j + ny * k)
  const v = new Float32Array(nx * ny * nz)
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[n++] = sdf(x0 + i * h, y0 + j * h, z0 + k * h)

  const cell = new Int32Array(v.length).fill(-1)
  const points = []; const normals = []; const index = []
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const c = [0, 1, 2, 3, 4, 5, 6, 7].map(b => v[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))])
        let n = 0; let px = 0; let py = 0; let pz = 0
        for (const [a, b] of edges) {
          if (c[a] < 0 === c[b] < 0) continue
          const t = c[a] / (c[a] - c[b])
          px += (a & 1) + t * ((b & 1) - (a & 1)); py += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); pz += (a >> 2) + t * ((b >> 2) - (a >> 2))
          n++
        }
        if (!n) continue
        cell[at(i, j, k)] = points.length / 3
        const x = x0 + (i + px / n) * h; const y = y0 + (j + py / n) * h; const z = z0 + (k + pz / n) * h
        const e = 0.006
        const g = [sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)]
        const l = hypot(...g) || 1
        points.push(x, y, z)
        normals.push(g[0] / l, g[1] / l, g[2] / l)
      }
    }
  }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) >= 0) index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])) }
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const s = v[at(i, j, k)] < 0
        if (s !== v[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !s)
        if (s !== v[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !s)
        if (s !== v[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !s)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setIndex(index)
  return g
}

// Rounded peg for a tooth.
function tooth (w, h, d) {
  const g = new THREE.SphereGeometry(1, 10, 8)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const f = a => Math.sign(a) * abs(a) ** 0.55
    p.setXYZ(i, f(p.getX(i)) * w / 2, f(p.getY(i)) * h / 2, f(p.getZ(i)) * d / 2)
  }
  g.computeVertexNormals()
  return g
}

// Upside-down omega, about 2 wide.
function emblem () {
  const s = new THREE.Shape()
  const a = 0.29 * PI
  s.moveTo(cos(a), sin(a))
  for (const [x, y] of [[1.12, sin(a)], [1.12, 1.15], [0.3, 1.15], [0.3, 0.52]]) s.lineTo(x, y)
  s.absarc(0, 0, 0.6, Math.acos(0.5), PI - Math.acos(0.5), true)
  for (const [x, y] of [[-0.3, 1.15], [-1.12, 1.15], [-1.12, sin(a)], [-cos(a), sin(a)]]) s.lineTo(x, y)
  s.absarc(0, 0, 1, PI - a, PI * 2 + a, false)
  return s
}

const HINGE = [0, -0.25, -0.12]
const EYE = [0.275, 0.0, 0.6]

// `m` holds the materials: bone, teeth, metal, trim, iris, pupil, glow.
export function buildSkull (m, detail = 0.034) {
  const group = new THREE.Group()
  const add = (geometry, material, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const rod = (r, depth, sides = 28, r2 = r) => new THREE.CylinderGeometry(r2, r, depth, sides).rotateX(PI / 2)

  // --- bone
  add(sculpt(upper, [-0.86, -0.76, -1.14], [0.86, 1.14, 0.9], detail), m.bone)
  const jaw = new THREE.Group()
  jaw.position.set(...HINGE)
  group.add(jaw)
  const jawBone = add(sculpt(lower, [-0.76, -1.22, -0.3], [0.76, -0.1, 0.78], detail), m.bone, jaw)
  jawBone.position.set(...HINGE.map(n => -n))

  // --- teeth on an arch
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.235
    const back = abs(i) / 5
    const place = (mesh, y, r, dz) => { mesh.position.set(sin(a) * r, y, dz + cos(a) * r * 1.05); mesh.rotation.y = a; return mesh }
    if (i !== 3) place(add(tooth(0.082 - back * 0.006, 0.17 - back * 0.04, 0.085), m.teeth), -0.63 + back * 0.02, 0.3, 0.33)
    const low = place(add(tooth(0.075, 0.15 - back * 0.03, 0.075), m.teeth, jaw), -0.77 + back * 0.02, 0.27, 0.3)
    low.position.sub(new THREE.Vector3(...HINGE))
  }

  // --- steel cap with bolts
  add(sculpt(cap, [-0.2, 0.1, -1.14], [0.86, 1.18, 0.86], detail * 0.72), m.metal)
  const surface = new THREE.Vector3()
  const n = new THREE.Vector3()
  const stick = (mesh, x, y, z) => {                                             // press a part onto the cap
    surface.set(x, y, z)
    for (let i = 0; i < 12; i++) {
      const d = dome(surface.x, surface.y, surface.z)
      n.set(dome(surface.x + 0.01, surface.y, surface.z), dome(surface.x, surface.y + 0.01, surface.z), dome(surface.x, surface.y, surface.z + 0.01)).subScalar(d).normalize()
      surface.addScaledVector(n, 0.035 - d)
    }
    mesh.position.copy(surface)
    mesh.lookAt(surface.add(n))
  }
  for (const [x, y, z] of [[0.05, 0.62, 0.6], [0.55, 0.42, 0.35], [0.04, 0.98, 0.1], [0.4, 0.88, 0.1], [0.62, 0.6, 0]]) stick(add(rod(0.03, 0.035, 6), m.trim), x, y, z)
  stick(add(new THREE.ExtrudeGeometry(emblem(), { depth: 0.25, bevelEnabled: false, curveSegments: 20 }).scale(0.115, 0.115, 0.13).translate(0, 0, -0.012), m.trim), 0.32, 0.56, 0.5)

  // --- lens eye: housing, two focus rings, ball, iris, pupil, lids
  const rig = new THREE.Group()
  rig.position.set(...EYE)
  group.add(rig)
  const tube = (r0, r1, depth, z) => {
    const s = new THREE.Shape().absarc(0, 0, r1, 0, PI * 2)
    s.holes.push(new THREE.Path().absarc(0, 0, r0, 0, PI * 2, true))
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 32 }).translate(0, 0, z)
  }
  add(tube(0.2, 0.262, 0.2, -0.12), m.metal, rig)
  const rings = [[0.205, 0.245, 0.055, 0.09, 12], [0.178, 0.205, 0.05, 0.14, 7]].map(([r0, r1, depth, z, notches]) => {
    const ring = add(tube(r0, r1, depth, z), m.trim, rig)
    for (let i = 0; i < notches; i++) add(new THREE.BoxGeometry(0.03, 0.026, depth * 0.9).translate(r1, 0, z + depth / 2), m.trim, ring).rotation.z = i / notches * PI * 2
    return ring
  })
  const eye = new THREE.Group()
  eye.position.z = 0.03
  rig.add(eye)
  const patch = (r, spread) => new THREE.SphereGeometry(r, 28, 10, 0, PI * 2, 0, spread).rotateX(PI / 2)
  add(new THREE.SphereGeometry(0.168, 28, 20), m.metal, eye)
  add(patch(0.1695, 0.78), m.iris, eye)
  const pupil = add(patch(0.172, 0.34), m.pupil, eye)
  const lidShape = new THREE.SphereGeometry(0.18, 28, 12, 0, PI * 2, 0, PI / 2)
  const lids = [1, -1].map(s => {
    const lid = add(s > 0 ? lidShape : lidShape.clone().rotateX(PI), m.lid, rig)
    lid.position.z = 0.03
    return lid
  })

  // --- the empty socket has a small light deep inside
  const spark = add(new THREE.SphereGeometry(0.05, 14, 10), m.glow)
  spark.position.set(-EYE[0], EYE[1] - 0.005, 0.5)
  spark.castShadow = false

  // --- ear discs, antenna, spine plug
  for (const s of [-1, 1]) {
    const ear = new THREE.Group()
    ear.position.set(s * 0.66, -0.16, -0.14)
    ear.rotation.y = s * PI / 2
    group.add(ear)
    add(rod(0.19, 0.1), m.metal, ear)
    add(rod(0.12, 0.16), m.trim, ear)
    add(rod(0.05, 0.2, 6), m.metal, ear)
  }
  const mast = add(new THREE.CylinderGeometry(0.014, 0.022, 0.62, 10).translate(0, 0.31, 0), m.metal)
  mast.position.set(0.66, 0.02, -0.16)
  mast.rotation.z = -0.14
  add(new THREE.SphereGeometry(0.035, 12, 8).translate(0, 0.63, 0), m.trim, mast)
  add(new THREE.CylinderGeometry(0.24, 0.19, 0.2, 24).translate(0, -0.34, -0.3), m.metal)

  return { group, jaw, rig, eye, pupil, lids, rings, spark, mast }
}
