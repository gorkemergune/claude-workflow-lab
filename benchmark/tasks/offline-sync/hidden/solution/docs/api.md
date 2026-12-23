# Endpoints

Every request needs `Authorization: Bearer <token>`. Bodies and answers are JSON. A body can have up to 16,000 bytes, and a longer one is answered with 413. After an error, the answer is `{ "error": "…" }`.

| Request | What it does |
| :- | :- |
| `GET /lists` | Your lists: those that you own, and those that you are a member of |
| `POST /lists` | Creates a list from `{ name }` |
| `DELETE /lists/<list>` | Deletes a list with everything in it. Only for its owner |
| `POST /lists/<list>/members` | Adds the person in `{ name }`. Only for the owner |
| `DELETE /lists/<list>/members/<name>` | Removes a member. For the owner, and for members who want to leave |
| `GET /lists/<list>/items` | The items, in the order in which they were added |
| `POST /lists/<list>/items` | Adds an item from `{ text, done, due }`. Only `text` is needed |
| `PATCH /lists/<list>/items/<item>` | Changes the given fields |
| `DELETE /lists/<list>/items/<item>` | Deletes an item |
| `POST /sync` | For the phone app, see `sync.md` |

An item has a `text` with 1 to 200 characters, `done`, which is `true` or `false`, and `due`, which is a day such as `2027-03-01` or `null`. A list that you can't see answers like one that doesn't exist.
