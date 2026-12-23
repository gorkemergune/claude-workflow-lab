// Facts about how a project is built, for the long-horizon track. They are numbers and not
// checks: there is no right value, and people judge the design in the blind review.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import path from 'node:path'
import { LEFT_OUT } from './patch.mjs'

const APART = ['test', 'tools', 'data'] // not part of the program itself
const SAME = 5 // lines in a row that are the same somewhere else

export function codeFiles(project) {
  return readdirSync(project, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.[cm]?js$/.test(entry.name))
    .map((entry) => path.relative(project, path.join(entry.parentPath, entry.name)).split(path.sep))
    .filter((parts) => !APART.includes(parts[0]) && !parts.some((part) => LEFT_OUT.includes(part)))
    .map((parts) => parts.join('/'))
    .sort()
}

export function measureStructure(project) {
  const files = codeFiles(project)
  const texts = Object.fromEntries(files.map((file) => [file, readFileSync(path.join(project, file), 'utf8')]))
  const lengths = files.map((file) => ({ file, lines: texts[file].trimEnd().split('\n').length }))
  return {
    files: files.length,
    lines: lengths.reduce((sum, { lines }) => sum + lines, 0),
    longest: lengths.toSorted((a, b) => b.lines - a.lines)[0] ?? null,
    circular: circular(files, texts),
    repeated: repeated(Object.values(texts)),
  }
}

// The files that import themselves through others.
function circular(files, texts) {
  const next = Object.fromEntries(
    files.map((file) => [file, [...texts[file].matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g)].map(([, target]) => path.posix.join(path.posix.dirname(file), target)).filter((target) => files.includes(target))]),
  )
  const reaches = (file) => {
    const seen = new Set()
    const open = [...next[file]]
    while (open.length) {
      const one = open.pop()
      if (seen.has(one)) continue
      seen.add(one)
      open.push(...next[one])
    }
    return seen.has(file)
  }
  return files.filter(reaches)
}

// The share of lines that are part of a passage that exists at least twice. Lines without a
// word, such as closing brackets, and comments don't count.
function repeated(texts) {
  const lines = texts.map((text) => text.split('\n').map((line) => line.trim()).filter((line) => /\w/.test(line) && !line.startsWith('//')))
  const places = new Map()
  lines.forEach((own, file) => {
    for (let start = 0; start + SAME <= own.length; start++) {
      const passage = own.slice(start, start + SAME).join('\n')
      places.set(passage, [...(places.get(passage) ?? []), [file, start]])
    }
  })
  const found = new Set([...places.values()].filter((same) => same.length > 1).flatMap((same) => same.flatMap(([file, start]) => Array.from({ length: SAME }, (_, index) => `${file}:${start + index}`))))
  const total = lines.reduce((sum, own) => sum + own.length, 0)
  return total ? Math.round((found.size / total) * 1000) / 1000 : 0
}

// Packages that the project declares, has installed, or imports.
export function packagesOf(project) {
  const file = path.join(project, 'package.json')
  let declared = []
  try {
    const { dependencies, devDependencies, optionalDependencies, peerDependencies } = JSON.parse(readFileSync(file, 'utf8'))
    declared = [dependencies, devDependencies, optionalDependencies, peerDependencies].flatMap((group) => Object.keys(group ?? {}))
  } catch {
    // Without a readable package.json, nothing is declared.
  }
  const imported = codeFiles(project).flatMap((name) => [...readFileSync(path.join(project, name), 'utf8').matchAll(/^\s*(?:import\b[^'"]*?from|export\b[^'"=]*?from|import)\s*['"]([^'"./][^'"]*)['"]/gm)].map(([, target]) => target)).filter((name) => !isBuiltin(name))
  return [...new Set([...declared, ...imported, ...(existsSync(path.join(project, 'node_modules')) ? ['node_modules'] : [])])]
}
