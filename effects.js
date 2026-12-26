'use strict'
// The animated backgrounds. One fragment shader, one branch per effect.
//
// To add your own: write a `vec3 myEffect(vec2 p)` below, add a branch in main(),
// add its name to EFFECTS, and add a radio button for it in index.html.
//
// What you get to play with:
//   p     position, -1..1 across the screen, (0,0) in the middle
//   T     animation clock, runs faster under load. It wraps at 1024, so multiply it
//         only by steps of 0.25 when feeding noise(), or the loop will visibly jump
//   load  0..1, how busy the PC is
//   heat  0..1, how hot it is
//   tint  the current color, already blended between the cool and hot colors

const EFFECTS = ['corona', 'coolant', 'vortex']
const CLOCK_WRAP = 1024

const VERTEX = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`

const FRAGMENT = `
precision highp float;
uniform vec2 res;
uniform float T, load, heat, mode;
uniform vec3 tint;

float hash(vec3 p){
  p = fract(p * .1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Value noise that repeats every 256 units in z, so the clock can wrap unseen.
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  float z0 = mod(i.z, 256.), z1 = mod(i.z + 1., 256.);
  vec2 e = vec2(0., 1.);
  float a = mix(mix(hash(vec3(i.xy, z0)), hash(vec3(i.xy + e.yx, z0)), f.x),
                mix(hash(vec3(i.xy + e.xy, z0)), hash(vec3(i.xy + e.yy, z0)), f.x), f.y);
  float b = mix(mix(hash(vec3(i.xy, z1)), hash(vec3(i.xy + e.yx, z1)), f.x),
                mix(hash(vec3(i.xy + e.xy, z1)), hash(vec3(i.xy + e.yy, z1)), f.x), f.y);
  return mix(a, b, f.z);
}

float fbm(vec3 p){
  float s = 0., w = .5;
  for (int i = 0; i < 4; i++) {
    s += w * noise(p);
    p = vec3(p.xy * 2. + 17.3, p.z * 2.);
    w *= .5;
  }
  return s / .9375;
}

// Eclipse: a dark disc for the numbers, with plasma streaming off its rim.
vec3 corona(vec2 p){
  const float R = .72;
  float r = length(p);
  vec2 d = p / max(r, 1e-4);
  float out_ = max(r - R, 0.) / (1. - R);
  float in_ = max(R - r, 0.);

  float swell = fbm(vec3(d * 1.6 + 40., T * .25));
  float curl = fbm(vec3(d * 3. + 9., r * 2. - T * .5)) - .5;
  vec2 bent = vec2(d.x - d.y * curl * .5, d.y + d.x * curl * .5);
  float rays = fbm(vec3(bent * 9., r * 1.5 - T * .75));

  float reach = mix(.22, .95, load) * (.35 + 1.3 * swell);
  float flame = exp(-out_ / reach * 1.5) * smoothstep(.28, .75, rays + .28 * exp(-out_ * 4.));
  float haze = exp(-out_ * 3.5) * mix(.05, .14, load);
  float rim = exp(-abs(r - R) * 95.) * (.55 + swell);

  float body = (flame * 1.5 + haze) * smoothstep(.03, 0., in_);
  vec3 c = tint * (body + rim * 1.4 + exp(-in_ * 16.) * .10);
  return c + vec3(1.) * (pow(flame, 3.) * .8 * smoothstep(.03, 0., in_) + rim * rim * .55);
}

// Dye folding through liquid.
vec3 coolant(vec2 p){
  float r = length(p);
  vec2 q = p * 1.25;
  vec2 w = vec2(fbm(vec3(q, T * .25)), fbm(vec3(q + 31.7, T * .25))) - .5;
  vec2 v = vec2(fbm(vec3(q + w * 3.4 + 8.1, T * .25)), fbm(vec3(q + w * 3.4 + 53., T * .25))) - .5;
  float n = fbm(vec3(q + v * 3.2, T * .25));
  float fold = 1. - abs(n - .5) * 5.;
  float vein = pow(clamp(fold, 0., 1.), 5.);
  float depth = smoothstep(.34, .95, n + length(v) * .35);
  vec3 c = tint * (.05 + depth * .75) + tint * vein * .8 + vec3(1.) * pow(vein, 4.) * .35;
  return c * mix(.20, 1., smoothstep(.30, .95, r));
}

// Sparks pulled round and into the middle, like water into the pump.
vec3 vortex(vec2 p){
  float r = max(length(p), 1e-3);
  float a = atan(p.y, p.x);
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float arms = 26. + k * 10.;
    float spin = T * 6.2831853 * (24. + k * 8.) / 1024.;
    float u = (a + log(r) * 1.5 + spin) / 6.2831853 * arms;
    float v = log(r) * (2.4 + k * .5) + T * (.25 + k * .125);
    float col = mod(floor(u), arms);
    v += hash(vec3(col, k, 7.)) * 64.;
    float row = mod(floor(v), 64.);
    float seed = hash(vec3(col, row, k + 3.));
    vec2 f = vec2(fract(u) - .5, fract(v));
    float width = .10 + .16 * seed;
    float tail = smoothstep(0., .08, f.y) * pow(1. - f.y, 2.5);
    float on = step(1. - mix(.30, .75, load), seed);
    float s = on * tail * smoothstep(width, 0., abs(f.x));
    c += tint * s * (1.1 - k * .15) + vec3(1.) * pow(s, 4.) * .7;
  }
  c += tint * .16 * smoothstep(.45, 1., r);
  return c * smoothstep(.34, .92, r);
}

void main(){
  vec2 p = gl_FragCoord.xy / res * 2. - 1.;
  vec3 c = mode < .5 ? corona(p) : mode < 1.5 ? coolant(p) : vortex(p);
  c *= .85 + .35 * heat;
  c = 1. - exp(-c * 1.5);                       // roll highlights off instead of clipping
  c = pow(c, vec3(1. / 2.2));
  c += (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 255.;   // dither, hides banding in the darks
  gl_FragColor = vec4(c, 1.);
}`

// Returns { draw(state) } or null when the browser has no WebGL.
function createEffects (canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
  if (!gl) return null
  let u = null

  function build () {
    const program = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        console.error(gl.getShaderInfoLog(shader))
      }
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const a = gl.getAttribLocation(program, 'a')
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    u = {}
    for (const name of ['res', 'T', 'load', 'heat', 'mode', 'tint']) u[name] = gl.getUniformLocation(program, name)
    return true
  }

  // A driver reset would otherwise leave the cooler black until CAM restarts.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null })
  canvas.addEventListener('webglcontextrestored', build)
  if (!build()) return null

  return {
    draw ({ size, clock, load, heat, effect, tint }) {
      if (!u) return
      if (canvas.width !== size) canvas.width = canvas.height = size
      gl.viewport(0, 0, size, size)
      gl.uniform2f(u.res, size, size)
      gl.uniform1f(u.T, clock)
      gl.uniform1f(u.load, load)
      gl.uniform1f(u.heat, heat)
      gl.uniform1f(u.mode, EFFECTS.indexOf(effect))
      gl.uniform3fv(u.tint, tint)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
}
