import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addStop,
  canvasLine,
  canvasStops,
  cleanGradient,
  cleanStops,
  fromPsdPlacement,
  mapGradientColors,
  projectOnLine,
  removeStop,
  reverseStops,
  sampleGradient,
  toPsdPlacement,
  type GradientFill
} from '../src/renderer/src/doc/gradientFill.ts'

const near = (a: number, b: number, eps = 0.05): void => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`)

const three = [
  { location: 0, color: '#ff0000', opacity: 1 },
  { location: 0.5, color: '#00ff00', opacity: 0.5 },
  { location: 1, color: '#0000ff', opacity: 0 }
]

test('samples colors and opacity between stops', () => {
  const a = sampleGradient(three, 0.25)
  assert.deepEqual(a.rgb, [128, 128, 0])
  near(a.opacity, 0.75)
  assert.deepEqual(sampleGradient(three, -1).rgb, [255, 0, 0])
  assert.deepEqual(sampleGradient(three, 2).rgb, [0, 0, 255])
})

test('a new stop takes the color already there, and two stops always stay', () => {
  const { stops, index } = addStop(three, 0.75)
  assert.equal(stops.length, 4)
  assert.equal(stops[index].location, 0.75)
  assert.equal(stops[index].color, '#008080')
  let s = removeStop(stops, index)
  assert.equal(s.length, 3)
  s = removeStop(removeStop(s, 1), 0)
  assert.equal(s.length, 2)
})

test('cleanStops sorts, clamps and fills in a missing end', () => {
  const s = cleanStops([
    { location: 1.4, color: '#ABCDEF', opacity: 2 },
    { location: -0.2, color: 'zz', opacity: 1 }
  ])
  assert.deepEqual(
    s.map((x) => [x.location, x.color, x.opacity]),
    [
      [0, '#000000', 1],
      [1, '#abcdef', 1]
    ]
  )
  assert.equal(cleanStops([{ location: 0.3, color: '#112233', opacity: 1 }]).length, 2)
})

test('reverse and reflected stops mirror the gradient', () => {
  const r = reverseStops(three)
  assert.equal(r[0].color, '#0000ff')
  assert.equal(r[2].color, '#ff0000')
  const refl = canvasStops({ style: 'reflected', stops: three })
  assert.deepEqual(
    refl.map((x) => x.location),
    [0, 0.25, 0.5, 0.5, 0.75, 1]
  )
  const line = canvasLine({ style: 'reflected', stops: three, x0: 100, y0: 50, x1: 160, y1: 50 })
  assert.deepEqual(line, { x0: 40, y0: 50, x1: 160, y1: 50 })
})

test('Photoshop angle, scale and offset round trip for every style', () => {
  const W = 4096
  const H = 4096
  const cases: GradientFill[] = [
    { style: 'linear', stops: three, x0: 500, y0: 3000, x1: 3500, y1: 1200 },
    { style: 'radial', stops: three, x0: 2048, y0: 1500, x1: 2900, y1: 1500 },
    { style: 'reflected', stops: three, x0: 1000, y0: 1000, x1: 1000, y1: 2500 },
    { style: 'angle', stops: three, x0: 3000, y0: 700, x1: 2200, y1: 1400 }
  ]
  for (const g of cases) {
    const p = toPsdPlacement(g, W, H)
    const back = fromPsdPlacement(p, g.stops, W, H)
    assert.equal(back.style, g.style)
    for (const k of ['x0', 'y0', 'x1', 'y1'] as const) near(back[k], g[k], 2)
  }
})

test('a level left to right linear gradient over the file is Photoshop 0 degrees, 100%', () => {
  const p = toPsdPlacement({ style: 'linear', stops: three, x0: 0, y0: 1024, x1: 2048, y1: 1024 }, 2048, 2048)
  assert.equal(p.angle, 0)
  assert.equal(p.scale, 100)
  assert.deepEqual(p.offset, { x: 0, y: 0 })
  // Photoshop's default (90 degrees) runs bottom to top.
  const up = fromPsdPlacement({ style: 'linear' }, three, 1000, 500)
  near(up.x0, 500)
  near(up.y0, 500)
  near(up.y1, 0)
})

test('reverse and diamond from a PSD', () => {
  const g = fromPsdPlacement({ style: 'diamond', reverse: true, angle: 0, scale: 100 }, three, 100, 100)
  assert.equal(g.style, 'radial')
  assert.equal(g.stops[0].color, '#0000ff')
})

test('projecting a point onto the line gives its share along it', () => {
  const g: GradientFill = { style: 'linear', stops: three, x0: 0, y0: 0, x1: 100, y1: 0 }
  near(projectOnLine(g, 25, 40), 0.25)
  assert.equal(projectOnLine(g, -50, 0), 0)
  assert.equal(projectOnLine(g, 150, 0), 1)
})

test('colors can be mapped and saved data is checked', () => {
  const g: GradientFill = { style: 'linear', stops: three, x0: 0, y0: 0, x1: 10, y1: 0 }
  const m = mapGradientColors(g, (h) => (h === '#ff0000' ? '#123456' : h))
  assert.equal(m.stops[0].color, '#123456')
  assert.equal(m.stops[1].color, '#00ff00')
  assert.equal(cleanGradient({ ...g, x1: 'no' }), null)
  assert.equal(cleanGradient(null), null)
  const ok = cleanGradient({ ...g, style: 'spiral' })!
  assert.equal(ok.style, 'linear')
  assert.equal(ok.stops.length, 3)
})
