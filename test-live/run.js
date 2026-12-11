// npm run test-live [file ...]: build the branch into the test server, rebuild the test world from the base files, and run the live tests, one file at a time. Run outside the Claude Code sandbox, since fvtt reaches the server on localhost
import { spawnSync } from 'node:child_process'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fvtt, fvttJs } from './lib/fvtt.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(here)
const configFile = path.join(root, 'fvtt.config.json')
const SERVER = 'test'
const WORLD = 'coc7-test'
// The files in the order they run; the world without Effect Macro last, since it switches the module off
const FILES = ['burn.live.js', 'burn-no-keeper.live.js', 'flame-pistol.live.js', 'skill-cost.live.js', 'develop-luck.live.js', 'weapon-fumble.live.js', 'weapon-hit.live.js', 'check-callback.live.js', 'no-ammo.live.js', 'attack-cost.live.js', 'weapon-no-keeper.live.js', 'keeper-hold.live.js', 'keeper-hold-no-keeper.live.js', 'prone.live.js', 'rapid-fire.live.js', 'range-bands.live.js', 'maneuver.live.js', 'opposed-card.live.js', 'luck-push.live.js', 'initiative.live.js', 'spell-header.live.js', 'weapon-dice.live.js', 'damage-card.live.js', 'wounds.live.js', 'talent-round.live.js', 'sanity.live.js', 'development.live.js', 'development-cards.live.js', 'pulp-luck.live.js', 'hanging-on.live.js', 'fork-api.live.js', 'dice-shown.live.js', 'no-effect-macro.live.js']
// Who owns each base actor, by the player's name, since a user's id differs between the dev and test worlds
const OWNERS = { 'Live Shooter': 'Test Player 1' }
// World settings the reset leaves alone: the system's record of the migrations it has run
const SETTINGS_KEPT = ['systemUpdateVersion', 'systemUpdatedModuleVersion']

/**
 * Run a command, its output shown, and stop the run where it fails
 * @param {string} command
 * @param {Array} args
 */
function run (command, args) {
  console.log('> ' + [command, ...args].join(' '))
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) {
    throw new Error(command + ' ' + args.join(' ') + ' exited ' + (result.status ?? result.signal))
  }
}

/**
 * Run an fvtt command, its output shown, and stop the run where it fails
 * @param {Array} args
 */
async function fvttStep (args) {
  console.log('> fvtt ' + args.join(' '))
  const { code, stdout, stderr } = await fvtt(args)
  process.stdout.write(stdout)
  process.stderr.write(stderr)
  if (code !== 0) {
    throw new Error('fvtt ' + args.join(' ') + ' exited ' + code)
  }
}

/**
 * Build the branch into the test server's data folder, the build's server selection in fvtt.config.json put back as it was found, whatever happens
 */
async function build () {
  const text = await readFile(configFile, 'utf8')
  const config = JSON.parse(text)
  if (typeof config[SERVER] !== 'string') {
    throw new Error('fvtt.config.json names no ' + SERVER + ' server')
  }
  // A run that found the test server selected leaves dev selected, so no later build goes into the test server unasked
  const restore = (config.currentSelection === SERVER ? text.replace('"currentSelection": "' + SERVER + '"', '"currentSelection": "dev"') : text)
  const putBack = () => writeFile(configFile, restore)
  const onSignal = signal => {
    writeFile(configFile, restore).finally(() => process.exit(signal === 'SIGINT' ? 130 : 143))
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)
  try {
    await writeFile(configFile, JSON.stringify({ ...config, currentSelection: SERVER }, null, 2) + '\n')
    // The packs are rebuilt each run, so the hh-items pack under test is the branch's; the manuals and roll requests too, since the build refuses to start without them and a new worktree has none
    run('npm', ['run', 'compendiums-build'])
    run('npm', ['run', 'manuals-build'])
    run('npm', ['run', 'roll-requests-build'])
    run('npm', ['run', 'build'])
  } finally {
    await putBack()
    process.removeListener('SIGINT', onSignal)
    process.removeListener('SIGTERM', onSignal)
  }
}

/**
 * The base files: Foundry exports of the test actors and scene
 * @returns {Promise<Array>} [{ documentName, data }]
 */
async function baseFiles () {
  const folder = path.join(here, 'fixtures')
  const files = (await readdir(folder)).filter(f => f.endsWith('.json')).sort()
  return Promise.all(files.map(async file => ({
    documentName: file.split('-')[1],
    data: JSON.parse(await readFile(path.join(folder, file), 'utf8'))
  })))
}

/**
 * Refuse a wrong world or anyone else connected, then empty the world, load the base files through Foundry's import, set the owners and the settings, and switch Effect Macro on alone
 */
async function resetWorld () {
  const files = await baseFiles()
  const summary = await fvttJs(`
    const world = ${JSON.stringify(WORLD)}
    if (game.world.id !== world) {
      throw new Error('Refused: the world is ' + game.world.id + ', not ' + world)
    }
    if (game.users.activeGM?.id !== game.user.id) {
      throw new Error('Refused: the active Gamemaster is ' + game.users.activeGM?.name + ', not this login')
    }
    const others = game.users.filter(u => u.active && u.id !== game.user.id).map(u => u.name)
    if (others.length) {
      throw new Error('Refused: connected besides this login: ' + others.join(', '))
    }
    for (const collection of [game.combats, game.messages, game.scenes, game.actors, game.items, game.folders]) {
      await collection.documentClass.deleteDocuments(collection.map(d => d.id))
    }
    for (const { documentName, data } of ${JSON.stringify(files)}) {
      const cls = CONFIG[documentName].documentClass
      const document = await cls.fromImport(data)
      await cls.create(document.toObject(), { keepId: true })
    }
    for (const actor of game.actors) {
      await actor.setFlag('CoC7', 'liveTestBase', true)
    }
    for (const [name, player] of Object.entries(${JSON.stringify(OWNERS)})) {
      const user = game.users.getName(player)
      await game.actors.getName(name).update({ ['ownership.' + user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER })
    }
    await game.scenes.contents[0].activate()
    const kept = ${JSON.stringify(SETTINGS_KEPT)}
    const reset = []
    for (const setting of game.settings.settings.values()) {
      if (setting.namespace === 'CoC7' && setting.scope === 'world' && !kept.includes(setting.key)) {
        const value = game.settings.get('CoC7', setting.key)
        const initial = (typeof setting.default === 'function' ? setting.default() : setting.default)
        if (initial !== undefined && JSON.stringify(value) !== JSON.stringify(initial)) {
          await game.settings.set('CoC7', setting.key, initial)
          reset.push(setting.key)
        }
      }
    }
    // Effect Macro on and no other module; a page loads the change at its next login
    const modules = { effectmacro: true }
    const switched = JSON.stringify(game.settings.get('core', 'moduleConfiguration')) !== JSON.stringify(modules)
    if (switched) {
      await game.settings.set('core', 'moduleConfiguration', modules)
    }
    return { actors: game.actors.map(a => a.name), scenes: game.scenes.map(s => s.name), reset, switched }
  `, { server: SERVER, timeout: 120 })
  console.log('The test world reset: ' + JSON.stringify(summary))
  const check = await fvttJs(`
    return { modules: [...game.modules].filter(m => m.active).map(m => m.id), system: game.system.version }
  `, { server: SERVER })
  if (JSON.stringify(check.modules) !== JSON.stringify(['effectmacro'])) {
    throw new Error('The test world runs ' + JSON.stringify(check.modules) + ', not Effect Macro alone')
  }
}

const chosen = process.argv.slice(2)
const files = (chosen.length ? FILES.filter(f => chosen.includes(f)) : FILES)
if (chosen.some(f => !FILES.includes(f))) {
  console.error('Unknown live test file: ' + chosen.filter(f => !FILES.includes(f)).join(', '))
  process.exit(2)
}
try {
  const { stdout } = await fvtt(['list'])
  if (stdout.split('\n').some(line => line.startsWith(SERVER + ' ') && line.includes('running'))) {
    await fvttStep(['stop', SERVER])
  }
  await build()
  // Refused where someone is connected to the dev server
  await fvttStep(['launch', SERVER])
  await resetWorld()
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
// One node --test for each file, in FILES' order, since node --test sorts the files it is given by name; a file that fails does not stop those after it
const failed = []
for (const file of files) {
  console.log('> node --test ' + file)
  const result = spawnSync(process.execPath, ['--test', path.join(here, file)], { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) {
    failed.push(file)
  }
}
console.log(failed.length ? 'Live test files failed: ' + failed.join(', ') : 'Every live test file passed: ' + files.join(', '))
process.exit(failed.length ? 1 : 0)
