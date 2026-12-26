// Digital-clock numbers, forged by the Mechanicus: seven segments shaped like blades and
// thorns. Every digit first shows all its segments switched off, then the lit ones on top.
//
// One digit is 100 wide and 180 tall, drawn from its top left corner.

const T = 22                                                     // how thick a segment is
const A = [[4, 0], [-5, -9], [18, -2], [82, -2], [105, -9], [96, 0], [97 - T, T], [59, T], [50, T + 8], [41, T], [3 + T, T]]            // top: horns outside, a spike inside
const F = [[0, 4], [T, T + 3], [T, 42], [T + 5, 50], [T, 58], [T, 88 - T / 2], [T / 2, 89], [0, 89 - T / 2], [0, 57], [-6, 49], [0, 41]]  // upper left: a blade with a thorn on each side
const G = [[T / 2 + 3, 90], [T + 3, 90 - T / 2], [40, 90 - T / 2], [50, 84 - T / 2], [60, 90 - T / 2], [97 - T, 90 - T / 2], [97 - T / 2, 90],
  [97 - T, 90 + T / 2], [60, 90 + T / 2], [50, 96 + T / 2], [40, 90 + T / 2], [T + 3, 90 + T / 2]]                                      // middle: a diamond bar
const mirror = p => p.map(([x, y]) => [100 - x, y])
const flip = p => p.map(([x, y]) => [x, 180 - y])
const SEGMENTS = { a: A, b: mirror(F), c: flip(mirror(F)), d: flip(A), e: flip(F), f: F, g: G }
const LIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' }
const GAP = 30
const HALF = 66                                                  // a leading 1 only needs half a digit, like on a real clock

const trace = (pen, name) => { SEGMENTS[name].forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y)); pen.closePath() }

/** Draw `text` as large as fits in w by h, centred on x, y. Colours are any canvas colour. */
export function drawDigits (pen, text, x, y, w, h, { lit, core = '#fff', off, edge, glow = 0 }) {
  const cells = [...text].map((c, i) => ({ c, half: i === 0 && c === '1' && text.length > 2 }))
  const wide = cells.reduce((s, c) => s + (c.half ? 100 - HALF : 100), 0) + GAP * (cells.length - 1)
  const size = Math.min(w / (wide + 12), h / 196)
  pen.save()
  pen.translate(x - wide * size / 2, y - 90 * size)
  pen.scale(size, size)
  pen.lineJoin = 'miter'
  for (const pass of ['off', 'edge', 'lit', 'core']) {
    pen.save()
    for (const { c, half } of cells) {
      if (half) pen.translate(-HALF, 0)
      const on = LIT[c] || ''
      pen.beginPath()
      for (const name of pass === 'off' ? half ? 'bc' : 'abcdefg' : on) trace(pen, name)
      if (pass === 'off' && off) { pen.fillStyle = off; pen.fill() }
      if (pass === 'edge' && edge) { pen.strokeStyle = edge; pen.lineWidth = 13; pen.stroke() }
      if (pass === 'lit') { pen.fillStyle = lit; pen.shadowColor = lit; pen.shadowBlur = glow; pen.fill(); if (glow) pen.fill() }
      if (pass === 'core' && core) {                              // the filament: a hot line down the middle of each segment
        pen.save(); pen.clip()
        pen.strokeStyle = lit; pen.globalAlpha = 0.9; pen.lineWidth = 6
        pen.fillStyle = core; pen.fill(); pen.globalAlpha = 1; pen.stroke()
        pen.restore()
      }
      pen.translate(100 + GAP, 0)
    }
    pen.restore()
  }
  pen.restore()
}
