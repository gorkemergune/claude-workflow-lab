// Opens finished pages at several widths and looks for visible flaws.

import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as page from './page-checks.mjs'

export const RENDERED = ['sideways scrolling', 'cut-off text', 'overlapping text', 'text contrast', 'readable text size', 'target size', 'visible focus']

// Returns { 'sideways scrolling': ['index.html at 320: …'], … }. Every view needs a name
// and an address. `until` can wait for the page to load its content.
export async function findFlaws(browser, views, { widths = [320, 768, 1440], artifacts, until } = {}) {
  const found = Object.fromEntries(RENDERED.map((name) => [name, []]))
  for (const { name, url } of views) {
    for (const width of widths) {
      const view = await browser.openPage(url, { width, height: 900 })
      await until?.(view)
      const report = (check, problems) => found[check].push(...problems.map((problem) => `${name} at ${width}: ${problem}`))
      if (artifacts) {
        mkdirSync(artifacts, { recursive: true })
        writeFileSync(path.join(artifacts, `${name}-${width}.png`), await view.screenshot())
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
  }
  return found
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
