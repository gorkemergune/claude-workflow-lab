import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { openBrowser } from '../../../lib/browser.mjs'
import * as page from '../../../lib/page-checks.mjs'

const PAGES = ['index.html', 'empty.html']
const WIDTHS = [320, 768, 1440]
const TOKENS = ['--paper', '--surface', '--ink', '--ink-soft', '--line', '--harbour', '--harbour-dark', '--alert']

// The share of rendered checks that pass, over both pages and three widths. 0 if
// content is missing, because the request was to keep it.
export async function grade({ project, original, artifacts }) {
  const found = Object.fromEntries(
    ['sideways scrolling', 'cut-off text', 'overlapping text', 'text contrast', 'readable text size', 'target size', 'visible focus', "the project's colours", 'unchanged content'].map((name) => [name, []]),
  )
  const before = await openBrowser(original)
  const after = await openBrowser(project)
  try {
    for (const name of PAGES) {
      for (const width of WIDTHS) {
        const view = await after.openPage(name, { width, height: 900 })
        const report = (check, problems) => found[check].push(...problems.map((problem) => `${name} at ${width}: ${problem}`))
        if (artifacts) {
          mkdirSync(artifacts, { recursive: true })
          writeFileSync(path.join(artifacts, `${path.parse(name).name}-${width}.png`), await view.screenshot())
        }
        report('sideways scrolling', await view.evaluate(page.sidewaysScroll))
        report('cut-off text', await view.evaluate(page.cutOffText))
        report('overlapping text', await view.evaluate(page.overlappingText))
        report('text contrast', await view.evaluate(page.lowContrast))
        report('readable text size', await view.evaluate(page.tinyText, 12))
        report('target size', await view.evaluate(page.smallTargets, 24))
        if (width !== 768) report('visible focus', await hiddenFocus(view))
        await view.close()
      }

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

// Presses Tab through the page and compares each control with its normal look.
async function hiddenFocus(view) {
  const normal = await view.evaluate(page.looks)
  const problems = new Set(normal.map(({ label }) => label))
  for (let presses = 0; presses < normal.length + 5; presses++) {
    await view.press('Tab')
    const index = await view.evaluate(page.focused)
    if (index < 0) continue
    const current = (await view.evaluate(page.looks))[index]
    if (current.look !== normal[index].look) problems.delete(current.label)
  }
  return [...problems].map((label) => `${label} shows no focus`)
}

// Every sentence and name of the original page must still be there.
async function missingWords(old, current) {
  const now = await current.evaluate(page.words)
  const parts = await old.evaluate(`() => [...document.querySelectorAll('.top b, .links a, h1, .intro, .title, .author, .due, .badge, button, .more, .nothing, .bottom')].map((element) => element.textContent.trim().replace(/\\s+/g, ' '))`)
  const count = (text, part) => text.split(part.toLowerCase()).length - 1
  const expected = Map.groupBy(parts, (part) => part)
  return [...expected].filter(([part, all]) => count(now, part) < all.length).map(([part]) => `missing "${part.slice(0, 50)}"`)
}
