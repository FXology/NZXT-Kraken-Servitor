// The places where the little servo skull can live: where the gauges are, where it can fly,
// sit, hide and leave. No drawing here, only positions.
//
// Right is +x, up is +y, towards you is +z. The screen is a circle of radius 5 at z = 0.
// Along a gauge, `v` says where: the height for a cylinder, 0 to 1 along the arc for the ring.

const { PI, abs, min, max, sin, cos, hypot, atan2, random, sign, sqrt } = Math
const rnd = (a, b) => a + random() * (b - a)

export const EYE = { y: 1.2, z: 17 }                              // where you look from
const TILT = atan2(EYE.y, EYE.z); const FAR = hypot(EYE.y, EYE.z)

/** World to screen: x, y in the circle of radius 5, and how much larger things look there. */
export function project (p) {
  const y = p.y - EYE.y; const z = p.z - EYE.z; const k = -FAR / (y * sin(TILT) + z * cos(TILT))
  return { x: p.x * k, y: (y * cos(TILT) - z * sin(TILT)) * k, k }
}
/** Screen to world, at depth z. */
export function at (sx, sy, z) {
  let y = sy
  for (let i = 0; i < 6; i++) { const p = project({ x: 0, y, z }); y += (sy - p.y) / p.k }
  return { x: sx / project({ x: 0, y, z }).k, y, z }
}
const list = p => [p.x, p.y, p.z]
const clear = (a, b, solid) => { for (let i = 1; i <= 30; i++) { const k = i / 30; if (solid({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k })) return false } return true }

// ---------------------------------------------------------------- three big cylinders

const X = [-2.85, 0, 2.85]; const R = 1.3; const TOP = 2.6; const BODY = 0.8; const SEAT = TOP + 0.72; const FRONT = 2.35; const BACK = -2.4
const inTube = p => X.some(x => p.y < SEAT - 0.06 && hypot(p.x - x, p.z) < R + BODY - 0.02)
const beside = (i, from) => { const side = i === 0 ? 1 : i === 2 ? -1 : sign(from.x - X[i]) || 1; return [X[i] + side * 1.7, 1.5, FRONT] }

export const CYLINDERS = {
  name: 'cylinders', label: ['LIQUID', 'GPU', 'CPU'], scale: 1.2, x: X, r: R, top: TOP, glass: [-3.3, 2], number: -1.35,
  start: { x: 7.5, y: 2, z: FRONT }, plates: X.map(x => [x * 1.06 - 1.1, x * 1.06 + 1.1, -2.3, -0.55]),
  point: (i, v) => ({ x: X[i], y: v, z: R }), sweep: () => [-2.2, 1.95],
  spot: beside,
  rounds: dir => (dir > 0 ? [0, 1, 2] : [2, 1, 0]).map((i, n) => ({ i, to: n === 1 ? null : [dir * (n - 1) * 1.3, 1.6, FRONT] })),
  compare: () => { const [a, b] = random() < 0.5 ? [0, 1] : [1, 2]; return { a, b, to: [(X[a] + X[b]) / 2, 1.7, FRONT + 0.2] } },
  knock (i, from) {
    const side = beside(i, from)[0] > X[i] ? 1 : -1; const x = X[i] + side * 1.55; const d = hypot(1.55, 2.1); const near = R + BODY
    return { side, from: [x, 1.05, 2.1], hit: [X[i] + side * 1.55 / d * near, 1.05, 2.1 / d * near], dust: { x: X[i] + side * 1.55 / d * R, y: 1.05, z: 2.1 / d * R }, kick: [-side * 1.5, -0.8] }
  },
  seats: [0, 1, 2], seat: i => ({ over: [X[i], SEAT + 0.35, 0.8], on: [X[i], SEAT, 0.95], down: { x: X[i], y: 0, z: 2.4 }, floor: TOP + 0.05 }),
  hide: i => ({ down: [X[i], 1.2, BACK], up: [X[i], 3.12, BACK] }), hideNext: i => i === 1 ? (random() < 0.5 ? 0 : 2) : 1,
  leave (way) {
    const s = way === 'left' ? -1 : way === 'right' ? 1 : random() < 0.5 ? -1 : 1; const up = way === 'up'; const out = up ? [s * 1.2, 8, FRONT] : [s * 7.6, 2, FRONT]
    return { out, peek: up ? [out[0], 4.55, FRONT] : [s * 4.35, 1.7, FRONT], scan: [s * 5.6, 1.9, FRONT + 0.3], tube: s < 0 ? 0 : 2, other: up ? null : { x: -s * 7.6, y: 2.1, z: FRONT } }
  },
  inside: from => [sign(from.x) * 1.4, 1.8, FRONT],
  you: (s, big) => at(s * 0.7, 2.1, big ? 6.4 : 7.4), tap: 8.7,
  roam: () => [rnd(-2.6, 2.6), rnd(1.4, 2.4), rnd(2.4, 4)], panic: s => [s * rnd(2, 3), rnd(1.8, 2.5), rnd(2.4, 3.6)], rest: () => [rnd(-1.4, 1.4), 1.8, FRONT + 0.3],
  blow: (i, from) => ({ to: [beside(i, from)[0], 1.4, FRONT], v: null }),
  steam: i => ({ x: X[i] + rnd(-1, 1), y: TOP + 0.1, z: rnd(0.4, 1) }),
  near: (i, p) => hypot(p.x - X[i], p.z) < 2.7 && p.y < 2.8 && p.y > -2,
  route (a, b) {
    if (clear(a, b, inTube)) return []
    const up = SEAT + 0.6; const path = [{ x: a.x, y: up, z: a.z }, { x: b.x, y: up, z: b.z }]                                   // over the top of the tubes
    return a.y > SEAT ? path.slice(1) : path
  },
  solid (p, v) {
    for (const x of X) {
      const dx = p.x - x; const r = hypot(dx, p.z); const out = R + BODY - r; const up = SEAT - 0.08 - p.y
      if (out <= 0 || up <= 0) continue
      if (up < out + 0.4) { p.y += up; v.y = max(0, v.y) } else { const nx = dx / r; const nz = p.z / r; p.x += nx * out; p.z += nz * out; const into = min(0, v.x * nx + v.z * nz); v.x -= into * nx; v.z -= into * nz }
    }
  }
}

// ---------------------------------------------------------------- a ring: CPU left, GPU right, liquid at the bottom, the top stays open

const D = PI / 180; const RING_R = 4.12; const HALF = 41 * D
const MID = [-90 * D, 0, 180 * D]; const TURN = [1, 1, -1]         // v grows to the right at the bottom, and upwards on both sides
const SIDE = [0, 1, -1]
const PLATE = { out: 4.62, in: 2.7, high: 2.0, wide: 2.36 }         // the number plates sit in the middle of each arc
const angle = (i, v) => MID[i] + TURN[i] * (v * 2 - 1) * HALF
const THICK = 1.3                                                  // closer than this to the ring's plane it needs a free spot
const inRing = p => {
  if (abs(p.z) > THICK) return false
  if (p.y < PLATE.high / 2 + 0.85 && p.y > -PLATE.high / 2 - 0.85 && abs(p.x) > PLATE.in - 0.98 && abs(p.x) < 6) return true
  if (abs(p.x) < PLATE.wide / 2 + 0.85 && p.y < -PLATE.in + 0.92 && p.y > -6) return true
  const r = hypot(p.x, p.y); const top = abs(atan2(p.x, p.y)) / D                                                              // degrees away from straight up
  return r > 3.3 && r < 5.6 && top > 41
}

export const RING = {
  name: 'ring', label: ['LIQUID', 'GPU', 'CPU'], scale: 1.5, r: RING_R, half: HALF, mid: MID, turn: TURN, plate: PLATE, angle,
  start: { x: 1, y: 7.6, z: 1.2 }, plates: [[-1.2, 1.2, -4.8, -2.82], [2.8, 4.8, -1, 1], [-4.8, -2.8, -1, 1]],
  point: (i, v) => ({ x: RING_R * cos(angle(i, v)), y: RING_R * sin(angle(i, v)), z: 0.5 }), sweep: () => [0.02, 0.98],
  spot: i => i === 0 ? [rnd(-0.8, 0.8), rnd(-0.7, 0.3), 1.2] : [SIDE[i] * rnd(0.1, 0.8), rnd(0.2, 1.7), 1.2],
  rounds: dir => (dir > 0 ? [2, 0, 1] : [1, 0, 2]).map((i, n) => ({ i, to: [dir * (n - 1) * 0.55, n === 1 ? -0.1 : 0.5, 1.2] })),
  compare: () => { const [a, b] = [[2, 1], [2, 0], [0, 1]][random() * 3 | 0]; return { a, b, to: [rnd(-0.3, 0.3), rnd(0.2, 1), 1.4] } },
  knock (i) {                                                      // it bumps its head against the number plate
    const s = SIDE[i]
    return i === 0
      ? { side: random() < 0.5 ? -1 : 1, from: [0, -1, 0.6], hit: [0, -1.62, 0.5], dust: { x: 0, y: -PLATE.in, z: 0.5 }, kick: [rnd(-1, 1) * 1.6, 0.6] }
      : { side: -s, from: [s * 1.05, 0.15, 0.6], hit: [s * 1.64, 0.15, 0.5], dust: { x: s * PLATE.in, y: 0.1, z: 0.5 }, kick: [s * 1.6, 0] }
  },
  seats: [0], seat: () => ({ over: [0, -0.95, 0.45], on: [0, -1.42, 0.45], down: { x: rnd(-1, 1) < 0 ? -2.2 : 2.2, y: -3.9, z: 1.4 }, floor: -PLATE.in + 0.05 }),
  hide: i => ({ down: list(i ? at(SIDE[i] * 3.7, 0, -2) : at(0, -3.75, -2)), up: list(i ? at(SIDE[i] * 2.45, 0.1, -2) : at(0, -2.35, -2)) }), hideNext: i => i ? 0 : 1 + (random() * 2 | 0),
  leave (way) {                                                    // the open top is its door
    const s = way === 'left' ? -1 : way === 'right' ? 1 : random() < 0.5 ? -1 : 1; const up = way === 'up'; const z = 1.4
    const out = up ? [s * rnd(0.3, 1.4), 7.6, z] : [s * 4.7, 6.4, z]; const side = up ? s : -s
    return { out, flip: up && random() < 0.6, peek: list(up ? at(out[0], 4.75, z) : at(s * 3, 3.95, z)), scan: list(up ? at(s * 0.8, 4.7, z) : at(s * 2.4, 4.3, z)), tube: side > 0 ? 1 : 2, other: { x: -s * rnd(0.5, 4.5), y: 7.4, z } }
  },
  inside: from => [sign(from.x) * rnd(0, 0.6), rnd(0.6, 1.6), 1.2],
  you: (s, big) => at(s * 0.4, big ? 0.2 : 0.4, big ? 7.6 : 7.4), tap: 9,
  roam: () => { const a = rnd(0, 2 * PI); const r = 1.5 * sqrt(random()); return [r * cos(a), 0.9 + 1.4 * r * sin(a) / 1.5, rnd(0.4, 3)] }, panic: s => [s * rnd(1, 1.6), rnd(-0.3, 2.4), rnd(1, 2.6)], rest: () => [rnd(-0.5, 0.5), rnd(0, 0.8), 1.2],
  blow: i => ({ to: i ? [SIDE[i] * 1.05, 2.25, 1] : [1.15, -0.75, 1.4], v: 0.87 }),
  steam: i => { const a = angle(i, i ? 1 : random() < 0.5 ? 0 : 1); return { x: RING_R * cos(a) + rnd(-0.2, 0.2), y: RING_R * sin(a) + 0.3, z: rnd(0.2, 0.6) } },
  near: (i, p) => i ? SIDE[i] * p.x > 0.8 && abs(p.z) < 2 : p.y < -0.6 && abs(p.z) < 2,
  route (a, b) {
    if (clear(a, b, inRing)) return []
    const gate = z => ({ x: 0, y: 1.2, z })                        // through the middle of the ring
    const path = [gate(max(abs(a.z), 1.35) * (sign(a.z) || 1)), gate(max(abs(b.z), 1.35) * (sign(b.z) || 1))]
    return clear(a, path[1], inRing) ? path.slice(1) : path
  },
  solid (p, v) { if (inRing(p) && !(abs(p.z) < 1.05 && this.touching(p))) { const s = sign(p.z) || 1; p.z = s * THICK; if (v.z * s < 0) v.z = 0 } },
  touching: p => hypot(p.x, p.y) < 2.2                             // sitting on a plate or knocking on it is fine
}
