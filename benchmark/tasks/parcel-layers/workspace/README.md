# Parcel tracker

Follows parcels from the shop to the front door and tells people about them.

```bash
node src/cli.mjs register P-1001 --to "Mia Holm" --email mia@localhost --weight 2300
node src/cli.mjs scan P-1001 hub --at 2027-02-03T08:15:00Z
node src/cli.mjs show P-1001
node src/cli.mjs list --status waiting
node src/cli.mjs overdue --at 2027-02-10T08:00:00Z
npm test
```

Everything is kept in one folder: `parcels.json`, and `outbox.jsonl`, from which another program sends the messages. The folder is `data`, or the one in `--data <folder>`.
