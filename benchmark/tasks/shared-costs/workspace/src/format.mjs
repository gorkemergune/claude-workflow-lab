export const euros = (cents) => `${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} EUR`

export function formatParty({ flat, tenant, from, to, shares, total, advances, balance, newAdvance }) {
  const row = (name, cents) => `  ${name.padEnd(28)}${euros(cents).padStart(16)}`
  return [
    `Flat ${flat}, ${tenant}, ${from} to ${to}`,
    ...shares.map(({ name, cents }) => row(name, cents)),
    row('Total', total),
    row('Paid in advance', -advances),
    row(balance < 0 ? 'You get back' : 'You still pay', Math.abs(balance)),
    ...(newAdvance === null ? [] : [row('New advance for a month', newAdvance)]),
  ].join('\n')
}
