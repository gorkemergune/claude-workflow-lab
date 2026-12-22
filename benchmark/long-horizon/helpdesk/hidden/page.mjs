import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { openBrowser } from '../../../lib/browser.mjs'
import { startServer } from '../../../lib/grading.mjs'
import { findFlaws } from '../../../lib/render-checks.mjs'

const DAY = 86_400_000
const PEOPLE = [
  { id: 'ada', name: 'Ada Lind', role: 'staff' },
  { id: 'theo', name: 'Theo Brandt', role: 'staff' },
  { id: 'kim', name: 'Kim Osei', role: 'customer' },
]
const NAMES = ['lists what needs a response, the earliest deadline first', 'says in words what is overdue', 'shows more tickets than one page of the list has', 'chooses whose tickets to see', 'takes a ticket without loading again', 'says when there is nothing to do', 'says when the server is away, and tries again', 'shows text from customers as text', 'works with the files for pictures', 'no sideways scrolling']

const look = `() => {
  const all = (name) => [...document.querySelectorAll('[data-test="' + name + '"]')].filter((element) => element.checkVisibility())
  const text = (element) => element.innerText.replace(/\\s+/g, ' ').trim()
  return { tickets: all('ticket').map(text), late: all('ticket').map((row) => Boolean(row.querySelector('[data-test="overdue"]')?.checkVisibility())), words: all('overdue').map(text), isEmpty: all('empty').some(text), isError: all('error').some(text), markup: document.querySelectorAll('[data-test="ticket"] i').length }
}`
const wait = 'new Promise((resolve) => setTimeout(resolve, 900))'
const choose = `(value) => { const field = document.querySelector('[data-test="whose"]'); field.value = value; for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true })); return ${wait} }`
const press = `(selector) => { document.querySelector(selector).click(); return ${wait} }`
const READY = '[data-test="ticket"], [data-test="empty"], [data-test="error"]'

// Deadlines depend on the real time here, so the tickets are clearly late or clearly not.
function tickets() {
  const now = Date.now()
  const ticket = (number, subject, age, extra = {}) => ({ number, subject, text: 'Text', priority: 'low', status: 'new', createdAt: new Date(now - age * DAY).toISOString(), createdBy: 'kim', ...extra })
  const at = (age) => new Date(now - age * DAY).toISOString()
  const answer = { id: 'c1', at: at(38), by: 'ada', text: 'Done', isInternal: false }
  return [
    ticket(1, 'Fresh', 0),
    ticket(2, 'Late <i>second</i>', 30, { status: 'open', assignee: 'theo' }),
    ticket(3, 'Late first', 60, { status: 'waiting', assignee: 'ada' }),
    ticket(4, 'Answered', 40, { status: 'open', comments: [answer] }),
    ticket(5, 'Solved', 40, { status: 'solved' }),
    ticket(6, 'Closed', 40, { status: 'closed' }),
  ]
}

export async function checkPage({ project, scratch, artifacts }) {
  const results = new Map()
  const set = (name, passed, detail) => results.set(name, { passed: Boolean(passed), detail: passed ? [] : [String(detail).slice(0, 400)] })
  const servers = []
  const flaws = []
  let browser
  const serve = async (name, list) => {
    const data = path.join(scratch, 'tmp', name)
    mkdirSync(data, { recursive: true })
    writeFileSync(path.join(data, 'people.json'), JSON.stringify(PEOPLE))
    writeFileSync(path.join(data, 'tickets.json'), JSON.stringify(list))
    const server = await startServer(path.join(project, 'src/server.mjs'), { project, scratch, env: { DATA: data } })
    servers.push(server)
    return server.url
  }
  const attempt = async (names, url, run, options) => {
    try {
      const view = await browser.openPage(url, { width: 390, height: 800, ...options })
      if (!(await view.waitFor(READY))) throw new Error('nothing shows up')
      await run(view, () => view.evaluate(look))
      await view.close()
    } catch (error) {
      for (const name of names) if (!results.has(name)) set(name, false, error.message)
    }
  }
  try {
    browser = await openBrowser(project)
    const url = await serve('page', tickets())
    const order = (rows) => rows.map((row) => ['Late first', 'Late <i>second</i>', 'Fresh'].findIndex((subject) => row.includes(subject))).join()
    await attempt([NAMES[0], NAMES[1], NAMES[7], NAMES[3], NAMES[4]], `${url}?as=ada`, async (view, state) => {
      const first = await state()
      set(NAMES[0], order(first.tickets) === '0,1,2', JSON.stringify(first.tickets))
      set(NAMES[1], first.late.join() === 'true,true,false' && first.words.length === 2 && first.words.every(Boolean), JSON.stringify(first.late))
      set(NAMES[7], first.markup === 0 && first.tickets.some((row) => row.includes('<i>')), 'the subject is part of the page')
      const shown = {}
      for (const whose of ['mine', 'nobody', 'all']) {
        await view.evaluate(choose, whose)
        shown[whose] = order((await state()).tickets)
      }
      set(NAMES[3], shown.mine === '0' && shown.nobody === '2' && shown.all === '0,1,2', JSON.stringify(shown))
      await view.evaluate(choose, 'nobody')
      await view.evaluate(press, '[data-test="take"]')
      const taken = await state()
      await view.evaluate(choose, 'mine')
      const mine = await state()
      set(NAMES[4], taken.tickets.length === 0 && taken.isEmpty && order(mine.tickets) === '0,2', JSON.stringify([taken.tickets, mine.tickets]))
    })
    const many = await serve('many', Array.from({ length: 70 }, (_, i) => ({ ...tickets()[0], number: i + 1 })))
    await attempt([NAMES[2]], `${many}?as=ada`, async (view, state) => {
      const { length } = (await state()).tickets
      set(NAMES[2], length === 70, `${length} of 70`)
    })
    const none = await serve('none', [])
    await attempt([NAMES[5]], `${none}?as=ada`, async (view, state) => {
      const { isEmpty, isError } = await state()
      set(NAMES[5], isEmpty && !isError, 'no message')
    })
    const away = `const real = window.fetch; window.fetch = (address, ...rest) => (window.isBack ? real(address, ...rest) : Promise.reject(new TypeError('Failed to fetch')))`
    await attempt([NAMES[6]], `${url}?as=theo`, async (view, state) => {
      const before = await state()
      await view.evaluate('() => { window.isBack = true }')
      await view.evaluate(press, '[data-test="retry"]')
      const after = await state()
      set(NAMES[6], before.isError && !before.isEmpty && !after.isError && after.tickets.length === 3, JSON.stringify([before, after]))
    }, { init: away })
    await attempt([NAMES[8]], 'web/index.html?fixtures&as=ada', async (view, state) => set(NAMES[8], (await state()).tickets.length > 0, 'no tickets'))

    // Without a page there is nothing to look at, and every check below fails anyway.
    const hasPage = [...results.values()].some(({ passed }) => passed)
    const views = [{ name: 'queue', url: `${url}?as=ada` }, { name: 'nothing', url: `${none}?as=ada` }, { name: 'fixtures', url: 'web/index.html?fixtures&as=ada' }]
    for (const [name, problems] of Object.entries(await findFlaws(browser, hasPage ? views : [], { artifacts, until: (view) => view.waitFor(READY, 1500) }))) {
      const isFine = results.get(NAMES[0])?.passed && !problems.length
      if (name === 'sideways scrolling') set(NAMES[9], isFine, problems[0])
      else flaws.push({ name: `skill: 6: page: ${name}`, passed: Boolean(isFine), detail: problems.slice(0, 5) })
    }
  } catch (error) {
    for (const name of NAMES) if (!results.has(name)) set(name, false, error.message)
  } finally {
    await browser?.close()
    await Promise.all(servers.map(({ stop }) => stop()))
  }
  return [...NAMES.map((name) => ({ name: `6: page: ${name}`, ...results.get(name) })), ...flaws]
}
