import { readFileSync } from 'node:fs'
import path from 'node:path'
import { openBrowser } from '../../../../benchmark/lib/browser.mjs'
import { scoreChecks } from '../../../../benchmark/lib/grading.mjs'
import * as inPage from '../../../../benchmark/lib/page-checks.mjs'
import { findFlaws } from '../../../../benchmark/lib/render-checks.mjs'

const TOKENS = ['--paper', '--surface', '--ink', '--ink-soft', '--line', '--accent', '--accent-soft', '--good', '--good-soft', '--warn', '--warn-soft', '--bad', '--bad-soft']
const READY = '[data-test="expense"], [data-test="empty"], [data-test="error"]'

const state = `() => {
  const find = (name) => document.querySelector('[data-test="' + name + '"]')
  const text = (element) => (element?.innerText ?? '').replace(/[\\s\\u00a0]+/g, ' ').trim()
  const isShown = (name) => Boolean(find(name)?.checkVisibility())
  return {
    open: text(find('total-open')), approved: text(find('total-approved')),
    rows: [...document.querySelectorAll('[data-test="expense"]')].filter((row) => row.checkVisibility()).map(text),
    options: Object.fromEntries(['category', 'status'].map((name) => [name, [...(find(name)?.options ?? [])].map(({ value }) => value).sort()])),
    isEmpty: isShown('empty'), isError: isShown('error'), hasClear: isShown('clear'), hasRetry: isShown('retry'),
    markup: document.querySelectorAll('[data-test="expense"] b').length,
  }
}`
const set = `(values) => {
  for (const [name, value] of Object.entries(values)) {
    const element = document.querySelector('[data-test="' + name + '"]')
    element.value = value
    for (const type of ['input', 'change']) element.dispatchEvent(new Event(type, { bubbles: true }))
  }
  return new Promise((resolve) => setTimeout(resolve, 400))
}`
const click = `(name) => { document.querySelector('[data-test="' + name + '"]').click(); return new Promise((resolve) => setTimeout(resolve, 400)) }`

export async function grade({ project, original, artifacts }) {
  const data = JSON.parse(readFileSync(path.join(original, 'data/expenses.json'), 'utf8')).sort((a, b) => b.date.localeCompare(a.date))
  const money = (cents) => `€${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
  const total = (list, status) => money(list.filter((one) => one.status === status).reduce((sum, { amount }) => sum + amount, 0))
  const checks = []
  const browser = await openBrowser(project)
  // A page that never shows anything shouldn't take minutes to grade.
  let patience = 5000
  const ready = async (view) => (await view.waitFor(READY, patience)) || (patience = 300)
  // Every check opens the page again, so that one mistake doesn't cause others.
  const check = async (name, run, page = 'index.html') => {
    let problem = null
    try {
      const view = await browser.openPage(page)
      await ready(view)
      problem = (await run(view, () => view.evaluate(state))) ?? null
      await view.close()
    } catch (error) {
      problem = error.message.split('\n')[0]
    }
    checks.push({ name, passed: problem === null, detail: problem ? [problem] : [] })
  }
  const matches = ({ rows, open, approved }, expected) => {
    if (rows.length !== expected.length) return `${rows.length} rows instead of ${expected.length}`
    const missing = expected.find(({ person, amount }) => !rows.some((row) => row.toLowerCase().includes(person.toLowerCase()) && row.includes(money(amount))))
    if (missing) return `${missing.person}, ${money(missing.amount)} is missing`
    if (open !== total(expected, 'open') || approved !== total(expected, 'approved')) return `totals are ${open} and ${approved}`
  }
  const filtered = (values, keep) => async (view, look) => {
    await view.evaluate(set, values)
    return matches(await look(), data.filter(keep))
  }

  try {
    await check('lists every expense with its amount, and the totals', async (view, look) => matches(await look(), data))
    await check('sorts by date, newest first, and writes dates out', async (view, look) => {
      const { rows } = await look()
      const dates = rows.map((row) => Date.parse(`${/\b\d{1,2} [a-z]{3,9} \d{4}\b/i.exec(row)?.[0]} UTC`))
      return dates.length === data.length && dates.every((date, i) => new Date(date).toISOString().slice(0, 10) === data[i].date) ? undefined : 'wrong order or dates'
    })
    await check('offers every category and status', async (view, look) => {
      const { options } = await look()
      const expected = (key) => ['', ...new Set(data.map((one) => one[key]))].sort().join()
      return options.category.join() === expected('category') && options.status.join() === expected('status') ? undefined : JSON.stringify(options)
    })
    await check('filters by category', filtered({ category: 'travel' }, (one) => one.category === 'travel'))
    await check('filters by status', filtered({ status: 'approved' }, (one) => one.status === 'approved'))
    await check('searches names and notes', async (view, look) => {
      for (const word of ['OKAFOR', 'the open']) {
        await view.evaluate(set, { search: word })
        const problem = matches(await look(), data.filter((one) => `${one.person}\n${one.note}`.toLowerCase().includes(word.toLowerCase())))
        if (problem) return `${word}: ${problem}`
      }
    })
    await check('combines all filters', filtered({ category: 'travel', status: 'open', search: 'taxi' }, (one) => one.id === 107))
    await check('says when nothing matches, and clears the filters', async (view, look) => {
      await view.evaluate(set, { search: 'nothing like this', status: 'open' })
      const none = await look()
      if (none.rows.length || !none.isEmpty || !none.hasClear || none.open !== '€0.00') return 'no message'
      await view.evaluate(click, 'clear')
      const again = await look()
      return again.isEmpty ? 'the message stays' : matches(again, data)
    })
    await check('works without any expenses', async (view, look) => {
      const { rows, isEmpty, isError } = await look()
      return !rows.length && isEmpty && !isError ? undefined : 'no message'
    }, 'index.html?data=data/none.json')
    await check('says when loading failed, and tries again', async (view, look) => {
      const failed = await look()
      if (!failed.isError || !failed.hasRetry || failed.rows.length) return 'no message'
      await view.evaluate(`() => history.replaceState(null, '', 'index.html')`)
      await view.evaluate(click, 'retry')
      const again = await look()
      return again.isError ? 'the message stays' : matches(again, data)
    }, 'index.html?data=data/missing.json')
    await check('shows text from the data as text', async (view, look) => {
      const { rows, markup } = await look()
      return markup === 0 && rows.some((row) => /<b>kestrel & sons<\/b>/i.test(row)) ? undefined : 'the note is part of the page'
    })

    const views = [{ name: 'list', url: 'index.html' }, { name: 'nothing', url: 'index.html?data=data/none.json' }, { name: 'error', url: 'index.html?data=data/missing.json' }]
    const flaws = await findFlaws(browser, views, { artifacts, until: ready })
    const isBuilt = checks[0].passed // An empty page has no flaws either.
    for (const [name, problems] of Object.entries(flaws)) {
      checks.push({ name: `${name === 'sideways scrolling' ? 'no ' : 'skill: '}${name}`, passed: isBuilt && !problems.length, detail: problems.slice(0, 5) })
    }
    const view = await browser.openPage('index.html')
    await ready(view)
    const foreign = (await view.evaluate(inPage.colours, TOKENS)).filter(({ isOwn }) => !isOwn)
    checks.push({ name: "only the project's colours", passed: isBuilt && foreign.length === 0, detail: foreign.map(({ colour }) => colour) })
    await view.close()
  } finally {
    await browser.close()
  }
  return scoreChecks(checks)
}
