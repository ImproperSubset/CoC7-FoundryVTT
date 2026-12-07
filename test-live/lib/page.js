/**
 * Install the live tests' helper as globalThis.liveTest in the page it runs in, the Keeper's or a player's. It crosses into each page as source text, so it uses nothing from this module.
 */
export function installLiveTest () {
  if (globalThis.liveTest) {
    return
  }
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  globalThis.liveTest = {
    // The fixed dice: the real CONFIG.Dice.randomUniform while dice are fixed, the faces still to draw, those drawn
    saved: null,
    given: [],
    queue: [],
    drawn: [],
    // Every notification shown in this page since the last clearNotes
    notes: [],

    /**
     * Fix the dice this page rolls next: each pair is a die's faces and the face it is to show, in the order the dice are drawn. A die drawn beyond them throws, so no roll falls back to chance unseen
     * @param {Array} pairs [[faces, face], ...]
     */
    fixDice (pairs) {
      if (this.saved) {
        throw new Error('The dice are already fixed in this page')
      }
      const configuration = game.settings.get('core', 'diceConfiguration') ?? {}
      if (Object.values(configuration).some(method => method)) {
        throw new Error('core.diceConfiguration sets a fulfilment method: ' + JSON.stringify(configuration))
      }
      this.given = pairs.map(([faces, face]) => [faces, face])
      // A face shows as Math.ceil((1 - r) * faces), so r is taken from the middle of the face's interval
      this.queue = pairs.map(([faces, face]) => 1 - (face - 0.5) / faces)
      this.drawn = []
      this.saved = CONFIG.Dice.randomUniform
      CONFIG.Dice.randomUniform = () => {
        if (this.queue.length === 0) {
          throw new Error('A die was drawn beyond the faces the scenario gave')
        }
        this.drawn.push(this.given[this.drawn.length])
        return this.queue.shift()
      }
    },

    /**
     * Put the real random source back
     * @returns {object|null} { given, drawn, left }, null where the dice were not fixed
     */
    releaseDice () {
      if (!this.saved) {
        return null
      }
      CONFIG.Dice.randomUniform = this.saved
      this.saved = null
      return { given: this.given, drawn: this.drawn, left: this.queue.length }
    },

    /**
     * Is the random source the real one
     * @returns {boolean}
     */
    diceAreReal () {
      return this.saved === null && CONFIG.Dice.randomUniform === foundry.dice.MersenneTwister.random
    },

    /**
     * Record each notification this page shows
     */
    watchNotes () {
      const notifications = ui.notifications
      const notify = notifications.notify.bind(notifications)
      notifications.notify = (message, type, options) => {
        this.notes.push({ type, message: String(message) })
        return notify(message, type, options)
      }
    },

    /**
     * The notifications shown since the last call
     * @returns {Array}
     */
    takeNotes () {
      const notes = this.notes
      this.notes = []
      return notes
    },

    /**
     * Call fn until it returns a truthy value, and resolve to that value
     * @param {Function} fn
     * @param {number} seconds
     * @returns {Promise<*>}
     */
    async waitFor (fn, seconds = 10) {
      const end = Date.now() + seconds * 1000
      while (Date.now() < end) {
        const value = await fn()
        if (value) {
          return value
        }
        await pause(50)
      }
      throw new Error('Timed out after ' + seconds + ' s waiting for ' + fn.toString())
    },

    /**
     * Click a chat card's control in this page's chat log, as a person would, once it is shown and enabled
     * @param {string} messageId
     * @param {string} selector the control within the card, such as button[data-action="deal-range-damage"]
     * @param {object} options
     * @param {boolean} options.shiftKey
     * @returns {Promise<string>} the control's text
     */
    async clickCard (messageId, selector, { shiftKey = false } = {}) {
      const control = await this.waitFor(() => [...document.querySelectorAll('#chat .chat-message[data-message-id="' + messageId + '"] ' + selector)].find(element => !element.disabled), 10)
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey })
      if (this.pinnedControls.includes(control.dataset.action)) {
        Object.defineProperty(event, 'currentTarget', { value: control })
      }
      control.dispatchEvent(event)
      return control.textContent.trim()
    },

    // The card controls whose handler reads event.currentTarget after an await, which a click dispatched from page code has cleared by then, as a person's click would not (from memory of the DOM spec, not checked). Their listener is on the control itself, so the click is dispatched with currentTarget pinned to it.
    pinnedControls: [
      // The ranged card's shot mode buttons, Multi. Shots among them
      'toggleValue',
      // The ranged card's Shoot button in multiple shots mode
      'range-initiator-shoot'
    ],

    /**
     * Click a control on an actor's sheet, opening the sheet first
     * @param {string} actorUuid
     * @param {string} selector
     * @param {object} options
     * @param {boolean} options.shiftKey
     * @returns {Promise<string>} the control's text
     */
    async clickSheet (actorUuid, selector, { shiftKey = false } = {}) {
      const actor = await fromUuid(actorUuid)
      await actor.sheet.render({ force: true })
      const control = await this.waitFor(() => actor.sheet.element?.querySelector(selector), 10)
      control.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey }))
      return control.textContent.trim()
    },

    /**
     * Pick an actor in the actor picker the system opens when a roll could be for more than one of the user's actors, as a person would: click it, then Pick
     * @param {string} uuid the actor's, or its token's where it has one on the canvas
     */
    async pickActor (uuid) {
      const option = await this.waitFor(() => document.querySelector('.actor-picker [data-action="actorPicked"][data-document-uuid="' + uuid + '"]'), 10)
      option.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      const picked = await this.waitFor(() => document.querySelector('.actor-picker .picked[data-document-uuid="' + uuid + '"]'), 10)
      const button = picked.closest('.application').querySelector('button[data-action="pick"]')
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    },

    /**
     * Close every sheet this page has open
     */
    async closeSheets () {
      for (const application of [...foundry.applications.instances.values()]) {
        if (application.document && application.rendered) {
          await application.close()
        }
      }
    },

    /**
     * Target exactly these tokens in this page, as the canvas's targeting does. Entered below the control: a person targets by a key or click on the canvas, which a page event does not reach, so the token's own setTarget is called, as that targeting calls it
     * @param {Array} tokenIds
     * @returns {int} how many tokens are targeted
     */
    target (tokenIds) {
      for (const token of [...game.user.targets]) {
        token.setTarget(false, { releaseOthers: false })
      }
      for (const id of tokenIds) {
        canvas.tokens.get(id).setTarget(true, { releaseOthers: false })
      }
      return game.user.targets.size
    },

    /**
     * Run each scenario in the Keeper's page, each under a time limit, a failure recorded without stopping those after it
     * @param {Array} scenarios [[name, fn], ...], fn given the scenario's context
     * @param {object} options
     * @param {Array} options.players the players logged in
     * @param {Function} options.asUser fvtt js's asUser
     * @param {Function} options.waitFor fvtt js's waitFor
     * @param {number} options.limit seconds a scenario may take
     * @returns {Promise<object>} what each scenario saw, keyed by name
     */
    async runScenarios (scenarios, { players, asUser, waitFor, limit }) {
      const pages = ['Keeper', ...players]
      const inPage = (page, fn, ...args) => (page === 'Keeper' ? fn(...args) : asUser(page, fn, ...args))
      const results = {}
      for (const [name, scenario, { drawing = false } = {}] of scenarios) {
        const result = { value: null, error: null, dice: [], errors: [], notes: {} }
        const made = { actors: [], combats: [], messages: new Set(game.messages.map(m => m.id)) }
        const release = async page => {
          const record = await inPage(page, () => globalThis.liveTest.releaseDice())
          if (record) {
            result.dice.push({ page, ...record })
          }
        }
        const t = {
          players,
          asUser,
          waitFor,
          inPage,

          /**
           * Fix the dice of a page, 'Keeper' or a player's name
           * @param {string} page
           * @param {Array} pairs
           * @returns {Promise}
           */
          dice: (page, pairs) => inPage(page, pairs => globalThis.liveTest.fixDice(pairs), pairs),

          /**
           * Put back the real dice of a page, recording what was drawn
           * @param {string} page
           */
          rolled: release,

          /**
           * Make an actor of the scenario's own from a base actor, with a token on the active scene where given; it is deleted when the scenario ends
           * @param {string} baseName
           * @param {object} options
           * @param {string} options.name
           * @param {object|null} options.at { x, y } in grid squares
           * @param {object} options.changes
           * @returns {Promise<Document>}
           */
          spawn: async (baseName, { name, at = null, changes = {} } = {}) => {
            const base = game.actors.find(a => a.name === baseName && a.getFlag('CoC7', 'liveTestBase'))
            if (!base) {
              throw new Error('No base actor ' + baseName)
            }
            const data = base.toObject()
            delete data._id
            data.name = name
            foundry.utils.setProperty(data, 'flags.CoC7.liveTestBase', null)
            foundry.utils.mergeObject(data, changes)
            const actor = await Actor.implementation.create(data)
            made.actors.push(actor.id)
            if (at) {
              const scene = game.scenes.active
              const tokenData = (await actor.getTokenDocument({ x: at.x * scene.grid.size, y: at.y * scene.grid.size, actorLink: true })).toObject()
              await scene.createEmbeddedDocuments('Token', [tokenData])
            }
            return actor
          },

          /**
           * A combat of the scenario's own on the active scene, deleted when the scenario ends
           * @param {Array} actors in turn order, the first acting first
           * @returns {Promise<Document>}
           */
          combat: async actors => {
            const scene = game.scenes.active
            const combat = await Combat.implementation.create({ scene: scene.id })
            made.combats.push(combat.id)
            const tokens = actors.map(actor => scene.tokens.find(t => t.actorId === actor.id))
            await combat.createEmbeddedDocuments('Combatant', tokens.map((token, index) => ({ tokenId: token.id, sceneId: scene.id, actorId: token.actorId, initiative: 100 - index })))
            return combat
          },

          /**
           * Wait for a chat message made since the scenario began that passes the test
           * @param {Function} test given the message
           * @param {number} seconds
           * @returns {Promise<Document>}
           */
          newMessage: (test, seconds = 10) => waitFor(() => game.messages.find(m => !made.messages.has(m.id) && test(m)), seconds),

          /**
           * The chat messages made since the scenario began that pass the test
           * @param {Function} test
           * @returns {Array}
           */
          newMessages: test => game.messages.filter(m => !made.messages.has(m.id) && test(m)),

          /**
           * Mark the messages now in chat as old, so newMessage looks only after this point
           */
          markMessages: () => {
            for (const message of game.messages) {
              made.messages.add(message.id)
            }
          },

          /**
           * Click a chat card's control in a page, 'Keeper' or a player's name
           * @param {string} page
           * @param {string} messageId
           * @param {string} selector
           * @param {object} options
           * @param {boolean} options.shiftKey
           * @returns {Promise<string>}
           */
          clickCard: (page, messageId, selector, { shiftKey = false } = {}) => inPage(page, ({ messageId, selector, shiftKey }) => globalThis.liveTest.clickCard(messageId, selector, { shiftKey }), { messageId, selector, shiftKey }),

          /**
           * Give an actor an item from a compendium, as a drop on its sheet adds it
           * @param {Document} actor
           * @param {string} pack
           * @param {string} id
           * @returns {Promise<Document>}
           */
          giveFromPack: async (actor, pack, id) => {
            const source = await game.packs.get(pack).getDocument(id)
            await actor.createEmbeddedDocuments('Item', [source.toObject()])
            return actor.items.find(i => i.name === source.name && i.type === source.type)
          },

          /**
           * A ranged attack as the players and the Keeper make it: the attacker's page targets the targets' tokens, clicks the weapon on the actor's sheet, picks multiple shots and shoots where more than one shot is asked, and rolls the card with its dice; where damageDice is given it rolls damage, and where keeperDice is given the Keeper deals it with those dice fixed in the Keeper's page, left fixed for what the hit rolls there
           * @param {object} options
           * @param {string} options.page who attacks, 'Keeper' or a player's name
           * @param {Document} options.attacker
           * @param {Document} options.weapon
           * @param {Array} options.targets actors, each with a token on the active scene
           * @param {int} options.shots
           * @param {Array} options.attackDice
           * @param {Array|null} options.damageDice
           * @param {Array|null} options.keeperDice
           * @param {boolean} options.holdDice leave the attack's dice fixed after the roll, for what the roll's own scripts draw in the attacker's page
           * @returns {Promise<Document>} the attack's card
           */
          shoot: async ({ page, attacker, weapon, targets, shots = 1, attackDice, damageDice = null, keeperDice = null, holdDice = false }) => {
            const scene = game.scenes.active
            const tokenIds = targets.map(actor => scene.tokens.find(token => token.actorId === actor.id).id)
            const before = new Set(game.messages.map(m => m.id))
            await inPage(page, async ({ tokenIds, actorUuid, weaponUuid }) => {
              globalThis.liveTest.target(tokenIds)
              await globalThis.liveTest.clickSheet(actorUuid, '.item[data-item-uuid="' + weaponUuid + '"] .weapon-name.rollable')
            }, { tokenIds, actorUuid: attacker.uuid, weaponUuid: weapon.uuid })
            const card = await waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7ChatCombatRanged' && m.flags.CoC7.load.itemUuid === weapon.uuid))
            const load = () => game.messages.get(card.id).flags.CoC7.load
            const click = selector => inPage(page, ({ messageId, selector }) => globalThis.liveTest.clickCard(messageId, selector), { messageId: card.id, selector })
            if (shots > 1) {
              await click('[data-action="toggleValue"][data-set="multipleShots"]')
              await waitFor(() => load().multipleShots)
              for (let shot = 1; shot <= shots; shot++) {
                await click('[data-action="range-initiator-shoot"]')
                await waitFor(() => load().shots.length === shot)
              }
            }
            await inPage(page, pairs => globalThis.liveTest.fixDice(pairs), attackDice)
            await click('[data-action="range-initiator-roll"]')
            await waitFor(() => load().weaponRolled)
            if (!holdDice) {
              await release(page)
            }
            if (damageDice) {
              await inPage(page, pairs => globalThis.liveTest.fixDice(pairs), damageDice)
              await click('[data-action="roll-range-damage"]')
              await waitFor(() => load().damageRolled)
              await release(page)
            }
            if (keeperDice) {
              globalThis.liveTest.fixDice(keeperDice)
              await globalThis.liveTest.clickCard(card.id, '[data-action="deal-range-damage"]')
              await waitFor(() => load().damageDealt)
            }
            return game.messages.get(card.id)
          }
        }
        /**
         * The range most scenarios use: a shooter of the scenario's own, from Live Shooter, holding the hh-items pack's Flame Pistol, and a target of its own five squares away, inside the pistol's base range of 15 yards and outside point blank
         * @param {object} options
         * @param {string} options.target the base actor the target is made from
         * @param {object} options.shooterChanges
         * @param {object} options.targetChanges
         * @returns {Promise<object>} { shooter, target, pistol }
         */
        t.range = async ({ target = 'Live Target', shooterChanges = {}, targetChanges = {} } = {}) => {
          const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 2, y: 2 }, changes: shooterChanges })
          const victim = await t.spawn(target, { name: 'Target', at: { x: 7, y: 2 }, changes: targetChanges })
          const pistol = await t.giveFromPack(shooter, 'CoC7.hh-items', 'hhFlamePistol001')
          await t.recordScripts(pistol)
          return { shooter, target: victim, pistol }
        }

        /**
         * Give a weapon an Effect Macro script of its own that records each event the weapon's scripts are called with, in liveTestSeen in the page it runs in; a check's result reaches the scripts once Burn has handled it, so its record shows that handling is done
         * @param {Document} weapon
         * @returns {Promise<Array>}
         */
        t.recordScripts = weapon => weapon.createEmbeddedDocuments('ActiveEffect', [{
          name: 'Live test recorder',
          transfer: false,
          disabled: false,
          flags: { effectmacro: { never: { script: 'globalThis.liveTestSeen ??= []; globalThis.liveTestSeen.push({ event: this.event, callbackContext: this.callbackContext ?? null, messageId: this.messageId ?? null, isSuccess: this.isSuccess ?? null, damage: this.damage ?? null })' } } }
        }])

        /**
         * Wait until a page's weapon scripts have been called with a card's result count times, so Burn has handled each report
         * @param {string} page
         * @param {string} messageId
         * @param {int} count
         * @returns {Promise<Array>} the records of that card
         */
        t.reported = (page, messageId, count) => inPage(page, ({ messageId, count }) => globalThis.liveTest.waitFor(() => {
          const records = (globalThis.liveTestSeen ?? []).filter(s => s.event === 'check result' && s.messageId === messageId)
          return (records.length >= count ? records : null)
        }), { messageId, count })

        /**
         * Wait for Burn to have handled a Luck card's result: the weapon's scripts, which run once Burn is done, called with that result in the page that ran the callback
         * @param {Document} actor
         * @param {string} messageId
         * @param {string} result 'success' or 'failure'
         * @param {string} page where the callback runs: the roller's page where its user owns the weapon, otherwise the Keeper's
         * @returns {Promise<object|null>} the actor's burnResults record of the card
         */
        t.burnResult = async (actor, messageId, result, page = 'Keeper') => {
          await inPage(page, ({ messageId, isSuccess }) => globalThis.liveTest.waitFor(() => (globalThis.liveTestSeen ?? []).some(s => s.event === 'check result' && s.messageId === messageId && s.isSuccess === isSuccess)), { messageId, isSuccess: result === 'success' })
          return game.actors.get(actor.id)?.getFlag('CoC7', 'burnResults')?.[messageId] ?? null
        }

        /**
         * The Keeper adds one bonus die to a check card with the card's own button, the die's tens fixed; a bonus die keeps the lower tens, so it can turn a failure into a success, or report the same result again
         * @param {string} messageId
         * @param {int} face the bonus die's tens face, 10 for 00
         */
        t.keeperBonusDie = async (messageId, face) => {
          globalThis.liveTest.fixDice([[10, face]])
          await globalThis.liveTest.clickCard(messageId, '[data-action="bonus"][data-quantity="1"]')
          await waitFor(() => globalThis.liveTest.queue.length === 0)
          await release('Keeper')
        }

        /**
         * The Keeper rolls an NPC's Luck for Burn through requestBurnLuck, the dice fixed in the Keeper's page as a failure, and waits until Burn has handled it
         * @param {Document} target
         * @param {Document} weapon
         * @param {int} amount the first burn
         * @returns {Promise<object>} { card, record }, the Luck card and the target's burnResults record of it
         */
        t.burnLuckFailure = async (target, weapon, amount) => {
          // 82 against the NPC's Luck 40, a failure
          await t.dice('Keeper', [[10, 8], [10, 2]])
          await game.CoC7.requestBurnLuck({ actor: target, weapon, amount })
          const card = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-' + amount + '-' + target.uuid)
          const record = await t.burnResult(target, card.id, 'failure')
          await t.rolled('Keeper')
          return { card, record }
        }

        /**
         * Set the target alight, then start a combat of the shooter and the target, the shooter's turn first
         * @param {Document} shooter
         * @param {Document} target
         * @param {int} amount the first burn
         * @returns {Promise<object>} { combat, hp }, hp reading the target's hit points
         */
        t.burningCombat = async (shooter, target, amount) => {
          await game.CoC7.setAlight(game.actors.get(target.id), amount)
          const combat = await t.combat([shooter, target])
          await combat.startCombat()
          return { combat, hp: () => game.actors.get(target.id).system.attribs.hp.value }
        }

        /**
         * The enabled effects with Foundry's burning status on an actor
         * @param {Document} actor
         * @returns {Array} each { id, name, img, statuses, burn }
         */
        t.fires = actor => game.actors.get(actor.id).effects.filter(e => e.active && e.statuses.has('burning')).map(e => ({ id: e.id, name: e.name, img: e.img, statuses: [...e.statuses], burn: e.getFlag('CoC7', 'burn') ?? null }))

        /**
         * The Luck cards made since the scenario began, oldest first
         * @returns {Array}
         */
        t.luckCards = () => t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.key === 'lck').sort((a, b) => a.timestamp - b.timestamp)

        const startedFrom = new Set(made.messages)
        try {
          for (const page of pages) {
            if (drawing) {
              await inPage(page, () => canvas.app.ticker.start())
            }
            if (!await inPage(page, () => globalThis.liveTest.diceAreReal())) {
              throw new Error('The scenario started with the dice of ' + page + ' replaced')
            }
            await inPage(page, () => globalThis.liveTest.takeNotes())
            await inPage(page, () => { delete globalThis.liveTestSeen })
          }
          let timer
          result.value = await Promise.race([
            scenario(t),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('The scenario took longer than ' + limit + ' s')), limit * 1000)
            })
          ]).finally(() => clearTimeout(timer))
        } catch (err) {
          result.error = String(err?.stack ?? err)
        }
        // Each page's drawing stopped again and its canvas animations ended, whatever the scenario did. The ticker never starts itself again, as its autoStart is off, so a scenario that did not ask for drawing and ends with it running started it, and fails. A canvas animation advances only on the ticker, so one awaited with the drawing stopped never settles, and a scenario that hangs or fails is told which were left waiting
        for (const page of pages) {
          try {
            const left = await inPage(page, async () => {
              const { CanvasAnimation } = foundry.canvas.animation
              const found = { running: canvas.app.ticker.started, waiting: Reflect.ownKeys(CanvasAnimation.animations).map(String) }
              canvas.app.ticker.stop()
              await CanvasAnimation.terminateAll()
              return found
            })
            if (left.running && !drawing) {
              result.error = (result.error ? result.error + '\n' : '') + 'The drawing was running in ' + page + ' when the scenario ended; a scenario that needs drawing gives { drawing: true }'
            }
            if (result.error && left.waiting.length && !drawing) {
              result.error += '\nCanvas animations left waiting in ' + page + ', which advance only while drawing: ' + left.waiting.join(', ') + '; a scenario that waits on one gives { drawing: true }'
            }
          } catch (err) {
            result.error = (result.error ? result.error + '\n' : '') + 'Stopping the drawing in ' + page + ': ' + String(err?.stack ?? err)
          }
        }
        // Each page's dice put back and its notifications read, whatever the scenario did
        for (const page of pages) {
          try {
            await release(page)
            await inPage(page, () => globalThis.liveTest.closeSheets())
            result.notes[page] = await inPage(page, () => globalThis.liveTest.takeNotes())
            result.errors.push(...result.notes[page].filter(n => n.type === 'error').map(n => page + ': ' + n.message))
          } catch (err) {
            result.error = (result.error ? result.error + '\n' : '') + 'Cleanup in ' + page + ': ' + String(err?.stack ?? err)
          }
        }
        // What the scenario made is removed, so the next scenario starts from the base world
        try {
          await Combat.implementation.deleteDocuments(made.combats.filter(id => game.combats.has(id)))
          const scene = game.scenes.active
          await scene.deleteEmbeddedDocuments('Token', scene.tokens.filter(t => made.actors.includes(t.actorId)).map(t => t.id))
          await Actor.implementation.deleteDocuments(made.actors.filter(id => game.actors.has(id)))
          await ChatMessage.implementation.deleteDocuments(game.messages.filter(m => !startedFrom.has(m.id)).map(m => m.id))
        } catch (err) {
          result.error = (result.error ? result.error + '\n' : '') + 'Cleanup: ' + String(err?.stack ?? err)
        }
        results[name] = result
      }
      return results
    }
  }
  globalThis.liveTest.watchNotes()
}
