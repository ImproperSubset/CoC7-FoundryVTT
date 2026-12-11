/**
 * Wrap an object so reading any key it does not have throws
 * @param {string} name
 * @param {object} values
 * @returns {Proxy}
 */
export function strict (name, values = {}) {
  return new Proxy(values, {
    get (target, key) {
      if (key in target) {
        return target[key]
      }
      // await and console.log probe these, a missing value is the right answer
      if (typeof key === 'symbol' || key === 'then') {
        return undefined
      }
      throw new Error('Test stub ' + name + ' has no ' + key)
    }
  })
}

/**
 * A dice pool formula's Roll data, as Foundry's toJSON gives it before the roll: each term a die, the units d10 or a tens die, unrolled
 * @param {string} formula such as 1dt+1d10+1dt
 * @returns {object}
 */
export function unrolledPoolData (formula) {
  return {
    terms: formula.split('+').filter(part => part !== '').map(part => ({ class: (part.endsWith('d10') ? 'Die' : 'CoC7DecaderDie'), number: parseInt(part, 10), results: [] }))
  }
}

/**
 * Documents returned by fromUuid, keyed by uuid
 */
export const documents = {}

/**
 * World settings returned by game.settings.get, keyed by setting name
 */
export const settings = {}

// Foundry adds this to Math
Math.clamp = (value, min, max) => Math.min(Math.max(value, min), max)
// And this to Set, which an effect's statuses are
Object.defineProperty(Set.prototype, 'find', {
  value: function (fn) {
    for (const value of this) {
      if (fn(value)) {
        return value
      }
    }
    return undefined
  },
  configurable: true,
  writable: true
})

globalThis.CONFIG = strict('CONFIG', {
  ChatMessage: strict('CONFIG.ChatMessage', {
    modes: {
      publicroll: {}, // cspell:disable-line
      gmroll: {}, // cspell:disable-line
      blindroll: {}, // cspell:disable-line
      selfroll: {} // cspell:disable-line
    }
  })
})
// Foundry 13's effect modes, as its CONST names them, and its lack of ACTIVE_EFFECT_SHOW_ICON, which Foundry 14 adds
globalThis.CONST = strict('CONST', {
  ACTIVE_EFFECT_MODES: strict('CONST.ACTIVE_EFFECT_MODES', { CUSTOM: 0, MULTIPLY: 1, ADD: 2, DOWNGRADE: 3, UPGRADE: 4, OVERRIDE: 5 }),
  ACTIVE_EFFECT_SHOW_ICON: undefined
})
globalThis.fromUuid = async (uuid) => {
  if (!(uuid in documents)) {
    throw new Error('Test stub fromUuid has no ' + uuid)
  }
  return documents[uuid]
}
globalThis.game = strict('game', {
  i18n: strict('game.i18n', {
    format: key => key,
    lang: 'en',
    localize: key => key
  }),
  release: strict('game.release', {
    generation: 13
  }),
  settings: strict('game.settings', {
    get: (module, key) => {
      if (typeof settings[key] === 'undefined') {
        throw new Error('Test stub game.settings has no ' + module + '.' + key)
      }
      return settings[key]
    }
  })
})
globalThis.Hooks = strict('Hooks', {
  on: () => {},
  once: () => {}
})
globalThis.ActiveEffect = class {}
globalThis.Actor = class {}
globalThis.Combat = class {
  /**
   * Foundry's own: a combat has started once its round is past 0
   * @returns {boolean}
   */
  get started () {
    return this.round > 0
  }

  /**
   * Foundry's own does nothing
   */
  async _onStartTurn () {}

  /**
   * Foundry's own does nothing
   */
  async _onEndTurn () {}

  /**
   * Foundry's own redraws the tracker, which the tests have none of
   */
  _onDelete () {}
}
globalThis.Item = class {
  /**
   * Foundry prepares the embedded effects here, the tests have none to prepare
   */
  prepareEmbeddedDocuments () {}
}
globalThis.Roll = class {}
globalThis.TokenDocument = class {}
globalThis.foundry = strict('foundry', {
  abstract: strict('foundry.abstract', {
    TypeDataModel: class {
      /**
       * Foundry's own does nothing
       */
      prepareBaseData () {}
    }
  }),
  applications: strict('foundry.applications', {
    api: strict('foundry.applications.api', {
      ApplicationV2: class {
        /**
         * Foundry builds its own render context here, the tests need none of it
         * @returns {object}
         */
        async _prepareContext () {
          return {}
        }

        /**
         * Foundry adds its own render context here, the tests need none of it
         * @param {string} partId
         * @param {object} context
         * @returns {object}
         */
        async _preparePartContext (partId, context) {
          return context
        }

        /**
         * Foundry's own does nothing an application's listeners need
         */
        async _onRender () {}
      },
      DialogV2: class {},
      DocumentSheetV2: class {},
      HandlebarsApplicationMixin: base => class extends base {}
    }),
    apps: strict('foundry.applications.apps', {
      FilePicker: class {}
    }),
    handlebars: strict('foundry.applications.handlebars', {
      renderTemplate: async () => ''
    }),
    sheets: strict('foundry.applications.sheets', {
      ActorSheetV2: class {},
      ItemSheetV2: class {}
    }),
    ux: strict('foundry.applications.ux', {
      TextEditor: strict('foundry.applications.ux.TextEditor', {
        implementation: strict('foundry.applications.ux.TextEditor.implementation', {
          enrichHTML: async value => value
        })
      })
    })
  }),
  canvas: strict('foundry.canvas', {
    placeables: strict('foundry.canvas.placeables', {
      Token: class {}
    })
  }),
  data: strict('foundry.data', {
    fields: strict('foundry.data.fields', {
      BooleanField: class {},
      StringField: class {}
    }),
    regionBehaviors: strict('foundry.data.regionBehaviors', {
      RegionBehaviorType: class {}
    })
  }),
  dice: strict('foundry.dice', {
    terms: strict('foundry.dice.terms', {
      Die: class {}
    })
  }),
  utils: strict('foundry.utils', {
    deepClone: value => structuredClone(value),
    duplicate: value => structuredClone(value),
    // Foundry's escapes these five characters, as common/utils/helpers.mjs does
    escapeHTML: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[c]),
    // Foundry's merges nested objects too, no test passes any
    mergeObject: (original, other) => Object.assign(original, other),
    // Foundry's makes each object on the dotted path that is missing
    setProperty: (object, key, value) => {
      const keys = key.split('.')
      const last = keys.pop()
      keys.reduce((c, k) => (c[k] ??= {}), object)[last] = value
      return true
    }
  })
})
