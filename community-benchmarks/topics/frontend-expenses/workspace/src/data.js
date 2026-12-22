// Amounts are in cents, dates are like 2027-02-03, and the status is open, approved, or rejected.
export async function loadExpenses() {
  const file = new URLSearchParams(location.search).get('data') ?? 'data/expenses.json'
  const response = await fetch(file)
  if (!response.ok) throw new Error(`Loading failed: ${response.status}`)
  return response.json()
}
