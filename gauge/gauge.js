// The skull gauge: one picture cut into layers and brought to life.
// Everything is in art pixels: the picture is 1254 wide, x to the right, y down.

const ART = 1254
const VIEW = { x: 622, y: 627, size: 1240 }          // the round frame, filling the screen
const BOX = [428, 48, 400, 390]                      // where skull.webp sits: x, y, w, h
const SKULL = [628, 250]                             // turning point
const LENS = [727, 272]
const EYE = [540, 272]
const TUBES = [368, 628, 888]                        // centres of LIQUID, GPU, CPU
const TOP = 581
const BOTTOM = 905
const GROW = 60                                      // how much taller the number windows get
const JOINTS = [[500, 575], [757, 575], [500, 955], [757, 955], [567, 1108], [687, 1108]]
const GAUGES = {                                     // temperature: empty tube, full tube, getting warm, too hot
  liquid: [15, 65, 40, 56],
  gpu: [20, 95, 62, 86],
  cpu: [20, 100, 65, 92]
}
const NAMES = Object.keys(GAUGES)

const { min, max, abs, sin, exp, hypot, random, PI } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const rnd = (a, b) => a + random() * (b - a)
const pick = list => list[random() * list.length | 0]
const S = (x = 0) => ({ x, v: 0 })
const spring = (s, to, k, c, dt) => { s.v += ((to - s.x) * k - s.v * c) * dt; s.x += s.v * dt }

const HEAD = `#version 300 es
precision highp float;
vec3 heatColor(float h){
  vec3 c = mix(vec3(.10, .55, 1.), vec3(.08, .86, .62), smoothstep(.22, .4, h));    // through teal, never grey
  c = mix(c, vec3(1., .62, .12), smoothstep(.4, .6, h));
  return mix(c, vec3(1., .17, .05), smoothstep(.6, .95, h));
}`

const VERTEX = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`

const FRAGMENT = `${HEAD}
in vec2 uv; out vec4 result;
uniform sampler2D plate, skull, depthMap, masks, numbers;
uniform float T, lod, big, heat, forge, flash, load, awake, flow;
uniform vec2 gaze, shift, lamp, lensAt, eyeAt;
uniform vec3 pose;                    // yaw, pitch, roll
uniform vec3 eye;                     // shutter opening, lens power, small eye power
uniform vec4 tube[3];                 // level, tilt, ripple, heat
uniform float speed[3];
const vec3 CX = vec3(${TUBES.map(v => v + '.').join(', ')});
const vec4 BOX = vec4(${BOX.map(v => v + '.').join(', ')});
const vec2 C = vec2(${SKULL.map(v => v + '.').join(', ')});

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
vec3 art(sampler2D s, vec2 p){ return textureLod(s, p / ${ART}., lod).rgb; }
float depthAt(vec2 q){ return textureLod(depthMap, (q - BOX.xy) / BOX.zw, 0.).r; }
vec4 skullAt(vec2 q, float l){ vec2 t = (q - BOX.xy) / BOX.zw; if (t != clamp(t, 0., 1.)) return vec4(0.); return textureLod(skull, t, l); }

// taller number windows and larger labels, made by re-reading the same picture
vec2 readable(vec2 p){
  float s = ${GROW}. * big;
  for (int i = 0; i < 3; i++) {
    float x = p.x - CX[i];
    if (abs(x) > (p.y < 850. - s ? 118. : 108.)) continue;
    if (p.y > 700. && p.y < 962. - s) p.y += s;
    else if (p.y >= 962. - s && p.y < 992.) p.y = 962. + (p.y - 962. + s) * 30. / (30. + s);
    vec2 d = vec2(x, p.y - 534.);
    float grow = (i == 0 ? .1 : .38) * big * (1. - smoothstep(i == 0 ? 58. : 48., 66., abs(d.x))) * (1. - smoothstep(16., 22., abs(d.y)));
    p -= d * (1. - 1. / (1. + grow));
  }
  return p;
}

// cyan light in the picture turns red when hot and goes dark when off
vec3 relight(vec3 c, float amount, float power){
  float L = max(c.r, max(c.g, c.b));
  vec3 hot = L * mix(vec3(1., .10, .03), vec3(1., .86, .55), smoothstep(.72, 1., L));
  c = mix(c, hot, amount * heat);
  return mix(c, L * vec3(.13, .14, .16), amount * (1. - min(power, 1.))) * (1. + amount * max(0., power - 1.));
}

vec3 drawPlate(vec2 p){
  vec2 q = readable(p);
  vec3 c = art(plate, q), m = art(masks, q);
  float r = distance(p, vec2(622., 627.));
  float side = smoothstep(385., 440., abs(p.x - 628.)) * smoothstep(400., 480., p.y) * (1. - smoothstep(560., 590., r));
  c *= 1. - .5 * big * side;
  c *= .8 + .5 * exp(-dot(p - lamp, p - lamp) / 90000.);
  float power = 1.1 + .2 * sin(T * 1.3 + p.x * .004) + flash;
  if (p.y > 1100.) power = .18 + 1.1 * (1. - smoothstep(load - .05, load + .05, abs(p.x - 628.) / 104.)) + flash;
  c = relight(c, m.r, power * mix(.3, 1., awake));
  float n = noise(q * .03 + vec2(0., -T * .6));
  float glint = pow(.5 + .5 * sin((q.x * .6 + q.y) * .02 - flow), 24.);
  c += c * m.g * glint * (.4 + 1.2 * load);
  c += m.g * forge * forge * vec3(1., .16, .03) * (.25 + 1.6 * c.r) * (.65 + .6 * n);
  return c;
}

vec3 drawTubes(vec2 p, vec3 c){
  float s = ${GROW}. * big, bottom = ${BOTTOM}. - s;
  for (int i = 0; i < 3; i++) {
    float x = (p.x - CX[i]) / 51.;
    if (abs(x) > 2.6 || p.y < 500.) continue;
    vec3 tint = heatColor(tube[i].w);
    float surface = mix(bottom - 6., ${TOP + 14}., tube[i].x) + tube[i].y * x * 16. - 4. * x * x
      + tube[i].z * 4. * sin(x * 6. + T * 11.) * cos(x * 2.3 - T * 7.);
    float dy = p.y - surface;
    float out_ = max(abs(p.x - CX[i]) - 51., max(${TOP}. - p.y, p.y - bottom));
    if (out_ > 0.) {                                   // light falling on the brass around it
      c += c * tint * 2.4 * exp(-out_ / 15.) * smoothstep(-26., 20., dy) * step(p.y, 1050.) * mix(.5, 1., awake);
      vec2 w = vec2((p.x - CX[i]) / 78., (p.y - (943. - s)) / (74. + s));
      if (abs(w.x) < 1. && w.y > 0. && w.y < 1.) {
        vec3 digits = texture(numbers, vec2((float(i) + w.x * .5 + .5) / 3., w.y)).rgb;
        c += digits * (.92 + .1 * noise(vec2(T * 9., float(i) * 7.))) * mix(.6, 1., awake) + tint * .035 * (1. - w.x * w.x);
      }
      continue;
    }
    float round_ = sqrt(max(0., 1. - x * x));
    vec3 g = vec3(.012, .022, .04) + tint * .05 * exp(-abs(dy) / 60.);
    if (dy > -5. * round_) {
      float n = noise(vec2(x * 2.2 + float(i) * 9., p.y * .022 + T * speed[i])) * .65 + noise(vec2(x * 5., p.y * .06 + T * speed[i] * 1.7)) * .35;
      vec3 body = tint * (.28 + .75 * n * n + .25 * tube[i].w) * (.3 + .85 * round_);
      body += tint * .55 * exp(-max(dy, 0.) / 16.);
      g = mix(body * mix(.6, 1., awake), mix(tint, vec3(1.), .55), (1. - smoothstep(3.5, 5., abs(dy) / max(round_, .05))) * .75);
    }
    float mark = (bottom - p.y) / (bottom - ${TOP}.) * 10.;
    float tick = 1. - smoothstep(.0, .045, abs(fract(mark + .5) - .5));
    g += tick * step(abs(mod(floor(mark + .5), 5.)) < .5 ? .3 : .62, x) * step(.6, mark) * step(mark, 9.4) * vec3(.42, .4, .34);
    g += vec3(.5, .55, .6) * (.42 * exp(-pow((x + .64) / .07, 2.)) + .16 * exp(-pow((x - .8) / .05, 2.))) * smoothstep(${TOP}., ${TOP + 40}., p.y) * smoothstep(bottom, bottom - 40., p.y);
    g *= smoothstep(0., -5., out_);
    c = mix(c, g, smoothstep(0., -2., out_));
  }
  return c;
}

vec3 shutter(vec2 d, float open, vec3 c){                // seven steel blades
  float best = -9., second = -9., id = 0.;
  for (int i = 0; i < 7; i++) {
    float a = float(i) * 6.28318 / 7. + (1. - open) * .9;
    float e = dot(d, vec2(cos(a), sin(a)));
    if (e > best) { second = best; best = e; id = float(i); } else second = max(second, e);
  }
  float e = best - open * 1.08;
  vec3 steel = vec3(.13, .135, .14) * (.55 + .5 * fract(id * .37 + .2)) * (.7 + .6 * best);
  steel *= mix(.35, 1., smoothstep(.0, .05, best - second));
  steel += vec3(.22, .2, .17) * exp(-e * e / .0012);
  return mix(c, steel, smoothstep(-.02, .02, e));
}

void main(){
  vec2 p = (vec2(uv.x, 1. - uv.y) - .5) * ${VIEW.size}. + vec2(${VIEW.x}., ${VIEW.y}.);
  vec3 c = drawTubes(p, drawPlate(p));

  // the skull: undo its shift and roll, then its turn, using how far each part sticks out
  if (p.y < 520.) {
    vec2 v = p - C - shift;
    float co = cos(pose.z), si = sin(pose.z);
    v = mat2(co, -si, si, co) * v + C;
    vec2 turn = pose.xy * 130., q = v;
    for (int i = 0; i < 4; i++) q = v - turn * (depthAt(q) - .22);
    float shadow = skullAt(v - vec2(4., 12.) - turn * .3, 4.).a;
    c *= 1. - .62 * shadow;

    vec2 l = (q - vec2(${LENS.map(v => v + '.').join(', ')})) / 43., e = (q - vec2(${EYE.map(v => v + '.').join(', ')})) / 27., look = q;
    float ll = dot(l, l), ee = dot(e, e);
    if (ll < 1.) look -= gaze * 17. * (1. - ll);
    if (ee < 1.) look -= gaze * 10. * (1. - ee);
    vec4 k = skullAt(look, lod);
    float power = ee < 1.2 ? eye.z : eye.y;
    k.rgb = relight(k.rgb, smoothstep(.03, .2, (k.g + k.b) * .5 - k.r), power);
    if (ll < 1.08) k.rgb = mix(k.rgb, shutter(l, eye.x, k.rgb), smoothstep(1.05, .99, sqrt(ll)));
    vec2 slope = vec2(depthAt(q - vec2(5., 0.)) - depthAt(q + vec2(5., 0.)), depthAt(q - vec2(0., 5.)) - depthAt(q + vec2(0., 5.))) * 7.;
    float light = dot(slope, (lamp - p) / 420.) + dot(slope, -pose.xy) * 2.2;
    k.rgb *= clamp(.93 + .75 * light, .35, 1.7) * mix(.62, 1., awake);
    k.rgb += k.rgb * forge * vec3(.9, .1, 0.) * (.25 + .6 * smoothstep(250., 420., p.y));
    c = mix(c, k.rgb, k.a);
    vec3 glow = mix(vec3(.12, .62, 1.), vec3(1., .2, .05), heat);
    vec2 a = p - lensAt, b = p - eyeAt;
    c += glow * (eye.y * eye.x * (.32 * exp(-dot(a, a) / 1500.) + .13 * exp(-dot(a, a) / 14000.)) + eye.z * .3 * exp(-dot(b, b) / 420.));
  }
  result = vec4(c * smoothstep(620., 616., distance(p, vec2(622., 627.))), 1.);
}`

const DOT_VERTEX = `${HEAD}
layout(location = 0) in vec4 a; layout(location = 1) in vec2 b; out vec4 v; uniform float px;
void main(){ v = vec4(a.w, b, 0.); vec2 p = (a.xy - vec2(${VIEW.x}., ${VIEW.y}.)) / ${VIEW.size / 2}.; gl_Position = vec4(p.x, -p.y, 0., 1.); gl_PointSize = max(1.5, a.z * px); }`

const DOT_FRAGMENT = `${HEAD}
in vec4 v; out vec4 result;                              // v: opacity, kind, heat
void main(){
  vec2 d = gl_PointCoord * 2. - 1.; float r = length(d); if (r > 1.) discard;
  if (v.y < .5) {                                        // bubble
    float ring = smoothstep(.45, .85, r) * smoothstep(1., .88, r), spark = exp(-dot(d + vec2(.35, .4), d + vec2(.35, .4)) * 14.);
    result = vec4((mix(heatColor(v.z), vec3(1.), .5) * ring * .8 + spark) * v.x, 0.);
  } else if (v.y < 1.5) {                                // steam
    float a = pow(1. - r, 1.6) * v.x; result = vec4(mix(vec3(.62, .68, .75), vec3(.85, .5, .38), v.z) * a, a);
  } else result = vec4(vec3(1., .62, .22) * pow(1. - r, 1.5) * v.x * 1.6, 0.);   // spark
}`

function program (gl, vertex, fragment) {
  const p = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s))
  }
  gl.linkProgram(p)
  const at = {}
  return { p, at: name => at[name] ??= gl.getUniformLocation(p, name) }
}

export async function createGauge (canvas, { art = new URL('art/', import.meta.url).href, font = 'Saira' } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) throw new Error('This browser has no WebGL 2')

  const names = ['plate', 'skull', 'depth', 'masks']
  const pictures = await Promise.all(names.map(async name => {
    const answer = await fetch(`${art}${name}.webp`)
    if (!answer.ok) throw new Error(`Missing picture: ${name}`)
    return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none' })
  }))
  await document.fonts.load(`600 100px ${font}`).catch(() => {})

  const main = program(gl, VERTEX, FRAGMENT)
  const dots = program(gl, DOT_VERTEX, DOT_FRAGMENT)
  const texture = (unit, picture, mips) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    if (picture) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    if (mips) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  pictures.forEach((picture, i) => texture(i, picture, i !== 2))
  texture(4)
  gl.useProgram(main.p)
  ;['plate', 'skull', 'depthMap', 'masks', 'numbers'].forEach((name, i) => gl.uniform1i(main.at(name), i))

  const screen = gl.createVertexArray()
  gl.bindVertexArray(screen)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(main.p, 'a')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const POOL = 400
  const data = new Float32Array(POOL * 6)
  const cloud = gl.createVertexArray()
  gl.bindVertexArray(cloud)
  const cloudBuffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  for (const [i, n, at] of [[0, 4, 0], [1, 2, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, at) }

  // ---- numbers
  const paper = document.createElement('canvas')
  paper.width = 936; paper.height = 268
  const pen = paper.getContext('2d')
  let written = ''
  function write () {
    const texts = tubes.map(t => t.temp == null ? '--' : String(Math.round(t.shown)))
    const key = texts.join() + options.big.toFixed(3) + tubes.map(t => (t.heat * 40 | 0)).join()
    if (key === written) return
    written = key
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.fillStyle = '#000'; pen.fillRect(0, 0, 936, 268)
    const tall = 74 + GROW * options.big                     // window height in art pixels
    texts.forEach((text, i) => {
      const h = tubes[i].heat
      const [blue, teal, amber, red] = [[150, 214, 255], [130, 245, 205], [255, 205, 120], [255, 120, 88]]
      const [a, b, t] = h < 0.4 ? [blue, teal, smooth(0.22, 0.4, h)] : h < 0.6 ? [teal, amber, smooth(0.4, 0.6, h)] : [amber, red, smooth(0.6, 0.95, h)]
      const rgb = a.map((v, n) => mix(v, b[n], t) | 0).join()
      pen.setTransform(2, 0, 0, 268 / tall, i * 312 + 156, 134)
      const size = tall * 1.12
      pen.textAlign = 'left'; pen.textBaseline = 'alphabetic'
      pen.font = `600 ${size}px ${font}`
      pen.fontStretch = options.big > 0.5 ? 'extra-condensed' : 'semi-condensed'
      const wide = pen.measureText(text).width
      const mark = text === '--' ? 0 : size * 0.2
      const fit = min(1, 142 / (wide + mark))
      pen.scale(fit, 1)
      const x = -(wide + mark) / 2
      const y = size * 0.35
      pen.fillStyle = pen.shadowColor = `rgb(${rgb})`
      pen.shadowBlur = 16
      pen.fillText(text, x, y)
      if (mark) { pen.shadowBlur = 0; pen.lineWidth = size * 0.045; pen.strokeStyle = `rgb(${rgb})`; pen.beginPath(); pen.arc(x + wide + mark * 0.62, y - size * 0.6, size * 0.075, 0, 7); pen.stroke() }
      pen.shadowBlur = 0
    })
    gl.activeTexture(gl.TEXTURE4)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper)
  }

  // ---- what it knows, and how it feels
  const options = { readable: true, big: 1, still: false }
  const tubes = NAMES.map((name, i) => ({ name, x: TUBES[i], temp: null, load: 0, shown: null, heat: 0, level: S(0), tilt: S(), ripple: 0, due: 0, was: null }))
  const me = {
    mood: 'Waking up', sticky: 0, awake: 1, asleep: false, quiet: 0, startle: 0, heat: 0, load: 0,
    gx: S(), gy: S(), wantX: 0, wantY: 0, yaw: S(), pitch: S(), roll: S(), tilt: 0, x: S(), y: S(),
    lid: S(1), lidWant: 1, blink: 0, nextBlink: 2, next: 1, attention: 0, flash: 0, stats: false, angry: false, red: 0
  }
  const pool = []
  const later = []
  let time = rnd(0, 50)
  let flow = 0
  const wait = (s, f) => later.push([time + s, f])
  const say = (text, hold = 1.5, now) => { if (now || time >= me.sticky) { me.mood = text; me.sticky = time + hold } }
  const look = (x, y) => { me.wantX = clamp(x, -1, 1); me.wantY = clamp(y, -1, 1) }
  const blink = () => { me.blink = 0.15 }
  const add = p => { if (pool.length < POOL) pool.push(p) }
  const lookAtTube = i => look([-0.75, 0, 0.75][i], 0.95)
  const bottom = () => BOTTOM - GROW * options.big
  const surface = t => mix(bottom() - 6, TOP + 14, t.level.x)

  function bubble (t, big = 1) {
    add({ kind: 0, tube: t, x: t.x + rnd(-36, 36), y: bottom() - 4, size: rnd(5, 13) * big, vy: -rnd(45, 90), phase: rnd(0, 6), life: 9, age: 0, a: 0.9 })
  }
  function steam (side, power) {
    for (let i = 0; i < 4 + power * 10; i++) {
      add({ kind: 1, x: 628 + side * 170 + rnd(-14, 14), y: 378 + rnd(-14, 14), size: rnd(26, 44), grow: 70 + 60 * power, vx: side * rnd(30, 130) * (0.6 + power), vy: rnd(-20, 40), life: rnd(0.8, 1.7), age: -i * 0.04, a: 0.16 + 0.16 * power })
    }
  }
  function sparks (x, y, n) {
    for (let i = 0; i < n; i++) { const a = rnd(0, 2 * PI), v = rnd(60, 420); add({ kind: 2, x, y, size: rnd(4, 8), vx: v * Math.cos(a), vy: v * sin(a) - 120, life: rnd(0.25, 0.8), age: 0, a: 1 }) }
  }
  function slosh (t, power, side = pick([-1, 1])) {
    t.tilt.v += side * power * 14; t.ripple = min(1.6, t.ripple + power)
    for (let i = 0; i < power * 7; i++) wait(rnd(0, 0.5), () => bubble(t))
  }
  function wake (text) {
    me.quiet = 0
    if (!me.asleep) return
    me.asleep = false; me.startle = 0.8; me.flash = 0.6
    blink(); wait(0.35, blink); steam(-1, 0.3); steam(1, 0.3); say(text, 2)
  }
  function sleep () {
    if (me.asleep) return
    me.asleep = true; me.attention = 0; me.tilt = pick([-1, 1]) * 0.05; look(0, 0.7)
    say('Shutting its eye', 2)
  }

  function decide () {
    me.next = rnd(1.3, 4.2) * mix(1, 0.4, me.heat)
    if (me.asleep) { say('Asleep'); if (random() < 0.4) steam(pick([-1, 1]), 0); return }
    if (me.angry) {
      steam(-1, 1); steam(1, 1); me.flash = 0.5; me.lidWant = rnd(0.5, 0.7)
      const hottest = tubes.reduce((a, b) => b.heat > a.heat ? b : a)
      random() < 0.5 ? lookAtTube(tubes.indexOf(hottest)) : look(rnd(-1, 1), rnd(-0.5, 0.6))
      say(pick(['Overheating, venting steam', 'Glaring', `${hottest.name === 'liquid' ? 'Liquid' : hottest.name.toUpperCase()} is too hot`])); return
    }
    me.lidWant = 1
    if (me.attention > 0) return
    const roll = random()
    me.tilt = random() < 0.35 ? rnd(-0.07, 0.07) : me.tilt * 0.4
    if (roll < 0.3) { look(rnd(-0.12, 0.12), rnd(-0.1, 0.15)); say('Looking at you') }
    else if (roll < 0.62) { const i = random() * 3 | 0; lookAtTube(i); say(`Checking the ${['liquid', 'GPU', 'CPU'][i]}`) }
    else if (roll < 0.76) { look(pick([-1, 1]), rnd(-0.6, 0.1)); say('Glancing around') }
    else if (roll < 0.88) { me.lidWant = 0.55; wait(0.8, () => { me.lidWant = 1 }); say('Focusing') }
    else { steam(-1, 0.1); steam(1, 0.1); me.pitch.v += 0.3; say('Sighing') }
  }

  const fill = t => clamp((t.shown - GAUGES[t.name][0]) / (GAUGES[t.name][1] - GAUGES[t.name][0]), 0.03, 1)
  function warmth (t) {
    const [low, , warm, hot] = GAUGES[t.name]
    const heat = clamp((t.shown - warm) / (hot - warm))
    t.heat = heat * 0.75 + clamp((t.shown - low) / (warm - low)) * 0.25
    return heat
  }
  function settle () {                                     // no motion: only show the current values
    pool.length = later.length = 0
    me.heat = 0
    for (const t of tubes) {
      t.level = S(0); t.tilt = S(); t.ripple = 0
      if (t.temp == null) continue
      t.shown = t.was = t.temp; me.heat = max(me.heat, warmth(t)); t.level.x = fill(t)
    }
    me.load = max(tubes[1].load, tubes[2].load)
    for (const s of [me.gx, me.gy, me.yaw, me.pitch, me.roll, me.x, me.y]) s.x = s.v = 0
    me.angry = me.heat > 0.6; me.red = me.angry ? 1 : 0
    Object.assign(me, { lid: S(1), blink: 0, awake: 1, asleep: false, startle: 0, flash: 0, mood: 'Motion is off' })
  }

  function live (dt) {
    time += dt
    for (let i = later.length; i--;) if (later[i][0] <= time) later.splice(i, 1)[0][1]()

    // tubes: the level is a weight on a spring, so it overshoots and settles
    let heat = 0
    tubes.forEach((t, i) => {
      if (t.temp == null) { spring(t.level, 0, 8, 4, dt); return }
      t.shown += (t.temp - t.shown) * min(1, dt * 2.5)
      heat = max(heat, warmth(t))
      spring(t.level, fill(t), 14, 2.6, dt)
      spring(t.tilt, -me.x.v * 0.004, 60, 2.2, dt)
      t.ripple = max(0.05 + 0.5 * smooth(0.7, 1, t.heat), t.ripple * exp(-dt * 1.6))
      t.due -= dt * (0.25 + 5 * t.load * t.load + 16 * smooth(0.75, 1, t.heat)) * mix(0.3, 1, me.awake)
      while (t.due <= 0) { bubble(t); t.due += rnd(0.5, 1.5) }
      if (t.was != null && abs(t.temp - t.was) > 7) { if (me.attention <= 0 && !me.asleep) { lookAtTube(i); me.next = 2; say(`Watching the ${['liquid', 'GPU', 'CPU'][i]} ${t.temp > t.was ? 'rise' : 'fall'}`) } t.was = t.temp }
    })
    me.heat += (heat - me.heat) * min(1, dt * 2)
    if (me.heat > (me.angry ? 0.5 : 0.7) !== me.angry) { me.angry = !me.angry; if (!me.asleep) me.blink = 0.3 }   // changes colour behind a blink
    me.red += ((me.angry ? 1 : 0) - me.red) * min(1, dt * 9)
    const load = max(tubes[1].load, tubes[2].load)
    me.load += (load - me.load) * min(1, dt * 4)
    flow += dt * (0.8 + 7 * me.load)

    // awake, bored, asleep
    me.quiet = load < 0.07 && me.attention <= 0 ? me.quiet + dt : 0
    if (me.quiet > 45) sleep()
    if (me.asleep && load > 0.2) wake('Woken by work')
    me.awake += ((me.asleep ? 0 : 1) - me.awake) * min(1, dt * (me.asleep ? 1.2 : 5))
    me.startle *= exp(-dt * 1.6); me.flash *= exp(-dt * 3.5); me.attention -= dt
    if ((me.next -= dt) <= 0) decide()
    if ((me.nextBlink -= dt) <= 0 && !me.asleep) { blink(); if (random() < 0.25) wait(0.28, blink); me.nextBlink = rnd(2, 6.5) }
    me.blink -= dt

    // the eyes jump first, the head follows
    const up = me.awake
    spring(me.gx, me.wantX * up, 260, 24, dt); spring(me.gy, me.wantY, 260, 24, dt)
    spring(me.yaw, me.gx.x * 0.23 * up + 0.014 * sin(time * 0.7), 22, 6, dt)
    spring(me.pitch, me.gy.x * 0.12 * up + (1 - up) * 0.1 + 0.008 * sin(time * 0.9), 22, 6, dt)
    spring(me.roll, me.tilt + 0.006 * sin(time * 0.53), 20, 5, dt)
    spring(me.x, me.gx.x * 3 * up, 60, 7, dt); spring(me.y, 1.6 * sin(time * mix(1, 1.6, up)) + (1 - up) * 7, 60, 7, dt)
    if (me.heat > 0.7) { const p = (me.heat - 0.7) * 3.3; me.x.v += rnd(-1, 1) * p * 60; me.y.v += rnd(-1, 1) * p * 45; me.roll.v += rnd(-1, 1) * p * 0.35 }
    spring(me.lid, me.blink > 0 ? 0 : me.asleep ? (1 - up) * -0.05 : min(1.05, me.lidWant + me.startle * 0.3), me.blink > 0 ? 1600 : 420, me.blink > 0 ? 80 : 34, dt)

    // bubbles, steam, sparks
    for (let i = pool.length; i--;) {
      const p = pool[i]
      p.age += dt
      if (p.age < 0) continue
      if (p.kind === 0) {
        const t = p.tube
        p.vy -= 26 * dt; p.y += p.vy * dt * (0.7 + p.size * 0.04)
        p.x = clamp(p.x + sin(time * 5 + p.phase) * 16 * dt, t.x - 43, t.x + 43)
        if (p.y < surface(t) + p.size * 0.6) { t.ripple = min(1.2, t.ripple + p.size * 0.008); p.age = 99 }
      } else {
        p.x += p.vx * dt; p.y += p.vy * dt
        if (p.kind === 1) { p.vx *= exp(-dt * 1.8); p.vy -= 55 * dt; p.size += p.grow * dt } else p.vy += 900 * dt
      }
      if (p.age > p.life) pool.splice(i, 1)
    }
  }

  let carry = 0
  return {
    options,
    get mood () { return me.mood },
    get asleep () { return me.asleep },

    /** Temperatures in °C, loads 0 to 1. Leave out or pass null for what is unknown. */
    set (stats) {
      const before = max(tubes[1].load, tubes[2].load)
      for (const t of tubes) {
        const s = stats[t.name] ?? {}
        const known = Number.isFinite(s.temp)
        if (known && t.temp == null) { t.shown = s.temp; t.was = s.temp }
        t.temp = known ? s.temp : null
        t.load = Number.isFinite(s.load) ? clamp(s.load) : 0
      }
      const jump = max(tubes[1].load, tubes[2].load) - before
      if (me.stats && jump > 0.3) {
        wake('Woken by work'); me.startle = 1; me.flash = 1; me.attention = 0
        const t = tubes[2].load > tubes[1].load ? 2 : 1
        lookAtTube(t); me.next = 2; slosh(tubes[t], 1.2)
        for (let i = 0; i < 3; i++) wait(i * rnd(0.05, 0.25), () => sparks(...pick(JOINTS), 16))
        say(`Load spike on the ${tubes[t].name.toUpperCase()}`, 2.5, true)
      }
      me.stats = true
    },
    /** Follow a point on the screen, x and y from -1 to 1. */
    look (x, y) { wake('Waking up'); look(x * 1.15, (y + 0.55) * 1.1); me.attention = 3.5; if (me.heat < 0.7) say('Watching you', 0.3) },
    poke (x, y) {
      wake('Startled awake')
      const ax = VIEW.x + x * VIEW.size / 2, ay = VIEW.y + y * VIEW.size / 2
      const t = tubes.find(t => abs(ax - t.x) < 75 && ay > TOP - 90 && ay < 1050)
      if (hypot((ax - 628) / 175, (ay - 245) / 175) < 1) {
        const side = ax < 628 ? 1 : -1
        me.x.v += side * 190; me.y.v += (ay < 250 ? 1 : -1) * 120; me.roll.v += side * 1.6; me.yaw.v += side * 1.5
        me.startle = 1; me.flash = 0.8
        if (hypot(ax - LENS[0], ay - LENS[1]) < 62) { me.blink = 0.7; say('Ouch, that was the lens', 2, true) } else { blink(); wait(0.3, blink); say(pick(['Hey!', 'Knocked', 'Rude']), 1.5, true) }
        steam(side, 0.4)
      } else if (t) { slosh(t, 1.3, ax < t.x ? 1 : -1); lookAtTube(tubes.indexOf(t)); me.attention = 1.5; say('Its fluids are sloshing', 1.5, true) }
      else { sparks(ax, ay, 22); look(x * 1.2, (y + 0.5) * 1.1); me.startle = 0.7; me.flash = 0.5; me.attention = 1.5; blink(); say('What was that?', 1.5, true) }
    },
    key () { wake('Woken by typing'); const t = pick(tubes); bubble(t, 1.2); t.ripple = min(1.2, t.ripple + 0.25); me.pitch.v += 0.12; me.flash = max(me.flash, 0.25); me.attention = max(me.attention, 1); if (me.heat < 0.7) say('Listening to your keys', 0.6, true) },
    sleep,

    draw (dt, size) {
      if (canvas.width !== size) canvas.width = canvas.height = size
      const want = options.readable ? 1 : 0
      options.big += clamp(want - options.big, -2.5 * dt, 2.5 * dt)
      if (options.still) settle()
      else for (carry += min(dt, 0.1); carry >= 1 / 60; carry -= 1 / 60) live(1 / 60)
      write()

      const hot = me.red
      const yaw = me.yaw.x, pitch = me.pitch.x, roll = me.roll.x
      const place = ([x, y], depth) => {                     // where a point of the skull ends up on screen
        const dx = x - SKULL[0] + yaw * 130 * depth, dy = y - SKULL[1] + pitch * 130 * depth
        return [SKULL[0] + me.x.x + dx * Math.cos(roll) - dy * sin(roll), SKULL[1] + me.y.x + dx * sin(roll) + dy * Math.cos(roll)]
      }
      const shake = 1 + me.startle * 0.5 + hot * (0.25 + 0.3 * sin(time * 23) * sin(time * 13.7)) + 0.06 * sin(time * 2.1)
      const u = main.at
      gl.viewport(0, 0, size, size)
      gl.useProgram(main.p)
      gl.bindVertexArray(screen)
      gl.disable(gl.BLEND)
      gl.uniform1f(u('T'), time)
      gl.uniform1f(u('lod'), max(0, Math.log2(VIEW.size / size) - 0.35))
      gl.uniform1f(u('big'), smooth(0, 1, options.big))
      gl.uniform1f(u('heat'), hot)
      gl.uniform1f(u('forge'), smooth(0.4, 0.95, me.heat))
      gl.uniform1f(u('flash'), me.flash)
      gl.uniform1f(u('load'), 0.08 + me.load * 0.95)
      gl.uniform1f(u('awake'), me.awake)
      gl.uniform1f(u('flow'), flow % (2 * PI))
      gl.uniform2f(u('gaze'), clamp(me.gx.x - yaw * 1.6, -1, 1), clamp(me.gy.x - pitch * 1.6, -1, 1))
      gl.uniform2f(u('shift'), me.x.x, me.y.x)
      gl.uniform2f(u('lamp'), 628 + me.gx.x * 330 + 40 * sin(time * 0.37), 430 + me.gy.x * 260 + 40 * sin(time * 0.29))
      gl.uniform2f(u('lensAt'), ...place(LENS, 0.5))
      gl.uniform2f(u('eyeAt'), ...place(EYE, 0.15))
      gl.uniform3f(u('pose'), yaw, pitch, roll)
      gl.uniform3f(u('eye'), clamp(me.lid.x, 0, 1.1), shake, me.blink > 0 ? 0.15 : me.awake * shake)
      gl.uniform4fv(u('tube'), tubes.flatMap(t => [t.level.x, t.tilt.x, t.ripple, t.heat]))
      gl.uniform1fv(u('speed'), tubes.map(t => 0.35 + 0.4 * t.heat))
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      let n = 0
      for (const p of pool) {
        if (p.age < 0) continue
        const fade = p.kind === 0 ? 1 : p.kind === 1 ? min(1, p.age * 6) * (1 - p.age / p.life) : 1 - p.age / p.life
        data.set([p.x, p.y, p.size, p.a * fade, p.kind, p.kind === 0 ? p.tube.heat : hot], n++ * 6)
      }
      if (n) {
        gl.useProgram(dots.p)
        gl.bindVertexArray(cloud)
        gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 6)
        gl.uniform1f(dots.at('px'), size / VIEW.size)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArrays(gl.POINTS, 0, n)
      }
    }
  }
}
