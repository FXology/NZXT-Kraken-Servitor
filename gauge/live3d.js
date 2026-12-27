// The 3D gauges on the cooler, drawn live: the skull with three big capsules, and (in ring3d.js)
// the big head in a ring of tubes.
//
// The servitor is bolted down. Only the camera drifts a little, so you see that it is solid.
// Its eyes look around and blink, and they turn red when something gets too hot.

import * as THREE from 'three'
import { buildGauge, studio } from './gauge3d.js'
import { RANGE } from './parts3d.js'

const { PI, min, max, sin, exp, random, round } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const rnd = (a, b) => a + random() * (b - a)
const NAMES = ['liquid', 'gpu', 'cpu']
const BLUE = new THREE.Color(0x35c8ff)
const RED = new THREE.Color(0xff2a10)
const EYE_BLUE = new THREE.Color(0x2bb4ff)

/** The skull and its three big capsules. */
export const createGauge3d = (canvas, { art } = {}) => bringAlive(canvas, {
  build: renderer => buildGauge(renderer, { layout: 'C', art }),
  spots: { liquid: [-0.6, -0.9], gpu: [0, -0.9], cpu: [0.6, -0.9] },
  view: { away: 40, half: 5.54, yaw: 0.17, pitch: 0.06 }, glow: 1.5
})

/** Light, camera, eyes and live numbers for a gauge. `spots`: where its eyes turn to see each number. */
export async function bringAlive (canvas, { build, spots, view, glow }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(1)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  const { group, skull, tubes, lamps } = await build(renderer)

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
  scene.add(group, key, cold, warm)
  renderer.shadowMap.autoUpdate = false                          // nothing that casts a shadow ever moves
  renderer.shadowMap.needsUpdate = true
  const camera = new THREE.PerspectiveCamera(2 * Math.atan(view.half / view.away) * 180 / PI, 1, view.away / 2, view.away * 1.5)

  const options = { fahrenheit: false }
  const gauges = NAMES.map(name => ({ name, spot: spots[name], temp: null, shown: 0, load: 0 }))
  const heatOf = g => g.temp == null ? 0 : (g.shown - RANGE[g.name][2]) / (RANGE[g.name][3] - RANGE[g.name][2])
  const me = { x: 0, y: 0, toX: 0, toY: 0, shut: 1, closed: 1.2, wide: 1, toWide: 1, red: 0, angry: false, next: 2.5, known: false }
  let time = random() * 100
  let size = 0

  const look = (x, y) => { me.toX = x; me.toY = y }
  const blink = (long = 0.12) => { me.closed = max(me.closed, long) }

  function live (dt) {
    time += dt
    for (const g of gauges) if (g.temp != null) g.shown += (g.temp - g.shown) * (1 - exp(-dt * 2.2))
    const worst = gauges.reduce((a, b) => heatOf(b) > heatOf(a) ? b : a)
    const heat = heatOf(worst)
    if (!me.angry && heat > 0.8) { me.angry = true; blink(0.3); look(...worst.spot); me.next = 2 }          // the colour changes behind closed shutters
    if (me.angry && heat < 0.55) { me.angry = false; blink(0.5); look(0, 0); me.next = 2 }
    if (me.shut > 0.9) me.red = me.angry ? 1 : 0

    me.next -= dt
    if (me.next < 0) {
      if (me.angry) {                                            // keeps glancing at the capsule that is too hot
        if (random() < 0.5) look(...worst.spot); else look(rnd(-1, 1), rnd(-0.3, 0.6))
        if (random() < 0.3) blink(0.08)
        me.toWide = rnd(0.7, 0.9); me.next = rnd(0.5, 1.4)
      } else {
        const what = random()
        if (what < 0.3) blink(rnd(0.08, 0.16))
        else if (what < 0.5) { const g = gauges[random() * 3 | 0]; look(...g.spot) }                        // checks a gauge
        else if (what < 0.7) me.toWide = rnd(0.82, 1.15)                                                              // focuses
        else look(rnd(-0.9, 0.9), rnd(-0.4, 0.5))
        if (random() < 0.25) look(0, 0)
        me.next = rnd(0.9, 3.8)
      }
    }
    me.closed -= dt
    const quick = 1 - exp(-dt * 22)
    me.x += (me.toX - me.x) * quick; me.y += (me.toY - me.y) * quick
    me.shut += ((me.closed > 0 ? 1 : 0) - me.shut) * (1 - exp(-dt * 26))
    me.wide += (me.toWide - me.wide) * (1 - exp(-dt * 6))
  }

  function pose () {
    const busy = max(...gauges.map(g => g.load))
    const throb = 0.5 + 0.5 * sin(time * 6.3)
    const shine = 1 + 0.05 * sin(time * 2.1) + me.red * 0.35 * throb
    for (const eye of [skull.iris, skull.pupil]) { eye.look.value.set(me.x, me.y); eye.hot.value = me.red; eye.power.value = shine }
    skull.iris.shut.value = clamp(me.shut); skull.iris.wide.value = me.wide
    skull.pupil.power.value = shine * (1 - 0.85 * clamp(me.shut))
    skull.lamp.color.copy(EYE_BLUE).lerp(RED, me.red); skull.inner.color.copy(skull.lamp.color)
    skull.lamp.intensity = 0.3 * shine * (1 - 0.8 * clamp(me.shut)) * (1 + me.red); skull.inner.intensity = 0.015 * shine
    lamps.color.copy(BLUE).lerp(RED, me.red).multiplyScalar(me.red ? 0.35 + throb : 0.85 + 0.15 * sin(time * (1 + 3 * busy)))

    for (const g of gauges) {
      const tube = tubes[g.name]
      const known = g.temp != null
      tube.set(known ? round(g.shown * 4) / 4 : null, known ? String(round(options.fahrenheit ? g.shown * 1.8 + 32 : g.shown)) : '--')
      tube.shine(known ? glow * (1 + (heatOf(g) > 0.8 ? 0.8 * throb : 0)) : 0.2, time)
    }
    const yaw = view.yaw * sin(time * 0.38); const pitch = view.pitch * sin(time * 0.27 + 1)
    camera.position.set(sin(yaw) * Math.cos(pitch), sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(view.away)
    camera.lookAt(0, 0, 0)
  }

  return {
    options,
    get angry () { return me.angry },
    run: live,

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
      if (me.known && busiest.load - before > 0.3) { look(...busiest.spot); me.toWide = 1.2; me.next = 1.4 }   // a sudden load catches its eye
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
