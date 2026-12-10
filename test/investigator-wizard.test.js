import { strict } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7DicePool from '../coc7/apps/dice-pool.js'
import CoC7InvestigatorWizard from '../coc7/apps/investigator-wizard.js'

/**
 * A roll as the wizard reads it, its total fixed
 * @param {string} formula
 * @param {int} total
 * @returns {object}
 */
function fixedRoll (formula, total) {
  return {
    formula,
    total,
    isDeterministic: false,
    getTooltip: async () => '',
    toAnchor: ({ classes }) => ({ lastChild: {}, outerHTML: '<a class="inline-roll inline-result ' + classes.join(' ') + '">' + total + '</a>' })
  }
}

/**
 * The wizard on its attributes page, its listeners kept by selector for the test to click, and the chat messages it creates
 * @param {object} t
 * @param {object} coc7Config
 * @returns {Promise<object>} { wizard, click, created }
 */
async function attributesPage (t, coc7Config) {
  const created = []
  const saved = { ChatMessage: globalThis.ChatMessage }
  t.after(() => {
    globalThis.ChatMessage = saved.ChatMessage
    delete globalThis.game.user
  })
  globalThis.ChatMessage = strict('ChatMessage', {
    create: async data => created.push(data),
    getWhisperRecipients: () => ['keeper']
  })
  globalThis.game.user = { id: 'player', name: 'Player' }
  const listeners = {}
  const wizard = Object.create(CoC7InvestigatorWizard.prototype)
  Object.assign(wizard, {
    coc7Config,
    render: () => {},
    element: {
      querySelector: selector => ({ addEventListener: (type, fn) => { listeners[selector] = fn } }),
      querySelectorAll: () => []
    }
  })
  await wizard._onRender({ coc7Config: { step: 'attributes' }, pages: { PAGE_ATTRIBUTES: 'attributes' } }, {})
  return { wizard, created, click: selector => listeners[selector]({ preventDefault: () => {} }) }
}

test('the EDU improvement rolls are carried on the wizard\'s message, each number shown as its roll', async (t) => {
  // EDU 60, two improvement checks: 82 over 60 adds the 1D10's 4; then 55, not over 64
  const d100s = [fixedRoll('1dt+1d10', 82), fixedRoll('1dt+1d10', 55)]
  t.mock.method(CoC7DicePool, 'rollNewPool', async () => {
    const roll = d100s.shift()
    return { total: roll.total, newRolls: [roll] }
  })
  const augment = fixedRoll('1d10', 4)
  const saved = globalThis.Roll
  t.after(() => { globalThis.Roll = saved })
  globalThis.Roll = class {
    /**
     * The 1D10 of an improvement, rolled 4
     * @returns {object}
     */
    async evaluate () {
      return augment
    }
  }
  // The message's lines, each the values it is given
  t.mock.method(game.i18n, 'format', (key, data) => Object.values(data ?? {}).join(' '))
  const { created, click, wizard } = await attributesPage(t, { setupPoints: { edu: 60 }, setupModifiers: {}, requiresAgeAdjustments: { edu: { total: 2, rolled: false } } })
  await click('button.roll-edu')
  // (diary decision 2026-12-10: the wizard's rolls carried on its messages)
  assert.deepEqual(created.map(m => m.rolls.map(r => r.formula + '=' + r.total)), [['1dt+1d10=82', '1d10=4', '1dt+1d10=55']])
  assert.ok(created[0].content.includes('<a class="inline-roll inline-result inline-dsn-hidden">82</a>'))
  assert.ok(created[0].content.includes('<a class="inline-roll inline-result inline-dsn-hidden">4</a>'))
  // 60 + 4
  assert.equal(wizard.coc7Config.setupModifiers.edu, 4)
})

test('the wizard\'s Luck rolled again is carried on its message', async (t) => {
  const luck = fixedRoll('3D6*5', 55)
  const saved = globalThis.Roll
  t.after(() => { globalThis.Roll = saved })
  globalThis.Roll = class {
    static CHAT_TEMPLATE = 'dice-template'

    /**
     * The setup's Luck, rolled 55
     * @returns {object}
     */
    async evaluate () {
      return luck
    }
  }
  const { created, click, wizard } = await attributesPage(t, { setup: 'i.setup.test', setupModifiers: {} })
  wizard.getCacheItemByCoCID = async () => ({ system: { characteristics: { rolls: { luck: '3D6*5' } } } })
  await click('button.roll-luck')
  // (diary decision 2026-12-10: the wizard's rolls carried on its messages)
  assert.deepEqual(created.map(m => m.rolls), [[luck]])
  assert.deepEqual(wizard.coc7Config.setupModifiers.luck, [55])
})
