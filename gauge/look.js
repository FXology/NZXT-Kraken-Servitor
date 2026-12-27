// Everything you can change about the 3D gauge: the standard values, the ready-made themes, and
// the list the settings window is built from. Works as a plain script and as a module.
//
// Temperatures are in °C. Speeds are times the normal speed, 0 stands still.
{
  const state = (name, { eye, lamp, eyes, lids, pulse, beat, flow, drift }) => ({
    [name + '.eye']: eye, [name + '.lamp']: lamp,                // colors of the eyes and of the lamps on the shields
    [name + '.eyes']: eyes, [name + '.lids']: lids,              // how restless the eyes are, how far they stay shut (0 to 1)
    [name + '.pulse']: pulse, [name + '.beat']: beat,            // how much the lights pulse, how often a second
    [name + '.flow']: flow, [name + '.drift']: drift             // how fast the liquid moves and the view drifts
  })
  const sensor = (name, low, warm, hot, high) => ({ [name + '.low']: low, [name + '.warm']: warm, [name + '.hot']: hot, [name + '.high']: high })

  globalThis.LOOK = {
    layout: 'B', order: 'liquid gpu cpu',
    numbers: 'plain', numberFrom: 'own', numberColor: '#fff6e4',
    liquidCool: '#26ff1d', liquidWarm: '#ffce10', liquidHot: '#ff250d', glow: 1, react: 1,
    ...sensor('liquid', 15, 45, 53, 65), ...sensor('gpu', 20, 70, 82, 95), ...sensor('cpu', 20, 75, 88, 100),
    busyAt: 60,
    ...state('calm', { eye: '#2bb4ff', lamp: '#35c8ff', eyes: 1, lids: 0, pulse: 0.15, beat: 0.3, flow: 1, drift: 1 }),
    ...state('busy', { eye: '#2bb4ff', lamp: '#35c8ff', eyes: 1.4, lids: 0, pulse: 0.3, beat: 0.7, flow: 1.5, drift: 1 }),
    ...state('hot', { eye: '#ff2a10', lamp: '#ff2a10', eyes: 2, lids: 0, pulse: 1, beat: 1, flow: 2.2, drift: 1 }),
    ...state('off', { eye: '#2bb4ff', lamp: '#0f3d4f', eyes: 0.5, lids: 0.45, pulse: 0, beat: 0.3, flow: 0.4, drift: 1 }),
    brass: '#b07c36', steel: '#77736e', pipes: '#9c4a2a', shields: '#23345e', bone: '#cbb08c', wall: '#1a1918',
    light: 1, sway: 1
  }

  const eyes = (calm, hot, lamp = calm) => ({ 'calm.eye': calm, 'busy.eye': calm, 'calm.lamp': lamp, 'busy.lamp': lamp, 'hot.eye': hot, 'hot.lamp': hot })
  const colors = ['liquidCool', 'liquidWarm', 'liquidHot', 'numberColor', 'brass', 'steel', 'pipes', 'shields', 'bone', 'wall']
  const plain = Object.fromEntries([...colors, ...Object.keys(eyes())].map(key => [key, LOOK[key]]))
  /** Each theme sets every color, so nothing is left over from the one before. */
  globalThis.THEMES = {
    Mechanicus: plain,
    Ultramarine: { ...plain, liquidCool: '#1f7dff', liquidWarm: '#ffb81c', shields: '#1c3f9e', numberColor: '#eef4ff' },
    Mars: { ...plain, liquidCool: '#ff8a1a', liquidWarm: '#ff4d12', liquidHot: '#ff0f1e', shields: '#7a1512', ...eyes('#ffa21f', '#ff1a10') },
    Plasma: { ...plain, liquidCool: '#8c3bff', liquidWarm: '#ff3fc4', liquidHot: '#ff2430', brass: '#8d8a94', shields: '#3a1f66', numberColor: '#f6ecff', ...eyes('#b06bff', '#ff2a4a') },
    Necron: { ...plain, liquidCool: '#19ffb0', brass: '#7f8a86', steel: '#6d7a76', pipes: '#4c5a55', shields: '#123c33', bone: '#aeb3ae', numberColor: '#e2fff4', ...eyes('#2dffa0', '#ff4a10') }
  }

  const color = (key, label) => ({ key, label, kind: 'color' })
  const speed = (key, label, max = 3) => ({ key, label, kind: 'range', min: 0, max, step: 0.1, unit: '×' })
  const share = (key, label, max = 1) => ({ key, label, kind: 'range', min: 0, max, step: 0.05, unit: '%' })
  const pick = (key, label, options) => ({ key, label, kind: 'select', options })
  /** Groups of settings, in the order they are shown. */
  globalThis.LOOK_FORM = {
    look: [
      pick('layout', 'Layout', { B: 'Big glass tubes', C: 'Big skull', D: 'Wide tubes' }),
      pick('order', 'Tubes, left to right', Object.fromEntries(['liquid gpu cpu', 'liquid cpu gpu', 'cpu gpu liquid', 'gpu cpu liquid', 'cpu liquid gpu', 'gpu liquid cpu'].map(o => [o, o.replace('liquid', 'Liquid').replace('gpu', 'GPU').replace('cpu', 'CPU').replaceAll(' ', ', ')])))
    ],
    liquid: [color('liquidCool', 'Cool'), color('liquidWarm', 'Warm'), color('liquidHot', 'Hot'), share('glow', 'Glow', 2), { ...speed('react', 'Rise and fall'), min: 0.2 }],
    states: [{ key: 'busyAt', label: 'Starts at a load of', kind: 'range', min: 5, max: 100, step: 5, unit: ' %' }, ...['calm', 'busy', 'hot', 'off'].flatMap(s => [
      color(s + '.eye', 'Eyes'), color(s + '.lamp', 'Shield lamps'), speed(s + '.eyes', 'Eye movement'), share(s + '.lids', 'Eyes shut', 0.8),
      share(s + '.pulse', 'Light pulse'), { ...speed(s + '.beat', 'Pulse speed'), min: 0.1 }, speed(s + '.flow', 'Liquid movement', 4), speed(s + '.drift', 'View drift')
    ])],
    numbers: [
      pick('numbers', 'Style', { plain: 'Plain, in the glass', digital: 'Digital clock, in the glass', window: 'Digital clock, own window' }),
      pick('numberFrom', 'Color', { own: 'My color', liquid: 'Same as the liquid' }), color('numberColor', 'My color')
    ],
    machine: [color('bone', 'Skull'), color('brass', 'Brass'), color('steel', 'Steel'), color('pipes', 'Pipes'), color('shields', 'Shields'), color('wall', 'Wall behind'),
      { ...share('light', 'Light', 2), min: 0.2 }, share('sway', 'View drift size', 3)]
  }
}
