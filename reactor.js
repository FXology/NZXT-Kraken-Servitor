// The 3D reactor: a planetary gearbox driven by a caged plasma core, with the PC's
// temperature on a plate at the bottom. Everything is modelled in code.
//
// Units: the screen's edge is at radius 1 on the z = 0 plane, +z points at the viewer.
//
//   heat 0..1  how hot: metal glows from the middle outwards, core flares, sparks, steam
//   load 0..1  how busy: gears, core and smoke move faster
//
// Good places to start tweaking: PALETTE, SPEED, and buildMachine().

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

const PALETTE = {
  blue: 0x0a2f86, gold: 0xd59a3a, steel: 0x9aa1ab, iron: 0x3a3f47, wax: 0x8e0f12
}
const SPEED = { idle: 0.45, full: 2.4 } // sun gear, radians per second

const TAU = Math.PI * 2
const { sin, cos, random, min, max, abs, PI } = Math
const lerp = (a, b, t) => a + (b - a) * t
const step = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const between = (a, b) => a + (b - a) * random()

// ------------------------------------------------------------------ shader pieces

const NOISE = `
float hash3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
  return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y),
             mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z);
}
float fbm3(vec3 p){ return (noise3(p) * .5 + noise3(p * 2.03 + 7.) * .25 + noise3(p * 4.1 + 13.) * .125) / .875; }
`

// Shared by every material, updated once per frame.
const shared = { uHeat: { value: 0 }, uHot: { value: new THREE.Color() } }

// Worn, dirty metal. `paint` chips to bare steel on the bevels, `glow` is how much of
// the reactor's heat the part picks up.
function metal (color, { metalness = 1, roughness = 0.42, paint = 0, glow = 1, ...rest } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...rest })
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { uPaint: { value: paint }, uGlow: { value: glow } })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj, vObjN, vWorld;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position; vObjN = normal;
        vec4 wp = vec4(position, 1.);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWorld = (modelMatrix * wp).xyz;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vObj, vObjN, vWorld;
        uniform float uHeat, uPaint, uGlow; uniform vec3 uHot;
        ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float coarse = fbm3(vObj * 9.), fine = noise3(vObj * vec3(70., 70., 30.));
        float bevel = smoothstep(.25, .8, 1. - abs(abs(vObjN.z) * 2. - 1.) * 1.1);
        float worn = clamp(bevel * smoothstep(.25, .6, coarse) + smoothstep(.75, .79, coarse * .7 + fine * .4), 0., 1.) * uPaint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .44, .47), worn);
        diffuseColor.rgb *= mix(.45, 1., smoothstep(.22, .55, coarse));
        diffuseColor.rgb *= mix(.36, 1., smoothstep(-.42, .06, vWorld.z));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (fine - .5) * .28 + (.5 - coarse) * .5 - bevel * .12, .1, 1.);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 1., worn);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float reach = uHeat * 1.95 - length(vWorld.xy) * 1.15 - .28 + (coarse - .5) * .7;
        float glow = clamp(reach, 0., 1.2) * uGlow * (.5 + .75 * bevel);
        totalEmissiveRadiance += uHot * (glow * .12 + glow * glow * .9) + vec3(1., .45, .1) * pow(max(glow - .6, 0.), 2.) * 2.5;`)
  }
  // Every one of these has the same patched source, so they can share a program.
  material.customProgramCacheKey = () => 'worn-metal'
  return material
}

// ------------------------------------------------------------------ geometry helpers

const polar = (r, a) => new THREE.Vector2(r * cos(a), r * sin(a))

function merge (...parts) {
  return mergeGeometries(parts.map(g => {
    const flat = g.index ? g.toNonIndexed() : g
    flat.deleteAttribute('uv')
    return flat
  }))
}

function extrude (shape, depth, bevel, z = 0) {
  return new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: 1, curveSegments: 40
  }).translate(0, 0, z - depth / 2 + bevel)
}

// Outline of a gear with n teeth and module m (pitch radius = m * n / 2). `internal`
// gives the matching hole for a ring gear, whose gaps are centred on angle 0.
function gearOutline (n, m, internal = false) {
  const pitch = m * n / 2
  const tooth = TAU / n
  const [r0, w0, r1, w1] = internal
    ? [pitch - m * 0.9, 0.34, pitch + m * 1.1, 0.2]
    : [pitch - m * 1.1, 0.31, pitch + m * 0.9, 0.165]
  const points = []
  for (let i = 0; i < n; i++) {
    const a = i * tooth
    points.push(polar(r0, a - w0 * tooth), polar(r1, a - w1 * tooth), polar(r1, a + w1 * tooth), polar(r0, a + w0 * tooth))
  }
  return points
}

const circle = r => new THREE.Path().absarc(0, 0, r, 0, TAU, true)

function windows (shape, count, r0, r1, fill = 0.7) {
  for (let i = 0; i < count; i++) {
    const a = i / count * TAU
    const w = fill * PI / count
    const hole = new THREE.Path()
    hole.absarc(0, 0, r1, a - w, a + w, false)
    hole.absarc(0, 0, r0, a + w * 0.8, a - w * 0.8, true)
    hole.closePath()
    shape.holes.push(hole)
  }
  return shape
}

const annulus = (r0, r1, depth, bevel, z = 0) => {
  const shape = new THREE.Shape().absarc(0, 0, r1, 0, TAU, false)
  shape.holes.push(circle(r0))
  return extrude(shape, depth, bevel, z)
}

// Cylinder pointing at the viewer.
const disc = (r, depth, z = 0, sides = 40, top = r) =>
  new THREE.CylinderGeometry(top, r, depth, sides).rotateX(PI / 2).translate(0, 0, z)

const bolts = (count, radius, size, z, offset = 0) => Array.from({ length: count }, (_, i) => {
  const p = polar(radius, offset + i / count * TAU)
  return disc(size, size * 1.1, z, 6, size * 0.85).rotateZ(i).translate(p.x, p.y, 0)
})

// ------------------------------------------------------------------ textures

function canvasTexture (w, h, paint) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d'), w, h)
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function smokeTexture () {
  const size = 128
  const grid = Array.from({ length: 4 }, (_, o) => Array.from({ length: (4 << o) ** 2 }, random))
  const sample = (o, x, y) => {
    const n = 4 << o
    const fx = x * (n - 1); const fy = y * (n - 1)
    const x0 = min(n - 2, fx | 0); const y0 = min(n - 2, fy | 0)
    const u = step(0, 1, fx - x0); const v = step(0, 1, fy - y0)
    const g = grid[o]
    return lerp(lerp(g[y0 * n + x0], g[y0 * n + x0 + 1], u), lerp(g[y0 * n + n + x0], g[y0 * n + n + x0 + 1], u), v)
  }
  return canvasTexture(size, size, ctx => {
    const image = ctx.createImageData(size, size)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size; const v = y / size
        const n = (sample(0, u, v) * 0.5 + sample(1, u, v) * 0.27 + sample(2, u, v) * 0.15 + sample(3, u, v) * 0.08)
        const r = Math.hypot(u - 0.5, v - 0.5) * 2
        const i = (y * size + x) * 4
        image.data.fill(255, i, i + 3)
        image.data[i + 3] = 255 * step(0.28, 0.85, n + 0.35 * (1 - r)) * step(1, 0.25, r)
      }
    }
    ctx.putImageData(image, 0, 0)
  })
}

// Reflections. A dark forge with a cold window, a blue rim light and a low fire.
function environment (renderer) {
  const room = new THREE.Scene()
  const panel = (color, power, w, h, x, y, z) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide
    }))
    p.position.set(x, y, z)
    p.lookAt(0, 0, 0)
    room.add(p)
  }
  room.background = new THREE.Color(0x05070c)
  panel(0xdfe9ff, 9, 3, 2, -3, 4, 4)
  panel(0x3f7dff, 7, 1.2, 6, 5, 1, 2)
  panel(0xffb066, 3, 5, 0.8, 0, -4.5, 3)
  panel(0xffffff, 2.5, 6, 0.4, 0, 1.5, 6)
  const generator = new THREE.PMREMGenerator(renderer)
  const texture = generator.fromScene(room, 0.02).texture
  generator.dispose()
  return texture
}

// ------------------------------------------------------------------ particles
// One quad per particle. Those with `streak` stretch along their velocity.

function particles (count, { map = null, additive = false, streak = 0 }) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const attribute = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size)
    a.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, a)
    return a
  }
  const aPos = attribute('aPos', 3)
  const aVel = attribute('aVel', 3)
  const aLook = attribute('aLook', 3) // size, spin
  const aColor = attribute('aColor', 4)
  geometry.instanceCount = count

  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { map: { value: map } },
    defines: map ? { USE_SPRITE: 1 } : {},
    vertexShader: `
      attribute vec3 aPos, aVel, aLook; attribute vec4 aColor;
      varying vec2 vUv; varying vec4 vColor;
      void main(){
        vUv = position.xy; vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(aPos, 1.);
        vec2 v = (modelViewMatrix * vec4(aVel, 0.)).xy;
        float speed = length(v);
        vec2 dir = speed > 1e-4 && ${streak.toFixed(3)} > 0. ? v / speed : vec2(cos(aLook.y), sin(aLook.y));
        vec2 q = position.xy * aLook.x;
        q.x *= 1. + speed * ${streak.toFixed(3)} / max(aLook.x, 1e-4);
        mv.xy += dir * q.x + vec2(-dir.y, dir.x) * q.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map; varying vec2 vUv; varying vec4 vColor;
      void main(){
        #ifdef USE_SPRITE
          float a = texture2D(map, vUv * .5 + .5).a;
        #else
          float a = smoothstep(1., 0., length(vUv)); a *= a;
        #endif
        gl_FragColor = vec4(vColor.rgb, vColor.a * a);
      }`
  }))
  mesh.frustumCulled = false

  const pool = Array.from({ length: count }, () => ({ life: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, spin: 0, turn: 0 }))
  let next = 0
  return {
    mesh,
    spawn (values) {
      const p = pool[next]
      next = (next + 1) % count
      Object.assign(p, { age: 0, vx: 0, vy: 0, vz: 0, turn: 0, spin: random() * TAU }, values)
    },
    // move(p, dt) changes velocity. look(p, k) returns [r, g, b, alpha, size], k = age 0..1
    update (dt, move, look) {
      pool.forEach((p, i) => {
        p.age += dt
        const k = p.age / p.life
        if (!(k < 1)) { aColor.array[i * 4 + 3] = 0; aLook.array[i * 3] = 0; return }
        move(p, dt)
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.spin += p.turn * dt
        const [r, g, b, a, size] = look(p, k)
        aPos.array.set([p.x, p.y, p.z], i * 3)
        aVel.array.set([p.vx, p.vy, p.vz], i * 3)
        aLook.array.set([size, p.spin, 0], i * 3)
        aColor.array.set([r, g, b, a], i * 4)
      })
      for (const a of [aPos, aVel, aLook, aColor]) a.needsUpdate = true
    }
  }
}

// ------------------------------------------------------------------ the machine

function buildMachine (scene) {
  const blue = metal(PALETTE.blue, { metalness: 0.35, roughness: 0.38, paint: 1, glow: 0.25 })
  const gold = metal(PALETTE.gold, { roughness: 0.3 })
  const steel = metal(PALETTE.steel, { roughness: 0.4 })
  const iron = metal(PALETTE.iron, { roughness: 0.5, glow: 0.4 })
  const add = (geometry, material, parent = scene, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = shadow
    parent.add(mesh)
    return mesh
  }
  const turning = [] // [object, angle offset, ratio to the sun gear]

  // --- back wall of the well
  const ribs = Array.from({ length: 24 }, (_, i) =>
    new THREE.BoxGeometry(0.5, 0.03, 0.08).translate(0.78, 0, -0.56).rotateZ(i / 24 * TAU))
  add(merge(disc(1.5, 0.05, -0.62), annulus(0.45, 0.53, 0.1, 0.012, -0.54), annulus(0.98, 1.4, 0.7, 0.02, -0.4), ...ribs), iron)

  // --- slow heavy gears in the dark
  const M = 0.0393
  const back = [[30, -0.6, 0.34], [26, 0.47, 0.62], [24, 0.6, -0.42]]
  for (const [i, [n, x, y]] of back.entries()) {
    const g = extrude(windows(new THREE.Shape(gearOutline(n, M * 1.15)), 6, 0.2, M * n * 0.44, 0.72), 0.08, 0.008, -0.36)
    const gear = add(merge(g, disc(0.13, 0.12, -0.34)), iron)
    gear.position.set(x, y, 0)
    turning.push([gear, 0, (i % 2 ? 1 : -1) * 8 / n])
  }

  // --- planetary gear set: sun 20 teeth, planets 11, ring 42. All of them really mesh.
  const SUN = 20; const PLANET = 11; const RING = 42
  const sunShape = new THREE.Shape(gearOutline(SUN, M))
  sunShape.holes.push(circle(0.302))
  const sun = add(merge(extrude(sunShape, 0.12, 0.01), ...bolts(10, 0.324, 0.009, 0.064)), gold)
  turning.push([sun, 0, 1])

  const ringShape = new THREE.Shape().absarc(0, 0, 1.04, 0, TAU, false)
  ringShape.holes.push(new THREE.Path(gearOutline(RING, M, true).reverse()))
  const ring = add(extrude(ringShape, 0.13, 0.01), metal(PALETTE.steel, { metalness: 0.85, roughness: 0.72 }))

  const orbit = M * (SUN + PLANET) / 2
  const contacts = []
  const planetAt = i => PI / 2 + i * TAU * 11 / (SUN + RING) // the only spacings where teeth line up
  for (let i = -2; i <= 2; i++) {
    const a = planetAt(i)
    const group = new THREE.Group()
    group.position.set(orbit * cos(a), orbit * sin(a), 0)
    scene.add(group)
    const shape = windows(new THREE.Shape(gearOutline(PLANET, M)), 5, 0.085, 0.142, 0.62)
    const wheel = add(merge(extrude(shape, 0.11, 0.01), disc(0.075, 0.15), ...bolts(5, 0.112, 0.01, 0.058, PI / 5)), i % 2 ? steel : gold, group)
    const offset = a + PI + PI / PLANET + a * SUN / PLANET // a gap faces the sun's tooth
    turning.push([wheel, offset, -SUN / PLANET])
    if (i === 0) turning.push([ring, a + (offset - a) * PLANET / RING, -SUN / RING])

    // hub caps stay still
    const cap = i === 0 ? 0.118 : 0.06
    add(merge(disc(cap, 0.05, 0.1, 40, cap * 0.94)), blue, group)
    add(new THREE.TorusGeometry(cap, 0.009, 8, 48).translate(0, 0, 0.105), gold, group)
    if (i === 0) {
      add(extrude(omega(), 0.24, 0.05).scale(0.066, 0.066, 0.1).translate(0, 0.0, 0.135), gold, group)
    } else {
      add(disc(0.026, 0.03, 0.13, 6), gold, group)
    }
    contacts.push(polar(M * SUN / 2, a), polar(M * RING / 2, a))
  }

  // --- pistons between the planets
  const pistons = []
  for (const at of [-1.5, -0.5, 0.5, 1.5]) {
    const a = planetAt(at)
    const group = new THREE.Group()
    group.rotation.z = a - PI / 2 // local +y points outwards
    scene.add(group)
    const tube = (r, y0, y1, sides = 24) => new THREE.CylinderGeometry(r, r, y1 - y0, sides).translate(0, (y0 + y1) / 2, 0.12)
    add(tube(0.047, 0.7, 0.92), blue, group)
    add(merge(tube(0.054, 0.68, 0.71), tube(0.054, 0.8, 0.82)), gold, group)
    const rod = add(merge(tube(0.021, 0.5, 0.75), tube(0.036, 0.475, 0.515, 6)), steel, group)
    pistons.push({ rod, phase: at * 1.9 })
  }

  // --- the core, in a bowl, inside a gimbal
  const bowl = new THREE.LatheGeometry([[0.1, -0.34], [0.22, -0.3], [0.285, -0.16], [0.302, -0.04]].map(p => new THREE.Vector2(...p)), 48).rotateX(PI / 2)
  steel.side = THREE.DoubleSide
  add(merge(bowl), steel, scene, false)
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.165, 48, 32), new THREE.ShaderMaterial({
    uniforms: { T: { value: 0 }, power: { value: 1 }, tint: { value: new THREE.Color() }, uHeat: shared.uHeat },
    vertexShader: `varying vec3 vP, vN, vV;
      void main(){ vP = position; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vP, vN, vV; uniform float T, power, uHeat; uniform vec3 tint; ${NOISE}
      void main(){
        vec3 q = vP * 11.;
        float w = fbm3(q + vec3(0., 0., T));
        float n = fbm3(q * 1.5 + w * 3.5 - vec3(0., T * .7, 0.));
        float vein = pow(clamp(1. - abs(n - .5) * 6., 0., 1.), 2.);
        float facing = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
        vec3 c = tint * (.25 + 1.5 * n * n + 1.1 * pow(1. - facing, 2.)) + mix(tint, vec3(1.), .4) * vein * 1.6;
        c += vec3(1.) * smoothstep(.55, 1., facing) * (.04 + .9 * uHeat);
        gl_FragColor = vec4(c * power, 1.);
      }`
  }))
  core.position.z = -0.02
  scene.add(core)

  const gimbal = [[0.262, 0.29, 0.05, gold], [0.222, 0.248, 0.045, blue], [0.186, 0.208, 0.035, steel]].map(([r0, r1, d, material], i) => {
    const pins = [0, PI].map(a => disc(0.017, 0.03).rotateX(PI / 2).translate((r0 + r1) / 2 * cos(a), (r0 + r1) / 2 * sin(a), 0))
    const mesh = add(merge(annulus(r0, r1, d, 0.006), ...pins), material)
    mesh.position.z = 0.0
    return { mesh, speed: [0.5, -0.72, 1.05][i], phase: i * 2.1 }
  })

  // --- hoses feeding the core
  for (const [side, bend] of [[-1, 0.12], [1, 0.05]]) {
    const path = new THREE.CatmullRomCurve3([
      [1.02, 0.02, 0.1], [0.86, -0.1 - bend, 0.24], [0.74, -0.3, 0.27], [0.6, -0.42, 0.2]
    ].map(([x, y, z]) => new THREE.Vector3(x * side, y, z)))
    add(new THREE.TubeGeometry(path, 40, 0.034, 12), metal(0x14161a, { metalness: 0.1, roughness: 0.62, glow: 0 }))
    for (const t of [0.12, 0.42, 0.72]) {
      const clamp = add(new THREE.CylinderGeometry(0.041, 0.041, 0.03, 20), gold)
      clamp.position.copy(path.getPoint(t))
      clamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), path.getTangent(t))
    }
  }

  // --- outer frame
  add(annulus(0.885, 1.3, 0.14, 0.014, 0.15), blue)
  add(new THREE.TorusGeometry(0.889, 0.013, 10, 120).translate(0, 0, 0.215), gold)
  add(merge(...bolts(36, 0.932, 0.0095, 0.225)), gold)
  add(merge(...Array.from({ length: 9 }, (_, i) =>
    extrude(new THREE.Shape([[-0.045, 0.872], [0.045, 0.872], [0.06, 1.1], [-0.06, 1.1]].map(p => new THREE.Vector2(...p))), 0.08, 0.01, 0.22)
      .rotateZ(planetAt(0) - PI / 2 + (i + 0.5) / 9 * TAU))), steel)

  // --- the plate with the readout
  const plateShape = inset => {
    const w0 = 0.6 - inset; const w1 = 0.4 - inset * 0.8; const top = -0.27 - inset; const bottom = -0.82 + inset; const c = 0.07
    return [[-w0 + c, top], [w0 - c, top], [w0, top - c], [w0 - 0.02, -0.5], [w1, bottom], [-w1, bottom], [-w0 + 0.02, -0.5], [-w0, top - c]]
      .map(p => new THREE.Vector2(...p)).reverse()
  }
  const Z = 0.3
  add(extrude(new THREE.Shape(plateShape(0)), 0.12, 0.016, Z - 0.03), blue)
  const trim = new THREE.Shape(plateShape(0.036))
  trim.holes.push(new THREE.Path(plateShape(0.062).reverse()))
  add(extrude(trim, 0.03, 0.007, Z + 0.035), gold)
  add(merge(...[[-0.55, -0.36], [0.55, -0.36], [-0.385, -0.775], [0.385, -0.775]].map(([x, y]) => disc(0.013, 0.02, Z + 0.035, 6).translate(x, y, 0))), steel)

  const box = { x: 0.54, top: -0.33, bottom: -0.76 }
  const glass = new THREE.ShapeGeometry(new THREE.Shape(plateShape(0.06)))
  const uv = glass.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) + box.x) / (box.x * 2), (uv.getY(i) - box.bottom) / (box.top - box.bottom))
  }
  const readout = canvasTexture(1080, 430, () => {})
  readout.anisotropy = 8
  const screen = new THREE.Mesh(glass.translate(0, 0, Z + 0.034), new THREE.MeshBasicMaterial({ map: readout, color: 0xf2f2f2 }))
  scene.add(screen)

  // --- exhausts on the plate's shoulders
  const vents = [-1, 1].map(side => {
    const pipe = new THREE.Group()
    pipe.position.set(side * 0.5, -0.27, Z - 0.02)
    pipe.rotation.z = -side * 0.35
    add(merge(new THREE.CylinderGeometry(0.03, 0.034, 0.1, 20, 1, true).translate(0, 0.03, 0)), steel, pipe)
    add(new THREE.TorusGeometry(0.032, 0.008, 8, 24).rotateX(PI / 2).translate(0, 0.08, 0), gold, pipe)
    scene.add(pipe)
    return { x: side * 0.53, y: -0.18, side }
  })

  // --- purity seal
  const seal = new THREE.Group()
  seal.position.set(0.47, -0.4, Z + 0.06)
  scene.add(seal)
  const wax = new THREE.Shape(Array.from({ length: 40 }, (_, i) => polar(0.05 + 0.005 * sin(i * 1.9) + 0.003 * sin(i * 3.1), i / 40 * TAU)))
  add(merge(extrude(wax, 0.022, 0.006), annulus(0.024, 0.032, 0.012, 0.003, 0.013)), new THREE.MeshStandardMaterial({ color: PALETTE.wax, roughness: 0.35 }), seal)
  const parchment = canvasTexture(64, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cdb98c'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#3a2a18'
    for (let y = 40; y < h - 16; y += 15) for (let x = 8; x < w - 12; x += 5 + random() * 8) ctx.fillRect(x, y, 3 + random() * 5, 5)
  })
  const strips = [[-0.012, 0.16, 0.2], [0.016, -0.14, 0.24]].map(([x, tilt, length], i) => {
    const strip = add(new THREE.PlaneGeometry(0.044, length, 1, 8).translate(0, -length / 2, 0),
      new THREE.MeshStandardMaterial({ map: parchment, roughness: 0.9, side: THREE.DoubleSide }), seal)
    strip.position.set(x, -0.02, -0.004 - i * 0.006)
    return { strip, tilt }
  })

  return { turning, pistons, core, gimbal, contacts, vents, strips, readout }
}

// Upside-down omega, about 2 units wide.
function omega () {
  const s = new THREE.Shape()
  const a = 0.29 * PI
  s.moveTo(cos(a), sin(a))
  s.lineTo(1.12, sin(a)); s.lineTo(1.12, 1.15); s.lineTo(0.3, 1.15); s.lineTo(0.3, 0.52)
  s.absarc(0, 0, 0.6, Math.acos(0.5), PI - Math.acos(0.5), true)
  s.lineTo(-0.3, 1.15); s.lineTo(-1.12, 1.15); s.lineTo(-1.12, sin(a)); s.lineTo(-cos(a), sin(a))
  s.absarc(0, 0, 1, PI - a, TAU + a, false)
  return s
}

// ------------------------------------------------------------------ readout

function drawReadout (texture, { big, left, right, notice }) {
  const canvas = texture.image
  const ctx = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  const back = ctx.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, w * 0.55)
  back.addColorStop(0, '#0a1a3a')
  back.addColorStop(1, '#02050c')
  ctx.fillStyle = back
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgb(0 0 0 / .28)'
  for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 3)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = '#3f8cff'
  const write = (text, x, y, size, color, weight = 700) => {
    ctx.font = `${weight} ${size}px Saira, sans-serif`
    ctx.fillStyle = color
    ctx.shadowBlur = size * 0.12
    ctx.fillText(text, x, y)
    return ctx.measureText(text).width
  }
  const slot = (s, x, top, size) => {
    write(s.name, x, top, size * 0.27 + 14, '#9fc0ff', 600)
    const width = write(s.text, x, top + size * 0.86, size, '#ffffff')
    if (s.unit) write(s.unit, x + width / 2 + size * (s.unit === '°' ? 0.17 : 0.3), top + size * 0.43, size * (s.unit.length > 1 ? 0.24 : 0.42), '#cfe0ff')
  }
  const sides = left || right
  if (big) slot(big, w / 2, 78, sides ? 320 : 360)
  if (left) slot(left, big ? w * 0.17 : w * 0.3, big ? 130 : 120, big ? 120 : 210)
  if (right) slot(right, big ? w * 0.83 : w * 0.7, big ? 130 : 120, big ? 120 : 210)
  if (notice) write(notice, w / 2, h - 28, 46, '#ffb38a', 600)
  texture.needsUpdate = true
}

// ------------------------------------------------------------------ putting it together

export function createReactor (canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x020307)
  scene.environment = environment(renderer)
  scene.environmentIntensity = 0.9
  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 10)
  const distance = 1 / Math.tan(17.5 * PI / 180)

  const key = new THREE.SpotLight(0xffeedd, 60, 0, 0.42, 0.6)
  key.position.set(-2, 2.6, 3.4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = 2
  key.shadow.camera.far = 7
  key.shadow.bias = -0.0008
  key.shadow.normalBias = 0.01
  const rim = new THREE.DirectionalLight(0x4d86ff, 0.9)
  rim.position.set(3, 0.4, 1.2)
  const coreLight = new THREE.PointLight(0xffffff, 1, 0, 2)
  coreLight.position.set(0, 0.03, 0.24)
  const forgeLight = new THREE.PointLight(0xffffff, 0, 0, 2) // red-hot metal lighting its surroundings
  forgeLight.position.set(0, 0.1, 0.5)
  scene.add(key, rim, coreLight, forgeLight)

  const machine = buildMachine(scene)
  const puff = smokeTexture()
  const smoke = particles(46, { map: puff })
  const steam = particles(60, { map: puff })
  const embers = particles(90, { additive: true, streak: 0.03 })
  const sparks = particles(220, { additive: true, streak: 0.045 })
  smoke.mesh.renderOrder = 1
  steam.mesh.renderOrder = 2
  embers.mesh.renderOrder = 3
  sparks.mesh.renderOrder = 4
  scene.add(smoke.mesh, steam.mesh, embers.mesh, sparks.mesh)

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }))
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 1)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let size = 0
  let time = random() * 100
  let angle = 0
  let sparkTimer = 0
  const due = { smoke: 0, embers: 0, steam: 0 }
  const tint = new THREE.Color()
  const { uHot } = shared

  // Runs `make` at `rate` times a second, whatever the frame rate.
  function emit (name, rate, dt, make) {
    due[name] += rate * dt
    while (due[name] >= 1) { due[name]--; make() }
  }

  function moveParticles (dt, heat, load) {
    emit('smoke', 3 + 4 * load, dt, () => {
      const a = between(0, TAU)
      smoke.spawn({ x: cos(a) * between(0.2, 0.8), y: between(-0.9, 0.1), z: between(0.1, 0.24), vx: between(-0.03, 0.03), vy: between(0.07, 0.16) * (1 + load), size: between(0.2, 0.42), turn: between(-0.25, 0.25), life: between(4, 7) })
    })
    smoke.update(dt, p => { p.vx += sin(time * 0.7 + p.y * 4) * 0.03 * dt }, (p, k) => {
      const near = 1 / (1 + (p.x * p.x + p.y * p.y) * 9)
      return [
        0.035 + tint.r * near * 0.3 + uHot.value.r * heat * near * 0.3,
        0.04 + tint.g * near * 0.3 + uHot.value.g * heat * near * 0.3,
        0.055 + tint.b * near * 0.3 + uHot.value.b * heat * near * 0.3,
        0.32 * step(0, 0.25, k) * step(1, 0.5, k), p.size * (0.7 + k)
      ]
    })

    emit('embers', 9 + 26 * heat, dt, () => embers.spawn({
      x: between(-0.85, 0.85), y: between(-0.95, -0.2), z: between(0.18, 0.55), vy: between(0.1, 0.3), size: between(0.004, 0.0085), life: between(2, 4.5), phase: random() * TAU
    }))
    embers.update(dt, p => {
      p.vx = sin(time * 1.7 + p.phase + p.y * 5) * 0.09
      p.vy += (0.22 + 0.3 * load - p.vy) * dt
    }, (p, k) => {
      const b = step(0, 0.1, k) * step(1, 0.4, k) * (0.65 + 0.35 * sin(time * 19 + p.phase * 7))
      return [5 * b, 1.7 * b, 0.35 * b, 1, p.size]
    })

    // Steam blows in bursts once it is properly hot.
    const pressure = step(0.55, 0.95, heat) * step(-0.1, 0.45, sin(time * 1.9) + 0.35 * sin(time * 5.3))
    emit('steam', 36 * pressure, dt, () => {
      const v = machine.vents[random() * 2 | 0]
      steam.spawn({ x: v.x, y: v.y, z: 0.3, vx: v.side * between(0.12, 0.4), vy: between(0.8, 1.25), vz: between(0, 0.15), size: between(0.05, 0.085), turn: between(-2, 2), life: between(0.7, 1.2) })
    })
    steam.update(dt, (p, d) => { p.vx *= 1 - 1.4 * d; p.vy *= 1 - 1.6 * d }, (p, k) =>
      [0.55, 0.5, 0.5, 0.3 * step(0, 0.08, k) * step(1, 0.1, k), p.size * (1 + 3 * k)])

    // Sparks fly where teeth bite.
    sparkTimer -= dt
    if (heat > 0.5 && sparkTimer < 0) {
      sparkTimer = between(0.05, 0.5) * lerp(2.2, 0.55, step(0.5, 1, heat))
      const at = machine.contacts[random() * machine.contacts.length | 0]
      const way = Math.atan2(at.y, at.x) + (random() < 0.5 ? 1 : -1) * PI / 2
      for (let n = between(6, 10 + 16 * heat); n > 0; n--) {
        const a = way + between(-0.5, 0.5)
        const v = between(0.5, 1.9)
        sparks.spawn({ x: at.x, y: at.y, z: 0.1, vx: cos(a) * v, vy: sin(a) * v + 0.3, vz: between(0.1, 0.9), size: between(0.0035, 0.0065), life: between(0.25, 0.8) })
      }
    }
    sparks.update(dt, (p, d) => { p.vy -= 2.6 * d }, (p, k) => {
      const b = 9 * (1 - k)
      return [b, b * lerp(0.75, 0.25, k), b * lerp(0.35, 0.03, k), 1, p.size]
    })
  }

  function advance (dt, heat, load) {
    time += dt
    angle += lerp(SPEED.idle, SPEED.full, load) * dt
    moveParticles(dt, heat, load)
  }
  for (let i = 0; i < 80; i++) advance(0.1, 0, 0.1) // start with smoke already in the air

  return {
    setReadout: slots => drawReadout(machine.readout, slots),

    draw ({ size: wanted, dt, heat, load, cool, hot }) {
      if (wanted !== size) {
        size = wanted
        renderer.setSize(size, size, false)
        composer.setSize(size, size)
      }
      tint.setRGB(...cool)
      uHot.value.setRGB(...hot)
      shared.uHeat.value = heat
      advance(dt, heat, load)

      for (const [object, offset, ratio] of machine.turning) object.rotation.z = offset + angle * ratio
      for (const { rod, phase } of machine.pistons) rod.position.y = 0.045 * sin(angle * 2.4 + phase)
      for (const { mesh, speed, phase } of machine.gimbal) mesh.rotation.set(phase + angle * speed, phase * 1.7 + angle * speed * 0.63, 0)
      for (const { strip, tilt } of machine.strips) strip.rotation.set(0.1 + 0.06 * sin(time * 2.1 + tilt * 9), 0, tilt + 0.05 * sin(time * 1.6 + tilt * 20))

      const flicker = 1 + heat * (0.22 * sin(time * 31) * sin(time * 17.3) + 0.12 * sin(time * 7.1))
      const power = (0.85 + 0.35 * load + 1.1 * heat * heat) * flicker
      const { T, power: corePower, tint: coreTint } = machine.core.material.uniforms
      T.value = (angle * 1.3 + time * 0.25) % 200
      corePower.value = power
      coreTint.value.copy(tint)
      coreLight.color.copy(tint)
      coreLight.intensity = 0.9 * power
      forgeLight.color.copy(uHot.value)
      forgeLight.intensity = 0.7 * heat * heat * flicker

      camera.position.set(sin(time * 0.31) * 0.3, sin(time * 0.23 + 1) * 0.2, distance)
      camera.lookAt(0, 0, 0)
      composer.render(dt)
    }
  }
}
