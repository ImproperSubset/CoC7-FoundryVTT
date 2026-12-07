import assert from 'node:assert/strict'
import { fvttJs } from './fvtt.js'
import { installLiveTest } from './page.js'

// Seconds a scenario may take in the page before it is recorded as failed
const SCENARIO_LIMIT = 120

/**
 * Run a live test file's scenarios in one fvtt js call on the test server: the Keeper and the players given log in, the helper is installed in each page, and each scenario runs in the Keeper's page in turn. A scenario is an async function given its context, t; it crosses into the page as source text, so it uses only t, its own code and the page's globals. The canvas's drawing is stopped in each page; a scenario about something drawn, or that waits on a canvas animation, gives { drawing: true }, and has the drawing on in each page while it runs
 * @param {Array} scenarios [[name, fn, options], ...], options optional
 * @param {object} options
 * @param {Array} options.players the players the scenarios act as
 * @returns {Promise<object>} what each scenario saw, keyed by name
 */
export async function runScenarios (scenarios, { players = [] } = {}) {
  const code = [
    'const installLiveTest = ' + installLiveTest.toString(),
    'installLiveTest()',
    'const players = ' + JSON.stringify(players),
    'for (const player of players) {',
    "  await asUser(player, source => { (new Function('return ' + source))()(); return true }, installLiveTest.toString())",
    '}',
    'const scenarios = [',
    scenarios.map(([name, fn, options = {}]) => '[' + JSON.stringify(name) + ', ' + fn.toString() + ', ' + JSON.stringify(options) + ']').join(',\n'),
    ']',
    'return globalThis.liveTest.runScenarios(scenarios, { players, asUser, waitFor, limit: ' + SCENARIO_LIMIT + ' })'
  ].join('\n')
  // The call's own limit covers every scenario's, so a scenario that hangs fails on its own limit, not the call's
  return fvttJs(code, { players, timeout: SCENARIO_LIMIT * (scenarios.length + 1) })
}

/**
 * Assert what every scenario must hold: it ran without throwing, showed no error notification but those expected, and drew every face it gave, no more and no fewer
 * @param {object} result one scenario's result from runScenarios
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
