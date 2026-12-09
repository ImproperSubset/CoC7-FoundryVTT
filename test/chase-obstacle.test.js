import { documents } from './foundry-stubs.js'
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
