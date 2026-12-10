import './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ActorPickerDialog from '../coc7/apps/actor-picker-dialog.js'
import CoC7ChatMessage from '../coc7/apps/chat-message.js'
import CoC7RollAsModifierDialog from '../coc7/apps/roll-as-modifier-dialog.js'
import CoC7Utilities from '../coc7/apps/utilities.js'

/**
 * Apply a rolled value of 4 as damage to the given attribute of an actor whose talent's round budget takes 2 of it, and return the actor's calls and the message posted
 * @param {object} t test context
 * @param {string} key hp or san
 * @returns {object} { calls, posted }
 */
async function applyLoss (t, key) {
  const calls = []
  const actor = {
    name: 'Investigator',
    system: {
      attribs: { hp: { value: 12 }, san: { value: 50 } },
      schema: { getField: () => ({ getField: () => ({}) }) }
    },
    async dealDamage (amount, options = {}) {
      calls.push(['dealDamage', amount, options.taken])
      if (options.report) {
        options.report.budget = [{ name: 'Tough Guy', loss: 2 }]
        options.report.wound = 'majorWound'
        options.report.conditions = ['criticalWounds', 'prone']
      }
      return amount - 2
    },
    async loseSanity (amount, options = {}) {
      calls.push(['loseSanity', amount, options.taken !== false])
      if (options.report) {
        options.report.budget = [{ name: 'Steady', loss: 2 }]
      }
      return { value: this.system.attribs.san.value - amount + 2 }
    }
  }
  t.mock.method(CoC7ActorPickerDialog, 'create', async () => 'Actor.investigator')
  t.mock.method(CoC7Utilities, 'getActorFromUuid', async () => actor)
  const posted = []
  globalThis.ChatMessage = { create: data => posted.push(data.content) }
  const message = {
    rolls: [{ total: 4 }],
    flags: { CoC7: { load: { name: 'Fall', modifier: CoC7RollAsModifierDialog.MODIFIERS.DAMAGE_MODIFY, activeEffect: CoC7RollAsModifierDialog.ACTIVE_EFFECT_METHODS.NONE, type: CoC7RollAsModifierDialog.TYPES.ATTRIBUTE, value: key } } }
  }
  await CoC7ChatMessage._onClickEvent({ currentTarget: { dataset: { action: 'applyValue' } } }, message)
  return { calls, posted }
}

test('a rolled value applied as damage to hit points is a loss the actor takes, and the message says what a talent\'s round budget took, then the wound and the conditions it applied', async (t) => {
  const { calls, posted } = await applyLoss(t, 'hp')
  assert.deepEqual(calls, [['dealDamage', 4, true]])
  assert.deepEqual(posted, ['CoC7.RollAsModifier.Modifier.DamagedName<br>CoC7.Talent.RoundBudgetUsed<br>CoC7.Wound.Major. CoC7.Wound.ConditionsApplied'])
})

test('a rolled value applied as damage to Sanity is a loss the actor takes, and the message says what a talent\'s round budget took', async (t) => {
  const { calls, posted } = await applyLoss(t, 'san')
  // the 4 rolled, through the one Sanity loss function
  assert.deepEqual(calls, [['loseSanity', 4, true]])
  assert.deepEqual(posted, ['CoC7.RollAsModifier.Modifier.DamagedName<br>CoC7.Talent.RoundBudgetUsed'])
})
