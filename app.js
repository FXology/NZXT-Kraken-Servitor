'use strict'
{
  const isLcd = document.documentElement.className === 'lcd'
  const $ = id => document.getElementById(id)
  const clamp01 = x => Math.min(1, Math.max(0, x))

  // ---------------------------------------------------------------- settings
  // The settings window writes these to localStorage. The cooler page hears about
  // it through the "storage" event, so changes show up live.

  const KEY = 'kraken-screen'
  const DEFAULTS = {
    ...LOOK,                                                     // everything about the 3D gauge, see gauge/look.js
    effect: 'gauge3d', digits: 'large', source: 'hottest',
    cool: '#2f86ff', hot: '#ff3a12', coolAt: 40, hotAt: 85,
    big: 'cpuTemp', left: 'gpuTemp', right: 'liquid', unit: 'C',
    place: 'background', zoom: 1, dim: 0.35, x: 0, y: 0, picture: 0,
    fps: 30
  }
  const SWATCHES = [
    ['Ultramarine to ember', '#2f86ff', '#ff3a12'],
    ['Violet to gold', '#6a35ff', '#ffab1a'],
    ['White to red', '#f2f4ff', '#ff1f2d'],
    ['Teal to pink', '#00c2a8', '#ff2f86']
  ]

  function load () {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) } } catch { return { ...DEFAULTS } }
  }
  let cfg = load()

  function save (changes) {
    cfg = { ...cfg, ...changes }
    localStorage.setItem(KEY, JSON.stringify(cfg))
    applySettings()
  }

  addEventListener('storage', e => {
    if (e.key !== KEY && e.key !== null) return
    cfg = load()
    applySettings()
  })

  // ---------------------------------------------------------------- picture
  // Kept in IndexedDB because localStorage is too small for GIFs.

  function pictureStore (mode, action) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(KEY, 1)
      open.onupgradeneeded = () => open.result.createObjectStore('files')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction('files', mode)
        const request = action(tx.objectStore('files'))
        tx.oncomplete = () => { db.close(); resolve(request.result) }
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
      }
    })
  }

  let shownPicture = 0
  let pictureUrl = ''
  async function refreshPicture () {
    if (cfg.picture === shownPicture) return
    const wanted = shownPicture = cfg.picture
    let blob = null
    if (wanted) {
      try { blob = await pictureStore('readonly', s => s.get('picture')) } catch (e) { console.error(e) }
    }
    if (wanted !== shownPicture) return // a newer picture arrived while this one was loading
    if (pictureUrl) URL.revokeObjectURL(pictureUrl)
    pictureUrl = blob ? URL.createObjectURL(blob) : ''
    applySettings()
  }

  function placePicture () {
    const asLogo = cfg.place === 'logo'
    for (const [el, on] of [[$('picture'), !asLogo], [$('logo'), asLogo]]) {
      const show = on && !!pictureUrl && !isScene(shownEffect()) // a scene fills the screen
      el.hidden = !show
      if (!show) el.removeAttribute('src')
      else if (el.src !== pictureUrl) el.src = pictureUrl
    }
    $('picture').style.transform = `translate(${cfg.x}%,${cfg.y}%) scale(${cfg.zoom})`
    $('picture').style.opacity = 1 - cfg.dim
    $('logo').style.transform = `translate(calc(var(--u)*${cfg.x}),calc(var(--u)*${cfg.y}))`
    $('logo').style.maxHeight = $('logo').style.maxWidth = `calc(var(--u)*${(cfg.big === 'none' ? 40 : 13) * cfg.zoom})`
  }

  // ---------------------------------------------------------------- live data

  let stats = {}
  let lastData = 0

  // PCs with integrated graphics report two GPUs. Prefer the real graphics card.
  const DISCRETE = /geforce|\b[rg]tx\b|quadro|radeon (rx|pro|vii)|\barc\b.*\b[ab]\d{3}/i
  const percent = x => x == null ? undefined : x * 100

  function readStats ({ cpus = [], gpus = [], ram, kraken }) {
    const cpu = cpus[0] || {}
    const gpu = gpus.find(g => DISCRETE.test(g.name)) || gpus[0] || {}
    return {
      cpuTemp: cpu.temperature, cpuLoad: percent(cpu.load), cpuPower: cpu.power, cpuClock: cpu.frequency,
      gpuTemp: gpu.temperature, gpuLoad: percent(gpu.load), gpuPower: gpu.power, gpuClock: gpu.frequency,
      ram: ram && ram.totalSize ? ram.inUse / ram.totalSize * 100 : undefined,
      liquid: kraken && kraken.liquidTemperature
    }
  }

  function fakeStats (h) {
    return {
      cpuTemp: 38 + 57 * h, cpuLoad: 3 + 97 * h, cpuPower: 28 + 150 * h, cpuClock: 3600 + 1900 * h,
      gpuTemp: 34 + 52 * h, gpuLoad: 1 + 98 * h, gpuPower: 18 + 300 * h, gpuClock: 600 + 2100 * h,
      ram: 31 + 30 * h, liquid: 28 + 27 * h
    }
  }

  // Made-up readings that put the 3D gauge into one of its states.
  function fakeState (state) {
    if (state === 'off') return {}
    const h = STATES[state][0]
    const fake = fakeStats(h)
    for (const [name, key] of [['cpu', 'cpuTemp'], ['gpu', 'gpuTemp'], ['liquid', 'liquid']]) {
      const warm = cfg[name + '.warm']; const hot = cfg[name + '.hot']
      fake[key] = state === 'hot' ? hot + 2 : Math.min(fake[key], state === 'busy' ? (warm + hot) / 2 : warm - 10)
    }
    if (state === 'busy') fake.cpuLoad = Math.max(fake.cpuLoad, Math.min(100, cfg.busyAt + 5))
    if (state === 'calm') fake.cpuLoad = fake.gpuLoad = 2
    return fake
  }
  const STATES = {                                               // where the preview slider stands, and what starts the state
    calm: [0.12, 'The PC has little to do.'],
    busy: [0.62, ''],
    hot: [1, 'Something reached its Hot temperature.'],
    off: [0, 'CAM sends no readings.']
  }

  const METRICS = {
    cpuTemp: ['CPU temperature', 'CPU', 'temp'],
    cpuLoad: ['CPU load', 'CPU', '%'],
    cpuPower: ['CPU power', 'CPU', 'W'],
    cpuClock: ['CPU clock speed', 'CPU', 'GHz'],
    gpuTemp: ['GPU temperature', 'GPU', 'temp'],
    gpuLoad: ['GPU load', 'GPU', '%'],
    gpuPower: ['GPU power', 'GPU', 'W'],
    gpuClock: ['GPU clock speed', 'GPU', 'GHz'],
    liquid: ['Liquid temperature', 'Liquid', 'temp'],
    ram: ['Memory in use', 'RAM', '%']
  }

  const toUnit = c => cfg.unit === 'F' ? c * 9 / 5 + 32 : c

  function readSlot (key) {
    if (!METRICS[key]) return null
    const [, name, kind] = METRICS[key]
    const v = stats[key]
    if (!Number.isFinite(v)) return { name, text: '–', unit: '' }
    const text = kind === 'temp' ? Math.round(toUnit(v)) : kind === 'GHz' ? (v / 1000).toFixed(1) : Math.round(v)
    return { name, text: String(text), unit: kind === 'temp' ? '°' : kind }
  }

  function showStats () {
    const slots = { big: readSlot(cfg.big), left: readSlot(cfg.left), right: readSlot(cfg.right) }
    for (const [key, slot] of Object.entries(slots)) {
      const el = $('slot-' + key)
      el.hidden = !slot
      if (!slot) continue
      if (!el.firstChild) el.innerHTML = '<span class="name"></span><span class="value"><b></b><i></i></span>'
      el.querySelector('.name').textContent = slot.name
      el.querySelector('b').textContent = slot.text
      el.querySelector('i').textContent = slot.unit
    }
    // Scenes draw the numbers themselves.
    const { gauge, gauge3d, servo, reactor } = scenes
    reactor.live?.setReadout({ ...slots, notice: $('notice').hidden ? '' : $('notice').textContent })
    for (const { live } of [gauge, gauge3d, servo]) {
      if (!live) continue
      Object.assign(live.options, { readable: cfg.digits !== 'original', fahrenheit: cfg.unit === 'F' })
      live.set({
        cpu: { temp: stats.cpuTemp, load: stats.cpuLoad / 100 },
        gpu: { temp: stats.gpuTemp, load: stats.gpuLoad / 100 },
        liquid: { temp: stats.liquid }
      })
    }
  }

  // Full-screen scenes load only if they are used. If one can't start, Corona takes its place.
  const scenes = {
    gauge: { canvas: $('gauge'), start: async canvas => (await import('./gauge/gauge.js')).createGauge(canvas) },
    gauge3d: { canvas: $('gauge3d'), start: async canvas => (await import('./gauge/live3d.js')).createGauge3d(canvas, { look: cfg }) },
    servo: { canvas: $('servo'), start: async canvas => (await import('./gauge/servo3d.js')).createServo(canvas) },
    reactor: { canvas: $('scene'), start: async canvas => (await import('./reactor.js')).createReactor(canvas) }
  }
  const isScene = effect => effect in scenes
  const isSkull = effect => ['gauge', 'gauge3d', 'servo'].includes(effect)
  async function loadScene (scene) {
    if (scene.state) return
    scene.state = 'loading'
    try {
      await document.fonts.load('700 100px Saira').catch(() => {})
      scene.live = await scene.start(scene.canvas)
      scene.state = 'ready'
    } catch (e) {
      console.error(e)
      scene.state = 'failed'
    }
    applySettings()
  }

  if (isLcd) {
    const onData = data => {
      stats = readStats(data)
      lastData = Date.now()
      $('notice').hidden = true
      showStats()
    }
    // Add our callback next to what CAM already put on window (size, shape, fps).
    // If CAM locked that object, swap in a copy that has the callback.
    const cam = window.nzxt && window.nzxt.v1
    try { if (cam) cam.onMonitoringDataUpdate = onData } catch {}
    if (!cam || cam.onMonitoringDataUpdate !== onData) {
      window.nzxt = { v1: { ...cam, onMonitoringDataUpdate: onData } }
    }
    // Never leave an old temperature on screen as if it were current.
    const started = Date.now()
    setInterval(() => {
      if (Date.now() - (lastData || started) < 8000) return
      stats = {}
      $('notice').hidden = false
      showStats()
    }, 1000)
  }

  // ---------------------------------------------------------------- drawing

  const face = $('face')
  const canvas = $('fx')
  const effects = createEffects(canvas)
  if (!effects) face.classList.add('no-webgl')

  let shape = 'circle'
  function measure () {
    face.style.setProperty('--u', face.clientWidth / 100 + 'px')
    const cam = window.nzxt && window.nzxt.v1
    shape = (cam && cam.shape) || 'circle'
    face.classList.toggle('square', shape === 'square')
  }
  new ResizeObserver(measure).observe(face)
  measure()

  // Blend around the color wheel, not straight across it, so the middle stays vivid.
  function toHsv (hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    const v = Math.max(r, g, b)
    const d = v - Math.min(r, g, b)
    const h = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d
    return [h / 6, v ? d / v : 0, v]
  }
  function blend (from, to, t) {
    const a = toHsv(from)
    const b = toHsv(to)
    if (a[1] < 0.08) a[0] = b[0] // whites and grays have no hue of their own
    if (b[1] < 0.08) b[0] = a[0]
    const turn = ((b[0] - a[0]) % 1 + 1.5) % 1 - 0.5
    const h = a[0] + turn * t
    const s = a[1] + (b[1] - a[1]) * t
    const v = a[2] + (b[2] - a[2]) * t
    // linear light, which is what the shader works in
    return [0, 2 / 3, 1 / 3].map(o => {
      const k = Math.abs((((h + o) % 1 + 1) % 1) * 6 - 3) - 1
      return (v * (1 - s + s * clamp01(k))) ** 2.2
    })
  }
  const css = rgb => 'rgb(' + rgb.map(x => Math.round(255 * x ** (1 / 2.2))).join() + ')'

  function targets () {
    const { cpuTemp, gpuTemp, liquid, cpuLoad, gpuLoad } = stats
    const max = (...n) => Math.max(...n.filter(Number.isFinite))
    const temp = { cpu: cpuTemp, gpu: gpuTemp, liquid, hottest: max(cpuTemp, gpuTemp) }[cfg.source]
    const busy = { cpu: cpuLoad, gpu: gpuLoad }[cfg.source] ?? max(cpuLoad, gpuLoad)
    const span = Math.max(1, cfg.hotAt - cfg.coolAt)
    return {
      heat: Number.isFinite(temp) ? clamp01((temp - cfg.coolAt) / span) : 0,
      load: Number.isFinite(busy) ? clamp01(busy / 100) : 0
    }
  }

  const now = { heat: 0, load: 0, clock: Math.random() * 500 }
  let last = 0
  let quality = 1
  let slow = 0

  function frame (t) {
    requestAnimationFrame(frame)
    const cam = window.nzxt && window.nzxt.v1
    const gap = 1000 / Math.min(+cfg.fps, (cam && cam.targetFps) || 60)
    const elapsed = t - last
    if (elapsed < gap - 2) return
    last = t
    const dt = Math.min(elapsed / 1000, 0.1)

    // If the PC can't keep up, draw fewer pixels rather than steal more GPU time.
    slow = elapsed > gap * 1.7 && elapsed < 1000 ? slow + 1 : Math.max(0, slow - 1)
    if (slow > 45 && quality > 0.4) { quality *= 0.75; slow = 0 }

    // Data arrives once a second, so ease towards it.
    const want = targets()
    const ease = 1 - Math.exp(-dt / (isLcd ? 1.1 : 0.25))
    now.heat += (want.heat - now.heat) * ease
    now.load += (want.load - now.load) * ease
    now.clock = (now.clock + dt * (0.35 + 1.4 * now.load)) % CLOCK_WRAP

    const tint = blend(cfg.cool, cfg.hot, now.heat)
    const effect = shownEffect()
    face.style.setProperty('--tint', css(tint))
    if (!isLcd) paintStage(isSkull(effect) ? blend(DEFAULTS.cool, DEFAULTS.cool, 0) : tint)

    const full = (isLcd && cam && cam.width) || face.clientWidth * devicePixelRatio
    const size = Math.round(Math.min(full, 960) * quality)
    if (isSkull(effect)) scenes[effect].live?.draw(dt, size)
    else if (effect === 'reactor') {
      scenes.reactor.live?.draw({ size, dt, heat: now.heat, load: now.load, cool: blend(cfg.cool, cfg.hot, 0), hot: blend(cfg.cool, cfg.hot, 1) })
    } else if (effects && effect !== 'none') {
      effects.draw({ size, tint, effect, ...now })
    }
  }

  const shownEffect = () => scenes[cfg.effect]?.state === 'failed' ? 'corona' : cfg.effect

  function applySettings () {
    const effect = shownEffect()
    const inScene = isScene(effect)
    if (inScene) loadScene(scenes[effect])
    scenes.gauge3d.live?.apply(cfg)
    refreshPicture()
    placePicture()
    canvas.hidden = effect === 'none' || inScene || !effects
    for (const name in scenes) scenes[name].canvas.hidden = name !== effect
    face.classList.toggle('in-scene', inScene)
    face.classList.toggle('over-picture', !inScene && !!pictureUrl && cfg.place === 'background')
    face.classList.toggle('with-logo', !!pictureUrl && cfg.place === 'logo')
    showStats()
    if (!isLcd) fillForm()
  }

  // ---------------------------------------------------------------- settings window

  const panel = $('panel')

  function paintStage (glow) {
    const tint = glow.map(x => x * 0.3) // darker than the screen, so the screen stands out
    const luminance = 0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2]
    $('stage').style.backgroundColor = css(tint)
    $('stage').style.color = luminance > 0.18 ? '#000' : '#fff'
  }

  function fillForm () {
    for (const el of panel.elements) {
      if (!el.name || document.activeElement === el && el.type === 'color') continue
      if (el.type === 'number') { el.value = Math.round(toUnit(cfg[el.name])); continue }
      if (el.type === 'radio') el.checked = cfg[el.name] === el.value
      else el.value = cfg[el.name]
    }
    for (const out of panel.querySelectorAll('[data-temp]')) {
      out.textContent = Math.round(toUnit(cfg[out.dataset.temp])) + '°' + cfg.unit
    }
    for (const out of panel.querySelectorAll('[data-shows]')) {
      const v = cfg[out.dataset.shows]
      out.textContent = v === 0 ? 'Off' : out.dataset.unit === '%' ? Math.round(v * 100) + '%' : v + out.dataset.unit
    }
    $('picture-options').hidden = !cfg.picture
    $('dim-row').hidden = cfg.place === 'logo'
    $('drop-text').textContent = cfg.picture ? 'Choose a different picture' : 'Choose an image, GIF or logo, or drop one here'
    const effect = shownEffect()
    $('digits-row').hidden = effect !== 'gauge'
    $('colors').hidden = $('slots').hidden = isSkull(effect) // their numbers and colors are fixed
    $('picture-section').hidden = isScene(effect)
    for (const el of panel.querySelectorAll('[data-look]')) el.hidden = effect !== 'gauge3d'
    panel.querySelector('[data-key=numberColor]').hidden = cfg.numberFrom !== 'own'
    face.classList.toggle('movable', !!cfg.picture && !isScene(effect))
  }

  async function usePicture (file) {
    const fail = text => { $('file-error').textContent = text; $('file-error').hidden = false }
    $('file-error').hidden = true
    if (!file) return
    if (!file.type.startsWith('image/')) return fail('That file is not an image. Use a PNG, JPG, WebP, SVG or GIF.')
    if (file.size > 40e6) return fail('That picture is over 40 MB. Use a smaller one.')
    try {
      await pictureStore('readwrite', s => s.put(file, 'picture'))
      save({ picture: Date.now(), x: 0, y: 0, zoom: 1 })
    } catch (e) {
      console.error(e)
      fail('The picture could not be saved. The browser may be out of storage space.')
    }
  }

  // The settings of the 3D gauge are listed in gauge/look.js. This turns the lists into a form.
  function lookForm () {
    const make = (tag, props = {}, ...children) => { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el }
    for (const [group, fields] of Object.entries(LOOK_FORM)) {
      const box = panel.querySelector(`[data-form=${group}]`)
      for (const { key, label, kind, options, min, max, step, unit } of fields) {
        const id = 'look-' + key
        const input = kind === 'select'
          ? make('select', { id, name: key }, ...Object.entries(options).map(([value, text]) => new Option(text, value)))
          : make('input', kind === 'color' ? { id, name: key, type: 'color' } : { id, name: key, type: 'range', min, max, step })
        const name = make('label', { htmlFor: id, textContent: label })
        if (kind === 'range') { const out = make('output'); out.dataset.shows = key; out.dataset.unit = unit; name.append(' ', out) }
        const row = make('div', { className: kind === 'color' ? 'row chip' : 'row' }, name, input)
        row.dataset.key = key
        box.append(row)
      }
    }
    for (const [name, title] of [['liquid', 'Liquid'], ['gpu', 'GPU'], ['cpu', 'CPU']]) {
      const cells = ['low', 'warm', 'hot', 'high'].map((what, i) => make('td', {}, make('input', { type: 'number', name: `${name}.${what}`, ariaLabel: `${title}, ${['empty', 'warm', 'hot', 'full'][i]}`, inputMode: 'numeric' })))
      $('temps').tBodies[0].append(make('tr', {}, make('th', { scope: 'row', textContent: title }), ...cells))
    }
    for (const [name, theme] of Object.entries(THEMES)) {
      const bar = make('i'); bar.style.background = `linear-gradient(90deg,${theme.liquidCool} 33%,${theme.shields} 33% 66%,${theme.brass} 66%)`
      $('themes').append(make('button', { type: 'button', onclick: () => save(theme) }, bar, name))
    }
    $('reset-look').onclick = () => save({ ...LOOK })
  }

  // Empty, warm, hot and full stay in this order. The one that was typed wins.
  function moveLimit (key, degrees) {
    const [name, what] = key.split('.')
    const keys = ['low', 'warm', 'hot', 'high'].map(k => `${name}.${k}`)
    const at = keys.indexOf(`${name}.${what}`)
    const v = Math.min(147 + at, Math.max(at, degrees))
    return Object.fromEntries(keys.map((k, i) => [k, i < at ? Math.min(cfg[k], v - (at - i)) : i > at ? Math.max(cfg[k], v + (i - at)) : v]))
  }

  function setUpForm () {
    lookForm()
    const options = Object.entries(METRICS).map(([key, [label]]) => new Option(label, key))
    for (const select of panel.querySelectorAll('.metric')) {
      select.append(...options.map(o => o.cloneNode(true)), new Option('Nothing', 'none'))
    }

    for (const [name, cool, hot] of SWATCHES) {
      const b = document.createElement('button')
      b.type = 'button'
      b.title = name
      b.setAttribute('aria-label', name)
      b.style.background = `linear-gradient(90deg,${cool} 50%,${hot} 50%)`
      b.onclick = () => save({ cool, hot })
      $('swatches').append(b)
    }

    panel.addEventListener('submit', e => e.preventDefault())
    panel.addEventListener('input', e => {
      const { name, type, value } = e.target
      if (!name || type === 'number') return                     // numbers count once they are typed in full
      $('file-error').hidden = true
      const change = { [name]: type === 'range' || name === 'fps' ? +value : value }
      // Keep the hot point above the cool point, whichever one is being moved.
      if (name === 'coolAt') change.hotAt = Math.max(cfg.hotAt, change.coolAt + 5)
      if (name === 'hotAt') change.coolAt = Math.min(cfg.coolAt, change.hotAt - 5)
      save(change)
      simulate()
    })
    panel.addEventListener('change', e => {
      const { name, type, value } = e.target
      if (type !== 'number') return
      const typed = value === '' ? NaN : +value
      if (!Number.isFinite(typed)) return fillForm()
      save(moveLimit(name, cfg.unit === 'F' ? Math.round((typed - 32) / 1.8 * 10) / 10 : Math.round(typed)))
      simulate()
    })

    const sim = $('sim')
    let state = ''                                               // the state that is previewed, or '' if the slider was moved
    const simulate = () => { stats = state && shownEffect() === 'gauge3d' ? fakeState(state) : fakeStats(+sim.value); showStats() }
    sim.addEventListener('input', () => { state = ''; simulate() })
    const openState = name => {
      for (const b of $('states').children) b.setAttribute('aria-pressed', b.value === name)
      for (const row of panel.querySelectorAll('[data-form=states] > *')) row.hidden = row.dataset.key.split('.')[0] !== name && !(name === 'busy' && row.dataset.key === 'busyAt')
      $('state-note').textContent = STATES[name][1]
      $('state-note').hidden = !STATES[name][1]
    }
    for (const b of $('states').children) b.onclick = () => { state = b.value; sim.value = STATES[state][0]; openState(state); simulate() }
    openState('calm')
    simulate()

    $('file').addEventListener('change', e => { usePicture(e.target.files[0]); e.target.value = '' })
    addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over') })
    addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over') })
    addEventListener('drop', e => {
      e.preventDefault()
      $('drop').classList.remove('over')
      usePicture(e.dataTransfer.files[0])
    })
    $('center').onclick = () => save({ x: 0, y: 0 })
    $('remove').onclick = async () => {
      save({ picture: 0 })
      try { await pictureStore('readwrite', s => s.delete('picture')) } catch (e) { console.error(e) }
    }
    $('reset').onclick = () => {
      if (confirm('Reset all settings? Your picture stays.')) save({ ...DEFAULTS, picture: cfg.picture })
    }

    face.addEventListener('pointerdown', e => {
      if (!face.classList.contains('movable')) return
      e.preventDefault()
      face.setPointerCapture(e.pointerId)
      const from = { px: e.clientX, py: e.clientY, x: cfg.x, y: cfg.y }
      const limit = n => Math.round(Math.max(-100, Math.min(100, n)) * 10) / 10
      face.onpointermove = m => save({
        x: limit(from.x + (m.clientX - from.px) / face.clientWidth * 100),
        y: limit(from.y + (m.clientY - from.py) / face.clientWidth * 100)
      })
      face.onpointerup = face.onpointercancel = () => { face.onpointermove = null }
    })

    // Offer the one-click link only on the published site, outside CAM.
    if (location.protocol === 'https:' && !window.nzxt && !/electron|nzxt/i.test(navigator.userAgent)) {
      $('send').href = 'nzxt-cam://action/load-web-integration?url=' + location.origin + location.pathname
      $('install').hidden = false
    }
  }

  if (!isLcd) setUpForm()
  applySettings()
  requestAnimationFrame(frame)
}
