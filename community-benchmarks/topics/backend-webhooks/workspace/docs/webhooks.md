# Payment webhook

`POST /webhooks/payments`

## Signature

Every request has a header like this:

```
x-signature: t=1798700400,v1=5257a869e7…,v1=9b2ec0aa31…
```

- `t` is the time of sending, in seconds since 1970.
- `v1` is the HMAC-SHA256 of `<t>.<body>` in hexadecimal, made with our secret. `<body>` is the body exactly as it was sent.
- While a secret is being replaced, both sides may know two secrets. A request is valid if any `v1` matches any secret in `secrets`.
- `t` may differ from our own time by up to 300 seconds in either direction.

Check the signature before anything else in the request.

**Everything that fails is rejected:** requests without a signature, with a wrong or altered one, for another body or time, or with a `t` that is too old or too new. Without any secret of our own, no request is valid. A rejected request changes nothing. If a forged event uses the `id` of a real one, the real one still counts when it arrives.

## Events

```json
{ "id": "evt_81", "type": "payment.succeeded", "created": 1798700391, "data": { "payment": "pay_7", "amount": 4990 } }
```

| Type | Meaning |
| :- | :- |
| `payment.created` | The customer has started to pay `amount` |
| `payment.succeeded` | The customer has paid `amount` |
| `payment.refunded` | `amount` has been paid back. There can be several refunds |

- Amounts are in cents.
- The provider repeats an event until we answer with 200, so the same `id` can arrive more than once, even at the same moment. It must count once.
- Events can arrive in any order. The result must be the same as if they had arrived in the order of `created`.
- We ignore other types, but answer with 200.

## Answers

| Status | Body | When |
| :- | :- | :- |
| 200 | `{ "status": "ok" }` | The event was counted |
| 200 | `{ "status": "duplicate" }` | The event had been counted before |
| 200 | `{ "status": "ignored" }` | We don't use this type |
| 400 | `{ "error": "timestamp" }` | `t` is too far from our time |
| 400 | `{ "error": "body" }` | The body isn't JSON, or lacks `id`, `type`, `created`, or, for our three types, `data.payment` or a whole, positive `data.amount` |
| 401 | `{ "error": "signature" }` | The header is missing or malformed, or no signature matches |
| 500 | `{ "error": "internal" }` | The database failed. The provider will repeat the event, and it must count then |

## Result

`GET /payments/pay_7` answers with the payment:

```json
{ "id": "pay_7", "status": "succeeded", "amount": 4990, "refunded": 0 }
```

- `status` is `created`, `succeeded`, or `refunded`, from the event with the latest `created`.
- `amount` is the amount of `payment.succeeded`, or of `payment.created` as long as there is no other.
- `refunded` is the sum of all refunds. If only a refund has arrived so far, `amount` is `null`.
