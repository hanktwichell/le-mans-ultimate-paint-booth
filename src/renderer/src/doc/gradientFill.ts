// Gradient Fill layers: a gradient of any number of color stops (each with its own opacity) that
// stays editable. The layer keeps the stops, the style and the line it was drawn along, and is drawn
// from them every time, like Photoshop's Gradient Fill layer. It saves to the PSD as Photoshop's own
// gradient fill (angle, scale and offset) and, exactly, in the app's XMP by layer id.
//
// Pure math here (no DOM), so it can be unit tested; `gradientPaint` takes the canvas context.

export type GradientStyle = 'linear' | 'radial' | 'reflected' | 'angle'

export const GRADIENT_STYLES: { id: GradientStyle; label: string; hint: string }[] = [
  { id: 'linear', label: 'Linear', hint: 'From the first point to the second in a straight line.' },
  { id: 'radial', label: 'Radial', hint: 'In rings out from the first point.' },
  { id: 'reflected', label: 'Reflected', hint: 'A linear gradient mirrored back on itself about the first point.' },
  { id: 'angle', label: 'Angle', hint: 'Swept around the first point, starting along the line.' }
]

export interface GradientStop {
  /** 0..1 along the gradient. */
  location: number
  /** #rrggbb */
  color: string
  /** 0..1 */
  opacity: number
}

/**
 * A gradient fill. Treated as immutable: an edit makes a new object, so undo steps keep the old one.
 * The line runs from (x0, y0) to (x1, y1) in document pixels.
 */
export interface GradientFill {
  style: GradientStyle
  stops: GradientStop[]
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface GradientPreset {
  name: string
  stops: GradientStop[]
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [0, 0, 0]
  const v = parseInt(m[1], 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
}

const s = (location: number, color: string, opacity = 1): GradientStop => ({ location, color, opacity })

/** Ready-made gradients. The first two follow the foreground and background colors. */
export function gradientPresets(fg: string, bg: string): GradientPreset[] {
  return [
    { name: 'Foreground to Background', stops: [s(0, fg), s(1, bg)] },
    { name: 'Foreground to Transparent', stops: [s(0, fg), s(1, fg, 0)] },
    { name: 'Black Fade', stops: [s(0, '#000000'), s(1, '#000000', 0)] },
    { name: 'Sunset', stops: [s(0, '#ffcf3a'), s(0.35, '#ff6a1a'), s(0.7, '#e0185c'), s(1, '#4b1678')] },
    { name: 'Gulf', stops: [s(0, '#8ecae6'), s(0.5, '#8ecae6'), s(0.5, '#f58220'), s(1, '#f58220')] },
    { name: 'Ice', stops: [s(0, '#ffffff'), s(0.45, '#9fe3ff'), s(1, '#0a3d91')] },
    { name: 'Fire', stops: [s(0, '#fff3a0'), s(0.3, '#ffb000'), s(0.65, '#e02000'), s(1, '#3a0000')] },
    { name: 'Chrome', stops: [s(0, '#f4f6f8'), s(0.45, '#8a939c'), s(0.5, '#2c3238'), s(0.62, '#b9c2ca'), s(1, '#ffffff')] },
    { name: 'Neon', stops: [s(0, '#00f0ff'), s(0.5, '#7a2cff'), s(1, '#ff1fb4')] },
    { name: 'Tricolore', stops: [s(0, '#009246'), s(0.333, '#009246'), s(0.333, '#ffffff'), s(0.667, '#ffffff'), s(0.667, '#ce2b37'), s(1, '#ce2b37')] },
    { name: 'Carbon Shade', stops: [s(0, '#000000', 0.85), s(0.6, '#000000', 0.25), s(1, '#000000', 0)] }
  ]
}

/** Stops sorted by place, kept inside 0..1, with at least two. */
export function cleanStops(stops: GradientStop[]): GradientStop[] {
  const out = stops
    .filter((st) => st && typeof st.color === 'string')
    .map((st) => ({ location: clamp01(st.location), color: rgbToHex(...hexToRgb(st.color)), opacity: clamp01(st.opacity ?? 1) }))
    .sort((a, b) => a.location - b.location)
  if (out.length === 0) return [s(0, '#000000'), s(1, '#ffffff')]
  if (out.length === 1) return [{ ...out[0], location: 0 }, { ...out[0], location: 1 }]
  return out
}

/** Color and opacity of the gradient at t (0..1 along it). */
export function sampleGradient(stops: GradientStop[], t: number): { rgb: [number, number, number]; opacity: number } {
  const st = stops.length ? stops : cleanStops([])
  const at = (x: GradientStop): { rgb: [number, number, number]; opacity: number } => ({ rgb: hexToRgb(x.color), opacity: x.opacity })
  if (t <= st[0].location) return at(st[0])
  for (let i = 1; i < st.length; i++) {
    const b = st[i]
    if (t <= b.location) {
      const a = st[i - 1]
      const f = b.location === a.location ? 1 : (t - a.location) / (b.location - a.location)
      const ca = hexToRgb(a.color)
      const cb = hexToRgb(b.color)
      return { rgb: [0, 1, 2].map((k) => Math.round(ca[k] + (cb[k] - ca[k]) * f)) as [number, number, number], opacity: a.opacity + (b.opacity - a.opacity) * f }
    }
  }
  return at(st[st.length - 1])
}

/** A new stop at t, colored as the gradient already is there (so adding one changes nothing until it is edited). */
export function addStop(stops: GradientStop[], t: number): { stops: GradientStop[]; index: number } {
  const { rgb, opacity } = sampleGradient([...stops].sort((a, b) => a.location - b.location), t)
  const stop = { location: clamp01(t), color: rgbToHex(...rgb), opacity }
  const next = [...stops, stop].sort((a, b) => a.location - b.location)
  return { stops: next, index: next.indexOf(stop) }
}

/** Removes a stop; a gradient keeps at least two. */
export function removeStop(stops: GradientStop[], index: number): GradientStop[] {
  if (stops.length <= 2 || index < 0 || index >= stops.length) return stops
  return stops.filter((_, i) => i !== index)
}

/** Stops mirrored end for end. */
export function reverseStops(stops: GradientStop[]): GradientStop[] {
  return stops.map((st) => ({ ...st, location: 1 - st.location })).sort((a, b) => a.location - b.location)
}

/** The stops as the canvas lays them out: a reflected gradient runs the stops out both ways. */
export function canvasStops(gr: Pick<GradientFill, 'style' | 'stops'>): GradientStop[] {
  const st = gr.stops
  if (gr.style !== 'reflected') return st
  const out: GradientStop[] = []
  for (let i = st.length - 1; i >= 0; i--) out.push({ ...st[i], location: 0.5 - st[i].location / 2 })
  for (const x of st) out.push({ ...x, location: 0.5 + x.location / 2 })
  return out
}

/** Where the gradient line runs for the canvas: a reflected gradient's line reaches back past the first point. */
export function canvasLine(gr: GradientFill): { x0: number; y0: number; x1: number; y1: number } {
  if (gr.style !== 'reflected') return { x0: gr.x0, y0: gr.y0, x1: gr.x1, y1: gr.y1 }
  return { x0: 2 * gr.x0 - gr.x1, y0: 2 * gr.y0 - gr.y1, x1: gr.x1, y1: gr.y1 }
}

/** A canvas gradient for `gr`, in a context whose (0, 0) is document point (ox, oy). */
export function gradientPaint(g: CanvasRenderingContext2D, gr: GradientFill, ox = 0, oy = 0): CanvasGradient {
  const { x0, y0, x1, y1 } = canvasLine(gr)
  const len = Math.max(1, Math.hypot(gr.x1 - gr.x0, gr.y1 - gr.y0))
  let cg: CanvasGradient
  if (gr.style === 'radial') cg = g.createRadialGradient(gr.x0 - ox, gr.y0 - oy, 0, gr.x0 - ox, gr.y0 - oy, len)
  else if (gr.style === 'angle') cg = g.createConicGradient(Math.atan2(gr.y1 - gr.y0, gr.x1 - gr.x0), gr.x0 - ox, gr.y0 - oy)
  else cg = g.createLinearGradient(x0 - ox, y0 - oy, x1 - ox, y1 - oy)
  for (const st of canvasStops(gr)) {
    const [r, gg, b] = hexToRgb(st.color)
    cg.addColorStop(clamp01(st.location), `rgba(${r},${gg},${b},${clamp01(st.opacity)})`)
  }
  return cg
}

/** A key that changes when anything drawn changes. */
export function gradientKey(gr: GradientFill): string {
  return `${gr.style}:${gr.x0.toFixed(2)},${gr.y0.toFixed(2)},${gr.x1.toFixed(2)},${gr.y1.toFixed(2)}:${gr.stops.map((st) => `${st.location.toFixed(4)}${st.color}${st.opacity.toFixed(3)}`).join('|')}`
}

/** A new gradient fill across the document: left to right through the middle. */
export function defaultGradient(stops: GradientStop[], w: number, h: number, style: GradientStyle = 'linear'): GradientFill {
  if (style === 'radial' || style === 'angle') return { style, stops: cleanStops(stops), x0: w / 2, y0: h / 2, x1: w, y1: h / 2 }
  return { style, stops: cleanStops(stops), x0: 0, y0: h / 2, x1: w, y1: h / 2 }
}

/** Checks a gradient read from a file; null when it is not one. */
export function cleanGradient(v: unknown): GradientFill | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const style = GRADIENT_STYLES.some((x) => x.id === o.style) ? (o.style as GradientStyle) : 'linear'
  const nums = ['x0', 'y0', 'x1', 'y1'].map((k) => o[k])
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  if (!Array.isArray(o.stops)) return null
  const [x0, y0, x1, y1] = nums as number[]
  return { style, stops: cleanStops(o.stops as GradientStop[]), x0, y0, x1, y1 }
}

// Photoshop keeps a gradient fill as an angle (degrees, counterclockwise from the right), a scale
// (percent) and an offset of its center from the layer's center (percent of the size). At 100% a
// linear gradient spans the layer's box measured along the angle, and a radial one reaches half that.

/** How long a 100% gradient is at this angle over a w x h box. */
function fullLength(w: number, h: number, rad: number): number {
  return Math.max(1, Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad)))
}

export interface PsdGradientPlacement {
  style: GradientStyle
  angle: number
  scale: number
  offset: { x: number; y: number }
  reverse?: boolean
}

/** Photoshop's angle, scale and offset for `gr` over a w x h document. */
export function toPsdPlacement(gr: GradientFill, w: number, h: number): PsdGradientPlacement {
  const dx = gr.x1 - gr.x0
  const dy = gr.y1 - gr.y0
  const rad = Math.atan2(-dy, dx)
  const len = Math.max(1, Math.hypot(dx, dy))
  const full = fullLength(w, h, rad)
  const centered = gr.style === 'linear'
  const cx = centered ? (gr.x0 + gr.x1) / 2 : gr.x0
  const cy = centered ? (gr.y0 + gr.y1) / 2 : gr.y0
  const scale = centered ? (len / full) * 100 : (len / (full / 2)) * 100
  return {
    style: gr.style,
    angle: Math.round(((rad * 180) / Math.PI) * 100) / 100 + 0,
    scale: Math.round(scale * 100) / 100,
    offset: { x: Math.round(((cx - w / 2) / w) * 10000) / 100 + 0, y: Math.round(((cy - h / 2) / h) * 10000) / 100 + 0 }
  }
}

/** The gradient line for Photoshop's placement over a w x h document. */
export function fromPsdPlacement(p: { style?: string; angle?: number; scale?: number; offset?: { x: number; y: number }; reverse?: boolean }, stops: GradientStop[], w: number, h: number): GradientFill {
  const style: GradientStyle = p.style === 'radial' || p.style === 'diamond' ? 'radial' : p.style === 'reflected' ? 'reflected' : p.style === 'angle' ? 'angle' : 'linear'
  const rad = (((p.angle ?? 90) as number) * Math.PI) / 180
  const scale = (p.scale ?? 100) / 100
  const cx = w / 2 + ((p.offset?.x ?? 0) / 100) * w
  const cy = h / 2 + ((p.offset?.y ?? 0) / 100) * h
  const full = fullLength(w, h, rad)
  const ux = Math.cos(rad)
  const uy = -Math.sin(rad)
  const st = cleanStops(p.reverse ? reverseStops(stops) : stops)
  if (style === 'linear') {
    const half = (full * scale) / 2
    return { style, stops: st, x0: cx - ux * half, y0: cy - uy * half, x1: cx + ux * half, y1: cy + uy * half }
  }
  const len = (full / 2) * scale
  return { style, stops: st, x0: cx, y0: cy, x1: cx + ux * len, y1: cy + uy * len }
}

/** Where a stop sits on the canvas: the point t of the way along the line (for on-canvas stop handles). */
export function pointAt(gr: GradientFill, t: number): { x: number; y: number } {
  return { x: gr.x0 + (gr.x1 - gr.x0) * t, y: gr.y0 + (gr.y1 - gr.y0) * t }
}

/** How far along the line (0..1, clamped) a point lies, by projection. */
export function projectOnLine(gr: GradientFill, x: number, y: number): number {
  const dx = gr.x1 - gr.x0
  const dy = gr.y1 - gr.y0
  const l2 = dx * dx + dy * dy
  if (l2 < 1e-9) return 0
  return clamp01(((x - gr.x0) * dx + (y - gr.y0) * dy) / l2)
}

/** The colors in a gradient, for color counts: each stop's color with a share of the area. */
export function gradientColors(gr: GradientFill): [number, number, number][] {
  const seen = new Set<string>()
  const out: [number, number, number][] = []
  for (const st of gr.stops) {
    if (st.opacity < 0.05 || seen.has(st.color)) continue
    seen.add(st.color)
    out.push(hexToRgb(st.color))
  }
  return out
}

/** The gradient with every stop's color passed through `map` (hex in, hex out). */
export function mapGradientColors(gr: GradientFill, map: (hex: string) => string): GradientFill {
  return { ...gr, stops: gr.stops.map((st) => ({ ...st, color: rgbToHex(...hexToRgb(map(st.color))) })) }
}
