import { documents, settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7RollNormalize from '../coc7/apps/roll-normalize.js'
import CoC7Check from '../coc7/apps/check.js'

settings.defaultCheckDifficulty = 'regular'
settings.rollMode = 'publicroll' // cspell:disable-line

const errors = []
globalThis.ui = {
  notifications: {
    error: (message) => {
      errors.push(message)
    },
    warn: () => {}
  }
}

/**
 * Normalize a right-click on an actor's weapon
 * @param {string} cardType
 * @returns {object} the normalized roll, or false, and the errors shown
 */
async function rightClickWeapon (cardType) {
  documents['Item.weapon'] = { type: 'weapon', name: 'Brass Knuckles', uuid: 'Item.weapon', flags: {}, system: { bonusDice: 0 } }
  const actor = { uuid: 'Actor.actor', name: 'Actor', hasPlayerOwner: false, system: { infos: { type: '' }, special: {} } }
  errors.length = 0
  const config = await CoC7RollNormalize.normalizeRequest({ actor, cardType, itemUuid: 'Item.weapon', rollType: CoC7RollNormalize.ROLL_TYPE.SKILL })
  return { rollType: config?.rollType, key: config?.key, errors: [...errors] }
}

test('a weapon can be added to an opposed or combined card', async () => {
  for (const cardType of [CoC7RollNormalize.CARD_TYPE.OPPOSED, CoC7RollNormalize.CARD_TYPE.COMBINED]) {
    assert.deepEqual(await rightClickWeapon(cardType), { rollType: CoC7RollNormalize.ROLL_TYPE.WEAPON, key: 'Item.weapon', errors: [] })
  }
})

test('a weapon still cannot be rolled on a normal card', async () => {
  assert.deepEqual(await rightClickWeapon(CoC7RollNormalize.CARD_TYPE.NORMAL), { rollType: undefined, key: undefined, errors: ['CoC7.ErrorInvalidFormula'] })
})

test('forceStandby holds a normal card for its Roll button whatever the world setting and whoever makes it; without it upstream\'s gate stands', async (t) => {
  const held = []
  t.mock.method(CoC7Check.prototype, 'rollAttribute', async function () {
    held.push(this.standby)
  })
  documents['Actor.investigator'] = { uuid: 'Actor.investigator', name: 'Investigator', hasPlayerOwner: true }
  t.after(() => {
    delete game.user
    delete documents['Actor.investigator']
  })
  const request = forceStandby => ({ cardType: CoC7RollNormalize.CARD_TYPE.NORMAL, rollType: CoC7RollNormalize.ROLL_TYPE.ATTRIBUTE, key: 'lck', actorUuid: 'Actor.investigator', poolModifier: 0, difficulty: 1, flatDiceModifier: 0, flatThresholdModifier: 0, hasPlayerOwner: true, preventStandby: false, forceStandby, chatMessage: false, flavor: '' })
  // The Keeper's client with "Standby GM rolls" off, then a player's client with it on: neither holds a card under upstream's gate alone
  for (const [isGM, setting] of [[true, false], [false, true]]) {
    game.user = { id: (isGM ? 'keeper' : 'player'), isGM }
    settings.stanbyGMRolls = setting
    await CoC7RollNormalize.runRoll(request(true))
    await CoC7RollNormalize.runRoll(request(false))
  }
  assert.deepEqual(held, [true, false, true, false])
})
