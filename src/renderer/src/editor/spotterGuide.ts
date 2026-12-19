// Spotter guide: one sheet (or a few pages) with every car of a team or a league, from the side
// and from above, each with its number, drivers, team and a band in its class color, the way
// spotters and broadcasters learn a grid. The cars come from the open design's Team Set
// profiles and from other livery files (a league's pack). No DOM here, unit tested.

export type SpotterGame = 'lmu' | 'iracing' | 'acc' | 'other'

export interface SpotterDriver {
  name: string
  /** A country code or name, or img:<key> for a flag the user loaded in Team Set. */
  flag: string
}

export interface SpotterCar {
  id: string
  number: string
  team: string
  /** The car's make and model, as shown under the team name. */
  car: string
  drivers: SpotterDriver[]
  /** The class's name ("Hypercar", "LMGT3", "Pro-Am"). */
  cls: string
  /** The class color, #rrggbb. */
  color: string
  game: SpotterGame
  /** Where the paint comes from: a profile of the open design (null: the design as shown), or a file. */
  source: { kind: 'design'; profile: string | null } | { kind: 'file'; path: string }
  /** The 3D model to render this car on (null: the model loaded now). */
  model: string | null
  /** Names the class was guessed from (template, file, model), to guess again for another class set. */
  hints?: string[]
}

export interface ClassPreset {
  name: string
  color: string
  /** Lower case words in a template, car or model name that point to this class. */
  hints: string[]
}

/**
 * Class colors by series, the ones a user is most likely to want. They are only defaults: every
 * car's class and color can be changed in the window.
 */
export const CLASS_SETS: { id: string; label: string; classes: ClassPreset[] }[] = [
  {
    id: 'wec',
    label: 'WEC / Le Mans',
    classes: [
      { name: 'Hypercar', color: '#e10600', hints: ['hyper', 'lmh', 'lmdh', 'gtp'] },
      { name: 'LMP2', color: '#1d5fd1', hints: ['lmp2', 'oreca'] },
      { name: 'LMP3', color: '#7b3fbf', hints: ['lmp3', 'ligier', 'duqueine', 'adess', 'ginetta'] },
      { name: 'LMGT3', color: '#f28c00', hints: ['gt3', 'lmgt3'] },
      { name: 'GTE', color: '#1e9e4a', hints: ['gte', 'gtlm'] }
    ]
  },
  {
    id: 'imsa',
    label: 'IMSA',
    classes: [
      { name: 'GTP', color: '#111111', hints: ['gtp', 'lmdh', 'hyper'] },
      { name: 'LMP2', color: '#1d5fd1', hints: ['lmp2', 'oreca'] },
      { name: 'GTD PRO', color: '#d0021b', hints: ['gtd pro'] },
      { name: 'GTD', color: '#1e9e4a', hints: ['gt3', 'gtd'] }
    ]
  },
  {
    id: 'acc',
    label: 'ACC / GT World Challenge',
    classes: [
      { name: 'Pro', color: '#f2f2f2', hints: ['pro'] },
      { name: 'Silver', color: '#9aa0a6', hints: ['silver'] },
      { name: 'Pro-Am', color: '#111111', hints: ['pro-am', 'proam'] },
      { name: 'Am', color: '#d0021b', hints: ['am'] },
      { name: 'GT4', color: '#1d5fd1', hints: ['gt4'] },
      { name: 'Cup', color: '#f2c200', hints: ['cup', 'gt3 cup', '992'] }
    ]
  },
  {
    id: 'league',
    label: 'League (splits)',
    classes: [
      { name: 'Split 1', color: '#e10600', hints: [] },
      { name: 'Split 2', color: '#1d5fd1', hints: [] },
      { name: 'Split 3', color: '#1e9e4a', hints: [] },
      { name: 'Split 4', color: '#f28c00', hints: [] }
    ]
  }
]

export const DEFAULT_CLASS_COLOR = '#8a8f98'

export function classSet(id: string): (typeof CLASS_SETS)[number] {
  return CLASS_SETS.find((s) => s.id === id) ?? CLASS_SETS[0]
}

/** The class set that suits a game: ACC's cup categories, else the WEC classes. */
export function classSetFor(game: SpotterGame): string {
  return game === 'acc' ? 'acc' : 'wec'
}

/**
 * The class a car is in, guessed from its names (template, model file, car name): LMU templates
 * start with HYPER, LMP2, LMP3, GT3 or GTE, and ACC cars have a class. Null when nothing fits.
 */
export function guessClass(names: string[], setId: string): ClassPreset | null {
  const text = ` ${names.join(' ').toLowerCase().replace(/[_\-.]+/g, ' ')} `
  const set = classSet(setId)
  // Longer hints first, so "gtd pro" wins over "gtd" and "lmgt3" over "gt3".
  const all = set.classes.flatMap((c) => c.hints.map((h) => ({ c, h }))).sort((a, b) => b.h.length - a.h.length)
  for (const { c, h } of all) {
    const k = h.replace(/[_\-.]+/g, ' ')
    if (new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(text)) return c
  }
  return null
}

/** The number in a livery file's name: "#7", "No 7", "car_7", "WRT_46_Le_Mans" or a lone number. */
export function numberFromName(name: string): string {
  const base = name.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, '')
  const tagged = /(?:#|\bno\.?\s*|\bnum(?:ber)?\s*|\bcar[_ -]?)(\d{1,3})(?!\d)/i.exec(base)
  if (tagged) return String(+tagged[1])
  // iRacing paint files are car_<customer id>: a long id is not a race number.
  if (/^car(_num|_spec)?_\d{4,}$/i.test(base)) return ''
  // The first lone number: "6_25_penske_wec" is car 6 of the 2025 season.
  const lone = base.split(/[_\s-]+/).filter((w) => /^\d{1,3}$/.test(w))
  return lone.length ? String(+lone[0]) : ''
}

/** A stock livery's team and number from its description: "Porsche Penske Motorsport 2025 #6:WEC". */
export function stockTeamNumber(description: string): { team: string; number: string } | null {
  const m = /^(.*?)\s*(?:(?:19|20)\d\d\s*)?#(\d{1,3})\b/.exec(description.trim())
  return m ? { team: m[1].trim(), number: String(+m[2]) } : null
}

/** Black or white, whichever reads better on the class color. */
export function inkOn(hex: string): '#000000' | '#ffffff' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const lin = (v: number): number => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  // Contrast against white and against black; the higher wins.
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#ffffff' : '#000000'
}

/**
 * Cars in guide order: by class (in the order of the class set, then classes not in it, in the
 * order they first appear), then by number, cars with no number last.
 */
export function sortCars(cars: SpotterCar[], setId: string): SpotterCar[] {
  const order = classSet(setId).classes.map((c) => c.name.toLowerCase())
  const extra: string[] = []
  for (const c of cars) {
    const k = c.cls.trim().toLowerCase()
    if (!order.includes(k) && !extra.includes(k)) extra.push(k)
  }
  const rank = (c: SpotterCar): number => {
    const k = c.cls.trim().toLowerCase()
    const i = order.indexOf(k)
    return i >= 0 ? i : order.length + extra.indexOf(k)
  }
  const num = (c: SpotterCar): number => {
    const n = parseInt(c.number.replace(/^#/, ''), 10)
    return Number.isFinite(n) ? n : Infinity
  }
  return cars
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c) - rank(b.c) || num(a.c) - num(b.c) || a.c.number.localeCompare(b.c.number) || a.i - b.i)
    .map((x) => x.c)
}

export type SpotterPaper = '4k' | 'hd' | 'a4' | 'letter'

export const PAPERS: { id: SpotterPaper; label: string; width: number; height: number }[] = [
  { id: 'a4', label: 'A4 landscape (print, 300 dpi)', width: 3508, height: 2480 },
  { id: 'letter', label: 'Letter landscape (print, 300 dpi)', width: 3300, height: 2550 },
  { id: '4k', label: '3840 x 2160 (screen)', width: 3840, height: 2160 },
  { id: 'hd', label: '1920 x 1080 (screen)', width: 1920, height: 1080 }
]

export interface GuideLayout {
  width: number
  height: number
  /** Scale against a 1080 pixel tall page. */
  u: number
  header: number
  pad: number
  cols: number
  rows: number
  cardW: number
  cardH: number
  /** The number band at the card's left. */
  band: number
  /** Each car picture (side, top). */
  viewW: number
  viewH: number
  /** Whether the two views sit side by side (else stacked). */
  sideBySide: boolean
  /** The driver and team text, right of the views. */
  infoX: number
  infoW: number
  perPage: number
}

/** Where everything goes on a page holding up to perPage cars. */
export function guideLayout(width: number, height: number, perPage: number, views: number): GuideLayout {
  const u = height / 1080
  const header = Math.round(96 * u)
  const pad = Math.round(14 * u)
  const n = Math.max(1, Math.round(perPage))
  const cols = n <= 5 ? 1 : n <= 16 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const cardW = Math.floor((width - pad * (cols + 1)) / cols)
  const cardH = Math.floor((height - header - pad * (rows + 1)) / rows)
  const band = Math.round(Math.min(cardH * 1.15, cardW * 0.16))
  const inner = Math.round(8 * u)
  const v = Math.max(1, views)
  // Car pictures are long and low (about 2.6 : 1); the text needs about a third of the card.
  const infoMin = Math.round(cardW * 0.3)
  const room = cardW - band - infoMin - inner * (v + 2)
  const h = cardH - inner * 2
  let sideBySide = true
  let viewH = h
  let viewW = Math.round(viewH * 2.6)
  if (viewW * v > room) {
    // Side by side, narrower: or stacked, if that gives bigger pictures.
    const wide = Math.floor(room / v)
    const stackedH = Math.floor((h - inner * (v - 1)) / v)
    const stackedW = Math.min(room, Math.round(stackedH * 2.6))
    if (v > 1 && stackedW * stackedH > wide * Math.min(h, wide / 2.6) * 1.05) {
      sideBySide = false
      viewW = stackedW
      viewH = stackedH
    } else {
      viewW = wide
      viewH = Math.min(h, Math.round(wide / 2.6))
    }
  }
  const used = band + inner + (sideBySide ? (viewW + inner) * v : viewW + inner)
  return { width, height, u, header, pad, cols, rows, cardW, cardH, band, viewW: Math.max(1, viewW), viewH: Math.max(1, viewH), sideBySide, infoX: used + inner, infoW: Math.max(1, cardW - used - inner * 2), perPage: n }
}

/** The cars split into pages. */
export function pages<T>(cars: T[], perPage: number): T[][] {
  const n = Math.max(1, Math.round(perPage))
  const out: T[][] = []
  for (let i = 0; i < cars.length; i += n) out.push(cars.slice(i, i + n))
  return out.length ? out : [[]]
}

/** "Spotter guide", "Spotter guide 2 of 3". */
export function pageFileName(base: string, page: number, count: number): string {
  const stem = (base.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'Spotter_guide')
  return count > 1 ? `${stem}_${page + 1}_of_${count}.png` : `${stem}.png`
}

/** The class legend: each class once, in sheet order. */
export function legend(cars: SpotterCar[]): { name: string; color: string; count: number }[] {
  const out: { name: string; color: string; count: number }[] = []
  for (const c of cars) {
    const name = c.cls.trim()
    if (!name) continue
    const had = out.find((x) => x.name.toLowerCase() === name.toLowerCase())
    if (had) had.count++
    else out.push({ name, color: c.color, count: 1 })
  }
  return out
}

/** Livery files in a folder (a league pack): pictures and PSDs, without region or spec maps. */
export function isLiveryFile(name: string): boolean {
  const n = name.toLowerCase()
  if (!/\.(psd|psb|tga|png|jpg|jpeg)$/.test(n)) return false
  if (/(_region|_spec|_decals_\d|_sponsors_\d)\.[a-z]+$/.test(n) || /^car_spec_/.test(n)) return false
  // ACC: sponsors.png goes with decals.png; the livery is decals.png.
  if (/^sponsors\.(png|jpg)$/.test(n)) return false
  return true
}

/** Drivers as typed in the guide window: "K. Estre (FRA), L. Vanthoor (BEL)". */
export function driversText(d: SpotterDriver[]): string {
  return d.map((x) => (x.flag && !x.flag.startsWith('img:') ? `${x.name} (${x.flag})` : x.name)).join(', ')
}

/** The drivers typed back; a flag the user loaded (img:) stays with a name that is kept. */
export function parseDrivers(text: string, before: SpotterDriver[] = []): SpotterDriver[] {
  return text
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = /^(.*?)\s*\(([^()]+)\)$/.exec(p)
      const name = (m ? m[1] : p).trim()
      const flag = m ? m[2].trim() : (before.find((b) => b.name === name)?.flag ?? '')
      return { name, flag }
    })
}
