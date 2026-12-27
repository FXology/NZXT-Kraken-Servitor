// A little servo skull that lives on the cooler: its mind and its body, no drawing.
//
// It has needs that grow over time: curiosity about each tube, wanting to play, to roam,
// to be noticed, to sleep. Whenever it is free it does what it needs most. Every action is
// a small script (a generator) that runs until its next `yield`, once per frame.
//
// Right is +x, up is +y, towards you is +z. The screen is a circle of radius 5 at z = 0.

const { PI, abs, min, max, sin, cos, exp, hypot, atan2, random, round, sign } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const rnd = (a, b) => a + random() * (b - a)
const pick = list => list[random() * list.length | 0]
const S = (x = 0) => ({ x, v: 0 })
const spring = (s, to, k, d, dt) => { const n = Math.ceil(dt / 0.006); const h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * k - s.v * d) * h; s.x += s.v * h } }      // small steps, or stiff springs explode

export const TUBE = { x: [-2.85, 0, 2.85], r: 1.3, top: 2.6, glass: [-3.3, 2], number: -1.35 }
export const EYE = { y: 1.2, z: 17 }                              // where you look from
const TILT = atan2(EYE.y, EYE.z); const FAR = hypot(EYE.y, EYE.z)
const FRONT = 2.35; const BACK = -2.4                             // the two lanes: in front of the tubes and behind them
const BODY = 0.8                                                  // how much room it needs around it
const SEAT = TUBE.top + 0.72                                      // sitting on a tube
const YOU = { x: 0, y: EYE.y, z: EYE.z }
const LABEL = ['LIQUID', 'GPU', 'CPU']

/** World to screen: x, y in the circle of radius 5, and how much larger things look there. */
export function project (p) {
  const y = p.y - EYE.y; const z = p.z - EYE.z
  const deep = -(y * sin(TILT) + z * cos(TILT)); const k = FAR / deep
  return { x: p.x * k, y: (y * cos(TILT) - z * sin(TILT)) * k, k }
}
/** Screen to world, at depth z. */
export function at (sx, sy, z) {
  let y = sy
  for (let i = 0; i < 6; i++) y += (sy - project({ x: 0, y, z }).y) / project({ x: 0, y, z }).k
  return { x: sx / project({ x: 0, y, z }).k, y, z }
}
const inside = p => TUBE.x.some(x => p.y < SEAT - 0.06 && hypot(p.x - x, p.z) < TUBE.r + BODY - 0.02)
const clear = (a, b) => { for (let i = 1; i <= 30; i++) { const k = i / 30; if (inside({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k })) return false } return true }

export function createNpc () {
  const tubes = TUBE.x.map((x, i) => ({ i, x, name: LABEL[i], temp: null, heat: 0, load: 0, y: -0.7, seen: null, noted: null, wave: { x: S(), z: S(), chop: 0 } }))
  const me = {
    pos: { x: 7.5, y: 2, z: FRONT }, vel: { x: 0, y: 0, z: 0 }, goal: { x: 7.5, y: 2, z: FRONT }, path: [], speed: 3, sit: false,
    yaw: S(-1), pitch: S(), roll: S(), eyeX: S(), eyeY: S(), gaze: { ...YOU }, tilt: 0, nod: 0, twist: 0, shiver: 0,
    lid: S(1), lidTo: 0, blink: 0, wide: S(1), wideTo: 1, power: S(0.2), powerTo: 1, jaw: S(), talk: 0, red: 0, angry: false,
    beam: { on: 0, to: 0, tube: 0, h: 0 }, blow: 0, bubble: { text: '', left: 0, big: false, bits: 0 },
    mood: 'Coming in', doing: '', time: 0
  }
  const need = { tube: [0.6, 0.5, 0.7], play: 0.1, roam: 0.05, air: 0.1, you: 0.35, sleep: 0 }
  const fx = []                                                   // puffs and sparks for the drawing side to pick up
  let act = null; let rest = 0; let last = ''; let nextBlink = 2; let dt = 0; let blind = 0

  // ------------------------------------------------------------------ what a script can use

  const mood = text => { me.mood = text }
  const look = (x, y, z) => { me.gaze = { x, y, z } }
  const lookAtYou = () => { me.gaze = YOU }
  const lookAtTube = (i, y = tubes[i].y) => look(TUBE.x[i], y, TUBE.r)
  const blink = (long = 0.12) => { me.blink = max(me.blink, long) }
  const say = (text, left = 1.5, big = false) => { me.bubble = { text, left, big, bits: 0 }; me.talk = min(left, 0.25 + text.length * 0.09) }
  const chatter = left => { me.bubble = { text: '0110', left, big: false, bits: 1 }; me.talk = left }      // binaric: it talks in ones and zeroes
  const kick = (i, x, z = 0) => { const w = tubes[i].wave; w.x.v += x; w.z.v += z; w.chop = min(1, w.chop + abs(x) * 0.25) }
  const puff = (kind, n, to) => fx.push({ kind, n, from: { ...me.pos }, to })
  const pace = () => 1 + 0.35 * max(...tubes.map(t => max(t.load * 0.7, t.heat)))

  function * wait (s) { while ((s -= dt) > 0) yield }
  function fly (x, y, z, speed = 3.2) {
    const to = { x, y, z }; me.speed = speed * pace(); me.sit = false; me.goal = to
    if (clear(me.pos, to)) { me.path = []; return }
    const up = SEAT + 0.6                                         // over the top of the tubes
    me.path = [{ x: me.pos.x, y: up, z: me.pos.z }, { x, y: up, z }]
    if (me.pos.y > SEAT) me.path.shift()
  }
  const far = p => hypot(p.x - me.pos.x, p.y - me.pos.y, p.z - me.pos.z)
  function * go (x, y, z, speed) { fly(x, y, z, speed); let left = 7; while ((me.path.length || far(me.goal) > 0.22) && (left -= dt) > 0) yield }
  const beside = (i, side = i === 0 ? 1 : i === 2 ? -1 : sign(me.pos.x - TUBE.x[i]) || 1) => [TUBE.x[i] + side * 1.7, 1.5, FRONT]
  function * nod (n = 2) { for (let k = 0; k < n; k++) { me.nod = 0.34; yield * wait(0.15); me.nod = -0.1; yield * wait(0.15) } me.nod = 0 }
  function * shake (n = 2, much = 0.45) { for (let k = 0; k < n; k++) { me.twist = much; yield * wait(0.13); me.twist = -much; yield * wait(0.13) } me.twist = 0 }
  function * focus () { me.lidTo = 0.45; me.wideTo = 0.75; yield * wait(0.22); me.wideTo = 1.18; yield * wait(0.18); me.lidTo = 0.15; me.wideTo = 1; yield * wait(0.12) }

  function * sweep (i, time = 1.5) {                              // the beam runs down the tube, over the number, and back to the surface
    const [low, high] = [TUBE.number - 0.85, TUBE.glass[1] - 0.05]
    Object.assign(me.beam, { to: 1, tube: i, h: high })
    const follow = () => look(TUBE.x[i], me.beam.h, TUBE.r)
    for (let t = 0; t < time; t += dt) { const k = t / time; me.beam.h = high + (low - high) * k * k * (3 - 2 * k); follow(); yield }
    const from = me.beam.h
    for (let t = 0; t < 0.45; t += dt) { me.beam.h = from + (tubes[i].y - from) * t / 0.45; follow(); yield }
    yield * wait(0.2)
    me.beam.to = 0; tubes[i].seen = tubes[i].temp; need.tube[i] = 0
  }
  function * verdict (i, before) {
    const t = tubes[i]; const change = t.temp == null || before == null ? 0 : round(t.temp - before)
    look(me.pos.x + rnd(-1, 1), me.pos.y + 3, me.pos.z + 3); me.lidTo = 0.4; mood('Thinking'); yield * wait(rnd(0.4, 0.8))
    lookAtYou(); me.lidTo = 0; blink(); yield * wait(0.35)
    if (t.temp == null) { say('?'); me.tilt = 0.35; yield * wait(1.2); me.tilt = 0; return }
    if (abs(change) >= 4) { say(`${change > 0 ? '+' : '−'}${abs(change)}°`, 1.2); mood(`${t.name} went ${change > 0 ? 'up' : 'down'}`); yield * wait(1.1) }
    if (t.heat > 0.35) { say('WARM', 1.4); mood(`${t.name} is getting warm`); yield * shake(1, 0.25); me.tilt = 0.2; yield * wait(0.7); me.tilt = 0 } else { say('OK', 1.1); mood(`${t.name} is fine`); yield * nod() }
    yield * wait(0.3)
  }

  // ------------------------------------------------------------------ what it can do

  const acts = {
    * scan (i = mostCurious()) {
      const before = tubes[i].seen
      mood(`Off to the ${tubes[i].name} tube`); lookAtTube(i, 1); yield * go(...beside(i))
      mood(`Scanning ${tubes[i].name}`); yield * focus(); yield * sweep(i); yield * verdict(i, before)
    },
    * rounds () {                                                 // all three, one after the other, like a guard
      mood('Doing its rounds')
      const dir = me.pos.x > 0 ? -1 : 1; const order = dir > 0 ? [0, 1, 2] : [2, 1, 0]
      for (const [n, i] of order.entries()) { if (n !== 1) yield * go(dir * (n - 1) * 1.3, 1.6, FRONT, 3.8); lookAtTube(i); yield * wait(0.25); yield * sweep(i, 0.8); blink(); yield * wait(0.15) }
      lookAtYou(); yield * wait(0.3)
      const worst = hottest()
      if (tubes.some(t => t.temp == null)) { say('?'); yield * shake() } else if (worst.heat > 0.35) { say(`${worst.name} WARM`, 1.6); yield * shake(1, 0.3) } else { say('ALL OK', 1.5); yield * nod() }
      yield * wait(0.5)
    },
    * compare () {                                                // looks from one tube to the other and makes up its mind
      const [a, b] = pick([[0, 1], [1, 2]]); const x = (TUBE.x[a] + TUBE.x[b]) / 2
      mood(`Comparing ${LABEL[a]} and ${LABEL[b]}`); yield * go(x, 1.7, FRONT + 0.2)
      for (const i of [a, b, a, b]) { lookAtTube(i); yield * wait(rnd(0.45, 0.8)) }
      const [p, q] = [tubes[a], tubes[b]]; if (p.temp == null || q.temp == null) return
      const hot = p.temp > q.temp ? p : q
      lookAtTube(hot.i); yield * wait(0.3); lookAtYou(); say(`${hot.name} HOTTER`, 1.7); me.tilt = hot === p ? 0.2 : -0.2; yield * wait(1.4); me.tilt = 0
    },
    * dip (i = pick([0, 1, 2])) {                                 // sits on a tube and looks down into it
      mood(`Sitting on the ${LABEL[i]} tube`); lookAtTube(i, 3); yield * go(TUBE.x[i], SEAT + 0.35, 0.8); yield * go(TUBE.x[i], SEAT, 0.95, 2); me.sit = true; kick(i, 0.35)
      yield * wait(0.3); mood(`Looking into the ${LABEL[i]} tube`); look(TUBE.x[i], 0, 2.4); yield * wait(rnd(1, 1.8))
      for (let k = pick([1, 2]); k--;) { me.vel.y += 1.7; yield * wait(0.42); kick(i, pick([-1, 1]) * 1.1, 0.6); puff('dust', 5); yield * wait(0.35) }
      yield * wait(0.6); lookAtYou(); blink(); if (random() < 0.6) chatter(0.9); yield * wait(rnd(0.8, 1.6))
    },
    * knock (i = pick([0, 1, 2])) {                               // knocks on the glass and watches the liquid slosh
      const side = beside(i)[0] - TUBE.x[i] > 0 ? 1 : -1; const x = TUBE.x[i] + side * 1.55
      mood(`Knocking on ${LABEL[i]}`); lookAtTube(i, 0.8); yield * go(x, 1.05, 2.1); yield * wait(0.25)
      for (let k = pick([2, 3]); k--;) { yield * bump(i, x, 1.05); yield * wait(0.12) }
      mood('Watching it slosh'); me.tilt = side * 0.3; me.wideTo = 1.15; lookAtTube(i); yield * wait(rnd(1.2, 2)); me.tilt = 0; me.wideTo = 1
      if (random() < 0.5) { lookAtYou(); chatter(0.8); yield * wait(0.9) }
    },
    * hide (i = pick([0, 1, 2])) {                                // slips behind a tube and peeks out over the top
      mood('Sneaking behind the tubes'); look(TUBE.x[i], 2, BACK); yield * go(TUBE.x[i], 1.3, BACK, 3.8)
      for (let k = pick([1, 2, 2]); k >= 0; k--) {
        lookAtYou(); mood('Peeking at you'); yield * go(TUBE.x[i], 3.12, BACK, 2.2); yield * wait(rnd(0.5, 1)); blink(0.1); yield * wait(rnd(0.3, 0.8))
        if (!k) break
        mood('Ducking'); yield * go(TUBE.x[i], 1.2, BACK, 6)
        const to = i === 1 ? pick([0, 2]) : 1; look(TUBE.x[to], 1.2, BACK); yield * go(TUBE.x[to], 1.2, BACK, 4); i = to; yield * wait(rnd(0.2, 0.7))
      }
      const [x, y, z] = beside(i); yield * go(x, y + 0.2, z)
    },
    * greet () {                                                  // comes close to have a look at you
      mood('Coming to see you'); lookAtYou()
      const s = pick([-1, 1]); const p = at(s * rnd(0.2, 0.9), 2.1, 7.4); yield * go(p.x, p.y, p.z, 3)
      mood('Looking at you'); yield * focus(); me.tilt = s * 0.35; yield * wait(rnd(0.6, 1)); me.tilt = -s * 0.2; blink(); yield * wait(0.6); me.tilt = 0
      const what = random()
      if (what < 0.35) { mood('Knocking on the screen'); for (let k = 0; k < 2; k++) { yield * go(p.x, p.y, 8.7, 9); puff('ring', 1); yield * go(p.x, p.y, 7.4, 6); yield * wait(0.1) } yield * wait(0.5) } else if (what < 0.75) { mood('Talking to you'); chatter(1.6); yield * wait(0.7); yield * nod(1); yield * wait(0.8) } else { say(worry() ? 'WARM' : 'ALL OK'); yield * nod(); yield * wait(0.6) }
      need.you = 0; blink(); look(0, 1, 0); yield * wait(0.2); yield * go(rnd(-1.4, 1.4), 1.9, FRONT)
    },
    * leave (way = pick(['left', 'right', 'up'])) {                // has things to do outside the screen
      const s = way === 'left' ? -1 : way === 'right' ? 1 : pick([-1, 1]); const up = way === 'up'
      const out = up ? [s * 1.2, 8, FRONT] : [s * 7.6, 2, FRONT]
      mood('Heard something outside'); look(out[0] * 2, out[1] + (up ? 5 : 0), 3); me.wideTo = 1.15; yield * wait(rnd(0.4, 0.8)); me.wideTo = 1
      if (random() < 0.4) { lookAtYou(); yield * wait(0.4); chatter(0.7); yield * wait(0.6); look(out[0] * 2, out[1], 3) }
      mood('Leaving the screen'); yield * go(...out, 4.6)
      mood('Away, outside the screen'); yield * wait(rnd(0.8, 2))
      for (const what of [pick(['talk', 'talk', 'peek', 'scan']), pick(['peek', 'scan', 'talk', '', ''])]) {
        if (what === 'talk') { mood('Talking outside the screen'); chatter(rnd(1.1, 2)); yield * wait(rnd(1.8, 2.8)) }
        if (what === 'peek') {
          mood('Peeking in from the edge'); lookAtYou()
          if (up) yield * go(out[0], 4.55, FRONT, 2.4); else yield * go(s * 4.35, 1.7, FRONT, 2.4)
          yield * wait(0.4); blink(); look(-s * 3, 0, 1); yield * wait(0.7); lookAtYou(); yield * wait(0.5); yield * go(...out, 6); yield * wait(rnd(0.3, 0.9))
        }
        if (what === 'scan') { const i = s < 0 ? 0 : 2; mood(`Scanning ${LABEL[i]} from outside`); lookAtTube(i); yield * go(s * 5.6, 1.9, FRONT + 0.3, 3); yield * sweep(i, 1.1); yield * go(...out, 5) }
      }
      if (random() < 0.5) { Object.assign(me.pos, { x: -s * 7.6, y: 2.1, z: FRONT }); me.goal = { ...me.pos }; me.vel = { x: 0, y: 0, z: 0 } }          // comes back from the other side
      mood('Coming back'); look(0, 1, 1); yield * go(sign(me.pos.x) * 1.4, 1.8, FRONT, 3.6); lookAtYou(); blink(); yield * wait(0.4)
    },
    * wander () {
      mood('Floating around')
      for (let k = pick([1, 2, 2]); k--;) {
        const x = rnd(-2.6, 2.6); const y = rnd(1.4, 2.4); look(x * 1.6, rnd(0, 3), 6); yield * go(x, y, rnd(2.4, 4), 2.1)
        const i = pick([0, 1, 2]); if (random() < 0.5) lookAtTube(i); else look(rnd(-6, 6), rnd(-1, 5), 9)
        yield * wait(rnd(0.5, 1.4))
      }
    },
    * nap () {
      const i = pick([0, 1, 2]); mood('Looking for a place to nap'); me.lidTo = 0.4; yield * go(TUBE.x[i], SEAT + 0.3, 0.6, 2.2); yield * go(TUBE.x[i], SEAT, 0.6, 1.2)
      me.sit = true; look(TUBE.x[i], 1.6, 9); mood('Falling asleep'); yield * wait(0.8); me.lidTo = 0.75; me.nod = 0.25; yield * wait(1); me.lidTo = 1; me.powerTo = 0.25; me.nod = 0.4; me.tilt = 0.18; mood('Sleeping')
      for (let k = pick([3, 4, 5]); k--;) { yield * wait(1); me.bubble = { text: k % 2 ? 'Z z' : 'z Z z', left: 1.5, big: false, bits: 0 }; yield * wait(1.7) }
      need.sleep = 0; me.lidTo = 0; me.powerTo = 1; me.nod = me.tilt = 0; me.vel.y += 2; kick(i, 0.6); mood('Woke up with a start'); say('!', 0.7); me.wideTo = 1.2; yield * wait(0.5)
      look(-5, 1, 6); yield * wait(0.35); look(5, 1, 6); yield * wait(0.35); lookAtYou(); me.wideTo = 1; blink(); yield * wait(0.6)
    },

    // ---------------------------------------------------------------- things that happen to it

    * notice (i, change) {                                        // a temperature jumped
      mood(`${LABEL[i]} ${change > 0 ? 'jumped up' : 'dropped'}`); say('!', 0.7); me.wideTo = 1.25; me.vel.y += 1.4; lookAtTube(i); yield * wait(0.45)
      yield * go(...beside(i), 6.5); me.wideTo = 1; yield * focus(); yield * sweep(i, 0.9)
      lookAtYou(); yield * wait(0.25); say(`${change > 0 ? '+' : '−'}${abs(round(change))}°`, 1.4); mood(`Reporting ${LABEL[i]}`); yield * wait(1.2)
    },
    * lost () {                                                   // no readings at all
      say('?', 1.4); me.tilt = 0.35; mood('No readings, confused'); yield * wait(1.2); me.tilt = 0
      for (;;) {
        const i = pick([0, 1, 2]); mood('Looking for the readings'); lookAtTube(i); yield * go(...beside(i)); yield * sweep(i, 0.8)
        if (random() < 0.5) { const [x] = beside(i); yield * go(x, 1.05, 2.1); yield * bump(i, x, 1.05); yield * bump(i, x, 1.05) }
        lookAtYou(); yield * wait(0.3); say(pick(['?', 'NO DATA']), 1.6); yield * shake(); yield * wait(rnd(0.8, 2))
      }
    },
    * alarm () {                                                  // something is too hot
      let i = hottest().i; mood(`${LABEL[i]} is too hot`); me.wideTo = 1.25; blink(0.2); say('!', 0.8, true); me.vel.y += 2; lookAtTube(i); yield * wait(0.4)
      yield * go(...beside(i), 7); yield * sweep(i, 0.6); let next = 'warn'
      for (;;) {
        i = hottest().i; const t = tubes[i]; me.wideTo = 1.1
        if (next === 'warn') {
          mood('Warning you'); lookAtYou(); const p = at(rnd(-0.7, 0.7), 2.1, 6.4); yield * go(p.x, p.y, p.z, 8); say(`${t.name} HOT!`, 1.7, true); yield * shake(3, 0.35); yield * wait(0.7); next = pick(['cool', 'cool', 'panic'])
        } else if (next === 'cool') {
          mood(`Blowing on ${t.name}`); lookAtTube(i, t.y); const [x] = beside(i); yield * go(x, 1.4, FRONT, 7); me.nod = -0.12; yield * wait(0.2); me.nod = 0.1; me.blow = 1
          for (let s = 0; s < 1.5; s += dt) { kick(i, -sign(x - t.x) * dt * 5); yield } me.blow = 0; me.nod = 0; yield * wait(0.25); next = pick(['warn', 'panic', 'check', 'knock'])
        } else if (next === 'check') { mood(`Checking ${t.name} again`); yield * go(...beside(i), 7); yield * sweep(i, 0.55); next = pick(['warn', 'cool']) } else if (next === 'knock') {
          mood(`Hammering on ${t.name}`); const x = t.x + sign(beside(i)[0] - t.x) * 1.55; lookAtTube(i, 1); yield * go(x, 1.05, 2.1, 7); for (let k = 0; k < 4; k++) yield * bump(i, x, 1.05, 1.5); next = pick(['warn', 'cool'])
        } else {
          mood('Panicking'); for (const s of pick([[-1, 1, -1], [1, -1, 1]])) { look(s * 6, 2, 4); yield * go(s * rnd(2, 3), rnd(1.8, 2.5), rnd(2.4, 3.6), 9) } next = pick(['cool', 'warn'])
        }
      }
    },
    * relief () {
      mood('Cooled down'); blink(0.35); yield * wait(0.4); me.lidTo = 0.5; lookAtYou(); yield * go(rnd(-1, 1), 1.6, 3, 2); say('PHEW', 1.5); puff('steam', 10); me.nod = 0.3; yield * wait(1.1); me.nod = 0; me.lidTo = 0; blink(); yield * wait(0.6)
    }
  }
  function * bump (i, x, y, hard = 1) {
    const dx = TUBE.x[i] - x; const d = hypot(dx, 2.1); const near = TUBE.r + BODY; const hitX = TUBE.x[i] - dx / d * near; const hitZ = 2.1 / d * near
    fly(hitX, y, hitZ, 8 * hard); let left = 0.5; while (far(me.goal) > 0.12 && (left -= dt) > 0) yield
    kick(i, sign(dx) * 1.5 * hard, -0.8 * hard); puff('dust', 4, { x: TUBE.x[i] - dx / d * TUBE.r, y, z: 2.1 / d * TUBE.r }); me.nod = 0.15
    fly(x, y, 2.1, 4 * hard); yield * wait(0.2 / hard); me.nod = 0
  }

  // ------------------------------------------------------------------ making up its mind

  const hottest = () => tubes.reduce((a, b) => b.heat > a.heat ? b : a)
  const mostCurious = () => need.tube.indexOf(max(...need.tube))
  const worry = () => hottest().heat > 0.35
  const FREE = ['scan', 'rounds', 'compare', 'dip', 'knock', 'hide', 'greet', 'leave', 'wander', 'nap']

  function start (name, ...with_) {
    Object.assign(me, { lidTo: 0, wideTo: 1, powerTo: 1, tilt: 0, nod: 0, twist: 0, blow: 0, sit: false }); me.beam.to = 0
    if (me.bubble.left > 0.4) me.bubble.left = 0.4
    last = me.doing; me.doing = name; act = acts[name](...with_)
  }
  function decide () {
    const curious = max(...need.tube); const all = need.tube.reduce((a, b) => a + b) / 3; const busy = max(...tubes.map(t => t.load))
    const want = {
      scan: curious, rounds: all * 1.15 - 0.1, compare: all * 0.75 + 0.22, dip: need.play, knock: need.play, hide: need.play, greet: need.you, leave: need.roam, wander: need.air, nap: need.sleep
    }
    let best = 'wander'; let most = -9
    for (const [name, w] of Object.entries(want)) { const score = w + rnd(0, 0.35) - (name === me.doing ? 0.5 : name === last ? 0.2 : 0); if (score > most) { most = score; best = name } }
    if (['dip', 'knock', 'hide'].includes(best)) need.play = 0
    if (best === 'leave') need.roam = 0
    if (best === 'wander') need.air = 0
    if (best === 'greet') need.you = 0
    start(best); rest = rnd(0.3, 1.5) * (1 - 0.6 * busy)
  }

  // ------------------------------------------------------------------ one frame

  function step (seconds) {
    dt = seconds; me.time += dt
    const known = tubes.filter(t => t.temp != null)
    const busy = max(...tubes.map(t => t.load)); const heat = max(...tubes.map(t => t.heat))
    for (const t of tubes) {
      need.tube[t.i] = min(1.4, need.tube[t.i] + dt * (0.02 + 0.03 * clamp(t.heat) + 0.015 * t.load))
      const w = t.wave; spring(w.x, 0, 46, 1.5, dt); spring(w.z, 0, 46, 1.5, dt); w.x.x = clamp(w.x.x, -0.3, 0.3); w.z.x = clamp(w.z.x, -0.3, 0.3); w.chop *= exp(-dt * 0.9)
      const d = hypot(me.pos.x - t.x, me.pos.z); if (d < 2.7 && me.pos.y < 2.8 && me.pos.y > -2) kick(t.i, me.vel.x * dt * 0.3)   // its wake
    }
    need.play = min(1.2, need.play + dt * 0.022); need.roam = min(1.2, need.roam + dt * 0.017); need.you = min(1.2, need.you + dt * 0.014); need.air = min(1.2, need.air + dt * 0.014)
    need.sleep = clamp(need.sleep + dt * (busy < 0.15 && heat < 0.3 && known.length ? 0.008 : -0.2), 0, 1.4)

    // things it cannot ignore
    blind = known.length ? 0 : blind + dt
    const jump = known.find(t => t.noted != null && abs(t.temp - t.noted) > 9)
    if (!me.angry && heat > 0.8) { me.angry = true; start('alarm') } else if (me.angry && (heat < 0.55 || !known.length)) { me.angry = false; start('relief') } else if (!me.angry && blind > 3 && me.doing !== 'lost') start('lost')
    else if (me.doing === 'lost' && known.length) { start('rounds') } else if (!me.angry && jump && !['notice', 'relief'].includes(me.doing)) { const change = jump.temp - jump.noted; jump.noted = jump.temp; start('notice', jump.i, change) }
    for (const t of known) t.noted = t.noted == null || me.angry ? t.temp : t.noted + (t.temp - t.noted) * (1 - exp(-dt / 6))

    if (act && act.next().done) { act = null; lookAtYou(); mood('Idle') }
    if (!act && (rest -= dt) <= 0) decide()

    // --- flying
    let to = me.path[0] || me.goal
    if (me.path.length && far(to) < 0.75) { me.path.shift(); to = me.path[0] || me.goal }
    const d = far(to); const v = me.path.length ? me.speed : min(me.speed, d * 4); const k = 1 - exp(-dt * (me.speed > 6 ? 9 : 5.5))
    for (const a of ['x', 'y', 'z']) { me.vel[a] += ((d > 1e-4 ? (to[a] - me.pos[a]) / d * v : 0) - me.vel[a]) * k; me.pos[a] += me.vel[a] * dt }
    for (const x of TUBE.x) {                                     // glass is solid
      const dx = me.pos.x - x; const r = hypot(dx, me.pos.z); const out = TUBE.r + BODY - r; const up = SEAT - 0.08 - me.pos.y
      if (out <= 0 || up <= 0) continue
      if (up < out + 0.4) { me.pos.y += up; me.vel.y = max(0, me.vel.y) } else { const nx = dx / r; const nz = me.pos.z / r; me.pos.x += nx * out; me.pos.z += nz * out; const into = min(0, me.vel.x * nx + me.vel.z * nz); me.vel.x -= into * nx; me.vel.z -= into * nz }
    }

    // --- head and eyes: the eyes go first, the head follows
    const g = me.gaze; const gx = g.x - me.pos.x; const gz = g.z - me.pos.z
    let yaw = atan2(gx, gz); if (abs(yaw) > 1.25) yaw = sign(yaw) * 1.25                                                      // never turns its back on you
    const pitch = clamp(atan2(me.pos.y - g.y, max(0.6, hypot(gx, gz))), -0.8, 0.8)
    const side = me.vel.x * cos(me.yaw.x) - me.vel.z * sin(me.yaw.x); const ahead = me.vel.x * sin(me.yaw.x) + me.vel.z * cos(me.yaw.x)
    const tremble = me.angry ? 0.5 : 0
    spring(me.yaw, yaw * 0.92 + me.twist, 60, 11, dt); spring(me.pitch, pitch * 0.85 + me.nod + clamp(ahead * 0.05, -0.25, 0.25), 60, 11, dt)
    spring(me.roll, me.tilt - clamp(side * 0.09, -0.5, 0.5) + 0.03 * sin(me.time * 0.9), 50, 9, dt)
    if (tremble) { me.yaw.v += rnd(-1, 1) * tremble; me.roll.v += rnd(-1, 1) * tremble }
    spring(me.eyeX, clamp((yaw - me.yaw.x) * 1.8, -1, 1), 400, 34, dt); spring(me.eyeY, clamp((pitch - me.pitch.x) * 1.8, -1, 1), 400, 34, dt)

    // --- lids, light, mouth
    if ((nextBlink -= dt) < 0) { if (me.lidTo < 0.6) blink(); nextBlink = rnd(1.8, 5) }
    me.blink -= dt
    spring(me.lid, me.blink > 0 ? 1 : me.lidTo, 900, 55, dt); spring(me.wide, me.wideTo, 200, 20, dt); spring(me.power, me.powerTo, 60, 14, dt)
    if (me.lid.x > 0.8 || !me.angry) me.red += ((me.angry ? 1 : 0) - me.red) * min(1, dt * 14)                               // changes colour behind a blink
    me.talk -= dt; spring(me.jaw, me.talk > 0 ? max(0, sin(me.time * 23) * 0.6 + sin(me.time * 9.7) * 0.6) : 0, 500, 32, dt)
    const b = me.bubble; b.left -= dt
    if (b.bits && b.left > 0 && (b.tick = (b.tick || 0) - dt) < 0) { b.tick = 0.16; b.text = Array.from({ length: 4 }, () => random() * 2 | 0).join('') }
    me.beam.on += (me.beam.to - me.beam.on) * (1 - exp(-dt * 14))
  }

  return {
    me, tubes, need, fx, step, actions: FREE,
    do: name => { if (acts[name]) start(name) },
    bob: () => me.sit ? 0 : 0.07 * sin(me.time * 2.1)
  }
}
