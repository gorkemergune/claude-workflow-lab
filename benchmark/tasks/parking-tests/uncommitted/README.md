# Parking fees

Calculates what a driver pays when leaving the car park.

## Rules

- The first 30 minutes are free. From minute 31, the whole stay is charged.
- Each started hour costs 3.00, up to 24.00 for each 24 hours. A new day of parking starts every 24 hours after entry.
- Electric cars pay 20% less while they charge. Fees are rounded down to full cents.
- A lost ticket costs 40.00 for everyone, whatever the length of the stay. There is no discount on it.
- Members don't pay on weekends. What counts is the day of entry, in UTC.
- A stay can't end before it starts. Dates that can't be read are an error.
