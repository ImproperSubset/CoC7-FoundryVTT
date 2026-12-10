import { strict } from './foundry-stubs.js'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadAll } from 'js-yaml'
import CoC7Utilities from '../coc7/apps/utilities.js'
import CoCID from '../coc7/apps/coc-id.js'

globalThis.ui = strict('ui', {
  notifications: strict('ui.notifications', {
    info: () => {}
  })
})

/**
 * Create a world item with only what guessItems reads
 * @param {string} type
 * @param {string} name
 * @param {string} cocid
 * @returns {object}
 */
function item (type, name, cocid) {
  return {
    name,
    type,
    flags: (typeof cocid === 'undefined' ? {} : { CoC7: { cocidFlag: { id: cocid } } })
  }
}

test('toKebabCase turns every system skill name into its CoC ID', () => {
  const skills = loadAll(fs.readFileSync(new URL('../compendiums/en-skills.yaml', import.meta.url), 'utf8'))
    .filter(doc => doc?.type === 'skill' && typeof doc.flags?.CoC7?.cocidFlag?.id === 'string')
  assert.ok(skills.length > 0)
  const mismatches = skills.filter(doc => 'i.skill.' + CoC7Utilities.toKebabCase(doc.name) !== doc.flags.CoC7.cocidFlag.id)
    .map(doc => doc.name + ' -> ' + CoC7Utilities.toKebabCase(doc.name) + ', expected ' + doc.flags.CoC7.cocidFlag.id)
  assert.deepEqual(mismatches, [])
})

test('toKebabCase returns an empty string for no name', () => {
  assert.equal(CoC7Utilities.toKebabCase(''), '')
  assert.equal(CoC7Utilities.toKebabCase(undefined), '')
})

test('guessItems finds world items by CoC ID and by name, prefers the best CoC ID match, and keys them by the names asked for', async () => {
  const worldSpotHidden = item('skill', 'Spot Hidden', 'i.skill.spot-hidden')
  const worldLibraryUse = item('skill', 'Library Use')
  const bestSpotHidden = item('skill', 'Spot Hidden', 'i.skill.spot-hidden')
  game.items = [worldSpotHidden, worldLibraryUse, item('weapon', 'Library Use')]
  game.packs = []
  game.CoC7 = { cocid: CoCID }
  const best = mock.method(CoCID, 'fromCoCIDRegexBest', async () => [bestSpotHidden])
  const found = await CoC7Utilities.guessItems('skill', ['i.skill.spot-hidden', 'Library Use'], { source: 'i' })
  assert.deepEqual(Object.keys(found), ['i.skill.spot-hidden', 'Library Use'])
  assert.equal(found['i.skill.spot-hidden'], bestSpotHidden)
  assert.equal(found['Library Use'], worldLibraryUse)
  assert.equal(best.mock.calls[0].arguments[0].type, 'i')
  assert.ok(best.mock.calls[0].arguments[0].cocidRegExp.test('i.skill.spot-hidden'))
})

test('createImportCharactersFolderIfNotExists returns the existing folder', async () => {
  const folder = { name: 'Imported characters', type: 'Actor' }
  game.folders = [folder]
  globalThis.Folder = { create: mock.fn() }
  assert.equal(await CoC7Utilities.createImportCharactersFolderIfNotExists(), folder)
  assert.equal(Folder.create.mock.callCount(), 0)
})

test('createImportCharactersFolderIfNotExists creates the folder when there is none', async () => {
  const folder = { name: 'Imported characters', type: 'Actor' }
  game.folders = [{ name: 'Imported characters', type: 'Item' }]
  globalThis.Folder = { create: mock.fn(async () => folder) }
  assert.equal(await CoC7Utilities.createImportCharactersFolderIfNotExists(), folder)
  assert.deepEqual(Folder.create.mock.calls[0].arguments, [{ name: 'Imported characters', type: 'Actor', parent: null }])
})

/**
 * A roll as rollAnchor reads it, whose toAnchor gives an element like core's: the classes asked, then a die icon and the total as the label
 * @param {object} options
 * @param {number} options.total
 * @param {boolean} options.isDeterministic
 * @returns {object} the roll, and the classes its anchor was asked for
 */
function anchoredRoll ({ total, isDeterministic = false }) {
  const asked = []
  return {
    asked,
    total,
    isDeterministic,
    toAnchor ({ classes = [] } = {}) {
      asked.push(...classes)
      const label = { textContent: String(total) }
      return {
        lastChild: label,
        get outerHTML () {
          return '<a class="' + ['inline-roll', 'inline-result', ...classes].join(' ') + '"><i class="fa-solid fa-dice-d20"></i>' + label.textContent + '</a>'
        }
      }
    }
  }
}

test('rollAnchor shows a roll as core\'s inline result, hidden from a second Dice So Nice throw', () => {
  const roll = anchoredRoll({ total: 7 })
  assert.equal(CoC7Utilities.rollAnchor(roll, 7), '<a class="inline-roll inline-result inline-dsn-hidden"><i class="fa-solid fa-dice-d20"></i>7</a>')
  assert.deepEqual(roll.asked, ['inline-dsn-hidden'])
})

test('rollAnchor shows a d100 of 00 and 0 as 100, though its tens die and d10 total 10', () => {
  // Keeper Rulebook, percentile dice: 00 on the tens die and 0 on the units die read 100; the system rolls 1dt+1d10, which totals 0 + 10
  assert.equal(CoC7Utilities.rollAnchor(anchoredRoll({ total: 10 }), 100, { shown: 100 }), '<a class="inline-roll inline-result inline-dsn-hidden"><i class="fa-solid fa-dice-d20"></i>100</a>')
})

test('rollAnchor gives the fallback, escaped, where there is no roll with dice', () => {
  assert.equal(CoC7Utilities.rollAnchor(undefined, 4), '4')
  assert.equal(CoC7Utilities.rollAnchor(anchoredRoll({ total: 3, isDeterministic: true }), 3), '3')
  assert.equal(CoC7Utilities.rollAnchor({}, '<b>1D6</b>'), '&lt;b&gt;1D6&lt;/b&gt;')
})
