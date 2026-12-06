import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import Handlebars from 'handlebars'

const handlebars = Handlebars.create()
handlebars.registerHelper('localize', key => key)
handlebars.registerHelper('and', (...args) => args.slice(0, -1).every(Boolean))
handlebars.registerHelper('or', (...args) => args.slice(0, -1).some(Boolean))
const template = handlebars.compile(fs.readFileSync(new URL('../static/templates/items/spell-header.hbs', import.meta.url), 'utf8'))

/**
 * Render the spell sheet's header part
 * @param {boolean} isKeeper
 * @param {object} system
 * @returns {string}
 */
function renderHeader (isKeeper, system) {
  return template({
    isKeeper,
    isOwner: !isKeeper,
    isEmbedded: true,
    automatedCast: false,
    document: {
      name: 'Contact Ghoul',
      img: 'icons/svg/book.svg',
      system: Object.assign({ source: 'Grand Grimoire', costText: '', castingTime: '' }, system)
    }
  })
}

const filled = { costText: '8 magic points; 1D3 Sanity points', castingTime: '1 hour' }

test('the Keeper gets Source on a row of its own, then a wrapping Cost box and a wrapping Casting time box, filled', () => {
  const html = renderHeader(true, filled)
  assert.match(html, /<div class="flexrow">\s*<label>CoC7\.Source:<\/label>\s*<input type="text" name="system\.source" value="Grand Grimoire" \/>\s*<\/div>/)
  assert.match(html, /<label>CoC7\.SpellCost:<\/label>\s*<textarea name="system\.costText" rows="2">8 magic points; 1D3 Sanity points<\/textarea>/)
  assert.match(html, /<label>CoC7\.Spell\.Cost\.CastingTime:<\/label>\s*<textarea name="system\.castingTime" rows="2">1 hour<\/textarea>/)
  assert.doesNotMatch(html, /<input[^>]*name="system\.(costText|castingTime)"/)
  assert.ok(html.indexOf('CoC7.Source:') < html.indexOf('CoC7.SpellCost:'))
  assert.ok(html.indexOf('CoC7.SpellCost:') < html.indexOf('CoC7.Spell.Cost.CastingTime:'))
})

test('the Keeper still gets both boxes when Cost and Casting time are empty', () => {
  const html = renderHeader(true, {})
  assert.match(html, /<textarea name="system\.costText" rows="2"><\/textarea>/)
  assert.match(html, /<textarea name="system\.castingTime" rows="2"><\/textarea>/)
})

test('the Keeper\'s boxes hold a value with markup escaped, so it cannot close the box', () => {
  const html = renderHeader(true, { castingTime: '1 round </textarea><b>x</b>' })
  assert.match(html, /<textarea name="system\.castingTime" rows="2">1 round &lt;\/textarea&gt;&lt;b&gt;x&lt;\/b&gt;<\/textarea>/)
  assert.ok(!html.includes('<b>x</b>'))
})

test('a player reads Cost and Casting time as plain text, with no box and no Source', () => {
  const html = renderHeader(false, filled)
  assert.ok(html.includes('CoC7.SpellCost:'))
  assert.ok(html.includes('8 magic points; 1D3 Sanity points'))
  assert.ok(html.includes('CoC7.Spell.Cost.CastingTime:'))
  assert.ok(html.includes('1 hour'))
  assert.doesNotMatch(html, /name="system\.(costText|castingTime|source)"/)
  assert.ok(!html.includes('CoC7.Source'))
  assert.ok(!html.includes('Grand Grimoire'))
  assert.ok(html.indexOf('CoC7.SpellCost:') < html.indexOf('CoC7.Spell.Cost.CastingTime:'))
})

test('a player sees neither line when Cost and Casting time are empty', () => {
  const html = renderHeader(false, {})
  assert.ok(!html.includes('CoC7.SpellCost'))
  assert.ok(!html.includes('CoC7.Spell.Cost.CastingTime'))
  assert.ok(!html.includes('CoC7.Source'))
  assert.doesNotMatch(html, /name="system\.(costText|castingTime|source)"/)
})

test('a player sees only the line that has a value', () => {
  const html = renderHeader(false, { castingTime: '1 round' })
  assert.ok(!html.includes('CoC7.SpellCost'))
  assert.ok(html.includes('CoC7.Spell.Cost.CastingTime:'))
  assert.ok(html.includes('1 round'))
})
