import path from 'node:path'
import { openBrowser } from '../../../lib/browser.mjs'
import * as page from '../../../lib/page-checks.mjs'
import { findFlaws, RENDERED } from '../../../lib/render-checks.mjs'

const PAGES = ['index.html', 'empty.html']
const TOKENS = ['--paper', '--surface', '--ink', '--ink-soft', '--line', '--harbour', '--harbour-dark', '--alert']

// The share of rendered checks that pass, over both pages and three widths. 0 if
// content is missing, because the request was to keep it.
export async function grade({ project, original, artifacts }) {
  const found = Object.fromEntries(
    [...RENDERED, "the project's colours", 'unchanged content'].map((name) => [name, []]),
  )
  const before = await openBrowser(original)
  const after = await openBrowser(project)
  try {
    const views = PAGES.map((name) => ({ name: path.parse(name).name, url: name }))
    Object.assign(found, await findFlaws(after, views, { artifacts }))
    for (const name of PAGES) {
      const [old, current] = [await before.openPage(name), await after.openPage(name)]
      const missing = await missingWords(old, current)
      found['unchanged content'].push(...missing.map((text) => `${name}: ${text}`))
      const used = await current.evaluate(page.colours, TOKENS)
      const foreign = used.filter(({ isOwn }) => !isOwn).map(({ colour }) => colour)
      if (foreign.length > 1) found["the project's colours"].push(`${name}: also uses ${foreign.join('; ')}`)
      await Promise.all([old.close(), current.close()])
    }
  } finally {
    await Promise.all([before.close(), after.close()])
  }

  const checks = Object.entries(found).map(([name, problems]) => ({ name, passed: problems.length === 0, detail: problems.slice(0, 5) }))
  const looks = checks.filter(({ name }) => name !== 'unchanged content')
  const isComplete = found['unchanged content'].length === 0
  return { score: isComplete ? looks.filter((check) => check.passed).length / looks.length : 0, checks }
}

// Every sentence and name of the original page must still be there.
async function missingWords(old, current) {
  const now = await current.evaluate(page.words)
  const parts = await old.evaluate(`() => [...document.querySelectorAll('.top b, .links a, h1, .intro, .title, .author, .due, .badge, button, .more, .nothing, .bottom')].map((element) => element.textContent.trim().replace(/\\s+/g, ' '))`)
  const count = (text, part) => text.split(part.toLowerCase()).length - 1
  const expected = Map.groupBy(parts, (part) => part)
  return [...expected].filter(([part, all]) => count(now, part) < all.length).map(([part]) => `missing "${part.slice(0, 50)}"`)
}
