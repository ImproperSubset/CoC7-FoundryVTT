import { FOLDER_ID, DICE_POOL_REASONS, STATUS_EFFECTS, TALENT_ADJUSTMENT_TYPES } from '../../constants.js'
import CoC7ActorCosts from '../../apps/actor-costs.js'
import CoC7ModelsItemGlobalSystem from './global-system.js'
import CoC7Utilities from '../../apps/utilities.js'

const WOUND_LABELS = {
  regular: 'CoC7.Wound.Regular',
  majorWound: 'CoC7.Wound.Major',
  death: 'CoC7.Wound.Death'
}

const CONDITION_LABELS = {
  [STATUS_EFFECTS.criticalWounds]: 'CoC7.CriticalWounds',
  [STATUS_EFFECTS.prone]: 'CoC7.Prone',
  [STATUS_EFFECTS.unconscious]: 'CoC7.Unconscious',
  [STATUS_EFFECTS.dying]: 'CoC7.Dying',
  [STATUS_EFFECTS.dead]: 'CoC7.Dead'
}

export default class CoC7ModelsItemTalentSystem extends CoC7ModelsItemGlobalSystem {
  /**
   * Create Schema
   * @returns {DataSchema}
   */
  static defineSchema () {
    const fields = foundry.data.fields
    return {
      source: new fields.StringField({ initial: '' }),
      description: new fields.SchemaField({
        value: new fields.HTMLField({ initial: '' }),
        /* // FoundryVTT V13 - not required
        chat: '',
        */
        notes: new fields.HTMLField({ initial: '' }),
        keeper: new fields.HTMLField({ initial: '' })
      }),
      usable: new fields.SchemaField({
        npc: new fields.BooleanField({ label: 'TYPES.Actor.npc', initial: false }),
        investigator: new fields.BooleanField({ label: 'TYPES.Actor.character', initial: true })
      }),
      type: new fields.SchemaField({
        physical: new fields.BooleanField({ label: 'CoC7.PhysicalTalent', initial: false }),
        mental: new fields.BooleanField({ label: 'CoC7.MentalTalent', initial: false }),
        combat: new fields.BooleanField({ label: 'CoC7.CombatTalent', initial: false }),
        miscellaneous: new fields.BooleanField({ label: 'CoC7.MiscellaneousTalent', initial: false }),
        basic: new fields.BooleanField({ label: 'CoC7.BasicTalent', initial: false }),
        insane: new fields.BooleanField({ label: 'CoC7.InsaneTalent', initial: false }),
        other: new fields.BooleanField({ label: 'CoC7.OtherTalent', initial: false })
      }),
      adjustments: new fields.ArrayField(
        new fields.SchemaField({
          type: new fields.StringField({ choices: TALENT_ADJUSTMENT_TYPES, initial: 'disableCombatPool' }),
          config: new fields.JSONField({ })
        })
      )
    }
  }

  /**
   * Does this adjustments have changes for key
   * @param {string} key
   * @returns {boolean}
   */
  appliesToKey (key) {
    return !!this.adjustments.find(r => (r.type === 'showOnInvestigatorCheck' && r.config.field === key) || (r.type === 'showOnSkillCheck' && r.config.cocid === key))
  }

  /**
   * Readable bullet points
   * @returns {Array}
   */
  readableAdjustments () {
    return this.adjustments.filter(r => ['costOnSkillCheck', 'disableCombatPool', 'luckButton', 'noAutomation', 'showOnInvestigatorCheck', 'showOnSkillCheck', 'takingDamage', 'takingSanityLoss'].includes(r.type)).map(r => {
      switch (r.type) {
        case 'costOnSkillCheck':
          {
            const actor = this.parent?.actor ?? this.actor
            const costs = CoC7ActorCosts.adjustmentCosts(r.config)
            if (actor && costs.length) {
              const names = actor.items.filter(doc => doc.type === 'skill' && CoC7ActorCosts.matchesCoCID(r.config.cocid, doc.flags?.[FOLDER_ID]?.cocidFlag?.id)).map(doc => doc.name)
              if (names.length) {
                const availableCosts = CoC7ActorCosts.availableCosts
                return game.i18n.localize('CoC7.Talent.Type.CostOnSkillCheck') + ': ' + names.join(', ') + ' (' + costs.map(cost => (availableCosts[cost.modify]?.label ?? cost.modify) + ' ' + cost.value).join(', ') + ')'
              }
            }
          }
          break
        case 'disableCombatPool':
          {
            const label = (r.config.disable === 'codedMultipleShots' ? 'CoC7.rangeCombatCard.DisableMultipleShots' : DICE_POOL_REASONS[r.config.disable]?.label)
            if (typeof label === 'string') {
              const actor = this.parent?.actor ?? this.actor
              const skills = CoC7ModelsItemTalentSystem.combatPoolCoCIDs(r.config).map(pattern => {
                const names = (actor?.items ?? []).filter(doc => doc.type === 'skill' && CoC7ActorCosts.matchesCoCID(pattern, doc.flags?.[FOLDER_ID]?.cocidFlag?.id)).map(doc => doc.name)
                return (names.length ? names.join(', ') : pattern)
              })
              return game.i18n.localize('CoC7.Talent.Type.DisableCombatPool') + ': ' + game.i18n.localize(label) + (skills.length ? ' (' + skills.join(', ') + ')' : '')
            }
          }
          break
        case 'luckButton':
          return r.config.prompt
        case 'noAutomation':
          return game.i18n.localize('CoC7.Talent.Type.NoAutomation')
        case 'showOnInvestigatorCheck':
          if (typeof CONFIG.Actor.dataModels.character.defineSchema().characteristics.getField(r.config.field) !== 'undefined') {
            return game.i18n.localize('CoC7.Talent.Type.ShowOnInvestigatorCheck') + ': ' + game.i18n.localize(CONFIG.Actor.dataModels.character.defineSchema().characteristics.getField(r.config.field).hint)
          }
          if (typeof CONFIG.Actor.dataModels.character.defineSchema().attribs.getField(r.config.field) !== 'undefined') {
            return game.i18n.localize('CoC7.Talent.Type.ShowOnInvestigatorCheck') + ': ' + game.i18n.localize(CONFIG.Actor.dataModels.character.defineSchema().attribs.getField(r.config.field).hint)
          }
          break
        case 'showOnSkillCheck':
          {
            const actor = this.parent?.actor ?? this.actor
            if (actor) {
              const index = r.config.cocid.indexOf('*')
              if (index > -1) {
                const quoted = new RegExp(r.config.cocid.split('*').map(t => CoC7Utilities.quoteRegExp(t)).join('(.+)'))
                const names = actor.items.filter(doc => quoted.test(doc.flags?.[FOLDER_ID]?.cocidFlag?.id)).map(doc => doc.name)
                if (names.length) {
                  return game.i18n.localize('CoC7.Talent.Type.ShowOnSkillCheck') + ': ' + names.join(', ')
                }
              }
              const item = actor.items.find(doc => doc.flags?.[FOLDER_ID]?.cocidFlag?.id === r.config.cocid)
              if (item) {
                return game.i18n.localize('CoC7.Talent.Type.ShowOnSkillCheck') + ': ' + item.name
              }
            }
          }
          break
        case 'takingDamage':
          return game.i18n.localize('CoC7.Talent.Type.TakingDamage') + ': ' + game.i18n.format('CoC7.LuckReduceLossRatio', { luck: r.config.luckValue, name: game.i18n.localize('CoC7.Damage'), loss: r.config.reductionValue }) + (r.config.perRound ? ', ' + game.i18n.localize('CoC7.Talent.PerCombatRound') : '')
        case 'takingSanityLoss':
          return game.i18n.localize('CoC7.Talent.Type.TakingSanityLoss') + ': ' + game.i18n.format('CoC7.LuckReduceLossRatio', { luck: r.config.luckValue, name: game.i18n.localize('CoC7.SANLoss'), loss: r.config.reductionValue }) + (r.config.perRound ? ', ' + game.i18n.localize('CoC7.Talent.PerCombatRound') : '')
      }
      return false
    }).filter(t => t)
  }

  /**
   * Default config when changing type
   * @param {string} type
   * @returns {object}
   */
  prepareAdjustmentChange (type) {
    const output = {
      type,
      config: {}
    }
    switch (type) {
      case 'addSkillChoice':
        output.config = { cocid: '' }
        break
      case 'costOnSkillCheck':
        output.config = { cocid: '', costs: [] }
        break
      case 'disableCombatPool':
        {
          const disable = Object.entries(DICE_POOL_REASONS).find(e => e[1].ifAttacker || e[1].ifDefender)[0]
          output.config = { disable, cocids: '' }
        }
        break
      case 'luckButton':
        output.config = { luckValue: '', prompt: '' }
        break
      case 'noAutomation':
      case 'showOnCombatAttacker':
      case 'showOnCombatDefender':
      case 'showOnFailure':
        // NOP
        break
      case 'showOnInvestigatorCheck':
        output.config = { field: 'app' }
        break
      case 'showOnSkillCheck':
        output.config = { cocid: '' }
        break
      case 'takingDamage':
        output.config = { type: 'fixed', luckValue: '', reductionValue: '', perRound: false }
        break
      case 'takingSanityLoss':
        output.config = { type: 'fixed', luckValue: '', reductionValue: '', perRound: false }
        break
    }
    return output
  }

  /**
   * The skill CoC IDs a Disable Combat Pool Modifiers adjustment is limited to, none when it counts for every weapon
   * @param {object} config the adjustment's config
   * @returns {Array}
   */
  static combatPoolCoCIDs (config) {
    return (typeof config.cocids === 'string' ? config.cocids.split(',').map(t => t.trim()).filter(t => t) : [])
  }

  /**
   * Does a Disable Combat Pool Modifiers adjustment count for an attack whose weapon skill has this CoC ID
   * @param {object} config the adjustment's config
   * @param {string|undefined} cocid the CoC ID of the attacking weapon's skill
   * @returns {boolean}
   */
  static combatPoolAppliesToSkill (config, cocid) {
    const cocids = CoC7ModelsItemTalentSystem.combatPoolCoCIDs(config)
    return cocids.length === 0 || cocids.some(pattern => CoC7ActorCosts.matchesCoCID(pattern, cocid))
  }

  /**
   * The Luck a Ratio adjustment's step costs, 1 when left blank
   * @param {object} config the adjustment's config
   * @returns {int}
   */
  static ratioLuckValue (config) {
    return parseInt(config.luckValue, 10) || 1
  }

  /**
   * A card's line for each per combat round talent whose budget took part of a loss
   * @param {object} report filled by dealDamage, setSan or loseSan
   * @returns {Array}
   */
  static roundBudgetLines (report) {
    return (report?.budget ?? []).map(row => game.i18n.format('CoC7.Talent.RoundBudgetUsed', { name: row.name, loss: row.loss }))
  }

  /**
   * A card's line for the kind of wound dealDamage dealt and the conditions it applied, beside its talent lines; none where it dealt nothing or, under the Pulp rule, applied nothing (diary decision 2026-12-09: the damage card's wound line)
   * @param {object} report filled by dealDamage
   * @returns {Array}
   */
  static woundLines (report) {
    const parts = []
    if (typeof report?.wound !== 'undefined') {
      parts.push(game.i18n.localize(WOUND_LABELS[report.wound]))
    }
    if (report?.conditions?.length) {
      parts.push(game.i18n.format('CoC7.Wound.ConditionsApplied', { conditions: report.conditions.map(conditionName => game.i18n.localize(CONDITION_LABELS[conditionName])).join(', ') }))
    }
    return (parts.length ? [parts.join('. ')] : [])
  }

  /**
   * Is the reduction of this adjustment type kept for the combat round once invoked
   * @param {string} type takingDamage or takingSanityLoss
   * @returns {boolean}
   */
  isPerRound (type) {
    return !!this.adjustments.find(r => r.type === type && r.config.perRound)
  }

  /**
   * Get Luck And Reduction for Type
   * @param {string} type
   * @param {int} maxLoss
   * @param {int} luck
   * @returns {object}
   */
  getLuckAndReduction (type, maxLoss, luck) {
    const output = {
      luck: 0,
      loss: 0
    }
    for (const adjustment of this.adjustments) {
      if (adjustment.type === type) {
        switch (adjustment.config.type) {
          case 'fixed':
            output.luck += parseInt(adjustment.config.luckValue, 10)
            output.loss += parseInt(adjustment.config.reductionValue, 10)
            break
          case 'percent':
            output.luck += parseInt(adjustment.config.luckValue, 10)
            output.loss += Math.floor(adjustment.config.reductionValue * maxLoss / 100, 10)
            break
          case 'ratio':
            {
              // luckValue Luck (1 when left blank) buys reductionValue points of loss, only whole steps are spent
              const luckValue = CoC7ModelsItemTalentSystem.ratioLuckValue(adjustment.config)
              const steps = (luckValue > 0 ? Math.floor(luck / luckValue) : 0)
              output.luck += steps * luckValue
              output.loss += steps * (parseInt(adjustment.config.reductionValue, 10) || 0)
            }
            break
        }
      }
    }
    return output
  }

  /**
   * Toggle flag
   * @param {string} property
   * @param {string} key
   * @param {object} options
   * @param {boolean} options.isCtrlKey
   */
  async toggleProperty (property, key, { isCtrlKey = false } = {}) {
    if (property === 'usable') {
      const updates = await this.prepareToggleUpdate(property, key, { isCtrlKey })
      const usable = foundry.utils.flattenObject(foundry.utils.mergeObject({ 'system.usable': this.toObject().usable }, updates))
      if (Object.values(usable).reduce((c, i) => c || i, false) === false) {
        updates['system.usable.' + (key === 'investigator' ? 'npc' : 'investigator')] = true
      }
      this.parent.update(updates)
    } else {
      await super.toggleProperty(property, key, isCtrlKey)
    }
  }

  /**
   * Migrate old style data to new
   * @param {object} source
   * @returns {object}
   */
  static migrateData (source) {
    // Migrate description to object
    if (typeof source.description === 'string') {
      foundry.utils.setProperty(source, 'description', { value: source.description })
    }
    return super.migrateData(source)
  }
}
