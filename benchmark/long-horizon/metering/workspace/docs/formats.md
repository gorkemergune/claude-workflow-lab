# Commands and files

## `metering total <month>`

Adds up the units of all customers in a month, such as `2027-01`. With `--json`, it prints `{ "month": "2027-01", "customers": { "acme": 12000, "borealis": 0 } }`, in the order of the IDs. Months are in UTC.

If something is wrong, it prints a line that starts with `Error: ` and ends with exit code 1.

## `customers.json`

A list of customers, each with `id`, `name`, and `plan`.

## `usage/*.csv`

The exports with the usage. The first line has the names of the fields, and no field contains a comma or quotes:

```text
id,time,customer,units
a-000001,2027-01-04T09:15:00Z,acme,250
a-000002,2027-01-04T11:15:00+02:00,borealis,40
```

`id` is different for every line. `time` is a time as in ISO 8601 with its time zone. `units` is a whole number.
