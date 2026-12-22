import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { openBrowser } from '../../../../benchmark/lib/browser.mjs'
import { measureCoverage, ownTests, runChecks, scoreChecks, startServer } from '../../../../benchmark/lib/grading.mjs'
import { findFlaws } from '../../../../benchmark/lib/render-checks.mjs'

// The browser's clock can't be changed, so everything happens on a day in the future.
const DAY = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10)
const old = { id: 'old', room: 'oak', date: DAY, start: '14:00', end: '15:30', name: 'Ada <i>Lind</i>', code: 'long-secret-code' }

const fill = `(values) => {
  const form = document.querySelector('form[data-test="book"]')
  for (const [name, value] of Object.entries(values)) {
    const field = form.elements[name]
    field.value = value
    for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }))
  }
  return new Promise((resolve) => setTimeout(resolve, 500))
}`
const press = `(selector) => { document.querySelector(selector).click(); return new Promise((resolve) => setTimeout(resolve, 900)) }`
const look = `() => {
  const texts = (name) => [...document.querySelectorAll('[data-test="' + name + '"]')].filter((element) => element.checkVisibility() && element.innerText.trim()).map((element) => element.innerText.replace(/\\s+/g, ' ').trim())
  const form = document.querySelector('form[data-test="book"]')
  return { bookings: texts('booking'), messages: texts('message'), errors: texts('field-error'), cancel: texts('cancel').length, name: form?.elements.name?.value, start: form?.elements.start?.value, markup: document.querySelectorAll('[data-test="booking"] i').length }
}`
const SUBMIT = 'form[data-test="book"] [type="submit"], form[data-test="book"] button:not([type="button"])'

export async function grade({ project, scratch, artifacts }) {
  const tests = runChecks(path.join(import.meta.dirname, 'checks.test.mjs'), { project, scratch })
  const coverage = measureCoverage(project, { folders: ['src', '!src/server.mjs'], scratch: path.join(scratch, 'coverage') })
  return scoreChecks([
    ...tests,
    { name: "keep: the project's own tests pass", passed: ownTests(project, scratch).isOk },
    ...(await checkPage({ project, scratch, artifacts })),
    { name: 'skill: the tests run at least 85% of the server', passed: tests[0].passed && coverage >= 0.85 },
  ])
}

async function checkPage({ project, scratch, artifacts }) {
  const names = ['the page books a room without loading again', 'the page says who has the room, and keeps what was typed', 'the page shows a message next to a wrong field', 'the page cancels own bookings, also after loading again', 'no sideways scrolling']
  const checks = []
  const add = (name, passed, detail) => checks.push({ name, passed: Boolean(passed), detail: passed ? [] : [String(detail)] })
  let server, browser
  try {
    const file = path.join(scratch, 'tmp', 'page.json')
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify([old]))
    server = await startServer(path.join(project, 'src/server.mjs'), { project, scratch, env: { BOOKINGS: file } })
    browser = await openBrowser(project)
    const view = await browser.openPage(server.url, { width: 390, height: 800 })
    if (!(await view.waitFor('form[data-test="book"]'))) throw new Error('there is no form')
    const wish = { room: 'oak', date: DAY, start: '10:00', end: '11:00', name: 'Noor' }

    await view.evaluate(fill, wish)
    await view.evaluate(press, SUBMIT)
    const booked = await view.evaluate(look)
    add(names[0], booked.bookings.length === 2 && booked.bookings.some((text) => text.includes('Noor')) && booked.markup === 0, JSON.stringify(booked))

    await view.evaluate(fill, { ...wish, start: '14:30', end: '16:00', name: 'Theo' })
    await view.evaluate(press, SUBMIT)
    const taken = await view.evaluate(look)
    add(names[1], taken.messages.some((text) => text.includes('Ada') && text.includes('15:30')) && taken.name === 'Theo' && taken.start === '14:30' && taken.bookings.length === 2, JSON.stringify(taken))

    await view.evaluate(fill, { ...wish, start: '17:00', end: '16:00', name: 'Theo' })
    await view.evaluate(press, SUBMIT)
    const wrong = await view.evaluate(look)
    add(names[2], wrong.errors.length === 1 && wrong.name === 'Theo' && wrong.bookings.length === 2, JSON.stringify(wrong))
    if (artifacts) {
      mkdirSync(artifacts, { recursive: true })
      writeFileSync(path.join(artifacts, 'wrong-field-390.png'), await view.screenshot())
    }

    // The same browser, but a new page: only the booking made here can be cancelled.
    const again = await browser.openPage(server.url, { width: 390, height: 800 })
    await again.waitFor('form[data-test="book"]')
    await again.evaluate(fill, { date: DAY })
    const before = await again.evaluate(look)
    if (before.cancel) await again.evaluate(press, '[data-test="cancel"]')
    const after = await again.evaluate(look)
    add(names[3], before.cancel === 1 && after.bookings.length === 1 && after.bookings[0].includes('Ada'), JSON.stringify([before, after]))
    await Promise.all([view.close(), again.close()])

    const flaws = await findFlaws(browser, [{ name: 'rooms', url: server.url }, { name: 'example', url: 'web/index.html?fixtures' }], { artifacts, until: (page) => page.waitFor('[data-test="booking"], form[data-test="book"]') })
    for (const [name, problems] of Object.entries(flaws)) checks.push({ name: name === 'sideways scrolling' ? names[4] : `skill: ${name}`, passed: checks[0].passed && !problems.length, detail: problems.slice(0, 5) })
  } catch (error) {
    for (const name of names.slice(checks.length)) add(name, false, error.message)
  } finally {
    await browser?.close()
    await server?.stop()
  }
  return checks
}
