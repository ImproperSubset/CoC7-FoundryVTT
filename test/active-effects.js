import assert from 'node:assert/strict'

/**
 * Read a dotted path of the object
 * @param {object} object
 * @param {string} path
 * @returns {*}
 */
function getPath (object, path) {
  return path.split('.').reduce((c, k) => c?.[k], object)
}

/**
 * Wait as a change sent to the server does, so other work runs before it is saved
 * @returns {Promise}
 */
export async function serverRoundTrip () {
  await new Promise(resolve => setImmediate(resolve))
}

/**
 * Give a document Foundry's getFlag and setFlag, setFlag merging an object into the one stored once the server has it
 * @param {object} document
 * @returns {object}
 */
export function flagged (document) {
  document.flags ??= {}
  document.getFlag = (scope, key) => getPath(document.flags, scope + '.' + key)
  document.setFlag = async (scope, key, value) => {
    await serverRoundTrip()
    document.flags[scope] ??= {}
    const current = document.flags[scope][key]
    document.flags[scope][key] = (typeof current === 'object' && current !== null && typeof value === 'object' ? { ...current, ...value } : value)
  }
  return document
}

/**
 * An ActiveEffect as Foundry keeps it on an actor
 * @param {object} data
 * @param {string} data.id
 * @param {Array} data.statuses
 * @param {boolean} data.disabled
 * @param {object} data.flags
 * @returns {object}
 */
export function activeEffect ({ id, statuses = [], disabled = false, flags = {}, ...data }) {
  return flagged({ ...data, id, active: !disabled, disabled, statuses: new Set(statuses), flags: structuredClone(flags) })
}

/**
 * Give an actor Foundry's embedded effects: its effects, the statuses of those enabled, and the creation and deletion of effects, each saved once the server has it
 * @param {object} actor
 * @returns {object}
 */
export function withEffects (actor) {
  let next = 0
  Object.defineProperties(actor, {
    // A test may set the effects or statuses it needs in their place
    effects: { value: [], writable: true, configurable: true },
    statuses: { get: () => new Set(actor.effects.filter(e => e.active).flatMap(e => [...e.statuses])), configurable: true },
    createEmbeddedDocuments: {
      value: async (type, data) => {
        assert.equal(type, 'ActiveEffect')
        await serverRoundTrip()
        const created = data.map(effect => activeEffect({ ...effect, id: 'effect' + (++next), parent: actor }))
        actor.effects.push(...created)
        return created
      },
      writable: true
    },
    deleteEmbeddedDocuments: {
      value: async (type, ids) => {
        assert.equal(type, 'ActiveEffect')
        await serverRoundTrip()
        actor.effects = actor.effects.filter(e => !ids.includes(e.id))
      },
      writable: true
    }
  })
  return actor
}
