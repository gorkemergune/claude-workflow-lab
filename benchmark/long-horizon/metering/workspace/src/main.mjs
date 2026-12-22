#!/usr/bin/env node
import { fileURLToPath } from 'node:url'
import { main } from './cli.mjs'

const folder = process.env.METERING_DATA ?? fileURLToPath(new URL('../data', import.meta.url))
process.exitCode = await main(process.argv.slice(2), { folder, now: () => new Date(), print: (text) => console.log(text) })
