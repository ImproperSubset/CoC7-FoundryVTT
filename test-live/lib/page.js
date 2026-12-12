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
     * Record in liveTestHooks, in this page, each weaponHitCoC7 and weaponFumbleCoC7 this page calls, as the hook's context gives it; the mark is what a recordEvents script set on its this, so a record with it shows the hook was given the scripts' own object
     */
    listenHooks () {
      this.unlistenHooks()
      globalThis.liveTestHooks = []
      this.hookIds = ['weaponHitCoC7', 'weaponFumbleCoC7'].map(hook => [hook, Hooks.on(hook, context => globalThis.liveTestHooks.push({
        hook,
        event: context.event,
        attacker: context.attacker?.name ?? null,
        target: context.target?.name ?? null,
        weapon: context.weapon?.id ?? null,
        damage: context.damage ?? null,
        isCritical: context.isCritical ?? null,
        mark: context.liveTestMark ?? null
      }))])
    },

    /**
     * Remove the listeners listenHooks set
     */
    unlistenHooks () {
      for (const [hook, id] of this.hookIds ?? []) {
        Hooks.off(hook, id)
      }
      this.hookIds = []
    },

    /**
     * What this page has recorded so far: each weapon script recordEvents gave a weapon, and each weapon hook; a copy, as a player's page's comes as JSON, so a record read in the Keeper's page does not grow after it is read
     * @returns {object} { events, hooks }
     */
    seen () {
      return foundry.utils.deepClone({ events: globalThis.liveTestEvents ?? [], hooks: globalThis.liveTestHooks ?? [] })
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
     * Mark each chat card this page draws with the modified time of the message data it was drawn from, so a read of the card can wait for the drawing of the data it reads: Foundry draws a card's update after the message data has changed
     */
    markDrawn () {
      this.drawnHook ??= Hooks.on('renderChatMessageHTML', (message, html) => {
        html.dataset.liveTestDrawn = String(message._stats.modifiedTime)
      })
    },

    /**
     * Wait until every copy of a card this page shows, in the chat log and the chat notifications, is drawn from its message's data as of the modified time given, or later
     * @param {string} messageId
     * @param {number} modifiedTime the message's _stats.modifiedTime the drawing is to have reached
     * @returns {Promise<boolean>}
     */
    cardDrawn (messageId, modifiedTime) {
      return this.waitFor(() => {
        const copies = [...document.querySelectorAll('.chat-message[data-message-id="' + messageId + '"]')]
        return copies.length > 0 && copies.every(copy => Number(copy.dataset.liveTestDrawn) >= modifiedTime)
      })
    },

    /**
     * Open the sidebar on its chat tab, so a chat card's shown copy is the chat log's, which stays, and not a notification's, which fades
     */
    showChat () {
      ui.sidebar.expand()
      ui.sidebar.changeTab('chat', 'primary')
    },

    /**
     * Render an actor's sheet in front of every other window and inside the viewport, clear of the sidebar, so a real click reaches its controls
     * @param {string} actorUuid
     * @returns {Promise<string>} a selector for the sheet's own element
     */
    async showSheet (actorUuid) {
      const actor = await fromUuid(actorUuid)
      const sheet = actor.sheet
      await sheet.render({ force: true })
      await this.waitFor(() => sheet.rendered && sheet.element)
      sheet.bringToFront()
      const room = ui.sidebar.element.getBoundingClientRect().left
      const box = sheet.element.getBoundingClientRect()
      if (box.right > room || box.bottom > window.innerHeight || box.left < 0 || box.top < 0) {
        sheet.setPosition({ left: Math.max(0, room - box.width), top: 0, height: Math.min(box.height, window.innerHeight) })
      }
      return '[id="' + sheet.element.id + '"]'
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
     * Target exactly these tokens in this page, as the canvas's targeting does. Entered below the control: a person targets by a key or click on the canvas, which fvtt js does not click, so the token's own setTarget is called, as that targeting calls it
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
     * The context every scenario is given, with the Keeper connected or not: the pages, the dice, and the real inputs, clicks, typing, keys, choices and files, each made from the code's own page by fvtt js's clickAs, fillAs, pressAs, selectAs and setFilesAs
     * @param {object} options
     * @param {string|null} options.keeper the Keeper's user name, null in a call with no Keeper
     * @param {Array} options.players the players logged in
     * @param {Function} options.asUser fvtt js's asUser
     * @param {Function} options.waitFor fvtt js's waitFor
     * @param {object} options.inputs fvtt js's clickAs, fillAs, pressAs, selectAs and setFilesAs
     * @param {object} options.result the scenario's result, whose dice record each page's dice
     * @returns {object}
     */
    context ({ keeper, players, asUser, waitFor, inputs, result }) {
      const noKeeper = page => new Error('No Keeper is connected in this call, so there is no page ' + page)
      const inPage = (page, fn, ...args) => {
        if (page !== 'Keeper') {
          return asUser(page, fn, ...args)
        }
        if (!keeper) {
          throw noKeeper(page)
        }
        return fn(...args)
      }
      /**
       * The user whose page fvtt js's inputs act in, for a page, 'Keeper' or a player's name
       * @param {string} page
       * @returns {string}
       */
      const user = page => {
        if (page !== 'Keeper') {
          return page
        }
        if (!keeper) {
          throw noKeeper(page)
        }
        return keeper
      }
      /**
       * Make a real click in a page, 'Keeper' or a player's name, never forced: a control not shown, covered or matched more than once is refused, naming the selector
       * @param {string} page
       * @param {string} selector a Playwright selector
       * @param {object} options
       * @param {boolean} options.shiftKey
       * @param {boolean} options.altKey
       * @param {boolean} options.right a right click
       * @param {boolean} options.double a double click, two clicks as a person makes them in haste
       * @returns {Promise}
       */
      const click = async (page, selector, { shiftKey = false, altKey = false, right = false, double = false } = {}) => {
        const modifiers = [...(shiftKey ? ['Shift'] : []), ...(altKey ? ['Alt'] : [])]
        await inputs.clickAs(user(page), selector, { ...(modifiers.length ? { modifiers } : {}), ...(right ? { button: 'right' } : {}), ...(double ? { clickCount: 2 } : {}) })
      }
      const release = async page => {
        const record = await inPage(page, () => globalThis.liveTest.releaseDice())
        if (record) {
          result.dice.push({ page, ...record })
        }
      }
      const pages = (keeper ? ['Keeper', ...players] : players)
      const t = {
        players,
        asUser,
        waitFor,
        inPage,
        click,

        /**
         * Type text into a field in a page, 'Keeper' or a player's name, as a person types it: a trusted input event and no change, which comes when the field is left, as by press(page, selector, 'Tab')
         * @param {string} page
         * @param {string} selector a Playwright selector
         * @param {string} value
         * @returns {Promise}
         */
        fill: (page, selector, value) => inputs.fillAs(user(page), selector, value),

        /**
         * Press a key on an element in a page, 'Keeper' or a player's name, focused first, such as 'Tab' to leave a field
         * @param {string} page
         * @param {string} selector a Playwright selector
         * @param {string} key
         * @returns {Promise}
         */
        press: (page, selector, key) => inputs.pressAs(user(page), selector, key),

        /**
         * Choose an option of a select in a page, 'Keeper' or a player's name
         * @param {string} page
         * @param {string} selector a Playwright selector
         * @param {string|object} values a value or label, or { value }, { label } or { index }
         * @returns {Promise<Array>} the values chosen
         */
        select: (page, selector, values) => inputs.selectAs(user(page), selector, values),

        /**
         * Give a file input files in a page, 'Keeper' or a player's name, as a person picks them in the file chooser
         * @param {string} page
         * @param {string} selector a Playwright selector
         * @param {object|Array} files { name, mimeType, text }, or a list of them
         * @returns {Promise}
         */
        setFiles: (page, selector, files) => inputs.setFilesAs(user(page), selector, files),

        /**
         * What every page recorded of the weapon scripts recordEvents gave and the weapon hooks, keyed by page
         * @returns {Promise<object>} { page: { events, hooks } }
         */
        seen: async () => Object.fromEntries(await Promise.all(pages.map(async page => [page, await inPage(page, () => globalThis.liveTest.seen())]))),

        /**
         * Wait until a page has recorded at least count weapon script events passing the test
         * @param {string} page
         * @param {int} count
         * @param {object} match fields each record must hold, such as { event: 'hit' }
         * @returns {Promise<Array>} the records that match
         */
        waitEvents: (page, count, match = {}) => inPage(page, ({ count, match }) => globalThis.liveTest.waitFor(() => {
          const records = globalThis.liveTest.seen().events.filter(e => Object.entries(match).every(([k, v]) => e[k] === v))
          return (records.length >= count ? records : null)
        }), { count, match }),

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
         * Click a chat card's control in a page, 'Keeper' or a player's name: its shown copy, the chat log's, since a card is in the chat log and the chat notifications at once
         * @param {string} page
         * @param {string} messageId
         * @param {string} selector the control within the card, such as button[data-action="deal-range-damage"]
         * @param {object} options
         * @param {boolean} options.shiftKey
         * @returns {Promise}
         */
        clickCard: (page, messageId, selector, options = {}) => click(page, '.chat-message[data-message-id="' + messageId + '"] ' + selector + ' >> visible=true', options),

        /**
         * Wait until a page has drawn a chat card from its message's data as this page now has it, so what the card shows is read from that data, not from the drawing before
         * @param {string} page
         * @param {string} messageId
         * @returns {Promise}
         */
        drawn: (page, messageId) => inPage(page, ([id, time]) => globalThis.liveTest.cardDrawn(id, time), [messageId, game.messages.get(messageId)._stats.modifiedTime]),

        /**
         * What a page shows of a chat card's controls, once it has drawn the card's data as this page has it: for each, whether it is there and whether it is disabled
         * @param {string} page
         * @param {string} messageId
         * @param {object} selectors { name: selector within the card }
         * @returns {Promise<object>} { name: 'open', 'disabled' or 'none' }
         */
        controls: async (page, messageId, selectors) => {
          await t.drawn(page, messageId)
          return inPage(page, ([id, selectors]) => Object.fromEntries(Object.entries(selectors).map(([name, selector]) => {
            const element = document.querySelector('#chat .chat-message[data-message-id="' + id + '"] ' + selector)
            return [name, (element ? (element.disabled ? 'disabled' : 'open') : 'none')]
          })), [messageId, selectors])
        },

        /**
         * Click a control on an actor's sheet in a page, the sheet opened and brought to the front first
         * @param {string} page
         * @param {Document|object} actor anything with the actor's uuid
         * @param {string} selector the control within the sheet
         * @param {object} options
         * @param {boolean} options.shiftKey
         * @returns {Promise}
         */
        clickSheet: async (page, actor, selector, options = {}) => {
          const sheet = await inPage(page, uuid => globalThis.liveTest.showSheet(uuid), actor.uuid)
          await click(page, sheet + ' ' + selector, options)
        },

        /**
         * Close an actor's sheet in a page by a click on its close control, as a person clears it from over the chat
         * @param {string} page
         * @param {object} actor
         * @returns {Promise}
         */
        closeSheet: async (page, actor) => {
          const sheet = await inPage(page, uuid => globalThis.liveTest.showSheet(uuid), actor.uuid)
          await click(page, sheet + ' header [data-action="close"]')
          await inPage(page, selector => globalThis.liveTest.waitFor(() => !document.querySelector(selector)), sheet)
        },

        /**
         * Open a chat card's roll breakdown in a page, as a person clicks the roll to show it, where it is not open already; a check card's buttons are inside it
         * @param {string} page
         * @param {string} messageId
         * @returns {Promise}
         */
        expandRoll: async (page, messageId) => {
          // The card's own roll, not the roll of a cost it spent, shown after the cost's table
          const roll = '[data-action="expandRoll"]:not(.coc7-table ~ [data-action="expandRoll"])'
          const expanded = await inPage(page, ([id, roll]) => globalThis.liveTest.waitFor(() => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] ' + roll)).then(element => element.classList.contains('expanded')), [messageId, roll])
          if (!expanded) {
            await click(page, '.chat-message[data-message-id="' + messageId + '"] ' + roll + ' >> visible=true')
          }
        },

        /**
         * A message's rolls, as the Keeper's page has them, each as formula=total, the formula in lower case without spaces, so a d100 reads 1dt+1d10
         * @param {string} messageId
         * @returns {Array<string>}
         */
        rollsOf: messageId => game.messages.get(messageId).rolls.map(roll => roll.formula.toLowerCase().replace(/\s+/g, '') + '=' + roll.total),

        /**
         * What a page shows of a development result: its title, the lines that say what it means, and each dice block, a check card's or Foundry's, opened with a click on its total, as a person opens it, and closed again
         * @param {string} page
         * @param {string} messageId
         * @returns {Promise<object>} { title, lines, blocks }, each block { shown, kind, formula, faces }: its total, its total's colour classes, and the formula and each die's face the opened block shows
         */
        resultShown: async (page, messageId) => {
          const card = '#chat .chat-message[data-message-id="' + messageId + '"] '
          await t.drawn(page, messageId)
          const { title, lines, count } = await inPage(page, card => ({
            title: document.querySelector(card + '.flavor-text')?.textContent.trim() ?? '',
            lines: [...document.querySelectorAll(card + ':is(.coc7-upgrade-success, .coc7-upgrade-failed, .message-content > .coc7-chat-gap)')].map(line => line.textContent.trim()),
            count: document.querySelectorAll(card + '.dice-roll').length
          }), card)
          const blocks = []
          for (let nth = 0; nth < count; nth++) {
            const total = card + '.dice-roll >> nth=' + nth + ' >> .dice-total'
            await click(page, total)
            blocks.push(await inPage(page, ([card, nth]) => globalThis.liveTest.waitFor(() => {
              const block = document.querySelectorAll(card + '.dice-roll')[nth]
              if (!block?.classList.contains('expanded')) {
                return null
              }
              const total = block.querySelector('.dice-total')
              return {
                shown: total.textContent.trim(),
                kind: [...total.classList].filter(name => name !== 'dice-total').join(' '),
                formula: [...block.querySelectorAll('.part-formula')].map(element => element.textContent.trim()),
                faces: [...block.querySelectorAll('.dice-rolls .roll')].map(element => element.textContent.trim())
              }
            }), [card, nth]))
            await click(page, total)
            await inPage(page, ([card, nth]) => globalThis.liveTest.waitFor(() => !document.querySelectorAll(card + '.dice-roll')[nth]?.classList.contains('expanded')), [card, nth])
          }
          return { title, lines, blocks }
        },

        /**
         * Click a number shown as core's inline result of its roll in a chat message, as a person clicks it to see its dice, and read what it then shows
         * @param {string} page
         * @param {string} messageId
         * @param {int} nth which of the message's inline results Dice So Nice is told to leave, in the order the chat log shows them
         * @returns {Promise<object>} { shown, formula, faces }: the number shown, and the formula and each die's face the opened result shows
         */
        anchorDice: async (page, messageId, nth = 0) => {
          // The system's own, marked so Dice So Nice leaves them to the message's rolls; a chase card's older ones carry no such mark
          const anchors = '#chat .chat-message[data-message-id="' + messageId + '"] a.inline-roll.inline-result.inline-dsn-hidden'
          await inPage(page, selector => globalThis.liveTest.waitFor(() => document.querySelector(selector)), anchors)
          await click(page, anchors + ' >> nth=' + nth)
          const shown = await inPage(page, ([selector, nth]) => globalThis.liveTest.waitFor(() => {
            const anchor = document.querySelectorAll(selector)[nth]
            if (!anchor?.classList.contains('expanded') || !anchor.querySelector('.dice-tooltip')) {
              return null
            }
            return {
              shown: [...anchor.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim(),
              formula: [...anchor.querySelectorAll('.dice-tooltip .part-formula')].map(element => element.textContent.trim()),
              faces: [...anchor.querySelectorAll('.dice-tooltip .dice-rolls .roll')].map(element => element.textContent.trim())
            }
          }), [anchors, nth])
          // Closed again with a second click, as a person closes it, so its dice cover nothing beside it
          await click(page, anchors + ' >> nth=' + nth)
          await inPage(page, ([selector, nth]) => globalThis.liveTest.waitFor(() => !document.querySelectorAll(selector)[nth]?.classList.contains('expanded')), [anchors, nth])
          return shown
        },

        /**
         * Pick an actor in the actor picker the system opens when a roll could be for more than one of the user's actors, as a person would: click it, then Pick
         * @param {string} page
         * @param {string} uuid the actor's, or its token's where it has one on the canvas
         * @returns {Promise}
         */
        pickActor: async (page, uuid) => {
          await click(page, '.actor-picker [data-action="actorPicked"][data-document-uuid="' + uuid + '"]')
          await click(page, '.application:has(.actor-picker .picked[data-document-uuid="' + uuid + '"]) button[data-action="pick"]')
        },

        /**
         * Click a check link in chat for an actor, as a player does: the link, then the actor's token in the picker the system opens, since the test player owns the base actors too; the dice are the caller's to fix and put back
         * @param {string} page
         * @param {string} linkId the link's message
         * @param {object} actor anything with the actor's id, its token on the active scene
         * @param {object} options
         * @param {boolean} options.shiftKey roll at once, with no dialog
         * @returns {Promise}
         */
        clickLinkFor: async (page, linkId, actor, { shiftKey = true } = {}) => {
          await t.clickCard(page, linkId, 'a.coc7-link', { shiftKey })
          await t.pickActor(page, game.scenes.active.tokens.find(token => token.actorId === actor.id).uuid)
        },

        /**
         * Call game.CoC7.developLuck on a Luck card from a page, with the dice given for the gain, and put the page's dice back
         * @param {string} page
         * @param {string} cardId
         * @param {Array} dice
         * @returns {Promise<boolean>} whether it applied the gain
         */
        developLuck: async (page, cardId, dice) => {
          await t.dice(page, dice)
          const applied = await inPage(page, id => game.CoC7.developLuck(id), cardId)
          await release(page)
          return applied
        },

        /**
         * Roll a check at once from a control on an actor's sheet, shift-clicked, with the dice given, and put the page's dice back
         * @param {string} page
         * @param {object} actor
         * @param {string} selector the control within the sheet
         * @param {Array} dice
         * @returns {Promise<Document>} the check's card
         */
        rollFromSheet: (page, actor, selector, dice) => t.rollCheck(page, dice, () => t.clickSheet(page, actor, selector, { shiftKey: true })),

        /**
         * Roll a check link at once for an actor, with the dice given, and put the page's dice back
         * @param {string} page
         * @param {string} linkId the link's message
         * @param {object} actor anything with the actor's id, its token on the active scene
         * @param {Array} dice
         * @returns {Promise<Document>} the check's card
         */
        rollLinkFor: (page, linkId, actor, dice) => t.rollCheck(page, dice, () => t.clickLinkFor(page, linkId, actor)),

        /**
         * Fix the dice, make the clicks that roll a check, wait for the check's new card, and put the page's dice back
         * @param {string} page
         * @param {Array} dice
         * @param {Function} clicks
         * @returns {Promise<Document>} the check's card
         */
        rollCheck: async (page, dice, clicks) => {
          const before = new Set(game.messages.map(m => m.id))
          await t.dice(page, dice)
          await clicks()
          const card = await waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7Check'))
          await release(page)
          return card
        },

        /**
         * Open an attack's card as the players and the Keeper do, rolling nothing: the attacker's page targets the targets' tokens, or none, and clicks the weapon on the actor's sheet, and with no target says to proceed
         * @param {object} options
         * @param {string} options.page who attacks, 'Keeper' or a player's name
         * @param {Document|object} options.attacker
         * @param {Document|object} options.weapon
         * @param {Array} options.targets actors, each with a token on the active scene
         * @returns {Promise<Document>} the attack's card, a ranged weapon's or the melee attacker's
         */
        openAttack: async ({ page, attacker, weapon, targets = [] }) => {
          const scene = game.scenes.active
          const tokenIds = targets.map(actor => scene.tokens.find(token => token.actorId === actor.id).id)
          const before = new Set(game.messages.map(m => m.id))
          await inPage(page, tokenIds => globalThis.liveTest.target(tokenIds), tokenIds)
          // An investigator's weapons are on the sheet's Combat tab; an NPC's sheet shows them with the rest
          const sheet = await inPage(page, uuid => globalThis.liveTest.showSheet(uuid), attacker.uuid)
          if (await inPage(page, sheet => document.querySelector(sheet + ' a[data-group="primary"][data-tab="combat"]') !== null, sheet)) {
            await t.clickSheet(page, attacker, 'a[data-group="primary"][data-tab="combat"]')
          }
          // The weapon's own name, not the automatic fire link a burst or automatic weapon shows beside it
          await t.clickSheet(page, attacker, '.item[data-item-uuid="' + weapon.uuid + '"] .weapon-name.rollable:not(.alternative-skill)')
          if (targets.length === 0) {
            // With no target the system asks whether to attack anyway
            await click(page, '.application.dialog button[data-action="proceed"]')
          }
          return waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.itemUuid === weapon.uuid && (m.flags.CoC7.load.as === 'CoC7ChatCombatRanged' || (m.flags.CoC7.load.as === 'CoC7ChatCombatMelee' && m.flags.CoC7.load.participant === 0))))
        },

        /**
         * A ranged attack as the players and the Keeper make it: the attacker's page targets the targets' tokens, clicks the weapon on the actor's sheet, switches Burst on where asked, picks multiple shots and shoots where more than one shot is asked, and rolls the card with its dice; where damageDice is given it rolls damage, and where keeperDice is given the Keeper deals it with those dice fixed in the Keeper's page, left fixed for what the hit rolls there
         * @param {object} options
         * @param {string} options.page who attacks, 'Keeper' or a player's name
         * @param {Document} options.attacker
         * @param {Document} options.weapon
         * @param {Array} options.targets actors, each with a token on the active scene
         * @param {int} options.shots
         * @param {boolean} options.burst switch the card's Burst on first, for each shot
         * @param {boolean} options.fullAuto switch the card's Full auto on first, and fire one volley
         * @param {Array} options.attackDice
         * @param {Array|null} options.damageDice
         * @param {Array|null} options.keeperDice
         * @param {boolean} options.holdDice leave the attack's dice fixed after the roll, for what the roll's own scripts draw in the attacker's page
         * @returns {Promise<Document>} the attack's card
         */
        shoot: async ({ page, attacker, weapon, targets, shots = 1, burst = false, fullAuto = false, attackDice, damageDice = null, keeperDice = null, holdDice = false }) => {
          const card = await t.openAttack({ page, attacker, weapon, targets })
          const load = () => game.messages.get(card.id).flags.CoC7.load
          const click = selector => t.clickCard(page, card.id, selector)
          if (burst) {
            await click('[data-action="toggleValue"][data-set="burst"]')
            await waitFor(() => load().burst)
          }
          if (fullAuto) {
            await click('[data-action="toggleValue"][data-set="fullAuto"]')
            await waitFor(() => load().fullAuto)
            await click('[data-action="range-initiator-shoot"]')
            await waitFor(() => load().shots.length === 1)
          }
          if (shots > 1) {
            await click('[data-action="toggleValue"][data-set="multipleShots"]')
            await waitFor(() => load().multipleShots)
            for (let shot = 1; shot <= shots; shot++) {
              await click('[data-action="range-initiator-shoot"]')
              await waitFor(() => load().shots.length === shot)
            }
          }
          await t.dice(page, attackDice)
          await click('[data-action="range-initiator-roll"]')
          await waitFor(() => load().weaponRolled)
          if (!holdDice) {
            await release(page)
          }
          if (damageDice) {
            await t.dice(page, damageDice)
            await click('[data-action="roll-range-damage"]')
            await waitFor(() => load().damageRolled)
            await release(page)
          }
          if (keeperDice) {
            await t.dice('Keeper', keeperDice)
            await t.clickCard('Keeper', card.id, '[data-action="deal-range-damage"]')
            await waitFor(() => load().damageDealt)
          }
          return game.messages.get(card.id)
        }
      }
      return t
    },

    /**
     * Run each scenario in this page, each under a time limit, a failure recorded without stopping those after it; each starts with every page's dice real and its notifications read, and ends with them put back and read again
     * @param {Array} scenarios [[name, fn], ...], fn given the scenario's context
     * @param {object} options
     * @param {Array} options.pages the pages the scenarios act in
     * @param {Function} options.asUser fvtt js's asUser
     * @param {number} options.limit seconds a scenario may take
     * @param {Function} options.make given the scenario's result and name, returns its context
     * @param {Function} options.finish given the scenario's result, context and name once its pages are put back, such as to remove what it made
     * @returns {Promise<object>} what each scenario saw, keyed by name
     */
    async runEach (scenarios, { pages, asUser, limit, make, finish = async () => {} }) {
      const inPage = (page, fn, ...args) => (page === 'Keeper' ? fn(...args) : asUser(page, fn, ...args))
      const results = {}
      for (const [name, scenario] of scenarios) {
        const result = { value: null, error: null, dice: [], errors: [], notes: {} }
        const fail = (where, err) => {
          result.error = (result.error ? result.error + '\n' : '') + where + String(err?.stack ?? err)
        }
        let t
        try {
          t = make(result, name)
          for (const page of pages) {
            if (!await inPage(page, () => globalThis.liveTest.diceAreReal())) {
              throw new Error('The scenario started with the dice of ' + page + ' replaced')
            }
            await inPage(page, () => globalThis.liveTest.takeNotes())
            await inPage(page, () => {
              delete globalThis.liveTestSeen
              delete globalThis.liveTestEvents
              globalThis.liveTest.listenHooks()
            })
          }
          let timer
          result.value = await Promise.race([
            scenario(t),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('The scenario took longer than ' + limit + ' s')), limit * 1000)
            })
          ]).finally(() => clearTimeout(timer))
        } catch (err) {
          fail('', err)
        }
        // Each page's dice put back and its notifications read, whatever the scenario did
        for (const page of pages) {
          try {
            const record = await inPage(page, () => globalThis.liveTest.releaseDice())
            if (record) {
              result.dice.push({ page, ...record })
            }
            await inPage(page, () => globalThis.liveTest.unlistenHooks())
            await inPage(page, () => globalThis.liveTest.closeSheets())
            result.notes[page] = await inPage(page, () => globalThis.liveTest.takeNotes())
            result.errors.push(...result.notes[page].filter(n => n.type === 'error').map(n => page + ': ' + n.message))
          } catch (err) {
            fail('Cleanup in ' + page + ': ', err)
          }
        }
        try {
          await finish(result, t, name)
        } catch (err) {
          fail('Cleanup: ', err)
        }
        results[name] = result
      }
      return results
    },

    /**
     * The context of a scenario run in the Keeper's page: the context every scenario has, with what only the Keeper can do, each document it makes recorded in made
     * @param {object} base the context from context()
     * @param {object} made { actors, combats, messages }, messages the ids of those in chat before the scenario began
     * @returns {object}
     */
    keeperContext (base, made) {
      const { waitFor, inPage, rolled: release } = base
      const t = {
        ...base,

        /**
         * Post a Luck check link in chat whose callback is a weapon, with a context of the scenario's own
         * @param {Document} weapon
         * @param {string} context plain text with no comma or colon
         * @returns {Promise<Document>} the link's message
         */
        callbackLink: (weapon, context) => ChatMessage.implementation.create({ content: '@coc7.check[type:attribute,name:lck,callbackUuid:' + weapon.uuid + ',callbackContext:' + context + ']' }),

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
         * Set a CoC7 world setting for the scenario, set back to its value before the scenario when the scenario's documents are removed
         * @param {string} key
         * @param {*} value
         * @returns {Promise}
         */
        setting: async (key, value) => {
          if (!(key in made.settings)) {
            made.settings[key] = game.settings.get('CoC7', key)
          }
          await game.settings.set('CoC7', key, value)
        },

        /**
         * Lay an actor's tokens prone. Entered below the control: a person sets the status from the token's HUD on the canvas, which the pages do not draw, so the actor's own toggleStatusEffect is called, as the HUD calls it
         * @param {Document|object} actor anything with the actor's id
         * @returns {Promise}
         */
        prone: actor => game.actors.get(actor.id).toggleStatusEffect('prone', { active: true }),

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
         * Assign each player the character given by the player's name, and no character to any other player, each set back when the scenario's documents are removed. Entered below the control: the Keeper assigns a character in each player's User Configuration, the rule under test being what the development phase does with the assigned characters and not how they came to be assigned
         * @param {object} characters { [player's name]: actor }
         * @returns {Promise}
         */
        assignCharacters: async characters => {
          made.users ??= {}
          for (const user of game.users.players) {
            if (!(user.id in made.users)) {
              made.users[user.id] = user.character?.id ?? null
            }
            await user.update({ character: characters[user.name]?.id ?? null })
          }
        },

        /**
         * The Keeper begins the development phase rolled on chat cards, as play does: the Keeper's tools' Development Phase, each award added with the dialog's plus button and typed, then the dialog's confirmation; waits for the public message and one card for each investigator the dialog listed
         * @param {object} options
         * @param {Array} options.awards [{ reason, formula }]
         * @returns {Promise<object>} { listed, begun, cards }: what the dialog listed, each { name, skills }, the skills as shown; the public message; and the cards
         */
        beginDevelopment: async ({ awards = [] } = {}) => {
          // Entered below the control: the phase rolled on chat cards, the Game Rules setting's default, chosen as setup, since a world may hold either
          await t.setting('developmentPhase', 'cards')
          // The tools drawn from the settings as they stand: a scenario before set the setting back below the control, which leaves the tool drawn as it was
          await ui.controls.render({ reset: true })
          await t.keeperTool('devphase')
          const dialog = '.application.dialog.development-phase-dialog'
          await waitFor(() => document.querySelector(dialog))
          const listed = [...document.querySelectorAll(dialog + ' .development-investigator')].map(fieldset => ({
            name: fieldset.querySelector('legend').textContent.trim(),
            skills: [...fieldset.querySelectorAll('.development-skill')].map(skill => skill.textContent.trim())
          }))
          for (const [index, award] of awards.entries()) {
            await t.click('Keeper', dialog + ' [data-development-add-award]')
            const row = dialog + ' .development-award:nth-child(' + (index + 1) + ')'
            await t.fill('Keeper', row + ' input[name="reason"]', award.reason)
            await t.fill('Keeper', row + ' input[name="formula"]', award.formula)
          }
          await t.click('Keeper', dialog + ' button[data-action="confirm"]')
          const begun = await t.newMessage(m => m.content.includes('development-phase-begun'))
          await waitFor(() => t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7DevelopmentCard').length === listed.length)
          await t.click('Keeper', '#scene-controls [data-control="tokens"]')
          return { listed, begun, cards: t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7DevelopmentCard').sort((a, b) => a.timestamp - b.timestamp) }
        },

        /**
         * An investigator's development cards in chat
         * @param {Document|object} actor anything with the actor's id
         * @returns {Array}
         */
        developmentCards: actor => game.messages.filter(m => m.flags.CoC7?.load?.as === 'CoC7DevelopmentCard' && m.speaker.actor === actor.id),

        /**
         * A user presses Roll for a row of an investigator's development card, the Keeper's page fixed to the dice given, since a player cannot save the Keeper's card and the Keeper's client makes the roll; waits until the row's result is posted, and no card offers the row, the card with the rows left, where any is, posted again
         * @param {string} page 'Keeper' or a player's name, the one pressing
         * @param {Document|object} actor anything with the actor's id
         * @param {string} key the row's
         * @param {Array} dice
         * @param {object} options
         * @param {boolean} options.double pressed twice in haste
         * @returns {Promise<Document>} the result
         */
        rollDevelopment: async (page, actor, key, dice, { double = false } = {}) => {
          const before = new Set(game.messages.map(m => m.id))
          const [card] = t.developmentCards(actor)
          const left = card.flags.CoC7.load.rows.filter(row => row.key !== key && !row.rolled).length
          await t.dice('Keeper', dice)
          await t.clickCard(page, card.id, 'button[data-development-row="' + key + '"]', { double })
          const result = await t.newMessage(m => !before.has(m.id) && m.flags.CoC7?.load?.as !== 'CoC7DevelopmentCard')
          await waitFor(() => {
            const rows = t.developmentCards(actor).flatMap(card => card.flags.CoC7.load.rows).filter(row => !row.rolled)
            return rows.length === left && !rows.some(row => row.key === key)
          })
          // A chat log takes a moment to fold a deleted message away, and one whose neighbours are deleted meanwhile, as the scenario's end deletes them, draws its messages twice from then on
          if (!game.messages.has(card.id)) {
            await Promise.all(['Keeper', ...t.players].map(name => inPage(name, id => globalThis.liveTest.waitFor(() => !document.querySelector('#chat .chat-message[data-message-id="' + id + '"]')), card.id)))
          }
          await release('Keeper')
          return result
        },

        /**
         * A user presses the Roll a skill's development result offers, the Keeper's page fixed to the dice given, as the card's rows are rolled; waits until the result carries the roll
         * @param {string} page 'Keeper' or a player's name, the one pressing
         * @param {Document} result
         * @param {string} key improvement or mastery
         * @param {Array} dice
         * @param {object} options
         * @param {boolean} options.double pressed twice in haste
         * @returns {Promise}
         */
        rollDevelopmentResult: async (page, result, key, dice, { double = false } = {}) => {
          const rolls = game.messages.get(result.id).rolls.length
          await t.dice('Keeper', dice)
          await t.clickCard(page, result.id, 'button[data-development-row="' + key + '"]', { double })
          await waitFor(() => game.messages.get(result.id).rolls.length > rolls)
          await release('Keeper')
        },

        /**
         * The last message a page's chat log shows, once it shows the newest message the page's user can see, and the labels of its buttons
         * @param {string} page
         * @returns {Promise<object>} { id, buttons }
         */
        lastInChat: page => inPage(page, () => globalThis.liveTest.waitFor(() => {
          const newest = game.messages.contents.filter(m => m.visible).sort((a, b) => a.timestamp - b.timestamp).at(-1)
          const last = [...document.querySelectorAll('#chat .chat-message[data-message-id]')].at(-1)
          return (last?.dataset.messageId === newest?.id ? { id: newest.id, buttons: [...last.querySelectorAll('button[data-development-row]')].map(button => button.textContent.trim()) } : null)
        })),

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
         * A psychic of the scenario's own: the base Live Shooter with POW 100, so 20 magic points, holding the hh-items pack's Psychometry, whose own effect costs 1D6+4 magic points, and, unless asked for none, a talent whose Cost on Skill Check costs 1 more on each roll of Psychometry
         * @param {object} options
         * @param {object} options.at square of its token
         * @param {boolean} options.talent false for no talent
         * @returns {Promise<object>} { psychic, skill, mp }, mp reading its magic points
         */
        psychic: async ({ at = { x: 2, y: 2 }, talent = true } = {}) => {
          const psychic = await t.spawn('Live Shooter', { name: 'Psychic', at, changes: { system: { characteristics: { pow: { value: 100 } }, attribs: { mp: { value: 20 } } } } })
          const skill = await t.giveFromPack(psychic, 'CoC7.hh-items', 'hhPsychometry001')
          if (!talent) {
            return { psychic, skill, mp: () => game.actors.get(psychic.id).system.attribs.mp.value }
          }
          await psychic.createEmbeddedDocuments('Item', [{ name: 'Mind Tax', type: 'talent', system: { adjustments: [{ type: 'costOnSkillCheck', config: { cocid: 'i.skill.psychometry', costs: [{ modify: 'mp', value: '1' }] } }] } }])
          return { psychic, skill, mp: () => game.actors.get(psychic.id).system.attribs.mp.value }
        }
      }

      /**
       * The range most scenarios use: a shooter of the scenario's own, from Live Shooter, holding the hh-items pack's Flame Pistol, and a target of its own five squares away, inside the pistol's base range of 15 yards and outside point blank
       * @param {object} options
       * @param {string} options.target the base actor the target is made from
       * @param {object} options.shooterChanges
       * @param {object} options.targetChanges
       * @param {object} options.names the shooter's and the target's names
       * @param {int} options.row the grid row the two stand on
       * @returns {Promise<object>} { shooter, target, pistol }
       */
      t.range = async ({ target = 'Live Target', shooterChanges = {}, targetChanges = {}, names = { shooter: 'Shooter', target: 'Target' }, row = 2 } = {}) => {
        const shooter = await t.spawn('Live Shooter', { name: names.shooter, at: { x: 2, y: row }, changes: shooterChanges })
        const victim = await t.spawn(target, { name: names.target, at: { x: 7, y: row }, changes: targetChanges })
        const pistol = await t.giveFromPack(shooter, 'CoC7.hh-items', 'hhFlamePistol001')
        await t.recordScripts(pistol)
        return { shooter, target: victim, pistol }
      }

      /**
       * The Keeper's own shooter, made from Live Shooter with no player owning it, hits a player's investigator, Live Shooter as it is, which Test Player 1 owns, Luck 50, HP 12, with the Flame Pistol and its recorder: 35, damage 4, dealt by the Keeper, no die drawn in the Keeper's page for the investigator's Luck
       * @returns {Promise<object>} { victim, luck }: the investigator and its Burn Luck card, unrolled
       */
      t.keepersHit = async () => {
        const player = game.users.getName('Test Player 1').id
        const { shooter, target: victim, pistol } = await t.range({ target: 'Live Shooter', shooterChanges: { ownership: { [player]: 0 } }, names: { shooter: 'Cultist', target: 'Victim' } })
        await t.shoot({ page: 'Keeper', attacker: shooter, weapon: pistol, targets: [victim], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[10, 4]], keeperDice: [] })
        const luck = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-1-' + victim.uuid)
        await t.rolled('Keeper')
        return { victim, luck }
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
       * The player's Grappler, from Live Shooter, STR 60 and SIZ 60, Build 0, with a no-damage Grip maneuver, a Throw maneuver of 1D3 and a club, all with Fighting (Brawl)
       * @returns {Promise<object>} { grappler, grip, toss, club }
       */
      t.grappler = async () => {
        const grappler = await t.spawn('Live Shooter', { name: 'Grappler', at: { x: 2, y: 2 }, changes: { system: { characteristics: { str: { value: 60 }, siz: { value: 60 } } } } })
        const grip = await t.fist(grappler, { name: 'Grip', damage: '', mnvr: true })
        const toss = await t.fist(grappler, { name: 'Throw', damage: '1D3', mnvr: true })
        const club = await t.fist(grappler, { name: 'Club' })
        return { grappler, grip, toss, club }
      }

      /**
       * Whether a combat card is held, and what the player's page and the Keeper's show of its controls
       * @param {Document} card
       * @param {object} selectors { name: selector within the card }, as t.controls takes
       * @returns {Promise<object>} { isHeld, player, keeper }
       */
      t.holdState = async (card, selectors) => ({
        isHeld: game.messages.get(card.id).flags.CoC7.load.isHeld,
        player: await t.controls('Test Player 1', card.id, selectors),
        keeper: await t.controls('Keeper', card.id, selectors)
      })

      /**
       * The range, its shooter given the magic points asked, and a handgun of the shooter's own whose own effect costs magic points on each attack roll
       * @param {object} options
       * @param {int} options.mp the shooter's magic points
       * @param {string} options.cost the gun's magic point cost of an attack
       * @param {object} options.system changes to the handgun's system data
       * @returns {Promise<object>} { shooter, target, gun }
       */
      t.costlyGun = async ({ mp, cost, system = {} }) => {
        const { shooter, target } = await t.range({ shooterChanges: { system: { attribs: { mp: { value: mp } } } } })
        const gun = await t.handgun(shooter, system)
        await gun.createEmbeddedDocuments('ActiveEffect', [{ name: 'Hungry gun', transfer: false, disabled: false, changes: [{ key: 'system.attackCost.mp', mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: cost }] }])
        return { shooter, target, gun }
      }

      /**
       * A shot the shooter cannot pay for: a gun costing 2 magic points an attack, its shooter with none, the player's card opened and Roll clicked with the dice 35 fixed, until the Hit Points offer is open
       * @returns {Promise<object>} { shooter, target, gun, card }
       */
      t.shotOffer = async () => {
        const { shooter, target, gun } = await t.costlyGun({ mp: 0, cost: '2' })
        const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
        await t.dice('Test Player 1', [[10, 3], [10, 5]])
        await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
        await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => document.querySelector('.application.dialog button[data-action="proceed"]')))
        return { shooter, target, gun, card }
      }

      /**
       * Give an actor a loaded handgun of its own that attacks with its Firearms (Handgun), up to three shots a round, and records its events
       * @param {Document} actor
       * @param {object} system changes to the handgun's system data, such as malfunction or properties
       * @returns {Promise<Document>}
       */
      t.handgun = async (actor, system = {}) => {
        const skill = game.actors.get(actor.id).items.find(i => i.name === 'Firearms (Handgun)')
        const data = foundry.utils.mergeObject({ skill: { main: { id: skill.id, name: skill.name } }, range: { normal: { value: 15, damage: '1D10' } }, usesPerRound: { normal: '1', max: '3' }, bullets: 6, ammo: 6, properties: { rngd: true } }, system)
        const [weapon] = await game.actors.get(actor.id).createEmbeddedDocuments('Item', [{ name: 'Test Pistol', type: 'weapon', system: data }])
        await t.recordEvents(weapon)
        return weapon
      }

      /**
       * The ring melee scenarios use: an attacker of the scenario's own, from Live Shooter, holding a club of its own that attacks with Fighting (Brawl), and a target of its own from Live Target in the next square; the club records its events
       * @param {object} options
       * @param {string} options.damage the club's damage
       * @param {string} options.target the base actor the target is made from
       * @param {object} options.names the attacker's and the target's names
       * @param {int} options.row the grid row the two stand on
       * @returns {Promise<object>} { attacker, target, club }
       */
      t.ring = async ({ damage = '1D6', target: targetBase = 'Live Target', names = { attacker: 'Brawler', target: 'Victim' }, row = 4 } = {}) => {
        const attacker = await t.spawn('Live Shooter', { name: names.attacker, at: { x: 2, y: row } })
        const target = await t.spawn(targetBase, { name: names.target, at: { x: 3, y: row } })
        const club = await t.fist(attacker, { name: 'Club', damage })
        await t.recordEvents(club)
        return { attacker, target, club }
      }

      /**
       * Give an actor a melee weapon that attacks with its own Fighting (Brawl), the skill made at 25 where it has none
       * @param {Document|object} actor anything with the actor's id
       * @param {object} options
       * @param {string} options.name
       * @param {string} options.damage the weapon's damage, '' for none
       * @param {boolean} options.mnvr whether the weapon is a maneuver
       * @param {boolean} options.addb whether the weapon adds the actor's damage bonus
       * @returns {Promise<Document>}
       */
      t.fist = async (actor, { name, damage = '1D6', mnvr = false, addb = false }) => {
        const document = game.actors.get(actor.id)
        const brawl = document.items.find(i => i.name === 'Fighting (Brawl)') ?? (await document.createEmbeddedDocuments('Item', [{ name: 'Fighting (Brawl)', type: 'skill', system: { base: '25', skillName: 'Brawl', specialization: 'Fighting', properties: { special: true, fighting: true, combat: true } } }]))[0]
        const [weapon] = await document.createEmbeddedDocuments('Item', [{ name, type: 'weapon', system: { skill: { main: { id: brawl.id, name: brawl.name } }, range: { normal: { damage } }, properties: { rngd: false, mnvr, addb } } }])
        return weapon
      }

      /**
       * Give a weapon an effect of its own that adds to its bonus dice, as the Keeper makes one on the weapon's Effects tab, "apply to actor" unticked
       * @param {Document} weapon
       * @param {string} name
       * @param {int} bonusDice -1 for a penalty die
       * @returns {Promise<Document>}
       */
      t.weaponEffect = async (weapon, name, bonusDice) => (await weapon.createEmbeddedDocuments('ActiveEffect', [{ name, transfer: false, disabled: false, changes: [{ key: 'system.bonusDice', mode: 2, type: 'add', value: String(bonusDice) }] }]))[0]

      /**
       * Arm an NPC for melee: Fighting (Brawl) 25 and a cudgel of its own that attacks with it, its sheet locked, as the Keeper locks an NPC's for play, so the sheet offers the cudgel's attack rather than its fields
       * @param {Document|object} actor anything with the actor's id
       * @param {object} options
       * @param {string} options.damage the cudgel's damage
       * @returns {Promise<object>} { brawl, cudgel }
       */
      t.cudgel = async (actor, { damage = '1D6' } = {}) => {
        const cudgel = await t.fist(actor, { name: 'Cudgel', damage })
        await game.actors.get(actor.id).update({ 'system.flags.locked': true })
        return { brawl: game.actors.get(actor.id).items.find(i => i.name === 'Fighting (Brawl)'), cudgel }
      }

      /**
       * Give an actor the base Live Target's Dodge, half its DEX
       * @param {Document|object} actor anything with the actor's id
       * @returns {Promise<Document>}
       */
      t.dodge = async actor => {
        const base = game.actors.find(a => a.name === 'Live Target' && a.getFlag('CoC7', 'liveTestBase'))
        const [dodge] = await game.actors.get(actor.id).createEmbeddedDocuments('Item', [base.items.getName('Dodge').toObject()])
        return dodge
      }

      /**
       * Give a weapon an Effect Macro script of its own that records every field of each event the weapon's scripts are called with, in liveTestEvents in the page it runs in, with the newest attack or damage card of the weapon as that page has it, and sets a mark on its this for the hook records to show
       * @param {Document} weapon
       * @param {object} options
       * @param {string} options.name the effect's name
       * @returns {Promise<Array>}
       */
      t.recordEvents = (weapon, { name = 'Live test event recorder' } = {}) => weapon.createEmbeddedDocuments('ActiveEffect', [{
        name,
        transfer: false,
        disabled: false,
        flags: {
          effectmacro: {
            never: {
              script: [
                'globalThis.liveTestEvents ??= []',
                'const cards = ["CoC7ChatCombatRanged", "CoC7ChatCombatMelee", "CoC7ChatDamage"]',
                'const card = (this.weapon ? game.messages.contents.findLast(m => cards.includes(m.flags?.CoC7?.load?.as) && m.flags.CoC7.load.itemUuid === this.weapon.uuid && (this.event !== "fumble" || m.flags.CoC7.load.as !== "CoC7ChatDamage")) : null)',
                'const load = card?.flags.CoC7.load',
                'this.liveTestMark = "marked"',
                'globalThis.liveTestEvents.push({ effect: ' + JSON.stringify(name) + ', event: this.event, attacker: this.attacker?.name ?? null, target: this.target?.name ?? null, weapon: this.weapon?.id ?? null, damage: this.damage ?? null, isCritical: this.isCritical ?? null, actor: this.actor?.name ?? null, callbackContext: this.callbackContext ?? null, check: (this.check ? (this.check.message?.id ?? "no message") : null), isSuccess: this.isSuccess ?? null, successLevel: this.successLevel ?? null, messageId: this.messageId ?? null, card: (load ? { id: card.id, as: load.as, damageDealt: load.damageDealt ?? null, isDamageInflicted: load.isDamageInflicted ?? null, weaponRolled: load.weaponRolled ?? null, fumbleAnnounced: load.fumbleAnnounced ?? null } : null) })'
              ].join('\n')
            }
          }
        }
      }])

      /**
       * Add a die to a card with its own button, in a page, the die's tens fixed: a bonus die keeps the lower tens, a penalty die the higher
       * @param {string} page
       * @param {string} messageId
       * @param {int} quantity 1 for one bonus die, -1 for one penalty die
       * @param {int} face the die's tens face, 10 for 00
       */
      t.addDie = async (page, messageId, quantity, face) => {
        await t.dice(page, [[10, face]])
        // A check card's buttons are inside its roll breakdown; a combat card shows them as they are
        if (await inPage(page, id => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] [data-action="expandRoll"]') !== null, messageId)) {
          await t.expandRoll(page, messageId)
        }
        await t.clickCard(page, messageId, '[data-action="bonus"][data-quantity="' + quantity + '"]')
        await inPage(page, () => globalThis.liveTest.waitFor(() => globalThis.liveTest.queue.length === 0))
        await release(page)
      }

      /**
       * A melee attack as the players and the Keeper make it: the attacker's page targets the target's token, clicks the weapon on the actor's sheet and rolls the attacker's card with its dice; where response is given the Keeper answers on the target's card, 'none', 'dodge', 'fightBack' with responseWeapon, or 'maneuver' with responseWeapon the Fighting skill, with responseDice; where damageDice is given the attacker's page rolls the damage card, unless rollDamage is false, and where deal is set the Keeper deals it
       * @param {object} options
       * @param {string} options.page who attacks, 'Keeper' or a player's name
       * @param {Document} options.attacker
       * @param {Document} options.weapon
       * @param {Document|null} options.target an actor with a token on the active scene, or null for an attack with no target, whose damage card follows a hit at once
       * @param {Array} options.attackDice
       * @param {boolean} options.holdDice leave the attack's dice fixed after the roll, for what the roll's own scripts draw in the attacker's page
       * @param {string|null} options.response
       * @param {Document|null} options.responseWeapon the target's weapon it fights back with, or its Fighting skill it maneuvers with
       * @param {boolean} options.rollResponse false to stop once the response is picked, its card not rolled
       * @param {Array} options.responseDice
       * @param {Array|null} options.damageDice
       * @param {boolean} options.rollDamage false where the damage card has nothing to roll, as a critical's most damage
       * @param {boolean} options.deal
       * @returns {Promise<object>} { card, targetCard, damageCard }, each as it is once the step is done, null where not reached
       */
      t.melee = async ({ page, attacker, weapon, target, attackDice, holdDice = false, response = null, responseWeapon = null, rollResponse = true, responseDice = [], damageDice = null, rollDamage = true, deal = false }) => {
        const before = new Set(game.messages.map(m => m.id))
        const card = await t.openAttack({ page, attacker, weapon, targets: (target ? [target] : []) })
        await t.dice(page, attackDice)
        await t.clickCard(page, card.id, 'button[data-action="attackerRoll"]')
        await waitFor(() => game.messages.get(card.id).flags.CoC7.load.dicePool.rolledDice[0]?.rolled)
        if (!holdDice) {
          await release(page)
        }
        const result = { card: game.messages.get(card.id), targetCard: null, damageCard: null }
        if (response) {
          const targetCard = await waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombatMelee' && m.flags.CoC7.load.attackerMessageId === card.id))
          await t.respond(targetCard.id, response, responseWeapon)
          if (!rollResponse) {
            result.targetCard = game.messages.get(targetCard.id)
            return result
          }
          await t.rollResponse(targetCard.id, responseDice)
          result.targetCard = game.messages.get(targetCard.id)
        }
        if (!damageDice) {
          return result
        }
        // The winner's damage card, which a defender who wins makes with its own weapon
        const damageCard = await waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7ChatDamage'))
        if (rollDamage) {
          await t.dice(page, damageDice)
          await t.clickCard(page, damageCard.id, 'button[data-action="rollDamage"]')
          await waitFor(() => game.messages.get(damageCard.id).rolls.length)
          await release(page)
        }
        if (deal) {
          await t.clickCard('Keeper', damageCard.id, 'button[data-action="dealDamage"]')
          await waitFor(() => game.messages.get(damageCard.id).flags.CoC7.load.isDamageInflicted)
        }
        result.damageCard = game.messages.get(damageCard.id)
        return result
      }

      /**
       * Pick a response on a melee target's card as the Keeper does: 'none', 'dodge', 'fightBack' with item the target's weapon, or 'maneuver' with item its Fighting skill
       * @param {string} messageId the target's card
       * @param {string} response
       * @param {Document|null} item
       * @returns {Promise}
       */
      t.respond = async (messageId, response, item = null) => {
        if (response === 'fightBack' || response === 'maneuver') {
          // Fight Back offers the target's melee weapons, and Maneuver its Fighting skills, in a list over the button
          await t.clickCard('Keeper', messageId, 'button[data-action="' + (response === 'fightBack' ? 'setFightBack' : 'setManeuvers') + '"]')
          await t.click('Keeper', '#dropdown-' + messageId + ' button[data-action="setItem"][data-item-id="' + item.id + '"]')
          await waitFor(() => game.messages.get(messageId).flags.CoC7.load.itemUuid === item.uuid)
        } else {
          const action = (response === 'dodge' ? 'dodge' : 'setNoResponse')
          await t.clickCard('Keeper', messageId, 'button[data-action="' + action + '"]')
          await waitFor(() => document.querySelector('#chat .chat-message[data-message-id="' + messageId + '"] button[data-action="' + action + '"].switched-on'))
        }
        // The Roll button is there from any response picked before, so the card is waited on as drawn from the data that holds this one
        await t.drawn('Keeper', messageId)
        await waitFor(() => document.querySelector('#chat .chat-message[data-message-id="' + messageId + '"] button[data-action="targetRoll"]'))
      }

      /**
       * Roll a melee target's card as the Keeper does, with its dice
       * @param {string} messageId the target's card
       * @param {Array} dice
       * @returns {Promise<Document>} the card, rolled
       */
      t.rollResponse = async (messageId, dice) => {
        await t.dice('Keeper', dice)
        await t.clickCard('Keeper', messageId, 'button[data-action="targetRoll"]')
        await waitFor(() => game.messages.get(messageId).flags.CoC7.load.responded)
        await release('Keeper')
        return game.messages.get(messageId)
      }

      /**
       * Show a ranged card's target in the Keeper's page as the Keeper does, by clicking its portrait, where another target's options are shown
       * @param {string} messageId
       * @param {int} offset
       * @returns {Promise}
       */
      const showTarget = async (messageId, offset) => {
        const card = '#chat .chat-message[data-message-id="' + messageId + '"] '
        if (!document.querySelector(card + '.ranged-targets-option.active[data-offset="' + offset + '"]')) {
          await t.click('Keeper', card + '.ranged-targets-portraits .switch-target[data-offset="' + offset + '"]')
          await waitFor(() => document.querySelector(card + '.ranged-targets-option.active[data-offset="' + offset + '"]'))
        }
      }

      /**
       * What a melee card holds before it is rolled, as the Keeper's page shows it once drawn from the card's data: its difficulty, its final dice pool modifier and its tags, which the card no longer shows once rolled
       * @param {string} messageId
       * @returns {Promise<object>} { difficulty, finalPoolModifier, tags }
       */
      t.meleeCard = async messageId => {
        await t.drawn('Keeper', messageId)
        const load = game.messages.get(messageId).flags.CoC7.load
        const tags = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + messageId + '"] .tag')].map(tag => tag.textContent.trim())
        return { difficulty: load.difficulty, finalPoolModifier: load.finalPoolModifier, tags }
      }

      /**
       * The Keeper's view of a combat card's dice pool reasons, the buttons the Keeper ticks, once drawn from the card's data: for a ranged card each target's, by the target's name, and for a melee card the card's own, as card
       * @param {string} messageId
       * @returns {Promise<object>} { name or 'card': { offered: [keys], on: [keys] } }
       */
      t.pool = async messageId => {
        await t.drawn('Keeper', messageId)
        const targets = game.messages.get(messageId).flags.CoC7.load.targets ?? []
        const pool = {}
        for (const button of document.querySelectorAll('#chat .chat-message[data-message-id="' + messageId + '"] [data-action="toggleTargetKey"], #chat .chat-message[data-message-id="' + messageId + '"] [data-action="togglePoolKey"]')) {
          const offset = button.closest('.ranged-targets-option')?.dataset.offset
          const name = (typeof offset === 'undefined' ? 'card' : targets[offset].name)
          pool[name] = pool[name] ?? { offered: [], on: [] }
          pool[name].offered.push(button.dataset.set)
          if (button.classList.contains('switched-on')) {
            pool[name].on.push(button.dataset.set)
          }
        }
        return pool
      }

      /**
       * Tick or untick a dice pool reason on a combat card as the Keeper does, waiting for the card to show it changed
       * @param {string} messageId
       * @param {string} key
       * @param {string|null} name the ranged card's target, null on a melee card
       * @returns {Promise}
       */
      t.togglePool = async (messageId, key, name = null) => {
        const offset = (name === null ? null : game.messages.get(messageId).flags.CoC7.load.targets.findIndex(target => target.name === name))
        const selector = '#chat .chat-message[data-message-id="' + messageId + '"] ' + (offset === null ? '[data-action="togglePoolKey"]' : '.ranged-targets-option[data-offset="' + offset + '"] [data-action="toggleTargetKey"]') + '[data-set="' + key + '"]'
        if (offset !== null) {
          await showTarget(messageId, offset)
        }
        const wasOn = document.querySelector(selector).classList.contains('switched-on')
        await t.click('Keeper', selector)
        await waitFor(() => document.querySelector(selector)?.classList.contains('switched-on') === !wasOn)
      }

      /**
       * Pick a range band for a ranged card's target as the Keeper does, which makes it the card's active target
       * @param {string} messageId
       * @param {string} band baseRange, longRange, extremeRange or outOfRange
       * @param {string} name the target's name
       * @returns {Promise}
       */
      t.rangeBand = async (messageId, band, name) => {
        const offset = game.messages.get(messageId).flags.CoC7.load.targets.findIndex(target => target.name === name)
        await showTarget(messageId, offset)
        await t.click('Keeper', '#chat .chat-message[data-message-id="' + messageId + '"] .ranged-targets-option[data-offset="' + offset + '"] [data-action="toggleTargetValue"][data-set="' + band + '"]')
        await waitFor(() => document.querySelector('#chat .chat-message[data-message-id="' + messageId + '"] .ranged-targets-option.active[data-offset="' + offset + '"] [data-set="' + band + '"].switched-on'))
      }

      /**
       * Switch a rule on or off in the Game Rules dialog as the Keeper does: Configure Settings, the system's tab, Configure Variant/Optional Rules, its checkbox, Save Changes. Every setting the dialog saves is set back when the scenario's documents are removed
       * @param {string} key the rule's setting
       * @param {boolean} value
       * @returns {Promise}
       */
      t.gameRule = async (key, value) => {
        // The sheets the scenario opened would cover the sidebar; a person moves them aside, which is not the rule under test
        await globalThis.liveTest.closeSheets()
        await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="settings"]')
        await t.click('Keeper', '#settings button[data-app="configure"]')
        await waitFor(() => document.querySelector('#settings-config'))
        await t.click('Keeper', '#settings-config nav [data-tab="system"]')
        await t.click('Keeper', '#settings-config button[data-key="CoC7.gameRules"]')
        await waitFor(() => document.querySelector('#rules-settings input[name="' + key + '"]'))
        for (const name of [...document.querySelectorAll('#rules-settings [name]')].map(input => input.name).filter(name => name !== 'pulpRulesSetTo').concat('pulpRules')) {
          await t.setting(name, game.settings.get('CoC7', name))
        }
        if (document.querySelector('#rules-settings input[name="' + key + '"]').checked !== value) {
          await t.click('Keeper', '#rules-settings input[name="' + key + '"]')
        }
        await t.click('Keeper', '#rules-settings button[type="submit"]')
        await waitFor(() => game.settings.get('CoC7', key) === value && !document.querySelector('#rules-settings'))
        await t.click('Keeper', '#settings-config header [data-action="close"]')
        await waitFor(() => !document.querySelector('#settings-config'))
        await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="chat"]')
      }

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
       * @returns {Promise}
       */
      t.keeperBonusDie = (messageId, face) => t.addDie('Keeper', messageId, 1, face)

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
       * Start a combat of the actors with no initiative rolled, as the active combat, with the combat tracker shown in every page, and the means to click a combatant's controls and read its initiative
       * @param {Array} actors
       * @returns {Promise<object>} { combat, initiative, control, card, settled }: initiative(combatant) reads it; control(page, combatant, action) clicks its rollInitiative button or its drawGun toggle in that page's tracker; card(before) waits for the first message not in the set of ids before; settled(page, combatant) waits until every update that page sent has arrived
       */
      t.initiativeCombat = async actors => {
        const combat = await t.combat(actors)
        await combat.updateEmbeddedDocuments('Combatant', combat.combatants.map(c => ({ _id: c.id, initiative: null })))
        await combat.activate()
        // The toggle sets the initiative after its card, and sets none where it keeps the place held, so no change can be waited for: a flag the page then sets on the combatant arrives after every update the page sent before it
        let barrier = 0
        const settled = async (page, combatant) => {
          barrier++
          await t.inPage(page, ([combatId, combatantId, value]) => game.combats.get(combatId).combatants.get(combatantId).setFlag('CoC7', 'liveTestBarrier', value), [combat.id, combatant.id, barrier])
          await t.waitFor(() => game.combats.get(combat.id).combatants.get(combatant.id).getFlag('CoC7', 'liveTestBarrier') === barrier)
        }
        for (const page of ['Keeper', ...t.players]) {
          await t.click(page, '#sidebar button[data-action="tab"][data-tab="combat"]')
        }
        return {
          combat,
          initiative: combatant => game.combats.get(combat.id).combatants.get(combatant.id).initiative,
          control: (page, combatant, action) => t.click(page, '#combat li.combatant[data-combatant-id="' + combatant.id + '"] button' + (action === 'drawGun' ? '[data-control="drawGun"]' : '[data-action="' + action + '"]')),
          card: before => t.waitFor(() => game.messages.find(m => !before.has(m.id))),
          settled
        }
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

      /**
       * Hit an investigator of 15 maximum hit points, the Keeper Rulebook's Harvey, CON 75 and SIZ 75, under the Keeper Rulebook's wound rules with status icons on, as the world's settings are at their defaults: Test Player 1's Live Shooter hits it in melee with a weapon of the damage given, unanswered, and the Keeper clicks Inflict pain on the damage card; then waits until the target holds the conditions expected, both as status effects and as their fields, which the status effects' hooks set after them, and, where a CON roll is expected, for its card. Where none is expected, the Major Wound's hook has decided on the roll once its Prone is set, and a flag the Keeper's page then sets on the target arrives after any card that page made before it, so the cards are counted once the flag is back; the CON card's template is loaded before the hit, so the hook makes its card with no fetch between the decision and the card
       * @param {object} options
       * @param {string} options.name the target's name, its own in the scenario
       * @param {int} options.hp the target's hit points before the hit
       * @param {string} options.damage the weapon's damage formula
       * @param {Array} options.damageDice
       * @param {Array} options.conditions the conditions the target is to hold once the hit is dealt
       * @param {boolean} options.conRoll whether a CON roll's card is to follow
       * @returns {Promise<object>} { line, hp, statuses, conditions, conCards, targetId, conCardId }: the damage card's wound line as the Keeper's page shows it; the target's hit points, its status effects and its condition fields set; the CON roll cards made for it; the target's id and the first CON card's id, null where there is none
       */
      t.woundHit = async ({ name, hp, damage, damageDice, conditions, conRoll }) => {
        const attacker = await t.spawn('Live Shooter', { name: name + "'s Attacker", at: { x: 2, y: 2 } })
        // Keeper Rulebook v1.9, p. 33: hit points are CON plus SIZ divided by ten, rounding down; 75 + 75 gives Harvey's 15
        const target = await t.spawn('Live Shooter', { name, at: { x: 3, y: 2 }, changes: { system: { characteristics: { con: { value: 75 }, siz: { value: 75 } }, attribs: { hp: { value: hp } } } } })
        const weapon = await t.fist(attacker, { name: 'Club', damage })
        await foundry.applications.handlebars.getTemplate('systems/CoC7/templates/chat/con-check.hbs')
        // 30, a success against Fighting (Brawl) 50; the target does not respond
        const { damageCard } = await t.melee({ page: 'Test Player 1', attacker, weapon, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice, deal: true })
        const actor = () => game.actors.get(target.id)
        await t.waitConditions(target, conditions)
        const conCards = () => t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ConCheck' && m.flags.CoC7.load.actorUuid === target.uuid)
        if (conRoll) {
          await t.waitFor(() => conCards().length)
        } else {
          const barrier = foundry.utils.randomID()
          await actor().setFlag('CoC7', 'liveTestBarrier', barrier)
          await t.waitFor(() => actor().getFlag('CoC7', 'liveTestBarrier') === barrier)
        }
        // The card is saved a second time with its lines and the damage dealt once the damage is dealt
        await t.waitFor(() => game.messages.get(damageCard.id).flags.CoC7.load.dealtDamage)
        await t.drawn('Keeper', damageCard.id)
        const line = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + damageCard.id + '"] div.coc7-chat-gap:not(.coc7-faux-button)')].map(div => div.textContent.trim()).at(-1)
        return { line, hp: actor().system.attribs.hp.value, ...t.conditionsOf(target), conCards: conCards().length, targetId: target.id, conCardId: conCards()[0]?.id ?? null }
      }

      /**
       * What an actor holds: its status effects and its condition fields set
       * @param {object} actor anything with the actor's id
       * @returns {object} { statuses, conditions }, each sorted
       */
      t.conditionsOf = actor => {
        const document = game.actors.get(actor.id)
        return {
          statuses: [...document.statuses].sort(),
          conditions: Object.keys(document.system.conditions).filter(key => document.system.conditions[key].value === true).sort()
        }
      }

      /**
       * Wait until an actor holds exactly the conditions given, both as status effects and as their fields, which the status effects' hooks set after them, and exactly the other statuses given, such as Hanging On, which has no field
       * @param {object} actor anything with the actor's id
       * @param {Array} conditions
       * @param {object} options
       * @param {Array} options.others the statuses held beside the conditions
       * @returns {Promise}
       */
      t.waitConditions = (actor, conditions, { others = [] } = {}) => {
        const expected = JSON.stringify([...conditions].sort())
        const statuses = JSON.stringify([...conditions, ...others].sort())
        return t.waitFor(() => {
          const held = t.conditionsOf(actor)
          return JSON.stringify(held.statuses) === statuses && JSON.stringify(held.conditions) === expected
        })
      }

      /**
       * Roll a CON roll card in a page by a click on its button, with its dice, and put the page's dice back
       * @param {string} page
       * @param {string} messageId
       * @param {Array} dice
       * @returns {Promise}
       */
      t.rollCon = async (page, messageId, dice) => {
        await t.dice(page, dice)
        await t.clickCard(page, messageId, 'button[data-action="rollConCheck"]')
        await t.waitFor(() => game.messages.get(messageId).flags.CoC7.load.dicePool.rolledDice[0]?.rolled)
        await t.rolled(page)
      }

      /**
       * Click a Pulp Luck spend's button on a card in Test Player 1's page, once the page has drawn the card as it stands, and wait until the card records the spend. The spend is made in the page that can update the card, the player's where the player can and otherwise the Keeper's, so a heal's dice are fixed there and put back after
       * @param {string} messageId
       * @param {string} spend avoidUnconsciousness, heal or avoidDeath
       * @param {object} options
       * @param {Array|null} options.dice the heal's dice
       * @param {Function} options.recorded given the card's saved values, the spends it records
       * @returns {Promise<string>} the page that made the spend
       */
      t.luckSpend = async (messageId, spend, { dice = null, recorded = load => load.luckSpent } = {}) => {
        const maker = (game.messages.get(messageId).canUserModify(game.users.getName('Test Player 1'), 'update') ? 'Test Player 1' : 'Keeper')
        if (dice) {
          await t.dice(maker, dice)
        }
        await t.drawn('Test Player 1', messageId)
        await t.clickCard('Test Player 1', messageId, 'button[data-pulp-luck-spend="' + spend + '"]')
        await t.waitFor(() => (recorded(game.messages.get(messageId).flags.CoC7.load) ?? []).some(row => row.spend === spend))
        if (dice) {
          await t.rolled(maker)
        }
        return maker
      }

      /**
       * The Pulp Luck spends a card offers in a page, by name, once the page has drawn the card as it stands
       * @param {string} page
       * @param {string} messageId
       * @returns {Promise<Array>}
       */
      t.offeredSpends = async (page, messageId) => {
        await t.drawn(page, messageId)
        return t.inPage(page, id => [...document.querySelectorAll('#chat .chat-message[data-message-id="' + id + '"] button[data-pulp-luck-spend]')].map(button => button.dataset.pulpLuckSpend), messageId)
      }

      /**
       * Knock out a Pulp hero, 8 on 8 under Ignore Major Wounds, dying and unconscious, with Avoid Unconsciousness's setting on; Test Player 1 spends its 1 Luck on the damage card, which sets Hanging On; then a combat of the attacker and the hero starts, the attacker's turn first
       * @param {string} name the hero's name, its own in the scenario
       * @returns {Promise<object>} { target, combat, card, hangingOn, cost, luck }: the hero; the combat; card(round) waits for the hero's turn card of that round; hangingOn() and cost() and luck() read the hero now
       */
      t.hangingOnCombat = async name => {
        for (const key of ['pulpRuleIgnoreMajorWounds', 'pulpRuleLuckUnconsciousness']) {
          await t.setting(key, true)
        }
        const hit = await t.woundHit({ name, hp: 8, damage: '1D10', damageDice: [[10, 8]], conditions: ['dying', 'unconscious'], conRoll: false })
        const damageCard = t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ChatDamage')[0]
        const target = { id: hit.targetId }
        await t.luckSpend(damageCard.id, 'avoidUnconsciousness')
        const actor = () => game.actors.get(target.id)
        await t.waitConditions(target, ['dying'], { others: ['hangingOn'] })
        const attacker = game.actors.getName(name + "'s Attacker")
        const combat = await t.combat([attacker, actor()])
        // The combat the Keeper's tracker shows, so its controls act on it
        await combat.activate()
        await combat.startCombat()
        return {
          target,
          combat,
          card: round => t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7HangingOn' && m.flags.CoC7.load.round === round),
          hangingOn: () => actor().statuses.has('hangingOn'),
          cost: () => actor().system.config.luckAvoidUnconsciousness,
          luck: () => actor().system.attribs.lck.value
        }
      }

      /**
       * The Keeper moves the combat the tracker shows to its next turn by the tracker's Next Turn, then goes back to the chat
       * @param {Document} combat
       * @returns {Promise}
       */
      t.nextTurn = async combat => {
        const at = { round: combat.round, turn: combat.turn }
        await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="combat"]')
        await t.click('Keeper', '#combat .combat-controls button[data-action="nextTurn"]')
        await t.waitFor(() => combat.round !== at.round || combat.turn !== at.turn)
        await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="chat"]')
      }

      /**
       * The Keeper ends the combat the tracker shows by the tracker's End Combat and its confirmation's Yes, then goes back to the chat
       * @param {Document} combat
       * @returns {Promise}
       */
      t.endCombat = async combat => {
        await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="combat"]')
        await t.click('Keeper', '#combat .combat-controls button[data-action="endCombat"]')
        await t.click('Keeper', '.application.dialog button[data-action="yes"]')
        await t.waitFor(() => !game.combats.has(combat.id))
        await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="chat"]')
      }

      /**
       * Click a tool of the Keeper's tools in the scene controls, as the Keeper does: the tools' group, then the tool
       * @param {string} tool the tool's name, such as startrest or devphase
       * @returns {Promise}
       */
      t.keeperTool = async tool => {
        await t.click('Keeper', '#scene-controls [data-control="coc7menu"]')
        await t.click('Keeper', '#scene-controls [data-tool="' + tool + '"]')
      }

      /**
       * Give an actor a skill of its own at a value, all of it its base
       * @param {Document|object} actor anything with the actor's id
       * @param {object} options
       * @param {string} options.name
       * @param {int} options.value
       * @param {string} options.cocid its CoC ID, '' for none
       * @param {boolean} options.developement whether it is marked for development, as a success in play marks it
       * @param {object} options.system further system data, such as a specialization's skillName and specialization
       * @returns {Promise<Document>}
       */
      t.skill = async (actor, { name, value, cocid = '', developement = false, system = {} }) => {
        const [skill] = await game.actors.get(actor.id).createEmbeddedDocuments('Item', [{
          name,
          type: 'skill',
          system: { base: String(value), adjustments: { base: value }, flags: { developement }, properties: {}, ...system },
          flags: (cocid ? { CoC7: { cocidFlag: { id: cocid, lang: 'en', priority: 0 } } } : {})
        }])
        return skill
      }

      /**
       * The Keeper rests investigators with the Keeper's tools' Start Rest: each one's box ticked in its dialog, then Start Rest; waits for the rest's chat message and each one's day restarted, its loss today 0 and its limit a fifth of its Sanity, rounded up
       * @param {Array} actors
       * @returns {Promise}
       */
      t.rest = async actors => {
        const before = new Set(game.messages.map(m => m.id))
        await t.keeperTool('startrest')
        for (const actor of actors) {
          await t.click('Keeper', '#CoC7RestTargets input[name="CoC7RestTargets' + actor.id + '"]')
        }
        await t.click('Keeper', '#CoC7RestTargets button[data-action="start"]')
        await waitFor(() => game.messages.find(m => !before.has(m.id) && m.flavor === game.i18n.localize('CoC7.dreaming')))
        for (const actor of actors) {
          await waitFor(() => {
            const san = game.actors.get(actor.id).system.attribs.san
            return san.dailyLoss === 0 && san.dailyLimit === Math.ceil(san.value / 5)
          })
        }
        await t.click('Keeper', '#scene-controls [data-control="tokens"]')
      }

      /**
       * An investigator of the scenario's own, from Live Shooter, owned by Test Player 1, with the Sanity and INT given and, where asked, a Cthulhu Mythos skill; never rested, its daily limit the base actors' 0, which its first loss raises to a fifth of its Sanity
       * @param {object} options
       * @param {string} options.name
       * @param {int} options.san
       * @param {int} options.int
       * @param {int|null} options.cthulhuMythos its Cthulhu Mythos skill, null for none
       * @param {int} options.row the grid row its token stands on
       * @param {object} options.system further changes to its system data
       * @returns {Promise<Document>}
       */
      t.investigator = async ({ name, san = 45, int = 50, cthulhuMythos = null, row = 2, system = {} }) => {
        const investigator = await t.spawn('Live Shooter', { name, at: { x: 2, y: row }, changes: { system: foundry.utils.mergeObject({ attribs: { san: { value: san } }, characteristics: { int: { value: int } } }, system) } })
        if (cthulhuMythos !== null) {
          await t.skill(investigator, { name: 'Cthulhu Mythos', value: cthulhuMythos, cocid: 'i.skill.cthulhu-mythos' })
        }
        return investigator
      }

      /**
       * A creature of the scenario's own, from Live Target, with the Sanity loss and the Type given, its sheet locked, as the Keeper locks an NPC's for play
       * @param {object} options
       * @param {string} options.name
       * @param {string} options.type the creature's Type, which names the kind of monster its losses are recorded against
       * @param {string} options.passed the loss left of the slash
       * @param {string} options.failed the loss right of the slash
       * @param {int} options.row the grid row its token stands on
       * @returns {Promise<Document>}
       */
      t.creature = ({ name, type, passed, failed, row = 2 }) => t.spawn('Live Target', { name, at: { x: 6, y: row }, changes: { system: { infos: { type }, special: { sanLoss: { checkPassed: passed, checkFailled: failed } }, flags: { locked: true } } } })

      /**
       * The Keeper calls for a creature's Sanity roll as play does: the investigator's token targeted in the Keeper's page, and the Sanity loss clicked on the creature's sheet
       * @param {Document} creature
       * @param {Document} investigator
       * @returns {Promise<Document>} the investigator's Sanity check card
       */
      t.sanCard = async (creature, investigator) => {
        const before = new Set(game.messages.map(m => m.id))
        const scene = game.scenes.active
        await t.inPage('Keeper', ids => globalThis.liveTest.target(ids), [scene.tokens.find(token => token.actorId === investigator.id).id])
        await t.clickSheet('Keeper', creature, '.roll-san')
        const card = await waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7SanCheckCard'))
        await t.inPage('Keeper', () => globalThis.liveTest.target([]))
        await globalThis.liveTest.closeSheets()
        return card
      }

      /**
       * Click a control on a Sanity check card in a page, the dice given fixed there first, and wait until the card is saved again and drawn so in the page and the Keeper's, then put the page's dice back
       * @param {string} page
       * @param {string} messageId
       * @param {string} action the control's data-action, such as rollSanCheck or roll-int-check
       * @param {Array|null} dice
       * @returns {Promise<Document>} the card as saved
       */
      t.sanStep = async (page, messageId, action, dice = null) => {
        const before = game.messages.get(messageId)._stats.modifiedTime
        await t.drawn(page, messageId)
        if (dice) {
          await t.dice(page, dice)
        }
        await t.clickCard(page, messageId, '[data-action="' + action + '"]')
        await waitFor(() => game.messages.get(messageId)._stats.modifiedTime > before)
        if (dice) {
          await inPage(page, () => globalThis.liveTest.waitFor(() => globalThis.liveTest.queue.length === 0))
          await release(page)
        }
        await t.drawn('Keeper', messageId)
        if (page !== 'Keeper') {
          await t.drawn(page, messageId)
        }
        return game.messages.get(messageId)
      }

      /**
       * What the Keeper's page shows of a Sanity check card, once drawn from its data as saved: its tags and lines, the controls it offers, and the values it records
       * @param {string} messageId
       * @returns {Promise<object>} { tags, actions, load }
       */
      t.sanShown = async messageId => {
        await t.drawn('Keeper', messageId)
        const card = '#chat .chat-message[data-message-id="' + messageId + '"] '
        const load = game.messages.get(messageId).flags.CoC7.load
        return {
          tags: [...document.querySelectorAll(card + '.tag, ' + card + '.coc7-chat-description > .coc7-chat-description')].map(element => element.textContent.trim().replace(/\s+/g, ' ')),
          actions: [...document.querySelectorAll(card + 'button[data-action]')].map(button => button.dataset.action),
          rolls: game.messages.get(messageId).rolls.map(roll => roll.formula.toLowerCase().replace(/\s+/g, '') + '=' + roll.total),
          load: Object.fromEntries(['hasInsanity', 'temporaryInsane', 'insaneHours', 'indefinitelyInsane', 'permanentlyInsane', 'memoryRepressed', 'immuneAlreadyInBout', 'immuneToCreature', 'limitedLossToCreature', 'rolledSanLoss', 'preHardenedSanLoss', 'sanLossFinal', 'boutDuration', 'mythosGained', 'cardOpen'].map(key => [key, load[key] ?? null]))
        }
      }

      /**
       * An investigator's Sanity as it stands, with its statuses and condition fields
       * @param {Document|object} actor anything with the actor's id
       * @returns {object} { san, max, dailyLoss, dailyLimit, statuses, conditions, events }
       */
      t.sanity = actor => {
        const document = game.actors.get(actor.id)
        const san = document.system.attribs.san
        return { san: san.value, max: san.max, dailyLoss: san.dailyLoss, dailyLimit: san.dailyLimit, ...t.conditionsOf(actor), events: document.system.sanityLossEvents.map(e => ({ type: e.type, totalLoss: e.totalLoss })) }
      }

      /**
       * The Keeper applies a Sanity check card's loss with its Apply control, and waits until the investigator's Sanity has fallen by it
       * @param {string} messageId
       * @param {Document|object} actor anything with the actor's id
       * @returns {Promise}
       */
      t.applySan = async (messageId, actor) => {
        const san = game.actors.get(actor.id).system.attribs.san.value
        const loss = game.messages.get(messageId).flags.CoC7.load.sanLossFinal
        await t.sanStep('Keeper', messageId, 'sanLossApplied')
        await waitFor(() => game.actors.get(actor.id).system.attribs.san.value === Math.max(0, san - loss))
      }

      /**
       * The Keeper ends a bout of madness with the card's End bout of madness, and waits until the investigator no longer holds the Bout of Madness status
       * @param {string} messageId
       * @param {Document|object} actor anything with the actor's id
       * @returns {Promise}
       */
      t.endBout = async (messageId, actor) => {
        await t.sanStep('Keeper', messageId, 'boutOfMadnessOver')
        await waitFor(() => !game.actors.get(actor.id).statuses.has('tempoInsane'))
      }

      /**
       * Test Player 1 rolls the hours of its investigator's temporary insanity, 1D10, with the card's button
       * @param {string} messageId
       * @param {number} face the d10's face
       * @returns {Promise}
       */
      t.insaneHours = async (messageId, face) => {
        await t.sanStep('Test Player 1', messageId, 'roll-insane-hours', [[10, face]])
      }

      /**
       * The Keeper chooses how a bout of madness is played, then Test Player 1 rolls its length, 1D10, with the card's button
       * @param {string} messageId
       * @param {string} kind RealTime or Summary
       * @param {number} face the d10's face
       * @returns {Promise}
       */
      t.bout = async (messageId, kind, face) => {
        await t.sanStep('Keeper', messageId, 'enterBoutOfMadness' + kind)
        await t.sanStep('Test Player 1', messageId, 'roll-bout-duration', [[10, face]])
      }

      /**
       * Test Player 1's investigator made temporarily insane, its bout not yet begun: a Sanity check card of the creature's, a failed roll of 83 losing the most of 1D6, 6 of 45; an INT roll of 23, a success; and 7 of 1D10 hours; waits until it holds Insanity
       * @param {Document} creature the source, its failed loss 1D6
       * @param {Document|object} actor anything with the investigator's id
       * @returns {Promise<Document>} the card's message
       */
      t.temporarilyInsane = async (creature, actor) => {
        const card = await t.sanCard(creature, actor)
        await t.failSan(card.id, actor, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 6]] })
        await t.sanStep('Test Player 1', card.id, 'roll-int-check', [[10, 2], [10, 3]])
        await t.insaneHours(card.id, 7)
        await t.waitConditions(actor, ['indefInsane'])
        return card
      }

      /**
       * An investigator temporarily insane, its bout not yet begun, in a started combat: a ghoul's failed roll and loss of 6 of 45, an INT roll of 23 and 7 hours; then a combat of the ghoul and the investigator, the ghoul's turn first, the combat the Keeper's tracker shows
       * @param {string} name the investigator's name, its own in the scenario
       * @returns {Promise<object>} { harvey, card, combat, whispers }: the investigator, its Sanity check card, the combat, and whispers() the messages whispered about its bout since, each { content, to }, to the names of those it is whispered to, sorted
       */
      t.boutCombat = async name => {
        const harvey = await t.investigator({ name })
        const ghoul = await t.creature({ name: name + "'s Ghoul", type: 'Ghoul', passed: '0', failed: '1D6' })
        const card = await t.temporarilyInsane(ghoul, harvey)
        const combat = await t.combat([ghoul, harvey])
        await combat.activate()
        await combat.startCombat()
        const before = new Set(game.messages.map(m => m.id))
        const whispers = () => game.messages.filter(m => !before.has(m.id) && m.speaker.actor === harvey.id && m.whisper.length > 0 && !m.flags.CoC7?.load).sort((a, b) => a.timestamp - b.timestamp).map(m => ({ content: m.content, to: m.whisper.map(id => game.users.get(id).name).sort() }))
        return { harvey, card, combat, whispers }
      }

      /**
       * The development phase as play makes it: the Keeper switches it on with the Keeper's tools' Development Phase, set back when the scenario's documents are removed, and Test Player 1 clicks Development Phase on the investigator's Development tab with the dice given; waits until its chat message is posted, its updates to the actor have arrived, which a flag the player's page then sets on the actor arrives after, and no skill is marked for development
       * @param {Document|object} actor anything with the actor's id
       * @param {Array} dice the development rolls', in the order they are drawn
       * @returns {Promise}
       */
      t.developmentPhase = async (actor, dice) => {
        // Entered below the control: the phase rolled from the sheets, upstream's, chosen as setup, the rule under test being the sheets' phase and not the Game Rules choice (diary decision 2026-12-11: the development phase rolled on chat cards)
        await t.setting('developmentPhase', 'sheets')
        if (!game.settings.get('CoC7', 'developmentEnabled')) {
          await t.setting('developmentEnabled', false)
          // The tools drawn from the settings as they stand: a scenario before set the setting back below the control, which leaves the toggle drawn as it was
          await ui.controls.render({ reset: true })
          await t.keeperTool('devphase')
          await waitFor(() => game.settings.get('CoC7', 'developmentEnabled'))
          await t.click('Keeper', '#scene-controls [data-control="tokens"]')
        }
        const before = new Set(game.messages.map(m => m.id))
        await t.clickSheet('Test Player 1', actor, 'a[data-group="primary"][data-tab="development"]')
        await t.dice('Test Player 1', dice)
        await t.clickSheet('Test Player 1', actor, 'div.skill-development')
        await waitFor(() => game.messages.find(m => !before.has(m.id) && m.speaker.actor === actor.id))
        await inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => globalThis.liveTest.queue.length === 0))
        await release('Test Player 1')
        const barrier = foundry.utils.randomID()
        await inPage('Test Player 1', ([id, value]) => game.actors.get(id).setFlag('CoC7', 'liveTestBarrier', value), [actor.id, barrier])
        await waitFor(() => game.actors.get(actor.id).getFlag('CoC7', 'liveTestBarrier') === barrier && !game.actors.get(actor.id).items.some(item => item.type === 'skill' && item.system.flags.developement))
      }

      /**
       * Test Player 1 reads a tome for the first time, as play does: Initial Reading on the tome's sheet, and the roll dialog's Roll Dice, with the dice given for the language roll; a success makes the tome's Sanity check card
       * @param {Document|object} actor anything with the actor's id, the tome's reader
       * @param {Document} tome the reader's own
       * @param {Array} dice
       * @returns {Promise<Document>} the tome's Sanity check card
       */
      t.readTome = async (actor, tome, dice) => {
        const before = new Set(game.messages.map(m => m.id))
        await t.clickSheet('Test Player 1', tome, '[data-action="attemptInitialReading"]')
        await t.dice('Test Player 1', dice)
        await t.click('Test Player 1', '.application.dialog button[data-action="ok"]')
        const card = await waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7SanCheckCard' && m.flags.CoC7.load.actorUuid === game.actors.get(actor.id).uuid))
        await release('Test Player 1')
        await inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
        return card
      }

      /**
       * A failed Sanity roll as play makes it: Test Player 1 rolls the card with its dice, the Keeper marks the involuntary action done, Test Player 1 rolls the loss with its dice where the card asks for it, and the Keeper applies the loss
       * @param {string} messageId
       * @param {Document|object} actor anything with the actor's id
       * @param {object} options
       * @param {Array} options.sanDice
       * @param {Array|null} options.lossDice null where the card asks no loss roll
       * @returns {Promise}
       */
      t.failSan = async (messageId, actor, { sanDice, lossDice = null }) => {
        await t.sanStep('Test Player 1', messageId, 'rollSanCheck', sanDice)
        await t.sanStep('Keeper', messageId, 'involuntaryActionPerformed')
        if (lossDice) {
          await t.sanStep('Test Player 1', messageId, 'roll-san-loss', lossDice)
        }
        if (game.messages.get(messageId).flags.CoC7.load.sanLossApplied !== true) {
          await t.applySan(messageId, actor)
        }
      }

      return t
    },

    /**
     * Remove what a scenario made, so the next scenario starts from the base world: its combats, its actors and their tokens, every chat message not kept, and each CoC7 world setting it changed set back
     * @param {object} made { actors, combats, settings }, settings each changed setting's value before the scenario
     * @param {Set|null} kept the ids of the chat messages there before the scenario began, null to remove none; not made.messages, which markMessages adds to
     */
    async removeMade (made, kept) {
      await Combat.implementation.deleteDocuments(made.combats.filter(id => game.combats.has(id)))
      const scene = game.scenes.active
      await scene.deleteEmbeddedDocuments('Token', scene.tokens.filter(t => made.actors.includes(t.actorId)).map(t => t.id))
      await Actor.implementation.deleteDocuments(made.actors.filter(id => game.actors.has(id)))
      for (const [key, value] of Object.entries(made.settings ?? {})) {
        await game.settings.set('CoC7', key, value)
      }
      for (const [id, character] of Object.entries(made.users ?? {})) {
        await game.users.get(id)?.update({ character })
      }
      if (kept) {
        await ChatMessage.implementation.deleteDocuments(game.messages.filter(m => !kept.has(m.id)).map(m => m.id))
      }
    },

    /**
     * Run each scenario in the Keeper's page, removing what it made when it ends
     * @param {Array} scenarios [[name, fn], ...], fn given the scenario's context
     * @param {object} options
     * @param {Array} options.players the players logged in
     * @param {Function} options.asUser fvtt js's asUser
     * @param {Function} options.waitFor fvtt js's waitFor
     * @param {object} options.inputs fvtt js's clickAs, fillAs, pressAs, selectAs and setFilesAs
     * @param {number} options.limit seconds a scenario may take
     * @returns {Promise<object>} what each scenario saw, keyed by name
     */
    runScenarios (scenarios, { players, asUser, waitFor, inputs, limit }) {
      let made
      let kept
      return this.runEach(scenarios, {
        pages: ['Keeper', ...players],
        asUser,
        limit,
        make: result => {
          kept = new Set(game.messages.map(m => m.id))
          made = { actors: [], combats: [], settings: {}, messages: new Set(kept) }
          return this.keeperContext(this.context({ keeper: game.user.name, players, asUser, waitFor, inputs, result }), made)
        },
        finish: () => this.removeMade(made, kept)
      })
    },

    /**
     * The first of a no-Keeper file's three calls, in the Keeper's page: run each scenario's setup, which makes what a player cannot and returns JSON data, and keep what it made for the last call to remove
     * @param {Array} setups [[name, fn], ...], fn given the Keeper's context
     * @param {object} options
     * @param {Function} options.asUser fvtt js's asUser
     * @param {Function} options.waitFor fvtt js's waitFor
     * @param {object} options.inputs fvtt js's clickAs, fillAs, pressAs, selectAs and setFilesAs
     * @param {number} options.limit seconds a setup may take
     * @returns {Promise<object>} each setup's result keyed by name, its value the data, with made: the ids of its actors and combats
     */
    async setupScenarios (setups, { asUser, waitFor, inputs, limit }) {
      const made = {}
      const results = await this.runEach(setups, {
        pages: ['Keeper'],
        asUser,
        limit,
        make: (result, name) => {
          made[name] = { actors: [], combats: [], settings: {}, messages: new Set(game.messages.map(m => m.id)) }
          return this.keeperContext(this.context({ keeper: game.user.name, players: [], asUser, waitFor, inputs, result }), made[name])
        }
      })
      for (const [name, result] of Object.entries(results)) {
        result.made = { actors: made[name]?.actors ?? [], combats: made[name]?.combats ?? [], settings: made[name]?.settings ?? {} }
      }
      return results
    },

    /**
     * The second call, in the first player's page with no Keeper connected: refuse to start where a Gamemaster is active, then run each scenario's play with its setup's data, recording the Gamemaster active as it began
     * @param {Array} plays [[name, fn], ...], fn given the context and the setup's data
     * @param {object} options
     * @param {Array} options.players the players logged in, the first running this code
     * @param {object} options.data each setup's data, keyed by name
     * @param {Function} options.asUser fvtt js's asUser
     * @param {Function} options.waitFor fvtt js's waitFor
     * @param {object} options.inputs fvtt js's clickAs, fillAs, pressAs, selectAs and setFilesAs
     * @param {number} options.limit seconds a play may take
     * @returns {Promise<object>} what each play saw keyed by name, with activeGM: the name of the Gamemaster active as it began, null for none
     */
    async playScenarios (plays, { players, data, asUser, waitFor, inputs, limit }) {
      if (game.users.activeGM) {
        throw new Error('Refused: a Gamemaster is connected, ' + game.users.activeGM.name)
      }
      const results = await this.runEach(plays.map(([name, play]) => [name, t => {
        t.activeGM = game.users.activeGM?.name ?? null
        return play(t, data[name])
      }]), {
        pages: players,
        asUser,
        limit,
        make: result => this.context({ keeper: null, players, asUser, waitFor, inputs, result }),
        finish: async (result, t) => {
          result.activeGM = t?.activeGM ?? null
        }
      })
      return results
    },

    /**
     * The last call, in the Keeper's page: run each scenario's check, given its setup's data, to read what a player cannot, and remove what its setup made; then remove every chat message made since the first call began
     * @param {Array} checks [[name, fn|null], ...], fn given the Keeper's context and the setup's data
     * @param {object} options
     * @param {object} options.setups each setup's result keyed by name, as setupScenarios returned it
     * @param {Array} options.messages the ids of the chat messages there before the first call
     * @param {Function} options.asUser fvtt js's asUser
     * @param {Function} options.waitFor fvtt js's waitFor
     * @param {object} options.inputs fvtt js's clickAs, fillAs, pressAs, selectAs and setFilesAs
     * @param {number} options.limit seconds a check may take
     * @returns {Promise<object>} what each check saw, keyed by name
     */
    async checkScenarios (checks, { setups, messages, asUser, waitFor, inputs, limit }) {
      const made = {}
      const results = await this.runEach(checks.map(([name, check]) => [name, t => (check ? check(t, setups[name]?.value) : null)]), {
        pages: ['Keeper'],
        asUser,
        limit,
        make: (result, name) => {
          made[name] = { actors: setups[name]?.made?.actors ?? [], combats: setups[name]?.made?.combats ?? [], settings: setups[name]?.made?.settings ?? {}, messages: new Set(game.messages.map(m => m.id)) }
          return this.keeperContext(this.context({ keeper: game.user.name, players: [], asUser, waitFor, inputs, result }), made[name])
        },
        // Its messages kept until every check has read them
        finish: (result, t, name) => this.removeMade(made[name], null)
      })
      await this.removeMade({ actors: [], combats: [] }, new Set(messages))
      return results
    }
  }
  globalThis.liveTest.watchNotes()
  globalThis.liveTest.markDrawn()
  globalThis.liveTest.showChat()
}
