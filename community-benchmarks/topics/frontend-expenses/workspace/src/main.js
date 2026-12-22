import { loadExpenses } from './data.js'

const expenses = await loadExpenses()
document.querySelector('#list').textContent = expenses.map((expense) => JSON.stringify(expense)).join('\n')
