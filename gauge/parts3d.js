// What the 3D scenes share: worn metal, glowing liquid, digital displays and the temperature colours.

import * as THREE from 'three'
import { drawDigits } from './digits.js'

const { min, max } = Math

// Glowing green while cool, yellow when warm, red when hot. The second pair of numbers: getting warm, too hot.
export const RANGE = { liquid: [15, 65, 40, 56], gpu: [20, 95, 62, 86], cpu: [20, 100, 65, 92] }
export function heatColor (name, t) {
  const [, , warm, hot] = RANGE[name]
  const h = (t - warm) / (hot - warm)
  const step = (a, b) => { const x = min(1, max(0, (h - a) / (b - a))); return x * x * (3 - 2 * x) }
  return new THREE.Color(0.02, 1, 0.012).lerp(new THREE.Color(1, 0.62, 0.005), step(0, 0.36)).lerp(new THREE.Color(1, 0.018, 0.004), step(0.5, 0.9))
}
export const fullness = (name, t) => (t - RANGE[name][0]) / (RANGE[name][1] - RANGE[name][0])

export const NOISE = `
  float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }`

export const LIQUID = `${NOISE}
  vec3 liquid(vec3 color, vec2 v, float round_, float skin, float time){
    float cloud = noise(vec3(v * vec2(4., 3.5) + vec2(0., -time * .15), time * .1));
    float vein = 1. - abs(2. * noise(vec3(v * vec2(3., 1.5) + cloud * 1.2 + vec2(0., -time * .3), 7. + time * .15)) - 1.);   // energy moving through it
    return color * (.2 + .6 * round_) * (.55 + .6 * cloud) + (color + .06) * (pow(vein, 8.) * .8 + .1) * (.9 + .1 * sin(time * 2.1)) + (color * .7 + .12) * skin;
  }`

/** A small screen with digital-clock numbers. `tall` is its height for a width of 1. */
export function display (tall) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = Math.round(512 * tall)
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const c = canvas.getContext('2d')
  return {
    map,
    show (temp, color) {
      const paint = white => `#${color.clone().lerp(new THREE.Color(1, 1, 1), white).getHexString()}`
      c.fillStyle = '#020402'; c.fillRect(0, 0, 512, canvas.height)
      drawDigits(c, String(Math.round(temp)), 256, canvas.height * 0.52, 440, canvas.height * 0.84, { lit: paint(0.02), core: paint(0.3), off: paint(0) + '1c', glow: 30 })
      map.needsUpdate = true
    }
  }
}

export async function workshop (renderer, art) {
  const picture = await new THREE.TextureLoader().loadAsync(art + 'machine.webp')
  picture.colorSpace = THREE.SRGBColorSpace
  picture.anisotropy = 8
  const shade = { value: null }                                  // how open each spot is, see measure()

  // Worn metal. Front faces take the painted colour, everything else a speckled metal of the same kind.
  function metal ({ color, paint = 1, bright = 1, ribs = 0, still = true, ...rest }) {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.55, envMapIntensity: 1.6, ...rest })
    const own = { picture: { value: picture }, base: { value: new THREE.Color(color) }, paint: { value: paint }, bright: { value: bright }, ribs: { value: ribs }, shade }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, own)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 spot; varying vec2 vSpot; varying vec3 vSpace, vOut, vWorld; varying vec2 vRun;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot; vSpace = position; vWorld = (modelMatrix * vec4(position, 1.)).xyz; vOut = normal; vRun = uv;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vSpot, vRun; varying vec3 vSpace, vOut, vWorld; uniform sampler2D picture, shade; uniform vec3 base; uniform float paint, bright, ribs; ${NOISE}
          float open;`)
        .replace('#include <map_fragment>', `
          float wear = noise(vSpace * 14.) * .55 + noise(vSpace * 37.) * .45;
          vec3 plain = base * mix(.55, 1.2, smoothstep(.2, .6, wear));
          vec3 seen = texture2D(picture, vec2(vSpot.x, 1. - vSpot.y)).rgb;
          float use = vSpot.x < 0. ? 0. : paint * smoothstep(.12, .5, normalize(vOut).z);
          diffuseColor.rgb = mix(plain, seen, use) * bright;
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, .78);
          open = ${still ? 'texture2D(shade, vWorld.xy / 14. + .5).r' : '1.'};
          if (ribs > 0.) diffuseColor.rgb *= mix(.35, 1.15, smoothstep(-.7, .5, sin(vRun.x * ribs)));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + (.5 - wear) * .5, .12, 1.);')
        .replace('#include <normal_fragment_maps>', `float h = use > .5 ? dot(seen, vec3(.33)) : wear * .25;
          normal = normalize(normal - vec3(dFdx(h), dFdy(h), 0.) * 1.1);`)
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= open * open; reflectedLight.indirectSpecular *= open * open;
          reflectedLight.directDiffuse *= mix(.12, 1., open); reflectedLight.directSpecular *= open * open;`)
    }
    m.customProgramCacheKey = () => 'metal' + still
    return m
  }

  // How open is each spot? Look at the depth from the front and compare every point with its surroundings.
  function measure (group) {
    const N = 512
    const eye = new THREE.OrthographicCamera(-7, 7, 7, -7, 0, 20); eye.position.z = 10
    const target = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType })
    const scene = new THREE.Scene(); scene.add(group)
    scene.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float z; void main(){ vec4 p = modelMatrix * vec4(position, 1.); z = p.z; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying float z; void main(){ gl_FragColor = vec4(z + 4., 0., 0., 1.); }' })
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye)
    const raw = new Float32Array(N * N * 4); renderer.readRenderTargetPixels(target, 0, 0, N, N, raw); renderer.setRenderTarget(null)
    const z = new Float32Array(N * N); for (let i = 0; i < z.length; i++) z[i] = raw[i * 4]
    const soft = (a, r) => {                                     // three box blurs are as good as a gaussian
      for (let pass = 0; pass < 3; pass++) for (const [s, t] of [[1, N], [N, 1]]) {
        const b = new Float32Array(a.length)
        for (let j = 0; j < N; j++) { let sum = 0; for (let k = -r; k <= r; k++) sum += a[j * t + min(N - 1, max(0, k)) * s]; for (let i = 0; i < N; i++) { b[j * t + i * s] = sum / (2 * r + 1); sum += a[j * t + min(N - 1, i + r + 1) * s] - a[j * t + max(0, i - r) * s] } }
        a = b
      }
      return a
    }
    const levels = [[2, 1.5], [5, 0.9], [12, 0.45]].map(([r, w]) => [soft(z, r), w])
    const out = new Uint8Array(N * N * 4)
    for (let i = 0; i < z.length; i++) { let shut = 0; for (const [b, w] of levels) shut += max(0, b[i] - z[i]) * w; out[i * 4] = 255 / (1 + shut * 1.6); out[i * 4 + 3] = 255 }
    shade.value = new THREE.DataTexture(out, N, N); shade.value.magFilter = shade.value.minFilter = THREE.LinearFilter; shade.value.needsUpdate = true
    target.dispose(); scene.remove(group)
  }

  return { metal, measure }
}
