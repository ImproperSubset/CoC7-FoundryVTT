import { execFile } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

/**
 * Run an fvtt command, resolving to its exit status and output, whatever the status
 * @param {Array} args
 * @param {object} options
 * @param {number} options.timeout milliseconds before the command is killed, 0 for none
 * @returns {Promise<object>} { code, stdout, stderr }
 */
export function fvtt (args, { timeout = 0 } = {}) {
  return new Promise(resolve => {
    execFile('fvtt', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout }, (error, stdout, stderr) => {
      resolve({ code: (error ? (typeof error.code === 'number' ? error.code : 1) : 0), stdout, stderr })
    })
  })
}

/**
 * Stop the canvas's drawing in the page it runs in, once the canvas is ready. The headless page draws in software, a few frames a second, and each step of a call waits on a frame; with the ticker stopped the scene and its placeables stay, and only the drawing stops. It crosses into each page as source text, so it uses nothing from this module
 * @returns {Promise<boolean>} whether the drawing is stopped
 */
export async function stopDrawing () {
  // Foundry sets canvas.ready once it has drawn the viewed scene and made its placeables; with no active scene there is none to wait for
  const started = Date.now()
  while (game.scenes.active && !canvas.ready) {
    if (Date.now() - started > 30000) {
      throw new Error('The canvas was not ready in 30 s')
    }
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  canvas.app.ticker.stop()
  return !canvas.app.ticker.started
}

/**
 * Run code in a server's world through fvtt js, logged in as the Keeper and the players given, and resolve to what it returned. The canvas's drawing is stopped in each page before the code runs
 * @param {string} code the body of an async function, as fvtt js takes it
 * @param {object} options
 * @param {string} options.server
 * @param {Array} options.players
 * @param {number} options.timeout seconds for each login and for the code
 * @returns {Promise<*>}
 */
export async function fvttJs (code, { server = 'test', players = [], timeout = 60 } = {}) {
  const folder = await mkdtemp(path.join(tmpdir(), 'coc7-live-'))
  const file = path.join(folder, 'code.js')
  const stopping = [
    'const stopDrawing = ' + stopDrawing.toString(),
    'await stopDrawing()',
    ...players.map(player => 'await asUser(' + JSON.stringify(player) + ", source => (new Function('return ' + source))()(), stopDrawing.toString())")
  ]
  await writeFile(file, stopping.join('\n') + '\n' + code)
  const args = ['js', '--server', server, '-t', String(timeout), '-f', file]
  for (const player of players) {
    args.push('-p', player)
  }
  const { code: status, stdout, stderr } = await fvtt(args)
  if (status !== 0) {
    throw new Error('fvtt js exited ' + status + '\n' + stderr + stdout)
  }
  return (stdout.trim() === '' ? undefined : JSON.parse(stdout))
}
