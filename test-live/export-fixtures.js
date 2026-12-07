// Export the live tests' base files from the dev server's world: every actor and scene in a folder named 'CoC7 live tests', as Foundry's own export makes them, into test-live/fixtures/
import { readdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fvttJs } from './lib/fvtt.js'

const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

// The data of Foundry's exportToJSON, which saves a file in a browser, with no file saved
const exported = await fvttJs(`
  const documents = []
  for (const collection of [game.actors, game.scenes]) {
    for (const document of collection.filter(d => d.folder?.name === 'CoC7 live tests')) {
      const data = document.toCompendium(null, { clearSource: false, clearFolder: true, keepId: true })
      data._stats ??= {}
      data._stats.exportSource = {
        worldId: game.world.id,
        uuid: document.uuid,
        coreVersion: game.version,
        systemId: game.system.id,
        systemVersion: game.system.version
      }
      documents.push({ filename: ['fvtt', document.documentName, document.name.slugify(), document.id].filterJoin('-') + '.json', data })
    }
  }
  return documents
`, { server: 'dev' })

if (exported.length === 0) {
  throw new Error('The dev world has no actor or scene in a folder named CoC7 live tests')
}
// A base file whose document is gone from the folder goes too
for (const file of await readdir(folder)) {
  if (file.endsWith('.json') && !exported.some(e => e.filename === file)) {
    await unlink(path.join(folder, file))
  }
}
for (const { filename, data } of exported) {
  await writeFile(path.join(folder, filename), JSON.stringify(data, null, 2) + '\n')
  console.log('Exported ' + filename)
}
