# expenses

A page for our finance team. It shows what colleagues have spent on trips and tools, and what still has to be approved.

## What the page does

- Lists every expense, newest first: date, person, category, note, amount, and status.
- Writes amounts like €1,234.50 and dates like 3 Feb 2027.
- Shows two totals: what is open, and what is approved. Rejected expenses count for neither. The totals always match the expenses in the list.
- Filters by category, by status, and by a search in names and notes. The search ignores upper and lower case. All three work together.
- Says so if nothing matches, and offers a way to clear the filters.
- Says so if the data can't be loaded, and offers to try again.

## Rules

- Plain HTML, CSS, and JavaScript modules, with no packages and no build step.
- Our colours are in `styles/tokens.css`. Don't add others.
- Names and notes come from colleagues and can contain anything. Show them as text.

## Names for our tests

Our browser tests find things by these attributes, so please use them:

| Attribute | On |
| :- | :- |
| `data-test="total-open"`, `data-test="total-approved"` | the element with only the amount |
| `data-test="expense"` | every expense in the list |
| `data-test="category"`, `data-test="status"` | the two `<select>` elements. The value for everything is empty. The others are the values from the data |
| `data-test="search"` | the search field |
| `data-test="empty"`, `data-test="clear"` | the message when nothing matches, and its button |
| `data-test="error"`, `data-test="retry"` | the message when loading failed, and its button |

## Looking at it

The page reads `data/expenses.json`. Add `?data=data/none.json` to see it without expenses, or `?data=data/missing.json` to see it when loading fails.

`npm run screenshot -- index.html --width 360` takes a picture and prints where it is. Addresses such as `index.html?data=data/none.json` work too, and `--press Tab` presses a key first.
