import { documents, settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatChaseObstacle from '../coc7/apps/chat-chase-obstacle.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'

globalThis.ui = { notifications: { warn: () => {} } }

/**
 * A chase obstacle card's saved message, its failed check's consequences rolled for the given damage to the participant
 * @param {int} damage the damage the obstacle's failed check rolled, less armour, as rollFailConsequences saves it
 * @returns {object}
 */
function obstacleMessage (damage) {
  return {
    id: 'message',
    flags: {
      CoC7: {
        load: {
          as: 'CoC7ChatChaseObstacle',
          breakOrNegotiateDefined: false,
          cardOpen: true,
          cardResolved: true,
          chaseUuid: 'Item.chase',
          checkThreshold: 50,
          closed: false,
          consumeBonusDice: false,
          dicePool: CoC7DicePool.newPool({}).toObject(),
          failedConsequencesRolled: true,
          forward: true,
          locationId: 'location',
          hasBonusDice: false,
          ignoreArmor: false,
          movementActionArray: [],
          movePlayer: false,
          obstacle: { name: 'Barbed wire', checkName: 'Climb', hasDamage: true, failedCheckDamage: '1D6', isBarrier: false, hasActionCost: false, hasHitPoints: false },
          obstacleDamageRolled: false,
          obstacleDefined: true,
          obstacleDestroyed: false,
          participantId: 'participant',
          playerActionDefined: true,
          reflectObstacleChanges: false,
          targetArmor: 0,
          totalActionCost: 0,
          totalCautiousApproach: 0,
          totalObstacleDamage: 0,
          totalPlayerDamageTaken: damage,
          tryToBreak: false,
          tryToNegotiate: false,
          weaponKey: '',
          weaponOtherDamage: ''
        }
      }
    }
  }
}

test('validating a chase obstacle card deals its rolled damage to the participant as a loss the investigator takes', async (t) => {
  const dealt = []
  const participant = {
    uuid: 'participant',
    actor: {
      async dealDamage (amount, options) {
        dealt.push({ amount, options })
        return amount
      }
    }
  }
  documents['Item.chase'] = {
    system: {
      allParticipants: async () => ({ all: [participant] }),
      participants: [{ uuid: 'participant' }],
      locations: { list: [] },
      activateNextParticipantTurn: async () => {}
    },
    update: async () => {},
    sheet: { render: () => {} }
  }
  t.mock.method(CoC7ChatChaseObstacle.prototype, 'updateMessage', async () => {})
  await CoC7ChatChaseObstacle._onClickEvent({ currentTarget: { dataset: { action: 'validateCard' } } }, obstacleMessage(3))
  // The 3 the failed check rolled, armour already taken off, as a loss the investigator takes
  assert.deepEqual(dealt, [{ amount: 3, options: { ignoreArmor: true, taken: true } }])
})

test('migrating an old chase obstacle card keeps its damage taken and whether it is closed', async (t) => {
  // An old card holds its data, encoded, in its first element's data-object
  const object = encodeURIComponent(JSON.stringify({ data: { chaseUuid: 'Item.oldChase', participantUuid: 'participant', totalPlayerDamageTaken: 4, states: { cardResolved: true } } }))
  globalThis.document = { createElement: () => ({ innerHTML: '', children: [{ dataset: { object } }] }) }
  game.messages = { contents: [{ id: 'old', content: '<div></div>' }] }
  documents['Item.oldChase'] = { participants: [{ uuid: 'participant', docUuid: 'Actor.runner' }] }
  t.mock.method(CoC7ChatChaseObstacle, 'loadFromMessage', async () => ({ getTemplateData: async () => ({}) }))
  const updates = []
  await CoC7ChatChaseObstacle.migrateOlderMessages({ offset: 0, updates, deleteIds: [] })
  assert.equal(updates[0]['flags.CoC7.load.totalPlayerDamageTaken'], 4)
  assert.equal(updates[0]['flags.CoC7.load.closed'], true)
})

/**
 * A roll of armour that always totals 2, as the obstacle card makes it
 */
class ArmourRoll {
  static validate = () => true

  /**
   * Keep what the card asks to roll
   * @param {string} formula
   * @param {object} data
   * @param {object} options
   */
  constructor (formula, data, options) {
    Object.assign(this, { formula, options, total: 2, isDeterministic: false })
  }

  /**
   * Rolled already
   * @returns {ArmourRoll}
   */
  async roll () {
    return this
  }

  /**
   * Core's inline result, its classes and its total
   * @param {object} options
   * @param {Array<string>} options.classes
   * @returns {object}
   */
  toAnchor ({ classes }) {
    return { lastChild: {}, outerHTML: '<a class="inline-roll inline-result ' + classes.join(' ') + '">2</a>' }
  }
}

test('an obstacle card rolls armour given as dice onto its message, and shows the armour as its roll', async (t) => {
  const participant = { uuid: 'participant', actor: { name: 'Runner', img: '', system: { attribs: { lck: { value: 50 } } }, parsedValues: () => ({}) }, listOptions: [], actions: 1, actorWeapons: () => [{ value: '', name: 'Unarmed', damage: '1D3' }], getRollableValue: async () => ({ exiting: false }) }
  documents['Item.chase'] = { system: { allParticipants: async () => ({ all: [participant] }), locations: { list: [] } } }
  const saved = { Roll: globalThis.Roll, document: globalThis.document }
  t.after(() => Object.assign(globalThis, saved))
  // No armour typed on the card; the participant's armour of 1D3, rolled 2
  globalThis.document = { querySelector: () => null }
  globalThis.Roll = ArmourRoll
  Object.assign(settings, { displayActorOnCard: false, displayResultType: false, displayCheckSuccessLevel: false })
  const message = obstacleMessage(0)
  message.rolls = []
  message.flags.CoC7.load.targetArmor = '1D3'
  const card = await CoC7ChatChaseObstacle.loadFromMessage(message)
  await card.rollArmor(message.id)
  // Carried on the message, so Dice So Nice shows it (diary decision 2026-12-10: an armour roll carried on the card's message)
  assert.deepEqual(message.rolls.map(roll => [roll.formula, roll.options.reason, roll.total]), [['1D3', 'armor', 2]])
  const data = await card.getTemplateData()
  assert.equal(data.targetArmor, 2)
  assert.equal(data.targetArmorRoll, '<a class="inline-roll inline-result inline-dsn-hidden">2</a>')
})
