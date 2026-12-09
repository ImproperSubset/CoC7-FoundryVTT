import './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import Handlebars from 'handlebars'
import { TALENT_ADJUSTMENT_TYPES } from '../coc7/constants.js'
import CoC7ModelsItemTalentSystem from '../coc7/models/item/talent-system.js'
import CoC7PickTalentDialog from '../coc7/apps/pick-talent-dialog.js'

/**
 * A talent's system data holding the given adjustments
 * @param {Array} adjustments
 * @returns {object}
 */
function talentSystem (adjustments) {
  return Object.assign(Object.create(CoC7ModelsItemTalentSystem.prototype), { adjustments })
}

/**
 * A talent's system data with one Ratio adjustment for taking damage
 * @param {string} luckValue
 * @param {string} reductionValue
 * @returns {object}
 */
function ratioTalent (luckValue, reductionValue) {
  return talentSystem([{ type: 'takingDamage', config: { type: 'ratio', luckValue, reductionValue } }])
}

// The adjustment's own summary reads "Spend {luck} luck to reduce {name} by {loss}": each Luck value spent buys the reduction value, in whole steps only
test('a Ratio of 1 Luck for 1 point, as Resilient\'s, turns 7 Luck into 7 points', () => {
  assert.deepEqual(ratioTalent('1', '1').getLuckAndReduction('takingDamage', 20, 7), { luck: 7, loss: 7 })
})

test('a Ratio of 2 Luck for 1 point spends only the whole steps of 5 Luck: 4 Luck for 2 points', () => {
  assert.deepEqual(ratioTalent('2', '1').getLuckAndReduction('takingDamage', 20, 5), { luck: 4, loss: 2 })
})

test('a Ratio of 1 Luck for 2 points turns 3 Luck into 6 points', () => {
  assert.deepEqual(ratioTalent('1', '2').getLuckAndReduction('takingDamage', 20, 3), { luck: 3, loss: 6 })
})

test('a Ratio with a blank Luck value counts it as 1: 4 Luck for 1 point each gives 4 points', () => {
  assert.deepEqual(ratioTalent('', '1').getLuckAndReduction('takingDamage', 20, 4), { luck: 4, loss: 4 })
})

test('a Ratio with a blank Luck value and 2 points a step turns 4 Luck into 8 points', () => {
  assert.deepEqual(ratioTalent('', '2').getLuckAndReduction('takingDamage', 20, 4), { luck: 4, loss: 8 })
})

/**
 * The Pick Talent dialog for damage, offering the given options, with its render counted
 * @param {Array} options
 * @returns {CoC7PickTalentDialog}
 */
function pickTalentDialog (options) {
  const dialog = new CoC7PickTalentDialog({}, {}, { options, adjustmentType: 'takingDamage' })
  dialog.renders = 0
  dialog.render = () => { dialog.renders++ }
  return dialog
}

test('the dialog steps a Ratio talent\'s Luck by its Luck value, so each click buys one step', () => {
  const option = { talent: { system: ratioTalent('2', '1') }, enabled: true, luck: 0 }
  const dialog = pickTalentDialog([option])
  dialog.modifyLuck('0', 1)
  assert.equal(option.luck, 2)
  dialog.modifyLuck('0', 1)
  assert.equal(option.luck, 4)
  dialog.modifyLuck('0', -1)
  assert.equal(option.luck, 2)
  assert.equal(dialog.renders, 3)
})

test('the dialog steps a Ratio talent with a blank Luck value by 1, and never below 0', () => {
  const option = { talent: { system: ratioTalent('', '2') }, enabled: true, luck: 0 }
  const dialog = pickTalentDialog([option])
  dialog.modifyLuck('0', 1)
  assert.equal(option.luck, 1)
  dialog.modifyLuck('0', -1)
  dialog.modifyLuck('0', -1)
  assert.equal(option.luck, 0)
})

test('the dialog steps an option not from a talent by 1', () => {
  const option = { enabled: true, luck: 0, ratio: true, html: () => '', getLuckAndReduction: () => ({ luck: 0, loss: 0 }) }
  const dialog = pickTalentDialog([{ talent: { system: ratioTalent('3', '1') }, enabled: false, luck: 0 }, option])
  dialog.modifyLuck('1', 1)
  assert.equal(option.luck, 1)
})

test('a Ratio of Sanity loss reads its own adjustment, not one for damage', () => {
  const system = talentSystem([
    { type: 'takingDamage', config: { type: 'ratio', luckValue: '1', reductionValue: '1' } },
    { type: 'takingSanityLoss', config: { type: 'ratio', luckValue: '3', reductionValue: '2' } }
  ])
  // 7 Luck at 3 a step is 2 steps: 6 Luck for 4 points
  assert.deepEqual(system.getLuckAndReduction('takingSanityLoss', 20, 7), { luck: 6, loss: 4 })
})

test('Needs No Automation is a talent adjustment type with its own label', () => {
  assert.deepEqual(TALENT_ADJUSTMENT_TYPES.noAutomation, { label: 'CoC7.Talent.Type.NoAutomation' })
  const en = JSON.parse(fs.readFileSync(new URL('../static/lang/en.json', import.meta.url), 'utf8'))
  assert.equal(en['CoC7.Talent.Type.NoAutomation'], 'Needs No Automation')
})

test('Needs No Automation has no settings', () => {
  assert.deepEqual(talentSystem([]).prepareAdjustmentChange('noAutomation'), { type: 'noAutomation', config: {} })
})

test('a talent\'s summary lists Needs No Automation', () => {
  assert.deepEqual(talentSystem([{ type: 'noAutomation', config: {} }]).readableAdjustments(), ['CoC7.Talent.Type.NoAutomation'])
})

// The sheets' no-automation mark, as each investigator sheet's possession tab writes it
for (const sheet of ['investigator-v2', 'investigator-v3']) {
  const source = fs.readFileSync(new URL('../static/templates/actors/' + sheet + '/tabs/possession.hbs', import.meta.url), 'utf8')
  const mark = source.match(/\{\{#if \(and \(eq item\.system\.adjustments\.length 0\)[^}]*\}\}.*?\{\{\/if\}\}/)

  test('the ' + sheet + ' sheet marks a talent with no adjustment and no effect, and not one whose only adjustment is Needs No Automation', () => {
    assert.ok(mark, 'the mark is in the template')
    const handlebars = Handlebars.create()
    handlebars.registerHelper('and', (...args) => args.slice(0, -1).every(Boolean))
    handlebars.registerHelper('eq', (a, b) => a === b)
    const template = handlebars.compile('{{#with talent as |item|}}' + mark[0] + '{{/with}}')
    assert.match(template({ talent: { system: { adjustments: [] }, effects: { size: 0 } } }), /CoC7\.TalentNoAutomation/)
    assert.doesNotMatch(template({ talent: { system: { adjustments: [{ type: 'noAutomation', config: {} }] }, effects: { size: 0 } } }), /CoC7\.TalentNoAutomation/)
  })
}
