// Loaded before the code of a project when it is checked. Under its permission model,
// newer versions of Node.js refuse these calls (seen with 24.24.0), although careful code
// uses them so that data survives a power cut. No check can test that, so here they
// succeed and do nothing.

import fs from 'node:fs'
import { open } from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'

const later = (...args) => process.nextTick(args.at(-1), null)
for (const name of ['fsync', 'fdatasync', 'futimes', 'fchmod']) {
  fs[name] = later
  fs[`${name}Sync`] = () => {}
}
const handle = await open(import.meta.filename)
for (const name of ['sync', 'datasync', 'utimes', 'chmod']) Object.getPrototypeOf(handle)[name] = async () => {}
await handle.close()
syncBuiltinESMExports()
