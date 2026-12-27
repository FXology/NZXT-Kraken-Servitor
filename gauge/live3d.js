// The 3D gauges on the cooler, drawn live: the skull with three glass tubes, and (in ring3d.js)
// the skull in a ring of tubes. How they look and move is set in look.js.
//
// The servitor is bolted down. Only the camera drifts a little, so you see that it is solid.
// Its eyes look around and blink. It is in one of four states: calm, busy, hot, or off when there
// are no readings. Each has its own colours and speeds, and it changes behind closed shutters.

import * as THREE from 'three'
import './look.js'
import { buildGauge, studio } from './gauge3d.js'
import { dye } from './parts3d.js'

const { PI, min, max, sin, cos, exp, random, round } = Math
const LOOK = globalThis.LOOK
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const rnd = (a, b) => a + random() * (b - a)
const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x) }
const NAMES = ['liquid', 'gpu', 'cpu']
const WHITE = new THREE.Color(1, 1, 1)
const EASED = ['eyes', 'lids', 'pulse', 'beat', 'flow', 'drift']  // these glide from one state to the next

/** The skull and its three glass tubes. */
export const createGauge3d = (canvas, { art, look } = {}) => bringAlive(canvas, {
  build: (renderer, { layout, order, numbers }, old) => buildGauge(renderer, { layout, order: order.split(' '), numbers, art, old }),
  view: { away: 40, half: 5.54, yaw: 0.17, pitch: 0.06 }, look
})

/** Light, camera, eyes and live numbers for a gauge. */
export async function bringAlive (canvas, { build, view, look: wanted }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(1)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  let look = { ...LOOK, ...wanted }
  const shapeOf = l => [l.layout, l.order, l.numbers].join()      // a change in here needs new geometry
  let shape = shapeOf(look)
  let model = await build(renderer, look)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x000000)
  scene.environment = studio(renderer)
  scene.environmentIntensity = 0.6
  const key = new THREE.DirectionalLight(0xfff3e2, 3.1)
  key.position.set(-3, 8, 11)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 })
  Object.assign(key.shadow, { bias: -0.0008, normalBias: 0.05, radius: 4 })
  const cold = new THREE.DirectionalLight(0x8fb4ff, 0.8); cold.position.set(8, 2, -1)
  const warm = new THREE.DirectionalLight(0xffb878, 0.8); warm.position.set(-8, -1, 1)
  scene.add(model.group, key, cold, warm)
  renderer.shadowMap.autoUpdate = false                          // nothing that casts a shadow ever moves
  renderer.shadowMap.needsUpdate = true
  const camera = new THREE.PerspectiveCamera(2 * Math.atan(view.half / view.away) * 180 / PI, 1, view.away / 2, view.away * 1.5)

  const options = { fahrenheit: false }
  const gauges = NAMES.map(name => ({ name, temp: null, shown: 0, load: 0 }))
  const me = { x: 0, y: 0, toX: 0, toY: 0, shut: 1, closed: 1.2, wide: 1, toWide: 1, next: 2.5, known: false, load: 0, state: 'calm', dressed: 'calm' }
  for (const k of EASED) me[k] = look['calm.' + k]
  const turn = { flow: random() * 100, beat: 0, drift: random() * 100 }                                                // how far each movement has come
  let size = 0
  let paint = {}
  const tones = {}                                               // the colours of each state

  function dress () {                                            // colours that change only with the settings
    const c = k => new THREE.Color(look[k])
    paint = { cool: c('liquidCool'), warm: c('liquidWarm'), hot: c('liquidHot'), number: c('numberColor'), off: c('liquidCool').multiplyScalar(0.3) }
    for (const s of ['calm', 'busy', 'hot', 'off']) tones[s] = { eye: c(s + '.eye'), lamp: c(s + '.lamp'), painted: look[s + '.eye'] === LOOK['calm.eye'] }
    for (const [k, list] of Object.entries(model.paints ?? {})) for (const m of list) dye(m, look[k], LOOK[k])
    renderer.toneMappingExposure = look.light
  }
  dress()

  let building = false
  async function rebuild () {
    if (building) return
    building = true
    try {
      while (shapeOf(look) !== shape) {
        const next = shapeOf(look)
        const old = model
        model = await build(renderer, look, old)
        shape = next
        scene.remove(old.group); old.dispose?.()
        scene.add(model.group)
        dress()
        renderer.shadowMap.needsUpdate = true
      }
    } finally { building = false }
  }

  const gaze = ([x, y]) => { me.toX = x; me.toY = y }
  const blink = (long = 0.12) => { me.closed = max(me.closed, long) }
  const at = (g, what) => look[g.name + '.' + what]
  const span = g => max(1, at(g, 'hot') - at(g, 'warm'))
  const heat = g => g.temp == null ? -9 : (g.shown - at(g, 'hot')) / span(g)                                           // 0 is too hot

  function state () {
    if (gauges.every(g => g.temp == null)) return 'off'
    const limit = me.state === 'hot' ? -0.25 : -0.03         // a little slack, so it does not flicker between two states
    if (gauges.some(g => heat(g) >= limit)) return 'hot'
    return me.load * 100 >= look.busyAt - (me.state === 'busy' ? 10 : 0) ? 'busy' : 'calm'
  }

  function live (dt) {
    for (const g of gauges) if (g.temp != null) g.shown += (g.temp - g.shown) * (1 - exp(-dt * 2.2 * look.react))
    me.load += (max(...gauges.map(g => g.load)) - me.load) * (1 - exp(-dt * 1.2))
    const worst = gauges.reduce((a, b) => heat(b) > heat(a) ? b : a)
    const now = state()
    if (now !== me.state && me.known) {
      if (now === 'hot') gaze(model.spots[worst.name]); else gaze([0, 0])
      me.state = now; me.next = 2; blink(0.3)
    }
    if (me.shut > 0.9) me.dressed = me.state                     // the colour changes behind closed shutters
    for (const k of EASED) me[k] += (look[me.state + '.' + k] - me[k]) * (1 - exp(-dt * 3))
    turn.flow += dt * me.flow; turn.beat += dt * me.beat * 2 * PI; turn.drift += dt * me.drift

    const eyes = look[me.state + '.eyes']
    if (eyes > 0) me.next -= dt * eyes
    else { gaze([0, 0]); me.toWide = 1 }
    if (me.next < 0) {
      const what = random()
      if (me.state === 'hot') {                                  // keeps glancing at the tube that is too hot
        gaze(what < 0.5 ? model.spots[worst.name] : [rnd(-1, 1), rnd(-0.3, 0.6)])
        if (random() < 0.3) blink(0.08)
        me.toWide = rnd(0.7, 0.9); me.next = rnd(1, 2.8)
      } else {
        if (what < 0.3) blink(rnd(0.08, 0.16))
        else if (what < 0.5) gaze(model.spots[NAMES[random() * 3 | 0]])                                                // checks a tube
        else if (what < 0.7) me.toWide = rnd(0.82, 1.15)                                                              // focuses
        else gaze([rnd(-0.9, 0.9), rnd(-0.4, 0.5)])
        if (random() < 0.25) gaze([0, 0])
        me.next = rnd(0.9, 3.8)
      }
    }
    me.closed -= dt
    const quick = 1 - exp(-dt * 22)
    me.x += (me.toX - me.x) * quick; me.y += (me.toY - me.y) * quick
    me.shut += ((me.closed > 0 ? 1 : me.lids) - me.shut) * (1 - exp(-dt * 26))
    me.wide += (me.toWide - me.wide) * (1 - exp(-dt * 6))
  }

  function colorOf (g) {                                         // yellow at the first limit, red at the second
    const w = at(g, 'warm'); const s = span(g)
    return paint.cool.clone().lerp(paint.warm, smooth(w - s * 0.5, w, g.shown)).lerp(paint.hot, smooth(w + s * 0.3, w + s, g.shown))
  }

  function pose () {
    const wave = 0.5 + 0.5 * sin(turn.beat)
    const shine = 1 + 0.35 * me.pulse * wave
    const { eye, lamp, painted } = tones[me.dressed]
    const { iris, pupil, lamp: glare, inner } = model.skull
    for (const e of [iris, pupil]) { e.look.value.set(me.x, me.y); e.hot.value = painted ? 0 : 1; e.dye.value.copy(eye); e.power.value = shine }
    iris.shut.value = clamp(me.shut); iris.wide.value = me.wide
    pupil.power.value = shine * (1 - 0.85 * clamp(me.shut))
    glare.color.copy(eye); inner.color.copy(eye)
    glare.intensity = 0.3 * shine * (1 - 0.8 * clamp(me.shut)) * (1 + me.pulse); inner.intensity = 0.015 * shine
    model.lamps.color.copy(lamp).multiplyScalar(1 + me.pulse * (wave - 0.65))

    const anyHot = me.state === 'hot'
    for (const g of gauges) {
      const tube = model.tubes[g.name]
      const known = g.temp != null
      const color = known ? colorOf(g) : paint.off
      tube.show({
        color,
        level: known ? clamp((round(g.shown * 10) / 10 - at(g, 'low')) / max(1, at(g, 'high') - at(g, 'low')), 0.05, 0.96) : 0.05,
        words: known ? String(round(options.fahrenheit ? g.shown * 1.8 + 32 : g.shown)) : '--',
        number: look.numberFrom !== 'liquid' ? paint.number : look.numbers === 'window' ? steps(color) : steps(color).lerp(WHITE, 0.6)
      })
      const pulsing = !anyHot || heat(g) >= -0.25                // when something is too hot, only that tube pulses
      tube.shine((known ? 1 : 0.2) * look.glow * (1 + (pulsing ? 0.8 * me.pulse * wave : 0)), turn.flow)
    }
    const yaw = view.yaw * look.sway * sin(turn.drift * 0.38); const pitch = view.pitch * look.sway * sin(turn.drift * 0.27 + 1)
    camera.position.set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)).multiplyScalar(view.away)
    camera.lookAt(0, 0, 0)
  }
  const steps = c => new THREE.Color(...c.toArray().map(v => round(v * 40) / 40))                                       // in small steps, so the number is not painted again every frame

  return {
    options,
    get state () { return me.state },
    get angry () { return me.state === 'hot' },
    run: live,

    /** Change the look. `changes` holds any of the settings in look.js. */
    apply (changes) {
      const next = { ...look }
      for (const k in LOOK) if (changes[k] != null) next[k] = changes[k]
      if (Object.keys(LOOK).every(k => next[k] === look[k])) return
      look = next
      dress()
      if (shapeOf(look) !== shape) rebuild().catch(console.error)
    },

    /** Temperatures in °C, loads 0 to 1. Leave out or pass null for what is unknown. */
    set (stats) {
      const before = max(...gauges.map(g => g.load))
      for (const g of gauges) {
        const s = stats[g.name] ?? {}
        if (!Number.isFinite(s.temp)) g.temp = null
        else { if (g.temp == null) g.shown = s.temp; g.temp = s.temp }
        g.load = Number.isFinite(s.load) ? clamp(s.load) : 0
      }
      const busiest = gauges.reduce((a, b) => b.load > a.load ? b : a)
      if (me.known && busiest.load - before > 0.3 && look[me.state + '.eyes'] > 0) { gaze(model.spots[busiest.name]); me.toWide = 1.2; me.next = 1.4 }   // a sudden load catches its eye
      me.known = true
    },

    draw (dt, px) {
      if (size !== px) { size = px; renderer.setSize(px, px, false) }
      live(dt)
      pose()
      renderer.render(scene, camera)
    }
  }
}
