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
 * Run code in a server's world through fvtt js, logged in as the Keeper and the players given, and resolve to what it returned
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
  await writeFile(file, code)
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
