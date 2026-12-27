// A little servo skull that lives on the cooler: its mind and its body, no drawing.
//
// It has needs that grow over time: curiosity about each tube, wanting to play, to roam,
// to be noticed, to sleep. Whenever it is free it does what it needs most. Every action is
// a small script (a generator) that runs until its next `yield`, once per frame.
//
// Where it lives (npcplaces.js) tells it where the gauges are and where it can fly.

import { EYE } from './npcplaces.js'

const { abs, min, max, sin, cos, exp, hypot, atan2, random, round, sign } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const rnd = (a, b) => a + random() * (b - a)
const pick = list => list[random() * list.length | 0]
const S = (x = 0) => ({ x, v: 0 })
const spring = (s, to, k, d, dt) => { const n = Math.ceil(dt / 0.006); const h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * k - s.v * d) * h; s.x += s.v * h } }      // small steps, or stiff springs explode

const YOU = { x: 0, y: EYE.y, z: EYE.z }

export function createNpc (place) {
  const LABEL = place.label
  const tubes = LABEL.map((name, i) => ({ i, name, bump: 0, temp: null, heat: 0, load: 0, y: -0.7, seen: null, noted: null, wave: { x: S(), z: S(), chop: 0 } }))
  const me = {
    pos: { ...place.start }, vel: { x: 0, y: 0, z: 0 }, goal: { ...place.start }, path: [], speed: 3, sit: false,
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
  const lookAtTube = (i, v = tubes[i].y) => { me.gaze = place.point(i, v) }
  const blink = (long = 0.12) => { me.blink = max(me.blink, long) }
  const say = (text, left = 1.5, big = false) => { me.bubble = { text, left, big, bits: 0 }; me.talk = min(left, 0.25 + text.length * 0.09) }
  const chatter = left => { me.bubble = { text: '0110', left, big: false, bits: 1 }; me.talk = left }      // binaric: it talks in ones and zeroes
  const kick = (i, x, z = 0) => { const w = tubes[i].wave; w.x.v += x; w.z.v += z; w.chop = min(1, w.chop + abs(x) * 0.25) }
  const puff = (kind, n, to) => fx.push({ kind, n, from: { ...me.pos }, to })
  const pace = () => 1 + 0.35 * max(...tubes.map(t => max(t.load * 0.7, t.heat)))

  function * wait (s) { while ((s -= dt) > 0) yield }
  function fly (x, y, z, speed = 3.2) {
    me.speed = speed * pace(); me.sit = false; me.goal = { x, y, z }; me.path = place.route(me.pos, me.goal)
  }
  const far = p => hypot(p.x - me.pos.x, p.y - me.pos.y, p.z - me.pos.z)
  function * go (x, y, z, speed) { fly(x, y, z, speed); let left = 7; while ((me.path.length || far(me.goal) > 0.22) && (left -= dt) > 0) yield }
  const beside = i => place.spot(i, me.pos)
  function * nod (n = 2) { for (let k = 0; k < n; k++) { me.nod = 0.34; yield * wait(0.15); me.nod = -0.1; yield * wait(0.15) } me.nod = 0 }
  function * shake (n = 2, much = 0.45) { for (let k = 0; k < n; k++) { me.twist = much; yield * wait(0.13); me.twist = -much; yield * wait(0.13) } me.twist = 0 }
  function * focus () { me.lidTo = 0.45; me.wideTo = 0.75; yield * wait(0.22); me.wideTo = 1.18; yield * wait(0.18); me.lidTo = 0.15; me.wideTo = 1; yield * wait(0.12) }

  function * sweep (i, time = 1.5) {                              // the beam runs down the tube, over the number, and back to the surface
    const [low, high] = place.sweep(i)
    Object.assign(me.beam, { to: 1, tube: i, h: high })
    const follow = () => lookAtTube(i, me.beam.h)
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
      mood(`Off to the ${tubes[i].name} tube`); lookAtTube(i); yield * go(...beside(i))
      mood(`Scanning ${tubes[i].name}`); yield * focus(); yield * sweep(i); yield * verdict(i, before)
    },
    * rounds () {                                                 // all three, one after the other, like a guard
      mood('Doing its rounds')
      for (const { i, to } of place.rounds(me.pos.x > 0 ? -1 : 1)) { if (to) yield * go(...to, 3.8); lookAtTube(i); yield * wait(0.25); yield * sweep(i, 0.8); blink(); yield * wait(0.15) }
      lookAtYou(); yield * wait(0.3)
      const worst = hottest()
      if (tubes.some(t => t.temp == null)) { say('?'); yield * shake() } else if (worst.heat > 0.35) { say(`${worst.name} WARM`, 1.6); yield * shake(1, 0.3) } else { say('ALL OK', 1.5); yield * nod() }
      yield * wait(0.5)
    },
    * compare () {                                                // looks from one tube to the other and makes up its mind
      const { a, b, to } = place.compare()
      mood(`Comparing ${LABEL[a]} and ${LABEL[b]}`); yield * go(...to)
      for (const i of [a, b, a, b]) { lookAtTube(i); yield * wait(rnd(0.45, 0.8)) }
      const [p, q] = [tubes[a], tubes[b]]; if (p.temp == null || q.temp == null) return
      const hot = p.temp > q.temp ? p : q
      lookAtTube(hot.i); yield * wait(0.3); lookAtYou(); say(`${hot.name} HOTTER`, 1.7); me.tilt = hot === p ? 0.2 : -0.2; yield * wait(1.4); me.tilt = 0
    },
    * dip (i = pick(place.seats)) {
      const seat = place.seat(i)                                 // sits on a tube and looks down into it
      mood(`Sitting on the ${LABEL[i]} tube`); look(...seat.on); yield * go(...seat.over); yield * go(...seat.on, 2); me.sit = true; kick(i, 0.35)
      yield * wait(0.3); mood(`Looking into the ${LABEL[i]} tube`); me.gaze = seat.down; yield * wait(rnd(1, 1.8))
      for (let k = pick([1, 2]); k--;) { me.vel.y += 1.7; yield * wait(0.42); kick(i, pick([-1, 1]) * 1.1, 0.6); puff('dust', 5); yield * wait(0.35) }
      yield * wait(0.6); lookAtYou(); blink(); if (random() < 0.6) chatter(0.9); yield * wait(rnd(0.8, 1.6))
    },
    * knock (i = pick([0, 1, 2])) {                               // knocks on the glass and watches the liquid slosh
      const spot = place.knock(i, me.pos)
      mood(`Knocking on ${LABEL[i]}`); me.gaze = spot.dust; yield * go(...spot.from); yield * wait(0.25)
      for (let k = pick([2, 3]); k--;) { yield * bump(i, spot); yield * wait(0.12) }
      mood('Watching it slosh'); me.tilt = spot.side * 0.3; me.wideTo = 1.15; lookAtTube(i); yield * wait(rnd(1.2, 2)); me.tilt = 0; me.wideTo = 1
      if (random() < 0.5) { lookAtYou(); chatter(0.8); yield * wait(0.9) }
    },
    * hide (i = pick([0, 1, 2])) {                                // slips behind a tube and peeks out over the top
      mood('Sneaking behind the tubes'); let spot = place.hide(i); look(...spot.down); yield * go(...spot.down, 3.8)
      for (let k = pick([1, 2, 2]); k >= 0; k--) {
        lookAtYou(); mood('Peeking at you'); yield * go(...spot.up, 2.2); yield * wait(rnd(0.5, 1)); blink(0.1); yield * wait(rnd(0.3, 0.8))
        if (!k) break
        mood('Ducking'); yield * go(...spot.down, 6)
        i = place.hideNext(i); spot = place.hide(i); look(...spot.down); yield * go(...spot.down, 4); yield * wait(rnd(0.2, 0.7))
      }
      yield * go(...beside(i))
    },
    * greet () {                                                  // comes close to have a look at you
      mood('Coming to see you'); lookAtYou()
      const s = pick([-1, 1]); const p = place.you(s * rnd(0.3, 1)); yield * go(p.x, p.y, p.z, 3)
      mood('Looking at you'); yield * focus(); me.tilt = s * 0.35; yield * wait(rnd(0.6, 1)); me.tilt = -s * 0.2; blink(); yield * wait(0.6); me.tilt = 0
      const what = random()
      if (what < 0.35) { mood('Knocking on the screen'); for (let k = 0; k < 2; k++) { yield * go(p.x, p.y, place.tap, 9); puff('ring', 1); yield * go(p.x, p.y, p.z, 6); yield * wait(0.1) } yield * wait(0.5) } else if (what < 0.75) { mood('Talking to you'); chatter(1.6); yield * wait(0.7); yield * nod(1); yield * wait(0.8) } else { say(worry() ? 'WARM' : 'ALL OK'); yield * nod(); yield * wait(0.6) }
      need.you = 0; blink(); look(0, 1, 0); yield * wait(0.2); yield * go(...place.rest())
    },
    * leave (way = pick(['left', 'right', 'up'])) {                // has things to do outside the screen
      const door = place.leave(way); const { out } = door; const beyond = [out[0] * 2, out[1] * 1.6, 3]
      mood('Heard something outside'); look(...beyond); me.wideTo = 1.15; yield * wait(rnd(0.4, 0.8)); me.wideTo = 1
      if (random() < 0.4) { lookAtYou(); yield * wait(0.4); chatter(0.7); yield * wait(0.6); look(...beyond) }
      mood('Leaving the screen'); yield * go(...out, 4.6)
      mood('Away, outside the screen'); yield * wait(rnd(0.8, 2))
      for (const what of [pick(['talk', 'talk', 'peek', 'scan']), pick(['peek', 'scan', 'talk', '', ''])]) {
        if (what === 'talk') { mood('Talking outside the screen'); chatter(rnd(1.1, 2)); yield * wait(rnd(1.8, 2.8)) }
        if (what === 'peek') {
          mood('Peeking in from the edge'); lookAtYou()
          if (door.flip) me.tilt = Math.PI                         // hangs in upside down, like a bat
          yield * go(...door.peek, 2.4)
          yield * wait(0.4); blink(); look(-sign(out[0]) * 3, 0, 1); yield * wait(0.7); lookAtYou(); yield * wait(0.5); yield * go(...out, 6); me.tilt = 0; yield * wait(rnd(0.3, 0.9))
        }
        if (what === 'scan') { const i = door.tube; mood(`Scanning ${LABEL[i]} from outside`); lookAtTube(i); yield * go(...door.scan, 3); yield * sweep(i, 1.1); yield * go(...out, 5) }
      }
      if (door.other && random() < 0.5) { Object.assign(me.pos, door.other); me.goal = { ...me.pos }; me.vel = { x: 0, y: 0, z: 0 } }          // comes back from the other side
      mood('Coming back'); look(0, 1, 1); yield * go(...place.inside(me.pos), 3.6); lookAtYou(); blink(); yield * wait(0.4)
    },
    * wander () {
      mood('Floating around')
      for (let k = pick([1, 2, 2]); k--;) {
        const to = place.roam(); look(to[0] * 1.6, rnd(0, 3), 6); yield * go(...to, 2.1)
        const i = pick([0, 1, 2]); if (random() < 0.5) lookAtTube(i); else look(rnd(-6, 6), rnd(-1, 5), 9)
        yield * wait(rnd(0.5, 1.4))
      }
    },
    * nap () {
      const i = pick(place.seats); const seat = place.seat(i); mood('Looking for a place to nap'); me.lidTo = 0.4; yield * go(...seat.over, 2.2); yield * go(...seat.on, 1.2)
      me.sit = true; look(seat.on[0], seat.on[1] - 1.5, 9); mood('Falling asleep'); yield * wait(0.8); me.lidTo = 0.75; me.nod = 0.25; yield * wait(1); me.lidTo = 1; me.powerTo = 0.25; me.nod = 0.4; me.tilt = 0.18; mood('Sleeping')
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
        if (random() < 0.5) { const spot = place.knock(i, me.pos); yield * go(...spot.from); yield * bump(i, spot); yield * bump(i, spot) }
        lookAtYou(); yield * wait(0.3); say(pick(['?', 'NO DATA']), 1.6); yield * shake(); yield * wait(rnd(0.8, 2))
      }
    },
    * alarm () {                                                  // something is too hot
      let i = hottest().i; mood(`${LABEL[i]} is too hot`); me.wideTo = 1.25; blink(0.2); say('!', 0.8, true); me.vel.y += 2; lookAtTube(i); yield * wait(0.4)
      yield * go(...beside(i), 7); yield * sweep(i, 0.6); let next = 'warn'
      for (;;) {
        i = hottest().i; const t = tubes[i]; me.wideTo = 1.1
        if (next === 'warn') {
          mood('Warning you'); lookAtYou(); const p = place.you(rnd(-1, 1), true); yield * go(p.x, p.y, p.z, 8); say(`${t.name} HOT!`, 1.7, true); yield * shake(3, 0.35); yield * wait(0.7); next = pick(['cool', 'cool', 'panic'])
        } else if (next === 'cool') {
          mood(`Blowing on ${t.name}`); const spot = place.blow(i, me.pos); lookAtTube(i, spot.v ?? t.y); yield * go(...spot.to, 7); const push = sign(me.gaze.x - me.pos.x); me.nod = -0.12; yield * wait(0.2); me.nod = 0.1; me.blow = 1
          for (let s = 0; s < 1.5; s += dt) { kick(i, push * dt * 5); yield } me.blow = 0; me.nod = 0; yield * wait(0.25); next = pick(['warn', 'panic', 'check', 'knock'])
        } else if (next === 'check') { mood(`Checking ${t.name} again`); yield * go(...beside(i), 7); yield * sweep(i, 0.55); next = pick(['warn', 'cool']) } else if (next === 'knock') {
          mood(`Hammering on ${t.name}`); const spot = place.knock(i, me.pos); me.gaze = spot.dust; yield * go(...spot.from, 7); for (let k = 0; k < 4; k++) yield * bump(i, spot, 1.5); next = pick(['warn', 'cool'])
        } else {
          mood('Panicking'); for (const s of pick([[-1, 1, -1], [1, -1, 1]])) { look(s * 6, 2, 4); yield * go(...place.panic(s), 9) } next = pick(['cool', 'warn'])
        }
      }
    },
    * relief () {
      mood('Cooled down'); blink(0.35); yield * wait(0.4); me.lidTo = 0.5; lookAtYou(); yield * go(...place.rest(), 2); say('PHEW', 1.5); puff('steam', 10); me.nod = 0.3; yield * wait(1.1); me.nod = 0; me.lidTo = 0; blink(); yield * wait(0.6)
    }
  }
  function * bump (i, spot, hard = 1) {
    fly(...spot.hit, 8 * hard); let left = 0.5; while (far(me.goal) > 0.12 && (left -= dt) > 0) yield
    kick(i, spot.kick[0] * hard, spot.kick[1] * hard); tubes[i].bump = 1; puff('dust', 4, spot.dust); me.nod = 0.15
    fly(...spot.from, 4 * hard); yield * wait(0.2 / hard); me.nod = 0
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
      t.bump *= exp(-dt * 7); if (place.near(t.i, me.pos)) kick(t.i, me.vel.x * dt * 0.3)   // its wake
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
    place.solid(me.pos, me.vel)                                   // things are solid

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
