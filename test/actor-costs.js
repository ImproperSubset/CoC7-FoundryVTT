import { settings } from './foundry-stubs.js'
import { mock } from 'node:test'
import CoC7ModelsItemSpellSystem from '../coc7/models/item/spell-system.js'

/**
 * Roll whose total is the one a test set for its formula, remembering each formula rolled and the data it was rolled with
 */
export class TestRoll {
  static CHAT_TEMPLATE = 'dice-template'

  static formulas = []

  static rollData = []

  static totals = {}

  /**
   * Remember the formula and its data
   * @param {string} formula
   * @param {object} data
   * @param {object} options
   */
  constructor (formula, data = {}, options = {}) {
    this.formula = formula
    this.data = data
    this.options = options
  }

  /**
   * A formula of dice is not deterministic
   * @returns {boolean}
   */
  get isDeterministic () {
    return !/d/i.test(this.formula)
  }

  /**
   * Total is the one the test set for this formula
   * @returns {TestRoll}
   */
  async roll () {
    if (typeof TestRoll.totals[this.formula] === 'undefined') {
      throw new Error('Test roll has no total for ' + this.formula)
    }
    TestRoll.formulas.push(this.formula)
    TestRoll.rollData.push(this.data)
    this.total = TestRoll.totals[this.formula]
    return this
  }

  /**
   * The most a formula of the form NdM+K can roll, as Foundry's maximize gives each die its faces
   * @param {object} options
   * @param {boolean} options.maximize
   * @returns {object}
   */
  evaluateSync ({ maximize }) {
    const match = this.formula.match(/^(\d+)D(\d+)(?:([+-])(\d+))?$/i)
    if (!maximize || !match) {
      throw new Error('Test roll cannot maximize ' + this.formula)
    }
    return { total: parseInt(match[1], 10) * parseInt(match[2], 10) + (match[3] === '-' ? -1 : 1) * parseInt(match[4] ?? '0', 10) }
  }

  /**
   * The dice rolled, none as the test sets only the total
   * @returns {Array}
   */
  get dice () {
    return []
  }

  /**
   * Context a chat template renders the roll with
   * @returns {object}
   */
  async _prepareChatRenderContext () {
    return { formula: this.formula, total: this.total }
  }

  /**
   * Rendered roll, named by its flavor, formula and total
   * @param {object} options
   * @param {string} options.flavor
   * @returns {string}
   */
  async render ({ flavor = '' } = {}) {
    return '<roll>' + flavor + ': ' + this.formula + ' = ' + this.total + '</roll>'
  }
}

/**
 * Dialog that answers with the button a test chose, remembering what it showed
 */
export class TestDialog {
  static answer = 'proceed'

  static shown = []

  /**
   * Remember the dialog
   * @param {object} options
   */
  constructor (options) {
    this.options = options
    TestDialog.shown.push(options)
  }

  /**
   * Press the chosen button
   */
  render () {
    this.options.buttons.find(button => button.action === TestDialog.answer).callback()
  }
}

/**
 * Schema field list as Foundry's SchemaField gives it
 * @param {Array} names
 * @returns {object}
 */
function fieldList (names) {
  const fields = names.map(name => ({ name, hint: 'hint.' + name }))
  return {
    values: () => fields,
    get: name => fields.find(field => field.name === name)
  }
}

// The costs an item's own effects set before any effect sets one, one for each cost the spell cost picker lists
export const EMPTY_COSTS = { str: '', con: '', siz: '', dex: '', app: '', int: '', pow: '', edu: '', hp: '', mp: '', lck: '', san: '' }

globalThis.Roll = TestRoll
foundry.applications.api.DialogV2 = TestDialog
CONFIG.Actor = {
  dataModels: {
    character: {
      schema: {
        getField: key => (key === 'characteristics' ? fieldList(['str', 'con', 'siz', 'dex', 'app', 'int', 'pow', 'edu']) : fieldList(['hp', 'mp', 'lck', 'san', 'mov', 'db', 'build', 'armor']))
      }
    }
  }
}
CONFIG.Item = {
  dataModels: {
    spell: CoC7ModelsItemSpellSystem
  }
}
globalThis.ChatMessage = {
  create: async () => {},
  getSpeaker: () => ({})
}
globalThis.ui = {
  notifications: {
    error: mock.fn(),
    info: mock.fn(),
    warn: mock.fn()
  }
}
settings.defaultCheckDifficulty = 'regular'
settings.rollMode = 'public'
settings.displayActorOnCard = false
settings.displayResultType = false
settings.displayCheckSuccessLevel = false

/**
 * Set the totals rolled and the answer to the HP offer, clearing what was remembered
 * @param {object} totals
 * @param {string} answer
 */
export function setRolls (totals, answer = 'proceed') {
  TestRoll.formulas = []
  TestRoll.rollData = []
  TestRoll.totals = totals
  TestDialog.answer = answer
  TestDialog.shown = []
}

/**
 * An investigator with the attributes costs spend, recording each change and applying each update
 * @param {object} options
 * @param {integer} options.mp
 * @param {integer} options.san
 * @param {integer} options.pow
 * @param {Array} options.items
 * @param {boolean} options.canUpdate
 * @returns {object}
 */
export function investigator ({ mp = 10, san = 50, pow = 50, items = [], canUpdate = true } = {}) {
  const actor = {
    name: 'Investigator',
    uuid: 'Actor.investigator',
    isOwner: canUpdate,
    isToken: false,
    img: '',
    items,
    system: {
      attribs: { mp: { value: mp }, san: { value: san }, hp: { value: 12 }, lck: { value: 50 } },
      characteristics: { pow: { value: pow } }
    },
    canUserModify: () => canUpdate,
    dealDamage: mock.fn(async () => {}),
    loseSanity: mock.fn(async () => ({})),
    update: mock.fn(async (data) => {
      for (const [path, value] of Object.entries(data)) {
        const keys = path.split('.')
        keys.slice(0, -1).reduce((c, k) => c[k], actor)[keys[keys.length - 1]] = value
      }
    })
  }
  return actor
}

/**
 * Every change made to an investigator, in the shape the tests compare
 * @param {object} actor
 * @returns {object}
 */
export function changes (actor) {
  return {
    update: actor.update.mock.calls.map(call => call.arguments[0]),
    loseSanity: actor.loseSanity.mock.calls.map(call => [call.arguments[0], call.arguments[1]?.taken]),
    dealDamage: actor.dealDamage.mock.calls.map(call => call.arguments)
  }
}
