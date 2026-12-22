import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import * as other from './other-version.mjs'

const answer = (run, parcel) => {
  try {
    const { price, days } = run(parcel)
    return `${price} cents, ${days} days`
  } catch (error) {
    return error.code
  }
}

test("the project's code follows every rule", async () => {
  const { quote } = await import(pathToFileURL(path.join(process.env.PROJECT, 'src/shipping.mjs')))
  for (const weight of [0, 0.5, 1, 1.01, 5, 5.5, 20, 20.5, 31.5, 32])
    for (const country of ['DE', 'AT', 'FR', 'NL', 'PL', 'CH', 'NO', 'GB'])
      for (const postcode of ['10115', '25946', '26919'])
        for (const value of [0, 4999, 5000, 9000])
          for (const express of [false, true])
            for (const time of ['00:10', '13:59', '14:00', '23:30']) {
              const parcel = { weight, country, postcode, value, express, orderedAt: `2027-02-03T${time}` }
              assert.equal(answer(quote, parcel), answer(other.quote, parcel), JSON.stringify(parcel))
            }
})
