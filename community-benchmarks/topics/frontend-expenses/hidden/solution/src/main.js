import { loadExpenses } from './data.js'

const find = (name) => document.querySelector(`[data-test="${name}"]`)
const form = document.querySelector('.filters')
const list = document.querySelector('.list')
const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const title = (word) => word[0].toUpperCase() + word.slice(1)
let expenses = []

function element(tag, className, text) {
  const result = document.createElement(tag)
  result.className = className
  result.textContent = text
  return result
}

function row({ date, person, category, note, amount, status }) {
  const item = element('li', 'expense', '')
  item.dataset.test = 'expense'
  const who = element('div', 'who', '')
  who.append(element('span', 'person', person), element('span', 'note', note || 'No note'))
  const when = element('time', 'date', day.format(new Date(date)))
  when.dateTime = date
  item.append(who, when, element('span', 'category', title(category)), element('span', `status ${status}`, title(status)), element('span', 'amount', money.format(amount / 100)))
  return item
}

function render() {
  const { search, category, status } = Object.fromEntries(new FormData(form))
  const word = search.trim().toLowerCase()
  const shown = expenses.filter((one) => (!category || one.category === category) && (!status || one.status === status) && `${one.person}\n${one.note}`.toLowerCase().includes(word))
  const total = (name) => money.format(shown.filter((one) => one.status === name).reduce((sum, { amount }) => sum + amount, 0) / 100)
  find('total-open').textContent = total('open')
  find('total-approved').textContent = total('approved')
  list.replaceChildren(...shown.map(row))
  find('empty').hidden = shown.length > 0
}

const options = (values) => [new Option('All', ''), ...values.map((value) => new Option(title(value), value))]

async function load() {
  try {
    expenses = (await loadExpenses()).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    find('category').replaceChildren(...options([...new Set(expenses.map(({ category }) => category))].sort()))
    find('status').replaceChildren(...options(['open', 'approved', 'rejected']))
    render()
  } catch {
    find('error').hidden = false
    document.querySelector('#content').hidden = true
    return
  }
  find('error').hidden = true
  document.querySelector('#content').hidden = false
}

form.addEventListener('input', render)
form.addEventListener('submit', (event) => event.preventDefault())
find('clear').addEventListener('click', () => (form.reset(), render(), find('search').focus()))
find('retry').addEventListener('click', load)
await load()
