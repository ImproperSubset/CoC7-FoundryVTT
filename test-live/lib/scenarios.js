import assert from 'node:assert/strict'
import { fvttJs } from './fvtt.js'
import { installLiveTest } from './page.js'

// Seconds a scenario may take in the page before it is recorded as failed
const SCENARIO_LIMIT = 120

// fvtt js's inputs a person makes, each in any logged-in user's page: a click, typing, a key, a choice and files
const INPUTS = '{ clickAs, fillAs, pressAs, selectAs, setFilesAs }'

/**
 * The code that opens each fvtt js call: the helper installed in the code's own page and in each player's
 * @param {Array} players
 * @returns {string}
 */
function installCode (players) {
  return [
    'const installLiveTest = ' + installLiveTest.toString(),
    'installLiveTest()',
    'const players = ' + JSON.stringify(players),
    'for (const player of players) {',
    "  await asUser(player, source => { (new Function('return ' + source))()(); return true }, installLiveTest.toString())",
    '}'
  ].join('\n')
}

/**
 * The source of an array of named functions, as page code
 * @param {Array} named [[name, fn|null], ...]
 * @returns {string}
 */
function namedSource (named) {
  return '[' + named.map(([name, fn]) => '[' + JSON.stringify(name) + ', ' + (fn ? fn.toString() : 'null') + ']').join(',\n') + ']'
}

/**
 * Run a live test file's scenarios in one fvtt js call on the test server: the Keeper and the players given log in, the helper is installed in each page, and each scenario runs in the Keeper's page in turn. A scenario is an async function given its context, t; it crosses into the page as source text, so it uses only t, its own code and the page's globals. The pages do not draw the canvas, as fvtt js opens them; a scenario about something drawn calls canvas.app.render() itself
 * @param {Array} scenarios [[name, fn], ...]
 * @param {object} options
 * @param {Array} options.players the players the scenarios act as
 * @returns {Promise<object>} what each scenario saw, keyed by name
 */
export async function runScenarios (scenarios, { players = [] } = {}) {
  const code = [
    installCode(players),
    'const scenarios = ' + namedSource(scenarios),
    'return globalThis.liveTest.runScenarios(scenarios, { players, asUser, waitFor, inputs: ' + INPUTS + ', limit: ' + SCENARIO_LIMIT + ' })'
  ].join('\n')
  // The call's own limit covers every scenario's, so a scenario that hangs fails on its own limit, not the call's
  return fvttJs(code, { players, timeout: SCENARIO_LIMIT * (scenarios.length + 1) })
}

/**
 * Run a live test file's scenarios with no Keeper connected, in three fvtt js calls for the whole file, since a call's time is mostly its logins. First, in a Keeper's call, each scenario's setup makes what a player cannot and returns JSON data. Then, in a call with the players and no Keeper, each scenario's play runs in the first player's page, given its setup's data; the call refuses to start where a Gamemaster is connected. Last, in a Keeper's call made whatever the play call did, each scenario's check reads what a player cannot, given the setup's data, and what the setups and plays made is removed. The scenarios share the world between the first call and the last, so each setup's actors have names and squares of their own, and each play acts only on what its own setup returned. A play's context has the pages, the dice, the notes and the real inputs, and no page 'Keeper'
 * @param {Array} scenarios [[name, { setup, play, check }], ...], check optional
 * @param {object} options
 * @param {Array} options.players the players logged in for the plays, the first running them
 * @returns {Promise<object>} what each scenario saw, keyed by name: value { setup, play, activeGM, check }, and every error, error notification and die of its three parts
 */
export async function runNoKeeperScenarios (scenarios, { players }) {
  const timeout = SCENARIO_LIMIT * (scenarios.length + 1)
  const pick = part => scenarios.map(([name, parts]) => [name, parts[part] ?? null])
  const setups = await fvttJs([
    installCode([]),
    'const messages = game.messages.map(m => m.id)',
    'const setups = await globalThis.liveTest.setupScenarios(' + namedSource(pick('setup')) + ', { asUser, waitFor, inputs: ' + INPUTS + ', limit: ' + SCENARIO_LIMIT + ' })',
    'return { messages, setups }'
  ].join('\n'), { timeout })
  const data = Object.fromEntries(Object.entries(setups.setups).map(([name, result]) => [name, result.value]))
  let plays = {}
  let checks = {}
  try {
    plays = await fvttJs([
      installCode(players),
      'return globalThis.liveTest.playScenarios(' + namedSource(pick('play')) + ', { players, data: ' + JSON.stringify(data) + ', asUser, waitFor, inputs: ' + INPUTS + ', limit: ' + SCENARIO_LIMIT + ' })'
    ].join('\n'), { players, noGm: true, timeout })
  } finally {
    checks = await fvttJs([
      installCode([]),
      'return globalThis.liveTest.checkScenarios(' + namedSource(pick('check')) + ', { setups: ' + JSON.stringify(setups.setups) + ', messages: ' + JSON.stringify(setups.messages) + ', asUser, waitFor, inputs: ' + INPUTS + ', limit: ' + SCENARIO_LIMIT + ' })'
    ].join('\n'), { timeout })
  }
  return Object.fromEntries(scenarios.map(([name]) => {
    const parts = [['Setup', setups.setups[name]], ['Play', plays[name]], ['Check', checks[name]]]
    const missing = parts.filter(([, result]) => !result).map(([part]) => part + ' did not run')
    const errors = parts.filter(([, result]) => result?.error).map(([part, result]) => part + ': ' + result.error)
    return [name, {
      value: { setup: setups.setups[name]?.value ?? null, play: plays[name]?.value ?? null, activeGM: plays[name]?.activeGM ?? null, check: checks[name]?.value ?? null },
      error: ([...missing, ...errors].join('\n') || null),
      dice: parts.flatMap(([, result]) => result?.dice ?? []),
      errors: parts.flatMap(([, result]) => result?.errors ?? [])
    }]
  }))
}

/**
 * Assert what every scenario must hold: it ran without throwing, showed no error notification but those expected, and drew every face it gave, no more and no fewer
 * @param {object} result one scenario's result from runScenarios or runNoKeeperScenarios
 * @param {object} options
 * @param {Array} options.errors the error notifications expected, each 'page: message'
 * @returns {*} what the scenario returned
 */
export function scenarioValue (result, { errors = [] } = {}) {
  assert.ok(result, 'The scenario did not run')
  assert.equal(result.error, null, result.error ?? '')
  assert.deepEqual(result.errors, errors, 'Error notifications')
  for (const record of result.dice) {
    assert.equal(record.left, 0, record.page + ' left faces undrawn: ' + JSON.stringify(record))
    assert.deepEqual(record.drawn, record.given, record.page + "'s dice")
  }
  return result.value
}
