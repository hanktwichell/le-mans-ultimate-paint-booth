import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stockTeamNumber, guessClass, guideLayout, inkOn, isLiveryFile, legend, numberFromName, pageFileName, pages, parseDrivers, driversText, sortCars, type SpotterCar } from '../src/renderer/src/editor/spotterGuide.ts'

const car = (number: string, cls: string, color = '#000000'): SpotterCar => ({ id: `${cls}${number}`, number, team: '', car: '', drivers: [], cls, color, game: 'lmu', source: { kind: 'design', profile: null }, model: null })

test('classes come from LMU template names, ACC classes and IMSA names', () => {
  assert.equal(guessClass(['Template_HYPER_Porsche963'], 'wec')?.name, 'Hypercar')
  assert.equal(guessClass(['Template_GT3_BMWM4LMGT3_2025'], 'wec')?.name, 'LMGT3')
  assert.equal(guessClass(['Template_LMP2_Oreca07'], 'wec')?.name, 'LMP2')
  assert.equal(guessClass(['Template_LMP3_Duqueine_D09'], 'wec')?.name, 'LMP3')
  assert.equal(guessClass(['Template_GTE_CorvetteC8R'], 'wec')?.name, 'GTE')
  assert.equal(guessClass(['GT4'], 'acc')?.name, 'GT4')
  assert.equal(guessClass(['team_gtd_pro'], 'imsa')?.name, 'GTD PRO')
  assert.equal(guessClass(['some gtd car'], 'imsa')?.name, 'GTD')
  assert.equal(guessClass(['my_livery'], 'wec'), null)
  // "gt3" inside a longer word is not a match.
  assert.equal(guessClass(['xgt3y'], 'wec'), null)
})

test('numbers are read from livery file names', () => {
  assert.equal(numberFromName('Team_WRT_46_Le_Mans.tga'), '46')
  assert.equal(numberFromName('C:\\\\liveries\\\\porsche #6.psd'), '6')
  assert.equal(numberFromName('No 007 car.png'), '7')
  assert.equal(numberFromName('car_123456.tga'), '')
  assert.equal(numberFromName('my livery.psd'), '')
  assert.equal(numberFromName('6_25_penske_wec.psd'), '6')
  assert.deepEqual(stockTeamNumber('Porsche Penske Motorsport 2025 #6:WEC'), { team: 'Porsche Penske Motorsport', number: '6' })
  assert.deepEqual(stockTeamNumber('Hertz Team Jota #38:EC'), { team: 'Hertz Team Jota', number: '38' })
  assert.equal(stockTeamNumber('Toyota GR010'), null)
})

test('ink is the one that reads on the class color', () => {
  assert.equal(inkOn('#e10600'), '#ffffff')
  assert.equal(inkOn('#f28c00'), '#000000')
  assert.equal(inkOn('#f2f2f2'), '#000000')
  assert.equal(inkOn('#111111'), '#ffffff')
})

test('cars sort by class in set order, then number', () => {
  const list = [car('92', 'LMGT3'), car('6', 'Hypercar'), car('', 'Hypercar'), car('5', 'Hypercar'), car('22', 'LMP2'), car('1', 'Silver Cup')]
  assert.deepEqual(sortCars(list, 'wec').map((c) => `${c.cls}${c.number}`), ['Hypercar5', 'Hypercar6', 'Hypercar', 'LMP222', 'LMGT392', 'Silver Cup1'])
  assert.deepEqual(legend(sortCars(list, 'wec')).map((l) => `${l.name}:${l.count}`), ['Hypercar:3', 'LMP2:1', 'LMGT3:1', 'Silver Cup:1'])
})

test('layout fits every card on the page', () => {
  for (const [w, h] of [[3508, 2480], [1920, 1080], [3840, 2160]])
    for (const n of [4, 6, 8, 12, 24])
      for (const v of [1, 2]) {
        const L = guideLayout(w, h, n, v)
        assert.ok(L.cols * L.rows >= n)
        assert.ok(L.pad * (L.cols + 1) + L.cardW * L.cols <= w)
        assert.ok(L.header + L.pad * (L.rows + 1) + L.cardH * L.rows <= h)
        assert.ok(L.infoX + L.infoW <= L.cardW, `info inside card ${w}x${h} n${n} v${v}`)
        assert.ok(L.viewH <= L.cardH)
        assert.ok(L.infoW > L.cardW * 0.2)
      }
})

test('pages and file names', () => {
  assert.deepEqual(pages([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  assert.deepEqual(pages([], 8), [[]])
  assert.equal(pageFileName('WEC 2025: Le Mans', 0, 1), 'WEC_2025_Le_Mans.png')
  assert.equal(pageFileName('Grid', 1, 3), 'Grid_2_of_3.png')
})

test('livery files in a pack leave out region and spec maps', () => {
  assert.ok(isLiveryFile('WRT_46.tga'))
  assert.ok(!isLiveryFile('WRT_46_region.tga'))
  assert.ok(!isLiveryFile('car_spec_123456.tga'))
  assert.ok(isLiveryFile('decals.png'))
  assert.ok(!isLiveryFile('sponsors.png'))
  assert.ok(!isLiveryFile('readme.txt'))
})

test('drivers round trip through the text field', () => {
  const d = [{ name: 'K. Estre', flag: 'FRA' }, { name: 'R. Rast', flag: 'img:own' }]
  const t = driversText(d)
  assert.equal(t, 'K. Estre (FRA), R. Rast')
  assert.deepEqual(parseDrivers(t, d), d)
  assert.deepEqual(parseDrivers('A. B (GER); C D'), [{ name: 'A. B', flag: 'GER' }, { name: 'C D', flag: '' }])
})
