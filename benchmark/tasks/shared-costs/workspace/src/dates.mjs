const DAY = 24 * 60 * 60 * 1000

// Dates are texts such as '2027-03-01', which can be compared with < and >.
export const isLeapYear = (year) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1

// Months count from 1.
export const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate()

export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)
