import { FOLDER_ID } from '../constants.js'
import CoC7Utilities from './utilities.js'

export default class CoC7ActorCosts {
  static #rolling = new Set()

  /**
   * The cost rolls made into each card's record of what was spent, by the record, which a card loads afresh from its message each time, so they reach the message in the update that spends them
   */
  static #newRolls = new WeakMap()

  /**
   * The rolls an opposed or combined card's actors made since it was loaded, each actor's cost rolls then its new d100s, for the card to carry on its message so Dice So Nice shows them (diary decision 2026-12-10: the opposed and combined cards' d100s carried on the message) (diary decision 2026-12-10: cost rolls carried on the card's message)
   * @param {object} actorRolls the card's rolls, by actor
   * @returns {Array<Roll>}
   */
  static actorsNewRolls (actorRolls) {
    return Object.values(actorRolls).reduce((c, roll) => c.concat(CoC7ActorCosts.newRolls(roll.costsSpent ?? []), roll.dicePool.newRolls), [])
  }

  /**
   * The cost rolls made into a card's record since it was loaded, for the card to carry on its message so Dice So Nice shows them (diary decision 2026-12-10: cost rolls carried on the card's message)
   * @param {Array} costsSpent The card's record of what was spent
   * @returns {Array<Roll>}
   */
  static newRolls (costsSpent) {
    return CoC7ActorCosts.#newRolls.get(costsSpent) ?? []
  }

  /**
   * Spell cost picker entries keyed by value
   * @returns {object}
   */
  static get availableCosts () {
    return CONFIG.Item.dataModels.spell.availableCosts().reduce((c, e) => { c[e.value] = e; return c }, {})
  }

  /**
   * Spend costs from an actor, offering Hit Points for any Magic Points the actor does not have
   * @param {Document} actor
   * @param {object} costs Totals to spend keyed by spell cost picker value
   * @param {string} name Name of what costs this, shown when offering Hit Points
   * @returns {Promise<false|object>} false if the Hit Points offer is cancelled, otherwise the totals spent
   */
  static async spend (actor, costs, name) {
    const availableCosts = CoC7ActorCosts.availableCosts
    const spent = foundry.utils.duplicate(costs)
    if (typeof spent.mp !== 'undefined' && typeof actor?.system.attribs.mp.value !== 'undefined') {
      if (spent.mp > actor.system.attribs.mp.value) {
        const convertedHitPoints = Number(spent.mp) - Number(actor.system.attribs.mp.value)
        const convertToHp = await new Promise(resolve => {
          new foundry.applications.api.DialogV2({
            window: { title: 'CoC7.HitPointsCost' },
            content: game.i18n.format('CoC7.NotEnoughMagicPoints', {
              actorMagicPoints: actor.system.attribs.mp.value,
              convertedHitPoints,
              originalMagicPoints: spent.mp,
              spell: name
            }),
            buttons: [{
              action: 'cancel',
              icon: 'fa-solid fa-times',
              label: 'CoC7.Cancel',
              callback: (event, button, dialog) => resolve(false)
            }, {
              action: 'proceed',
              icon: 'fa-sold fa-check',
              label: 'CoC7.Proceed',
              default: true,
              callback: (event, button, dialog) => resolve(true)
            }]
          }).render({ force: true })
        })
        if (!convertToHp) {
          return false
        }
        spent.mp -= convertedHitPoints
        if (typeof spent.hp === 'undefined') {
          spent.hp = 0
        }
        spent.hp += convertedHitPoints
      }
    }
    const adjustments = {}
    for (const k in spent) {
      if (['san', 'hp'].includes(k)) {
        continue
      }
      if (typeof availableCosts[k]?.label === 'string') {
        adjustments['system.' + availableCosts[k].section + '.' + k + '.value'] = Number(actor.system[availableCosts[k].section][k].value) - spent[k]
      }
    }
    if (Object.keys(adjustments).length > 0) {
      await actor.update(adjustments)
    }
    if (typeof spent.san !== 'undefined') {
      // A Sanity cost, a spell's included, is a loss from one source, Keeper Rulebook p. 155, with no per combat round talent budget (diary decision 2026-12-10: one Sanity loss function)
      await actor.loseSanity(spent.san, { taken: false, flavor: name })
    }
    if (typeof spent.hp !== 'undefined') {
      await actor.dealDamage(spent.hp, { ignoreArmor: true })
    }
    return spent
  }

  /**
   * Readable rows of totals spent
   * @param {object} spent Totals keyed by spell cost picker value
   * @returns {Array}
   */
  static losses (spent) {
    const availableCosts = CoC7ActorCosts.availableCosts
    const text = game.i18n.localize('CoC7.Points')
    const output = []
    for (const k in spent) {
      output.push({
        name: availableCosts[k]?.label ?? k,
        value: -spent[k] + ' ' + text
      })
    }
    return output
  }

  /**
   * Does a Cost on Skill Check CoC ID match a skill CoC ID, exactly or where it holds * as a whole pattern
   * @param {string} pattern
   * @param {string} cocid
   * @returns {boolean}
   */
  static matchesCoCID (pattern, cocid) {
    if (typeof pattern !== 'string' || pattern === '' || typeof cocid !== 'string' || cocid === '') {
      return false
    }
    if (pattern.indexOf('*') > -1) {
      return new RegExp('^' + pattern.split('*').map(t => CoC7Utilities.quoteRegExp(t)).join('(.+)') + '$').test(cocid)
    }
    return pattern === cocid
  }

  /**
   * Costs of a Cost on Skill Check adjustment, which a submitted form holds as an object keyed by row
   * @param {object} config
   * @returns {Array} costs, each { modify, value }
   */
  static adjustmentCosts (config) {
    return Object.values(config?.costs ?? {})
  }

  /**
   * Skill a roll key names, found on the actor without adding it; a CoC ID the actor does not have stands for the skill rolled at its base
   * @param {Document} actor
   * @param {string} key CoC ID, UUID or name
   * @returns {object|undefined}
   */
  static skillForKey (actor, key) {
    if (!actor || typeof key !== 'string' || key === '') {
      return undefined
    }
    if (/^i\.skill\./.test(key)) {
      return actor.getFirstItemByCoCID(key) ?? { name: key, flags: { [FOLDER_ID]: { cocidFlag: { id: key } } } }
    }
    return actor.items.find(doc => doc.type === 'skill' && doc.uuid === key) ?? actor.getItemByName(key, 'skill')
  }

  /**
   * Costs of the actor's talents' Cost on Skill Check adjustments matching any of the CoC IDs, each adjustment once
   * @param {Document} actor
   * @param {Array} cocids
   * @returns {Array} costs, each { modify, value }
   */
  static skillCheckCosts (actor, cocids) {
    const costs = []
    for (const talent of actor?.items?.filter(doc => doc.type === 'talent') ?? []) {
      for (const adjustment of talent.system.adjustments ?? []) {
        if (adjustment.type === 'costOnSkillCheck' && cocids.find(cocid => CoC7ActorCosts.matchesCoCID(adjustment.config?.cocid, cocid))) {
          costs.push(...CoC7ActorCosts.adjustmentCosts(adjustment.config))
        }
      }
    }
    return costs
  }

  /**
   * Costs a skill's own ActiveEffects set; a skill the actor does not have stands in with no system, and its costs are those of the skill its CoC ID finds in the world or the compendiums, as the roll rolls or adds that one (diary decision 2026-12-07: a skill rolled by CoC ID spends the cost of the skill it finds)
   * @param {object} skill Skill Item, or a stand-in for one
   * @returns {Promise<Array>} costs, each { modify, value }
   */
  static async ownSkillCosts (skill) {
    if (typeof skill?.system !== 'undefined') {
      return skill.system.skillCosts ?? []
    }
    const cocid = skill?.flags?.[FOLDER_ID]?.cocidFlag?.id
    if (typeof cocid !== 'string' || cocid === '') {
      return []
    }
    const found = await game[FOLDER_ID].cocid.fromCoCIDBest({ cocid })
    return (found.length === 1 ? (found[0].system?.skillCosts ?? []) : [])
  }

  /**
   * Roll and spend the actor's talent costs and the skills' own costs for one d100 rolled against the skills
   * (diary decision 2026-12-05: skill costs set by a talent adjustment)
   * (diary decision 2026-12-05: which skill rolls spend a talent's cost)
   * (diary decision 2026-12-07: skill costs set by the skill's own effects)
   * @param {Document} actor
   * @param {Array} skills Skill Items the d100 is rolled against
   * @param {Array} costsSpent The card's record of what was spent, added to when something is
   * @param {object} options
   * @param {boolean} options.isPush
   * @returns {Promise<boolean>} false if the d100 must not be rolled
   */
  static async spendForSkillCheck (actor, skills, costsSpent, { isPush = false } = {}) {
    const cocids = skills.map(doc => doc?.flags?.[FOLDER_ID]?.cocidFlag?.id).filter(cocid => typeof cocid === 'string' && cocid !== '')
    const costs = CoC7ActorCosts.skillCheckCosts(actor, cocids)
    for (const skill of skills.filter((doc, index) => skills.indexOf(doc) === index)) {
      costs.push(...(await CoC7ActorCosts.ownSkillCosts(skill)))
    }
    if (costs.length === 0) {
      return true
    }
    if (!actor.canUserModify(game.user, 'update')) {
      ui.notifications.warn('CoC7.SkillCheckCostOwnerMustRoll', { localize: true })
      return false
    }
    return await CoC7ActorCosts.rollAndSpend(actor, costs, skills.map(doc => doc.name).join(', '), costsSpent, { isPush, rollData: actor.getRollData() })
  }

  /**
   * Roll and spend the weapon's own attack costs for one attack roll's d100
   * (diary decision 2026-12-05: weapon costs set by weapon effects)
   * @param {Document} actor The attacker
   * @param {Document} weapon
   * @param {Array} costsSpent The card's record of what was spent, added to when something is
   * @returns {Promise<boolean>} false if the d100 must not be rolled
   */
  static async spendForAttack (actor, weapon, costsSpent) {
    const costs = (weapon?.type === 'weapon' ? (weapon.system.attackCosts ?? []) : [])
    if (costs.length === 0) {
      return true
    }
    if (!actor.canUserModify(game.user, 'update')) {
      ui.notifications.warn('CoC7.Weapon.AttackCostOwnerMustRoll', { format: { weapon: weapon.name } })
      return false
    }
    return await CoC7ActorCosts.rollAndSpend(actor, costs, weapon.name, costsSpent, { rollData: actor.getRollData() })
  }

  /**
   * Make a card's roll that spends a cost, ignoring a click on the same card while one is being made, as a second click while the Hit Points offer is open would pay and roll again
   * @param {string} key The card's message id
   * @param {Function} roll Makes the roll and saves the card
   * @returns {Promise<*>} what roll returns, or undefined if ignored
   */
  static async oneRollAtATime (key, roll) {
    if (CoC7ActorCosts.#rolling.has(key)) {
      return undefined
    }
    CoC7ActorCosts.#rolling.add(key)
    try {
      return await roll()
    } finally {
      CoC7ActorCosts.#rolling.delete(key)
    }
  }

  /**
   * Roll every cost, then spend the totals from the actor and record them on the card; nothing is spent if any cost cannot be rolled
   * @param {Document} actor
   * @param {Array} costs each { modify, value }
   * @param {string} name Name of what costs this
   * @param {Array} costsSpent The card's record of what was spent, added to when something is
   * @param {object} options
   * @param {boolean} options.isPush
   * @param {object} options.rollData Data the costs' formulas are rolled with
   * @returns {Promise<boolean>} false if the d100 must not be rolled
   */
  static async rollAndSpend (actor, costs, name, costsSpent, { isPush = false, rollData = {} } = {}) {
    const availableCosts = CoC7ActorCosts.availableCosts
    const totals = {}
    const dice = []
    const rolls = []
    for (const cost of costs) {
      if (typeof availableCosts[cost.modify]?.label !== 'string' || (cost.value ?? '').toString().trim() === '') {
        continue
      }
      let newRoll
      try {
        newRoll = await new Roll(cost.value.toString(), rollData, { reason: availableCosts[cost.modify].label }).roll()
      } catch (err) {
        newRoll = undefined
      }
      if (typeof newRoll === 'undefined' || !Number.isFinite(Number(newRoll.total))) {
        ui.notifications.warn('CoC7.CostUnrollable', { format: { formula: cost.value.toString(), name } })
        return false
      }
      if (!newRoll.isDeterministic) {
        dice.push(await newRoll.render({ flavor: availableCosts[cost.modify].label }))
        rolls.push(newRoll)
      }
      totals[cost.modify] = (totals[cost.modify] ?? 0) + Math.floor(newRoll.total)
    }
    if (Object.keys(totals).length === 0) {
      return true
    }
    const spent = await CoC7ActorCosts.spend(actor, totals, name)
    if (spent === false) {
      return false
    }
    costsSpent.push({
      isPush,
      losses: CoC7ActorCosts.losses(spent),
      dice
    })
    CoC7ActorCosts.#newRolls.set(costsSpent, CoC7ActorCosts.newRolls(costsSpent).concat(rolls))
    return true
  }
}
