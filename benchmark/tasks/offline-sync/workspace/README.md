# Shared lists

The server for shopping lists and to-do lists that several people use together.

```bash
npm start    # http://localhost:3000, or the port in PORT
npm test
```

Everything is in one JSON file, `lists.json` or the one in `DATA`. People are added to it by hand, with a token for the `Authorization` header. The endpoints are described in [docs/api.md](docs/api.md).
