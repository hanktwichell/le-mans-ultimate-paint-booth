import { useEffect, useRef, useState } from 'react'
import { editor } from '../editor/Editor'
import { useEditor } from './useEditor'
import { GRADIENT_STYLES, addStop, removeStop, reverseStops, type GradientStop, type GradientStyle } from '../doc/gradientFill'

// The Gradient Editor: edits a Gradient Fill layer's stops and style at any time (or the Gradient
// tool's own gradient when no gradient layer is selected). Changes show on the 2D file and the 3D car
// as they are made; OK keeps them as one undo step, Cancel puts the gradient back.

/** The stops as a CSS gradient, for previews. */
export function gradientCss(stops: GradientStop[]): string {
  const parts = [...stops]
    .sort((a, b) => a.location - b.location)
    .map((st) => {
      const v = parseInt(st.color.slice(1), 16)
      return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${st.opacity}) ${(st.location * 100).toFixed(2)}%`
    })
  return `linear-gradient(90deg, ${parts.join(', ')})`
}

/** A small preview of a gradient over a checkerboard. */
export function GradientChip({ stops, title, onClick, wide }: { stops: GradientStop[]; title: string; onClick?: () => void; wide?: boolean }) {
  return (
    <button className={`grad-chip${wide ? ' wide' : ''}`} title={title} onClick={onClick}>
      <span style={{ background: gradientCss(stops) }} />
    </button>
  )
}

export function GradientEditorDialog() {
  useEditor()
  const gr = editor.editingGradient
  const bar = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState(0)
  const drag = useRef<{ index: number; off: boolean } | null>(null)
  const e = editor.gradientEditing
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        ev.stopPropagation()
        editor.closeGradientEditor(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  if (!gr || !e) return null
  const stops = gr.stops
  const i = Math.min(sel, stops.length - 1)
  const st = stops[i]
  const layer = e.layerId !== null ? editor.doc?.findById(e.layerId) : null
  const set = (next: GradientStop[], keep?: GradientStop): void => {
    // Kept in their order while editing (so a dragged stop stays selected); sorted on OK.
    if (keep) setSel(Math.max(0, next.indexOf(keep)))
    editor.previewGradient({ stops: next })
  }
  const update = (patch: Partial<GradientStop>): void => {
    const changed = { ...st, ...patch }
    set(
      stops.map((x, k) => (k === i ? changed : x)),
      changed
    )
  }
  const tAt = (clientX: number): number => {
    const r = bar.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width))
  }
  const len = Math.round(Math.hypot(gr.x1 - gr.x0, gr.y1 - gr.y0))
  const angle = Math.round((Math.atan2(-(gr.y1 - gr.y0), gr.x1 - gr.x0) * 180) / Math.PI)
  const setAngle = (deg: number): void => {
    const r = (deg * Math.PI) / 180
    const l = Math.max(1, len)
    if (gr.style === 'linear') {
      const cx = (gr.x0 + gr.x1) / 2
      const cy = (gr.y0 + gr.y1) / 2
      editor.previewGradient({ x0: cx - (Math.cos(r) * l) / 2, y0: cy + (Math.sin(r) * l) / 2, x1: cx + (Math.cos(r) * l) / 2, y1: cy - (Math.sin(r) * l) / 2 })
    } else editor.previewGradient({ x1: gr.x0 + Math.cos(r) * l, y1: gr.y0 - Math.sin(r) * l })
  }
  const setLength = (v: number): void => {
    const l = Math.max(1, v)
    const ux = (gr.x1 - gr.x0) / Math.max(1e-6, len || 1)
    const uy = (gr.y1 - gr.y0) / Math.max(1e-6, len || 1)
    if (gr.style === 'linear') {
      const cx = (gr.x0 + gr.x1) / 2
      const cy = (gr.y0 + gr.y1) / 2
      editor.previewGradient({ x0: cx - (ux * l) / 2, y0: cy - (uy * l) / 2, x1: cx + (ux * l) / 2, y1: cy + (uy * l) / 2 })
    } else editor.previewGradient({ x1: gr.x0 + ux * l, y1: gr.y0 + uy * l })
  }
  return (
    <div className="modal-back side left">
      <div className="modal grad-editor" style={{ width: 440 }} onKeyDown={(ev) => ev.stopPropagation()}>
        <h2>{layer ? `Gradient Fill: ${layer.name}` : 'Gradient Tool Colors'}</h2>
        <div className="body">
          <div className="row">
            <span className="lbl">Presets</span>
            <div className="grow grad-presets">
              {editor.gradientPresetList().map((p) => (
                <GradientChip
                  key={p.name}
                  stops={p.stops}
                  title={p.name}
                  onClick={() => {
                    setSel(0)
                    set(p.stops)
                  }}
                />
              ))}
            </div>
          </div>
          <div className="row">
            <span className="lbl">Stops</span>
            <div className="grow">
              <div
                ref={bar}
                className="ls-gradient grad-bar"
                title="Click to add a stop"
                onClick={(ev) => {
                  const { stops: next, index } = addStop(stops, tAt(ev.clientX))
                  set(next, next[index])
                }}
              >
                <div style={{ position: 'absolute', inset: 0, background: gradientCss(stops) }} />
              </div>
              <div className="ls-stops">
                {stops.map((x, k) => (
                  <div
                    key={k}
                    className={`ls-stop${k === i ? ' sel' : ''}${drag.current?.index === k && drag.current.off ? ' off' : ''}`}
                    style={{ left: `${x.location * 100}%`, background: x.color, opacity: 0.35 + 0.65 * x.opacity }}
                    title="Drag to move it, drag it down off the bar to remove it, click to change it"
                    onPointerDown={(ev) => {
                      setSel(k)
                      drag.current = { index: k, off: false }
                      ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
                    }}
                    onPointerMove={(ev) => {
                      const d = drag.current
                      if (!(ev.buttons & 1) || !bar.current || !d || d.index !== k) return
                      const r = bar.current.getBoundingClientRect()
                      d.off = stops.length > 2 && ev.clientY > r.bottom + 40
                      const moved = { ...x, location: tAt(ev.clientX) }
                      set(
                        stops.map((y, j) => (j === k ? moved : y)),
                        moved
                      )
                    }}
                    onPointerUp={() => {
                      const d = drag.current
                      drag.current = null
                      if (d?.off) {
                        setSel(0)
                        set(removeStop(stops, d.index))
                      }
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="row">
            <span className="lbl">Color</span>
            <input type="color" value={st.color} onChange={(ev) => update({ color: ev.target.value })} title="This stop's color" />
            <input
              className="num"
              style={{ width: 76 }}
              value={st.color}
              onChange={(ev) => {
                const v = ev.target.value.trim()
                if (/^#?[0-9a-f]{6}$/i.test(v)) update({ color: v.startsWith('#') ? v.toLowerCase() : `#${v.toLowerCase()}` })
              }}
              title="Hex color"
            />
            <button title="Use the foreground color" onClick={() => update({ color: fgHex() })}>
              Foreground
            </button>
            <button disabled={stops.length <= 2} onClick={() => {
              setSel(0)
              set(removeStop(stops, i))
            }}>
              Delete stop
            </button>
          </div>
          <div className="row">
            <span className="lbl">Opacity</span>
            <input type="range" className="grow" min={0} max={100} value={Math.round(st.opacity * 100)} onChange={(ev) => update({ opacity: +ev.target.value / 100 })} />
            <input className="num" type="number" min={0} max={100} value={Math.round(st.opacity * 100)} onChange={(ev) => update({ opacity: Math.max(0, Math.min(100, +ev.target.value)) / 100 })} />
            <span className="muted small">%</span>
          </div>
          <div className="row">
            <span className="lbl">Location</span>
            <input type="range" className="grow" min={0} max={1000} value={Math.round(st.location * 1000)} onChange={(ev) => update({ location: +ev.target.value / 1000 })} />
            <input className="num" type="number" min={0} max={100} step={0.1} value={Math.round(st.location * 1000) / 10} onChange={(ev) => update({ location: Math.max(0, Math.min(100, +ev.target.value)) / 100 })} />
            <span className="muted small">%</span>
          </div>
          <div className="row">
            <span className="lbl">Style</span>
            <div className="seg">
              {GRADIENT_STYLES.map((x) => (
                <button key={x.id} className={gr.style === x.id ? 'on' : ''} title={x.hint} onClick={() => editor.previewGradient({ style: x.id as GradientStyle })}>
                  {x.label}
                </button>
              ))}
            </div>
            <button title="Turn the gradient end for end" onClick={() => set(reverseStops(stops))}>
              Reverse
            </button>
          </div>
          {layer && (
            <>
              <div className="row">
                <span className="lbl">Angle</span>
                <input type="range" className="grow" min={-180} max={180} value={angle} onChange={(ev) => setAngle(+ev.target.value)} />
                <input className="num" type="number" min={-180} max={180} value={angle} onChange={(ev) => setAngle(+ev.target.value)} />
                <span className="muted small">°</span>
              </div>
              <div className="row">
                <span className="lbl">Length</span>
                <input type="range" className="grow" min={1} max={Math.round(Math.hypot(editor.doc?.width ?? 1, editor.doc?.height ?? 1))} value={len} onChange={(ev) => setLength(+ev.target.value)} />
                <input className="num" type="number" min={1} value={len} onChange={(ev) => setLength(+ev.target.value)} />
                <span className="muted small">px</span>
              </div>
              <p className="muted small">With the Gradient tool (G) on this layer, drag the ends, the square stops or the line on the canvas. Dragging anywhere else draws the line again.</p>
            </>
          )}
        </div>
        <div className="foot">
          <span className="spacer" />
          <button onClick={() => editor.closeGradientEditor(false)}>Cancel</button>
          <button className="primary" onClick={() => editor.closeGradientEditor(true)}>
            OK
          </button>
        </div>
      </div>
    </div>
  )
}

function fgHex(): string {
  const c = document.createElement('canvas').getContext('2d')!
  c.fillStyle = editor.fg
  return c.fillStyle.startsWith('#') ? c.fillStyle : '#000000'
}
