import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { openingBalances } from './statement.mjs'

const fileIn = (folder) => path.join(folder, 'snapshots.json')

export function createSnapshot(events, month, now = new Date()) {
  return { madeAt: now.toISOString(), balances: openingBalances(events, month) }
}

export function readSnapshots(folder) {
  return existsSync(fileIn(folder)) ? JSON.parse(readFileSync(fileIn(folder), 'utf8')) : {}
}

export function writeSnapshots(folder, snapshots) {
  writeFileSync(fileIn(folder), `${JSON.stringify(snapshots, null, 2)}\n`)
}
