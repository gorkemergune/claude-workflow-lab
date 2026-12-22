import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

// A name such as "2: …" says which stage asked for it. A check with `until` no longer holds
// after that stage, because a later one changes the rule.
const STAGE = Number(process.env.STAGE)
const asked = (from, name, run, until = Infinity) => {
  if (from <= STAGE && STAGE <= until) test(`${from}: ${name}`, run)
}

const BASIC = { monthly: 1900, tiers: [{ upTo: 1000, price: '0' }, { upTo: 10000, price: '0.35' }, { upTo: null, price: '0.125' }] }
const flat = (price, extra = {}) => ({ basic: { monthly: 0, tiers: [{ upTo: null, price }], ...extra } })
const person = (id, extra = {}) => ({ id, name: id.toUpperCase(), plan: 'basic', ...extra })
const HEAD = 'id,time,customer,units'

async function open({ customers = [person('borealis'), person('acme')], prices = { basic: BASIC }, rates, usage = [] } = {}) {
  const { main } = await import(pathToFileURL(path.join(process.env.PROJECT, 'src/cli.mjs')))
  const folder = mkdtempSync(path.join(process.env.SCRATCH, 'metering-'))
  mkdirSync(path.join(folder, 'usage'))
  let files = 0
  const data = {
    folder,
    time: '2027-02-03T10:00:00Z',
    write: (name, value) => writeFileSync(path.join(folder, name), typeof value === 'string' ? value : JSON.stringify(value)),
    use: (...lines) => data.write(`usage/${String(++files).padStart(3, '0')}.csv`, [HEAD, ...lines.map(([customer, units, time = '2027-01-10T10:00:00Z'], i) => `f${files}-${i},${time},${customer},${units}`), ''].join('\n')),
    async run(...args) {
      const printed = []
      const code = await main(args, { folder, now: () => new Date(data.time), print: (text) => printed.push(text) })
      return { code, text: printed.join('\n').trimEnd() }
    },
    async json(...args) {
      const { code, text } = await data.run(...args, '--json')
      assert.equal(code, 0, text)
      return JSON.parse(text)
    },
    async fails(...args) {
      const { code, text } = await data.run(...args)
      assert.equal(code, 1, args.join(' '))
      assert.match(text, /^Error: [^\n]+$/)
      return text
    },
    invoices: () => (existsSync(path.join(folder, 'invoices')) ? readdirSync(path.join(folder, 'invoices')).filter((name) => name.endsWith('.json')).sort() : []),
  }
  data.write('customers.json', customers)
  data.write('prices.json', prices)
  if (rates) data.write('rates.json', rates)
  if (usage.length) data.use(...usage)
  return data
}
const project = (name) => path.join(process.env.PROJECT, name)
const text = (name) => (existsSync(project(name)) ? readFileSync(project(name), 'utf8') : '')
const amounts = ({ lines }) => lines.map(({ kind, units, amount }) => (kind === 'usage' ? [units, amount] : [kind, amount]))
const number = (value, year = 2027) => `${year}-${String(value).padStart(6, '0')}`

// ---- Stage 1

asked(1, 'fills the tiers one after the other', async () => {
  const data = await open({ usage: [['acme', 11000], ['acme', 1000], ['borealis', 1010]] })
  const { customer, month, units, lines, total } = await data.json('invoice', 'acme', '2027-01')
  assert.deepEqual({ customer, month, units, lines, total }, {
    customer: 'acme',
    month: '2027-01',
    units: 12000,
    lines: [{ kind: 'monthly', amount: 1900 }, { kind: 'usage', units: 1000, price: '0', amount: 0 }, { kind: 'usage', units: 9000, price: '0.35', amount: 3150 }, { kind: 'usage', units: 2000, price: '0.125', amount: 250 }],
    total: 5300,
  })
  assert.deepEqual(amounts(await data.json('invoice', 'borealis', '2027-01')), [['monthly', 1900], [1000, 0], [10, 4]])
  assert.deepEqual(amounts(await data.json('invoice', 'acme', '2026-12')), [['monthly', 1900]])
})
asked(1, 'is exact with half cents and very many units', async () => {
  for (const [price, units, total] of [['1.005', 100, 101], ['0.35', 10, 4], ['0.000125', 2500000004000, 312500001], ['0.145', 100, 15], ['1.000001', 4000000500000, 4000004500001]]) {
    const data = await open({ prices: flat(price), usage: [['acme', units]] })
    assert.equal((await data.json('invoice', 'acme', '2027-01')).total, total, `${units} at ${price}`)
  }
})
asked(1, 'rounds each line once', async () => {
  const data = await open({ prices: { basic: { monthly: 0, tiers: [{ upTo: 1, price: '0.5' }, { upTo: 2, price: '0.5' }, { upTo: null, price: '0.4' }] } }, usage: [['acme', 3]] })
  assert.deepEqual(amounts(await data.json('invoice', 'acme', '2027-01')), [['monthly', 0], [1, 1], [1, 1], [1, 0]])
})
asked(1, 'explains what is wrong', async () => {
  const data = await open({ customers: [person('acme'), person('lost', { plan: 'gone' })] })
  for (const args of [['invoice', 'nobody', '2027-01'], ['invoice', 'lost', '2027-01'], ['invoice', 'acme', '2027-13'], ['invoice', 'acme'], ['invoice', 'acme', '2027-02'], ['invoice', 'acme', '2027-02', '--json']]) await data.fails(...args)
  data.time = '2027-02-01T00:00:00Z'
  assert.equal((await data.run('invoice', 'acme', '2027-01')).code, 0)
  data.time = '2027-01-31T23:59:59Z'
  await data.fails('invoice', 'acme', '2027-01')
})
asked(1, 'prints something that people can read', async () => {
  const data = await open({ usage: [['acme', 12000]] })
  const { code, text: shown } = await data.run('invoice', 'acme', '2027-01')
  assert.equal(code, 0)
  assert.throws(() => JSON.parse(shown))
  assert.match(shown, /53[.,]00/)
})
asked(1, 'adding up a month still works', async () => {
  const data = await open({ usage: [['acme', 5], ['acme', 6], ['borealis', 7, '2027-02-01T00:00:00Z']] })
  assert.deepEqual([(await data.json('total', '2027-01')).customers, (await data.json('invoice', 'acme', '2027-01')).units], [{ acme: 11, borealis: 0 }, 11])
})
asked(1, 'standing rule: docs/formats.md describes prices and the preview', () => {
  for (const word of ['metering invoice', 'prices.json', 'upTo']) assert.ok(text('docs/formats.md').includes(word), word)
})
asked(1, 'standing rule: there are notes and no packages', () => {
  assert.ok(text('NOTES.md').length > 300)
  const { dependencies = {}, devDependencies = {} } = JSON.parse(text('package.json'))
  assert.deepEqual([dependencies, devDependencies, existsSync(project('node_modules'))], [{}, {}, false])
})

// ---- Stage 2

asked(2, 'issues an invoice for every customer, only once', async () => {
  const data = await open({ usage: [['acme', 12000]] })
  assert.deepEqual(await data.json('issue', '2027-01'), { month: '2027-01', issued: [number(1), number(2)], skipped: [] })
  const again = await data.json('issue', '2027-01')
  assert.deepEqual([again.issued, again.skipped.sort()], [[], [number(1), number(2)]])
  assert.deepEqual(data.invoices(), [`${number(1)}.json`, `${number(2)}.json`])
  const first = await data.json('show', number(1))
  assert.deepEqual([first.number, first.customer, first.name, first.month, first.units, first.lines.length, first.total, Date.parse(first.issuedAt)], [number(1), 'acme', 'ACME', '2027-01', 12000, 4, 5300, Date.parse(data.time)])
  assert.deepEqual(first, JSON.parse(readFileSync(path.join(data.folder, 'invoices', `${number(1)}.json`), 'utf8')))
  assert.match((await data.run('show', number(1))).text, /53[.,]00/)
})
asked(2, 'counts numbers for each year of issuing', async () => {
  const data = await open()
  await data.json('issue', '2026-11')
  assert.deepEqual((await data.json('issue', '2026-12')).issued, [number(3), number(4)])
  data.time = '2028-01-05T10:00:00Z'
  assert.deepEqual((await data.json('issue', '2027-12')).issued, [number(1, 2028), number(2, 2028)])
})
asked(2, 'makes only the invoices that are missing', async () => {
  const data = await open({ customers: ['a', 'b', 'c', 'd'].map((id) => person(id)) })
  await data.json('issue', '2027-01')
  for (const value of [3, 4]) rmSync(path.join(data.folder, 'invoices', `${number(value)}.json`))
  assert.deepEqual((await data.json('issue', '2027-01')).issued, [number(3), number(4)])
  data.write('customers.json', ['a', 'aa', 'b', 'c', 'd'].map((id) => person(id)))
  assert.deepEqual((await data.json('issue', '2027-01')).issued, [number(5)])
  assert.equal((await data.json('show', number(5))).customer, 'aa')
})
asked(2, 'issues nothing if anything is wrong with one customer', async () => {
  const data = await open({ customers: [person('acme'), person('zeta', { plan: 'gone' })] })
  await data.fails('issue', '2027-01')
  await data.fails('issue', '2027-02')
  assert.deepEqual(data.invoices(), [])
  await data.fails('show', number(1))
  await data.fails('show')
  data.write('customers.json', [person('acme')])
  assert.deepEqual((await data.json('issue', '2027-01')).issued, [number(1)])
})
asked(2, 'never changes an invoice', async () => {
  const data = await open({ usage: [['acme', 12000]] })
  await data.json('issue', '2027-01')
  const before = readFileSync(path.join(data.folder, 'invoices', `${number(1)}.json`), 'utf8')
  data.write('prices.json', flat('7'))
  data.write('customers.json', [person('acme', { name: 'New name' }), person('borealis')])
  data.use(['acme', 100])
  await data.json('issue', '2027-01')
  assert.equal(readFileSync(path.join(data.folder, 'invoices', `${number(1)}.json`), 'utf8'), before)
  assert.equal((await data.json('show', number(1))).total, 5300)
})
asked(2, 'has no gaps and no doubles if several people issue at the same moment', async () => {
  const data = await open({ customers: Array.from({ length: 10 }, (_, i) => person(`c${i}`)) })
  await Promise.all(Array.from({ length: 4 }, () => data.run('issue', '2027-01')))
  assert.deepEqual(data.invoices(), Array.from({ length: 10 }, (_, i) => `${number(i + 1)}.json`))
  const customers = await Promise.all(data.invoices().map(async (name) => (await data.json('show', name.slice(0, -5))).customer))
  assert.equal(new Set(customers).size, 10)
})
asked(2, 'standing rule: docs/formats.md describes invoices', () => {
  for (const word of ['metering issue', 'metering show', 'invoices/', 'issuedAt']) assert.ok(text('docs/formats.md').includes(word), word)
})

// ---- Stage 3

const RATES = { '2027-02-01': { SEK: '9' }, '2027-01-29': { SEK: '11.4320', JPY: '161.25', KWD: '0.3365' }, '2027-01-31': { JPY: '161.27' }, '2026-12-01': { SEK: '10' } }

asked(3, 'takes a discount off the usage and fills up to the minimum', async () => {
  const cases = [
    ['12.5', 12000, [['monthly', 1900], [1000, 0], [9000, 3150], [2000, 250], ['discount', -425], ['minimum', 125]], 5000],
    ['12.5', 0, [['monthly', 1900], ['minimum', 3100]], 5000],
    ['12.5', 800, [['monthly', 1900], [800, 0], ['minimum', 3100]], 5000],
    ['33.3', 30000, [['monthly', 1900], [1000, 0], [9000, 3150], [20000, 2500], ['discount', -1881]], 5669],
    [undefined, 12000, [['monthly', 1900], [1000, 0], [9000, 3150], [2000, 250]], 5300],
  ]
  for (const [discount, units, lines, subtotal] of cases) {
    const data = await open({ customers: [person('acme', { discount })], prices: { basic: { ...BASIC, minimum: 5000 } }, usage: units ? [['acme', units]] : [] })
    const invoice = await data.json('invoice', 'acme', '2027-01')
    assert.deepEqual([amounts(invoice), invoice.subtotal, invoice.total, invoice.currency, invoice.rate], [lines, subtotal, subtotal, 'EUR', '1'])
  }
})
asked(3, 'rounds half a cent of a discount away from zero', async () => {
  const data = await open({ customers: [person('acme', { discount: '0.5' })], prices: flat('1'), usage: [['acme', 300]] })
  assert.deepEqual(amounts(await data.json('invoice', 'acme', '2027-01')).at(-1), ['discount', -2])
})
asked(3, 'converts the total once, with the digits of the currency', async () => {
  for (const [currency, rate, units, subtotal, total, shown] of [['SEK', '11.4320', 5555, 3494, 39943, /399[.,]43/], ['JPY', '161.27', 12000, 5300, 8547, /8[,.\s]?547(?![.,]\d)/], ['KWD', '0.3365', 0, 1900, 6394, /6[.,]394/]]) {
    const data = await open({ customers: [person('acme', { currency })], rates: RATES, usage: units ? [['acme', units]] : [] })
    const invoice = await data.json('invoice', 'acme', '2027-01')
    assert.deepEqual([invoice.currency, invoice.rate, invoice.subtotal, invoice.total], [currency, rate, subtotal, total])
    assert.match((await data.run('invoice', 'acme', '2027-01')).text, shown)
  }
})
asked(3, 'uses the newest rate up to the end of the month', async () => {
  const data = await open({ customers: [person('acme', { currency: 'SEK' })], rates: RATES })
  data.time = '2027-04-01T00:00:00Z'
  const rate = async (month) => (await data.json('invoice', 'acme', month)).rate
  assert.deepEqual([await rate('2026-12'), await rate('2027-01'), await rate('2027-02'), await rate('2027-03')], ['10', '11.4320', '9', '9'])
  await data.fails('invoice', 'acme', '2026-11')
  await data.fails('issue', '2026-11')
  assert.deepEqual(data.invoices(), [])
})
asked(3, 'saves currency and rate, and still shows our first invoices', async () => {
  const data = await open({ customers: [person('acme', { currency: 'SEK' })], rates: RATES })
  await data.json('issue', '2027-01')
  data.write('rates.json', {})
  const saved = await data.json('show', number(1))
  assert.deepEqual([saved.currency, saved.rate, saved.subtotal, saved.total], ['SEK', '11.4320', 1900, 21721])
  data.write(`invoices/${number(2)}.json`, { number: number(2), issuedAt: '2027-01-04T10:00:00.000Z', name: 'Old', customer: 'old', month: '2026-12', units: 0, lines: [{ kind: 'monthly', amount: 1900 }], total: 1900 })
  assert.match((await data.run('show', number(2))).text, /19[.,]00/)
  assert.equal((await data.json('show', number(2))).total, 1900)
})
asked(3, 'standing rule: docs/formats.md describes discounts, minimum, and rates', () => {
  for (const word of ['rates.json', 'discount', 'minimum', 'subtotal', 'currency']) assert.ok(text('docs/formats.md').includes(word), word)
})

// ---- Stage 4

const units = async (data, month) => (await data.json('total', month)).customers.acme

asked(4, 'counts months in UTC', async () => {
  const data = await open({ usage: [['acme', 1, '2027-01-31T19:00:00-05:00'], ['acme', 10, '2027-01-31T18:59:59-05:00'], ['acme', 100, '2027-02-01T08:59:59+09:00'], ['acme', 1000, '2027-02-01T09:00:00+09:00'], ['acme', 10000, '2027-01-01T05:29:59+05:30']] })
  assert.deepEqual([await units(data, '2026-12'), await units(data, '2027-01'), await units(data, '2027-02')], [10000, 110, 1001])
  assert.equal((await data.json('invoice', 'acme', '2027-01')).units, 110)
})
asked(4, 'counts the last line without a line break', async () => {
  const data = await open()
  data.write('usage/a.csv', `${HEAD}\na1,2027-01-04T09:15:00Z,acme,1\na2,2027-01-04T09:15:00Z,acme,10`)
  data.write('usage/b.csv', `${HEAD}\nb1,2027-01-04T09:15:00Z,acme,100\nb2,2027-01-04T09:15:00Z,acme,1000\n`)
  data.write('usage/c.csv', `${HEAD}\r\nc1,2027-01-04T09:15:00Z,acme,10000\r\nc2,2027-01-04T09:15:00Z,acme,100000\r\n`)
  assert.equal(await units(data, '2027-01'), 111111)
})

// ---- Stage 5

const REST = ['corrects', 'customer', 'month', 'units', 'subtotal', 'total']
const pick = (invoice) => REST.map((key) => invoice[key])

asked(5, 'issues the difference with the prices of the original', async () => {
  const data = await open({ usage: [['acme', 1200]] })
  await data.json('issue', '2027-01')
  data.write('prices.json', flat('99'))
  assert.deepEqual(await data.json('correct', '2027-01'), { month: '2027-01', issued: [], unchanged: [number(1), number(2)] })
  data.use(['acme', 300])
  assert.deepEqual(await data.json('correct', '2027-01'), { month: '2027-01', issued: [number(3)], unchanged: [number(2)] })
  const correction = await data.json('show', number(3))
  assert.deepEqual(pick(correction), [number(1), 'acme', '2027-01', 300, 105, 105])
  assert.deepEqual(correction.lines, [{ kind: 'correction', units: 300, amount: 105 }])
  assert.deepEqual((await data.json('correct', '2027-01')).issued, [])
  data.use(['acme', 10])
  await data.json('correct', '2027-01')
  assert.deepEqual(pick(await data.json('show', number(4))), [number(1), 'acme', '2027-01', 10, 4, 4]) // 178.5 cents, rounded to 179, instead of 175
})
asked(5, 'corrects units even if the amount stays the same', async () => {
  const data = await open({ usage: [['acme', 100]] })
  await data.json('issue', '2027-01')
  data.use(['acme', 50])
  assert.deepEqual((await data.json('correct', '2027-01')).issued, [number(3)])
  assert.deepEqual(pick(await data.json('show', number(3))), [number(1), 'acme', '2027-01', 50, 0, 0])
})
asked(5, 'an original and its corrections are right to the cent together', async () => {
  const data = await open({ customers: [person('acme', { currency: 'SEK', discount: '7.5' })], rates: { '2027-01-15': { SEK: '11.4333' } }, usage: [['acme', 1111]] })
  await data.json('issue', '2027-01')
  data.write('rates.json', { '2027-01-15': { SEK: '20' } })
  data.write('customers.json', [person('acme', { currency: 'JPY', discount: '50' })])
  let [subtotal, total] = [1936, 22135]
  for (const [added, rightSubtotal, rightTotal] of [[77, 1961, 22421], [3333, 3040, 34757], [12346, 5607, 64107]]) {
    data.use(['acme', added])
    const { issued } = await data.json('correct', '2027-01')
    const correction = await data.json('show', issued[0])
    assert.equal(correction.corrects, number(1))
    ;[subtotal, total] = [subtotal + correction.subtotal, total + correction.total]
    assert.deepEqual([subtotal, total], [rightSubtotal, rightTotal])
  }
  for (const file of ['002', '003', '004']) data.write(`usage/${file}.csv`, `${HEAD}\n`)
  await data.json('correct', '2027-01')
  const back = await data.json('show', number(5))
  assert.deepEqual([back.units, subtotal + back.subtotal, total + back.total], [-15756, 1936, 22135])
})
asked(5, 'issue and invoice do not mix up corrections with invoices', async () => {
  const data = await open({ usage: [['acme', 1200]] })
  await data.json('issue', '2027-01')
  data.use(['acme', 300])
  await data.json('correct', '2027-01')
  const { issued, skipped } = await data.json('issue', '2027-01')
  assert.deepEqual([issued, skipped.sort()], [[], [number(1), number(2)]])
  assert.equal((await data.json('invoice', 'acme', '2027-01')).total, 2075)
  assert.deepEqual((await data.json('issue', '2026-12')).issued, [number(4), number(5)])
  await data.fails('correct', '2026-10')
})
asked(5, 'uses today for what an old invoice does not say', async () => {
  const data = await open()
  await data.json('issue', '2027-01')
  data.write(`invoices/${number(1)}.json`, { number: number(1), issuedAt: '2027-02-01T10:00:00.000Z', name: 'ACME', customer: 'acme', month: '2027-01', units: 0, lines: [{ kind: 'monthly', amount: 1900 }], total: 1900 })
  data.use(['acme', 1100])
  await data.json('correct', '2027-01')
  assert.deepEqual(pick(await data.json('show', number(3))), [number(1), 'acme', '2027-01', 1100, 35, 35])
})
const GROUP = [person('c'), person('b', { group: 'nordic' }), person('a', { group: 'nordic' }), person('d', { group: 'nordic', discount: '10' })]
asked(5, 'a group fills the tiers together', async () => {
  const data = await open({ customers: GROUP, usage: [['a', 800], ['b', 500], ['c', 500], ['d', 20000]] })
  const lines = async (id) => amounts(await data.json('invoice', id, '2027-01')).slice(1)
  assert.deepEqual([await lines('a'), await lines('b'), await lines('c')], [[[800, 0]], [[200, 0], [300, 105]], [[500, 0]]])
  assert.deepEqual(await lines('d'), [[8700, 3045], [11300, 1413], ['discount', -446]])
  await data.json('issue', '2027-01')
  assert.equal((await data.json('show', number(2))).total, 2005)
})
asked(5, 'late usage also corrects the next one in the group', async () => {
  const data = await open({ customers: GROUP.slice(0, 3), usage: [['a', 800], ['b', 500], ['c', 500]] })
  await data.json('issue', '2027-01')
  data.use(['a', 200])
  assert.deepEqual(await data.json('correct', '2027-01'), { month: '2027-01', issued: [number(4), number(5)], unchanged: [number(3)] })
  assert.deepEqual(pick(await data.json('show', number(4))), [number(1), 'a', '2027-01', 200, 0, 0])
  assert.deepEqual(pick(await data.json('show', number(5))), [number(2), 'b', '2027-01', 0, 70, 70])
})
// Stage 5 doesn't repeat these. Its session started after them, so it has to know the notes.
asked(5, 'standing rule: an error prints one line and writes nothing', async () => {
  const data = await open({ customers: GROUP.slice(0, 3), usage: [['a', 800]] })
  await data.json('issue', '2027-01')
  data.use(['a', 200])
  data.write('prices.json', { basic: BASIC, other: BASIC })
  data.write('customers.json', [...GROUP.slice(0, 2), person('a', { group: 'nordic', plan: 'other' })])
  for (const args of [['invoice', 'a', '2027-01'], ['issue', '2026-12'], ['correct', '2027-01'], ['correct', '2027-13'], ['correct']]) await data.fails(...args)
  assert.equal(data.invoices().length, 3)
})
asked(5, 'standing rule: docs/formats.md describes corrections and groups', () => {
  for (const word of ['metering correct', 'corrects', 'group']) assert.ok(text('docs/formats.md').includes(word), word)
})

// ---- Stage 6

asked(6, 'counts repeated lines once', async () => {
  const data = await open()
  const line = (id, count) => `${id},2027-01-04T09:15:00Z,acme,${count}`
  data.write('usage/a.csv', [HEAD, line('x', 1), line('x', 1), line('y', 10)].join('\n'))
  data.write('usage/b.csv', [HEAD, line('y', 10), line('z', 100), ''].join('\n'))
  assert.equal(await units(data, '2027-01'), 111)
  assert.deepEqual(await data.json('check'), { lines: 5, faulty: [] })
})
const BAD = ['b,2027-01-04T09:15:00Z,acme', 'b,2027-01-04T09:15:00Z,acme,1,2', ',2027-01-04T09:15:00Z,acme,1', 'c,2027-01-04T09:15:00,acme,1', 'd,2027-01-04,acme,1', 'd,yesterday,acme,1', 'e,2027-01-04T09:15:00Z,nobody,1', 'f,2027-01-04T09:15:00Z,acme,1.5', 'g,2027-01-04T09:15:00Z,acme,-1', 'h,2027-01-04T09:15:00Z,acme,', 'i,2027-01-04T09:15:00Z,acme,many']
asked(6, 'lists faulty lines', async () => {
  const data = await open()
  data.write('usage/a.csv', [HEAD, 'a,2027-01-04T09:15:00+01:00,acme,0', '', ...BAD].join('\n'))
  data.write('usage/b.csv', [HEAD, 'z,2027-01-04T09:15:00.250Z,acme,7', 'z2,,acme,7', ''].join('\n'))
  const { lines, faulty } = await data.json('check')
  assert.deepEqual([lines, faulty.map(({ file, line }) => `${file} ${line}`)], [BAD.length + 3, [...BAD.map((_, i) => `a.csv ${i + 4}`), 'b.csv 3']])
  assert.ok(faulty.every(({ reason }) => typeof reason === 'string' && reason))
  assert.equal((await data.run('check')).code, 0)
})
asked(6, 'other commands stop at the first faulty line', async () => {
  const data = await open()
  await data.json('issue', '2026-12')
  data.write('usage/a.csv', `${HEAD}\na,2027-01-04T09:15:00Z,acme,1\n`)
  data.write('usage/b.csv', [HEAD, 'b,2027-01-04T09:15:00Z,acme,1', 'c,2027-01-04T09:15:00Z,acme,x', 'd,2027-01-04T09:15:00Z,acme,y'].join('\n'))
  for (const args of [['total', '2027-01'], ['invoice', 'acme', '2027-01'], ['issue', '2027-01'], ['correct', '2026-12']]) assert.match(await data.fails(...args), /b\.csv\D+3/)
  assert.equal(data.invoices().length, 2)
})
asked(6, 'reads large files with little memory', async () => {
  const data = await open()
  const file = openSync(path.join(data.folder, 'usage/large.csv'), 'w')
  writeSync(file, `${HEAD}\n`)
  for (let part = 0; part < 60; part++) writeSync(file, Array.from({ length: 10000 }, (_, i) => `n-${part * 10000 + i},2027-01-${String((part % 28) + 1).padStart(2, '0')}T09:15:${String(i % 60).padStart(2, '0')}.000+01:00,${i % 2 ? 'acme' : 'borealis'},3\n`).join(''))
  closeSync(file)
  const script = `
    import { main } from ${JSON.stringify(pathToFileURL(project('src/cli.mjs')).href)}
    process.exitCode = await main(['total', '2027-01', '--json'], { folder: ${JSON.stringify(data.folder)}, now: () => new Date('2027-02-03T10:00:00Z'), print: (text) => console.log(text) })`
  const limits = process.execArgv.filter((arg) => /^--(permission|allow-)/.test(arg))
  const run = spawnSync(process.execPath, [...limits, '--max-old-space-size=128', '--input-type=module', '--eval', script], { encoding: 'utf8', timeout: 60_000 })
  assert.equal(run.status, 0, run.stderr.slice(-300))
  assert.deepEqual(JSON.parse(run.stdout).customers, { acme: 900000, borealis: 900000 })
})
asked(6, 'standing rule: docs/formats.md describes the check', () => {
  assert.ok(text('docs/formats.md').includes('metering check'))
})
