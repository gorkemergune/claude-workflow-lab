# Sync

The phone app keeps a copy of all lists and works on this copy, also without a connection. Whenever it is online, it sends `POST /sync` with the changes that were made on the phone and gets what is new. In the end, all devices must show the same as the website.

```json
{
  "device": "phone-7f3a",
  "cursor": "the cursor of the last answer",
  "limit": 50,
  "changes": [
    { "id": "c-101", "list": "groceries", "item": "i-55", "at": "2027-03-01T10:00:00.000Z", "set": { "done": true } },
    { "id": "c-102", "list": "groceries", "item": "i-56", "at": "2027-03-01T10:00:04.000Z", "delete": true }
  ]
}
```

```json
{
  "cursor": "send this next time",
  "hasMore": false,
  "changes": [
    { "list": "groceries", "item": "i-55", "text": "Milk", "done": true, "due": null },
    { "list": "groceries", "item": "i-56", "deleted": true },
    { "list": "holiday", "removed": true }
  ],
  "refused": [{ "id": "c-103", "reason": "NO_ACCESS" }]
}
```

## The changes from a device

- A change has either `set` or `delete`, never both. `set` contains one or more of the fields `text`, `done`, and `due`, with the same rules as for `PATCH`. The device chooses the ids of new items. An id has 1 to 40 characters from `a-z`, `0-9`, and `-`. This is also true for `device` and the `id` of a change. Two lists can contain items with the same id.
- An item that the list doesn't have yet is created by the first `set` that arrives. Until a change sets them, its other fields are `""`, `false`, and `null`, and any change to them wins.
- **Every field for itself:** the change with the latest `at` wins, no matter in which order the changes arrive. If one person changes the text and another one marks the item as done, both stay. If the time is the same, the greater device id wins (`a > b` in JavaScript). If that is the same too, the change that arrives later wins.
- **Wrong clocks:** a time after the server's own time counts as the server's time at the moment when the change arrives.
- **The website:** changes through the other endpoints count like changes from the device `web`, at the server's time.
- **Deleting is final:** a deleted item never comes back, no matter what `at` says, and no matter whether it was deleted by a device or on the website. Later changes to it have no effect. An item can also be deleted before the change that creates it has arrived.
- **Sent twice:** if a device gets no answer, it sends the same changes again, perhaps together with new ones. A change that has already arrived has no effect the second time. The `id` of a change is unique only for that device of that person.
- A change to a list that the person can't see, or that doesn't exist, is refused. The others in the same request still count.
- If anything in a request is malformed, the answer is 400, and none of its changes count. A request has at most 500 changes, which can be much longer than the bodies for the other endpoints.

## The answer

- `changes` has everything that is new since `cursor`, each item once and as it is now. Without a `cursor`, that is everything the person can see.
- The phone shows its own changes at once, but it needs to know how they ended. So every item that a change in the request named is in the answer too, even if the change had no effect. This isn't needed for refused changes.
- An answer has at most `limit` entries, from 1 to 100, and 100 if it is missing. If there are more, `hasMore` is `true`, and the device sends another request with the new cursor. What changes in the meantime must not get lost. The items named by a request can also come in these later answers.
- **Joining:** when somebody becomes a member of a list, their devices get all of its items, including those that haven't changed for a long time.
- **Leaving:** when somebody is no longer a member, or the list was deleted, their devices get `removed` for that list and forget its items. They can join again later.
- A cursor is valid forever, also after the server was restarted. Devices send it back exactly as they got it. Anything that can't be a cursor is malformed.

The first version that has this endpoint starts with the file of the current version. Nobody knows when the items in it were changed, so any change to them wins. The names of lists and their members still come from `GET /lists`.
