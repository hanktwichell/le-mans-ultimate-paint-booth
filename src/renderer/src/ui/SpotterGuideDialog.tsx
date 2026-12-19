import { useEffect, useState } from 'react'
import { editor } from '../editor/Editor'
import { CLASS_SETS, DEFAULT_CLASS_COLOR, PAPERS, classSet, classSetFor, driversText, guessClass, parseDrivers, sortCars, type SpotterCar, type SpotterGame, type SpotterPaper } from '../editor/spotterGuide'
import type { SpotterTheme } from '../editor/spotterSheet'
import type { CameraView } from '../three/Viewer'
import { Modal, closeDialog } from './DialogsExtra'
import { useEditor } from './useEditor'

// Spotter Guide: every car of a team or a league on one sheet (or a few pages), from the side and
// from above, with numbers, drivers and class colors. Cars come from the open design's Team Set
// and from other livery files or a league's folder of liveries.

const GAME_LABEL: Record<SpotterGame, string> = { lmu: 'LMU', iracing: 'iRacing', acc: 'ACC', other: '' }

const VIEW_CHOICES: { id: string; label: string; views: CameraView[] }[] = [
  { id: 'side-top', label: 'Side and top', views: ['left', 'top'] },
  { id: 'side', label: 'Side only', views: ['left'] },
  { id: 'top', label: 'Top only', views: ['top'] },
  { id: 'both-sides', label: 'Left and right sides', views: ['left', 'right'] }
]

export function SpotterGuideDialog() {
  useEditor()
  const doc = editor.doc
  const last = editor.app?.spotterGuide
  const game: SpotterGame = doc?.game === 'lmu' || doc?.game === 'iracing' || doc?.game === 'acc' ? doc.game : 'other'
  const [title, setTitle] = useState(last?.title || (doc?.team?.name ? `${doc.team.name} Spotter Guide` : 'Spotter Guide'))
  const [subtitle, setSubtitle] = useState('')
  const [setId, setSetId] = useState(last?.classSet && CLASS_SETS.some((s) => s.id === last.classSet) ? last.classSet : classSetFor(game))
  const [paper, setPaper] = useState<SpotterPaper>((PAPERS.find((p) => p.id === last?.paper)?.id ?? 'a4') as SpotterPaper)
  const [perPage, setPerPage] = useState(last?.perPage ?? 8)
  const [theme, setTheme] = useState<SpotterTheme>(last?.theme ?? 'light')
  const [viewId, setViewId] = useState(VIEW_CHOICES.find((c) => c.views.join() === (last?.views ?? []).join())?.id ?? 'side-top')
  const [cars, setCars] = useState<SpotterCar[]>([])
  const [loading, setLoading] = useState(true)
  const has3D = !!editor.viewer?.modelObject
  const models = editor.spotterModelChoices()
  const loaded = editor.model?.path ?? null

  useEffect(() => {
    let live = true
    void editor.spotterDesignCars(setId).then((list) => {
      if (!live) return
      setCars(list)
      setLoading(false)
    })
    return () => {
      live = false
    }
    // Only when the window opens: changing the class set re-guesses below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const patch = (id: string, p: Partial<SpotterCar>): void => setCars((list) => list.map((c) => (c.id === id ? { ...c, ...p } : c)))
  const changeSet = (id: string): void => {
    setSetId(id)
    setCars((list) =>
      list.map((c) => {
        const g = guessClass([...(c.hints ?? []), c.car], id) ?? (id === 'acc' ? classSet('acc').classes[0] : null)
        return g ? { ...c, cls: g.name, color: g.color } : c
      })
    )
  }
  const setClass = (id: string, name: string): void => {
    const preset = classSet(setId).classes.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())
    patch(id, preset ? { cls: preset.name, color: preset.color } : { cls: name })
  }
  const add = async (files: string[]): Promise<void> => {
    if (!files.length) return
    const have = new Set(cars.map((c) => c.id))
    const more = (await editor.spotterFileCars(files, setId)).filter((c) => !have.has(c.id))
    setCars((list) => [...list, ...more])
    const noModel = more.filter((c) => !c.model).length
    if (noModel) editor.toast(`${noModel} car${noModel === 1 ? '' : 's'} had no matching 3D model and will use the loaded car. Pick their car in the list.`, 'info', 7000)
  }
  const addFiles = async (): Promise<void> => add(await window.api.pickPaths('livery'))
  const addFolder = async (): Promise<void> => {
    const folder = await window.api.pickFolder('Folder of liveries (a league pack)')
    if (folder) await add(await editor.spotterPackFiles(folder))
  }
  const go = async (): Promise<void> => {
    const views = VIEW_CHOICES.find((c) => c.id === viewId)?.views ?? ['left', 'top']
    const out = await editor.exportSpotterGuide({ title, subtitle, cars, classSet: setId, paper, perPage, theme, views })
    if (out) closeDialog()
  }
  const ordered = sortCars(cars, setId)
  const pageCount = Math.max(1, Math.ceil(cars.length / perPage))
  const presets = classSet(setId).classes

  return (
    <Modal
      title="Spotter Guide"
      width={940}
      onClose={closeDialog}
      foot={
        <>
          <span className="small muted" style={{ marginRight: 'auto' }}>
            {cars.length} car{cars.length === 1 ? '' : 's'}, {pageCount} page{pageCount === 1 ? '' : 's'}
          </span>
          <button onClick={closeDialog}>Cancel</button>
          <button className="primary" disabled={!cars.length || !has3D || !!editor.busy} onClick={() => void go()}>
            Save PNG...
          </button>
        </>
      }
    >
      <p>
        Every car on one sheet, from the side and from above, with its number, drivers and class color, for spotters, commentators and
        drivers learning the grid. Team Set drivers or lineups come in from this file; add other liveries, or a league's folder of them, for
        the rest of the grid.
      </p>
      {!has3D && <div className="row small" style={{ color: '#ff8a65' }}>Open the 3D view (2D + 3D or 3D) to render the cars.</div>}
      <div className="row">
        <span className="lbl">Title</span>
        <input className="grow" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="row">
        <span className="lbl">Subtitle</span>
        <input className="grow" type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Event, round or date, optional" />
      </div>
      <div className="row">
        <span className="lbl">Classes</span>
        <select value={setId} onChange={(e) => changeSet(e.target.value)}>
          {CLASS_SETS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <span className="lbl" style={{ width: 'auto', marginLeft: 12 }}>
          Views
        </span>
        <select value={viewId} onChange={(e) => setViewId(e.target.value)}>
          {VIEW_CHOICES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className="row">
        <span className="lbl">Page</span>
        <select value={paper} onChange={(e) => setPaper(e.target.value as SpotterPaper)}>
          {PAPERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <span className="lbl" style={{ width: 'auto', marginLeft: 12 }}>
          Cars per page
        </span>
        <select value={perPage} onChange={(e) => setPerPage(+e.target.value)}>
          {[4, 6, 8, 10, 12, 16, 24].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <span className="lbl" style={{ width: 'auto', marginLeft: 12 }}>
          Colors
        </span>
        <select value={theme} onChange={(e) => setTheme(e.target.value as SpotterTheme)}>
          <option value="light">Light (for printing)</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      <div className="spotter-cars">
        <div className="spotter-car head">
          <span>No.</span>
          <span>Class</span>
          <span />
          <span>Team</span>
          <span>Drivers (country)</span>
          <span>Car</span>
          <span />
        </div>
        {loading && <div className="small muted">Reading the team...</div>}
        {ordered.map((c) => (
          <div className="spotter-car" key={c.id}>
            <input type="text" value={c.number} onChange={(e) => patch(c.id, { number: e.target.value })} title="Race number" />
            <input type="text" list="spotter-classes" value={c.cls} onChange={(e) => setClass(c.id, e.target.value)} title="Class" />
            <input type="color" value={c.color || DEFAULT_CLASS_COLOR} onChange={(e) => patch(c.id, { color: e.target.value })} title="Class color" />
            <input type="text" value={c.team} onChange={(e) => patch(c.id, { team: e.target.value })} placeholder="Team" />
            <input type="text" defaultValue={driversText(c.drivers)} onBlur={(e) => patch(c.id, { drivers: parseDrivers(e.target.value, c.drivers) })} placeholder="K. Estre (FRA), L. Vanthoor (BEL)" />
            <span className="spotter-from" title={c.source.kind === 'file' ? c.source.path : 'This file'}>
              {c.source.kind === 'file' ? (
                <select
                  value={c.model ?? ''}
                  onChange={(e) => patch(c.id, { model: e.target.value || null })}
                  title="The 3D car this livery is painted on"
                >
                  <option value="">Loaded car</option>
                  {models
                    .filter((m) => m.path !== loaded)
                    .map((m) => (
                      <option key={m.path} value={m.path}>
                        {m.label}
                      </option>
                    ))}
                </select>
              ) : (
                <span className="small">This file{c.source.profile ? '' : ' (as shown)'}</span>
              )}
              <span className="small muted">
                {[GAME_LABEL[c.game], c.source.kind === 'file' ? c.source.path.replace(/^.*[\\/]/, '') : c.car].filter(Boolean).join('  ')}
              </span>
            </span>
            <button className="icon-btn" title="Leave this car out" onClick={() => setCars((list) => list.filter((x) => x.id !== c.id))}>
              x
            </button>
          </div>
        ))}
        <datalist id="spotter-classes">
          {presets.map((p) => (
            <option key={p.name} value={p.name} />
          ))}
        </datalist>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button onClick={() => void addFiles()} disabled={!!editor.busy}>
          Add Livery Files...
        </button>
        <button onClick={() => void addFolder()} disabled={!!editor.busy}>
          Add Folder (League Pack)...
        </button>
        <span className="small muted">PSD, TGA or PNG liveries for LMU, iRacing or ACC (decals.png). Sorted by class, then number.</span>
      </div>
    </Modal>
  )
}
