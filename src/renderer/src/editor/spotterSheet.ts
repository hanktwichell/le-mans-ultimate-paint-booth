import { createCanvas, ctx2d } from '../doc/document'
import { flagImage } from './flags'
import { guideLayout, inkOn, legend, type GuideLayout, type SpotterCar } from './spotterGuide'

// Draws the spotter guide's pages from the cars' renders (see spotterGuide.ts for the layout).

export type SpotterTheme = 'light' | 'dark'

export interface SpotterSheetOptions {
  title: string
  subtitle: string
  date: string
  width: number
  height: number
  perPage: number
  theme: SpotterTheme
  /** Pictures per car: side and top, or one of them. */
  views: number
}

export const THEMES: Record<SpotterTheme, { page: string; card: string; render: string; ink: string; soft: string; line: string }> = {
  light: { page: '#ffffff', card: '#f3f4f6', render: '#f3f4f6', ink: '#111317', soft: '#555a63', line: '#d5d8dd' },
  dark: { page: '#16181c', card: '#23262b', render: '#23262b', ink: '#ffffff', soft: '#b4b8c0', line: '#33363c' }
}

const FONT = '"Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif'

function fit(g: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (g.measureText(text).width <= maxW) return text
  let s = text
  while (s.length > 1 && g.measureText(s + '...').width > maxW) s = s.slice(0, -1)
  return s + '...'
}

/** The largest font size (up to max) at which text fits in maxW. */
function fitSize(g: CanvasRenderingContext2D, text: string, weight: number, max: number, maxW: number, min = 6): number {
  let px = max
  for (; px > min; px -= Math.max(1, px * 0.06)) {
    g.font = `${weight} ${Math.round(px)}px ${FONT}`
    if (g.measureText(text).width <= maxW) break
  }
  return Math.round(px)
}

export function cardRect(L: GuideLayout, i: number): { x: number; y: number } {
  // Down the first column, then the next, so the order reads like a list.
  const col = Math.floor(i / L.rows)
  const row = i % L.rows
  return { x: L.pad + col * (L.cardW + L.pad), y: L.header + L.pad + row * (L.cardH + L.pad) }
}

/** One page: the header with the title and class legend, and a card per car. */
export function drawGuidePage(o: SpotterSheetOptions, cars: SpotterCar[], renders: HTMLCanvasElement[][], page: number, pageCount: number, allCars: SpotterCar[]): HTMLCanvasElement {
  const L = guideLayout(o.width, o.height, o.perPage, o.views)
  const t = THEMES[o.theme]
  const u = L.u
  const c = createCanvas(o.width, o.height)
  const g = ctx2d(c)
  const font = (px: number, weight = 400): string => `${weight} ${Math.round(px * u)}px ${FONT}`
  g.fillStyle = t.page
  g.fillRect(0, 0, o.width, o.height)

  // Header: title and subtitle on the left, the class legend and page on the right.
  const x0 = L.pad + Math.round(6 * u)
  const right = o.width - x0
  g.textBaseline = 'alphabetic'
  const items = legend(allCars)
  g.font = font(20, 600)
  const sw = Math.round(22 * u)
  const gap = Math.round(22 * u)
  const widths = items.map((it) => sw + Math.round(8 * u) + g.measureText(`${it.name} (${it.count})`).width)
  const legendW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, items.length - 1)
  let lx = right - legendW
  const ly = Math.round(46 * u)
  items.forEach((it, i) => {
    g.fillStyle = it.color
    g.beginPath()
    g.roundRect(lx, ly - sw + Math.round(4 * u), sw, sw, Math.round(4 * u))
    g.fill()
    g.strokeStyle = t.line
    g.lineWidth = Math.max(1, u)
    g.stroke()
    g.fillStyle = t.ink
    g.textAlign = 'left'
    g.fillText(`${it.name} (${it.count})`, lx + sw + Math.round(8 * u), ly)
    lx += widths[i] + gap
  })
  g.font = font(18)
  g.fillStyle = t.soft
  g.textAlign = 'right'
  const meta = [o.date, pageCount > 1 ? `Page ${page + 1} of ${pageCount}` : '', `${allCars.length} car${allCars.length === 1 ? '' : 's'}`].filter(Boolean).join('   ')
  g.fillText(meta, right, Math.round(78 * u))
  const titleW = Math.max(Math.round(200 * u), right - Math.max(legendW, g.measureText(meta).width) - x0 - Math.round(40 * u))
  g.textAlign = 'left'
  g.fillStyle = t.ink
  g.font = font(40, 800)
  g.fillText(fit(g, o.title.trim() || 'Spotter Guide', titleW), x0, Math.round(52 * u))
  g.fillStyle = t.soft
  g.font = font(19)
  g.fillText(fit(g, o.subtitle, titleW), x0, Math.round(80 * u))
  g.fillStyle = t.line
  g.fillRect(0, L.header - Math.max(1, Math.round(2 * u)), o.width, Math.max(1, Math.round(2 * u)))

  cars.forEach((car, i) => drawCard(g, L, t, car, renders[i] ?? [], cardRect(L, i)))
  return c
}

function drawCard(g: CanvasRenderingContext2D, L: GuideLayout, t: (typeof THEMES)[SpotterTheme], car: SpotterCar, views: HTMLCanvasElement[], at: { x: number; y: number }): void {
  const u = L.u
  const r = Math.round(8 * u)
  const inner = Math.round(8 * u)
  g.save()
  g.beginPath()
  g.roundRect(at.x, at.y, L.cardW, L.cardH, r)
  g.clip()
  g.fillStyle = t.card
  g.fillRect(at.x, at.y, L.cardW, L.cardH)

  // The band: class color, the number big, the class small under it.
  const color = car.color || '#8a8f98'
  const ink = inkOn(color)
  g.fillStyle = color
  g.fillRect(at.x, at.y, L.band, L.cardH)
  // A band close to the card's own shade (white on light, black on dark) still needs an edge.
  if (inkOn(color) === inkOn(t.card)) {
    g.fillStyle = inkOn(t.card) === '#000000' ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.22)'
    g.fillRect(at.x + L.band - Math.max(1, Math.round(u)), at.y, Math.max(1, Math.round(u)), L.cardH)
  }
  const num = car.number.trim().replace(/^#/, '')
  const clsH = Math.round(Math.min(L.cardH * 0.16, 22 * u))
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (num) {
    const px = fitSize(g, num, 900, Math.min(L.cardH * 0.62, L.band * 0.75), L.band - inner * 2)
    g.font = `900 italic ${px}px ${FONT}`
    g.fillText(num, at.x + L.band / 2, at.y + (L.cardH - clsH) / 2)
  }
  if (car.cls.trim()) {
    const px = fitSize(g, car.cls.trim().toUpperCase(), 700, clsH, L.band - inner)
    g.font = `700 ${px}px ${FONT}`
    g.fillText(car.cls.trim().toUpperCase(), at.x + L.band / 2, at.y + L.cardH - clsH * 0.5 - inner * 0.6)
  }

  // The car from the side and from above.
  let vx = at.x + L.band + inner
  const total = L.sideBySide ? L.viewH : L.viewH * views.length + inner * Math.max(0, views.length - 1)
  let vy = at.y + Math.round((L.cardH - total) / 2)
  for (const img of views) {
    g.fillStyle = t.render
    g.fillRect(vx, vy, L.viewW, L.viewH)
    // Fit the render into its slot, keeping its shape.
    const k = Math.min(L.viewW / img.width, L.viewH / img.height)
    const w = img.width * k
    const h = img.height * k
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, vx + (L.viewW - w) / 2, vy + (L.viewH - h) / 2, w, h)
    if (L.sideBySide) vx += L.viewW + inner
    else vy += L.viewH + inner
  }

  // Team, car and drivers.
  const ix = at.x + L.infoX
  const iw = L.infoW
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  const drivers = car.drivers.filter((d) => d.name.trim())
  // Sizes shrink with more lines so they all fit the card.
  const lines = 2 + drivers.length
  const unit = Math.min(26 * u, (L.cardH - inner * 2) / (lines * 1.25 + 0.4))
  let y = at.y + inner + unit * 1.1
  g.fillStyle = t.ink
  g.font = `800 ${Math.round(unit * 1.05)}px ${FONT}`
  // No team typed: the car's name leads instead.
  const head = car.team.trim() || car.car.trim() || (num ? `Car ${num}` : 'Car')
  g.fillText(fit(g, head, iw), ix, y)
  y += unit * 1.2
  g.fillStyle = t.soft
  g.font = `400 ${Math.round(unit * 0.8)}px ${FONT}`
  if (car.team.trim() && car.car.trim()) g.fillText(fit(g, car.car.trim(), iw), ix, y)
  y += unit * 0.35
  g.font = `600 ${Math.round(unit * 0.9)}px ${FONT}`
  for (const d of drivers) {
    y += unit * 1.22
    if (y > at.y + L.cardH - inner * 0.5) break
    const flag = d.flag ? flagImage(d.flag) : null
    let tx = ix
    if (flag) {
      const fh = Math.round(unit * 0.72)
      const fw = Math.round((fh * (flag.naturalWidth || 4)) / (flag.naturalHeight || 3))
      g.drawImage(flag, tx, y - fh + Math.round(unit * 0.04), fw, fh)
      g.strokeStyle = t.line
      g.lineWidth = Math.max(1, u * 0.75)
      g.strokeRect(tx, y - fh + Math.round(unit * 0.04), fw, fh)
      tx += fw + Math.round(unit * 0.35)
    }
    g.fillStyle = t.ink
    g.fillText(fit(g, d.name.trim(), ix + iw - tx), tx, y)
  }
  g.restore()
}

/** A render turned a quarter turn clockwise (the top view, nose up, to nose left as in the side view). */
export function turnClockwise(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = createCanvas(src.height, src.width)
  const g = ctx2d(c)
  g.translate(src.height, 0)
  g.rotate(Math.PI / 2)
  g.drawImage(src, 0, 0)
  return c
}

/** A render cut down to what is not background, with a small margin, so cars fill their slots. */
export function trimRender(src: HTMLCanvasElement, background: string, margin = 0.03): HTMLCanvasElement {
  const g = ctx2d(src, true)
  const { width: w, height: h } = src
  const d = g.getImageData(0, 0, w, h).data
  const m = /^#?([0-9a-f]{6})$/i.exec(background)
  const bg = m ? parseInt(m[1], 16) : 0
  const br = (bg >> 16) & 255
  const bgG = (bg >> 8) & 255
  const bb = bg & 255
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (Math.abs(d[i] - br) + Math.abs(d[i + 1] - bgG) + Math.abs(d[i + 2] - bb) > 24) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  if (x1 < 0) return src
  const mx = Math.round((x1 - x0) * margin)
  const my = Math.round((y1 - y0) * margin)
  x0 = Math.max(0, x0 - mx)
  y0 = Math.max(0, y0 - my)
  x1 = Math.min(w - 1, x1 + mx)
  y1 = Math.min(h - 1, y1 + my)
  const c = createCanvas(x1 - x0 + 1, y1 - y0 + 1)
  const cg = ctx2d(c)
  cg.fillStyle = background
  cg.fillRect(0, 0, c.width, c.height)
  cg.drawImage(src, x0, y0, c.width, c.height, 0, 0, c.width, c.height)
  return c
}
