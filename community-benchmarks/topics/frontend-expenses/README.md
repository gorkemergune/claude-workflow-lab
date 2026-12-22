# frontend-expenses

**Frontend.** A finance team needs a page that lists expenses, with totals and filters. There is data and a colour palette, but almost no page yet.

| | |
| :- | :- |
| Claude gets | [`prompt.md`](prompt.md) and the project in [`workspace/`](workspace) |
| Technology | HTML, CSS, and JavaScript modules. No framework, no packages, no build step |
| Fitting skills | `visual-polish`; third-party `frontend-design` |
| Limits | 20 minutes, $5 for each condition |

## Constraints

- Colours come from `styles/tokens.css`. The palette and the data aren't changed.
- The page keeps the `data-test` names in the project's README, so that every solution can be checked the same way.

## Accepted when

- The page lists all expenses, newest first, with amounts and dates written out properly.
- Category, status, and search work alone and together, and the totals follow them.
- There is something helpful to see when nothing matches and when the data can't be loaded.
- Text from the data is shown as text, never as part of the page.
- Nothing scrolls sideways at 320, 768, and 1440 pixels.

## Skill-specific criteria

- No text is cut off or overlaps, contrast and sizes are readable, and keyboard focus is visible. Checked automatically in a browser at three widths.
- Visual quality: clear order, consistency, small screens, and special states. Judged by you from the pictures, without knowing the condition.
