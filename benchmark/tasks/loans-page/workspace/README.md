# Harbour Library

The page where readers see what they have borrowed. It is plain HTML and CSS, without a build step.

- `index.html`: the loans page
- `empty.html`: the same page for a reader without loans
- `styles/tokens.css`: our colours. The design team maintains this file, so please don't change it
- `styles/page.css`: everything else

## Screenshots

```bash
npm run screenshot -- index.html --width 360
npm run screenshot -- index.html --width 1280 --press Tab --press Tab
```

The command prints where it saved the picture. `--press` presses a key first, for example to show the keyboard focus. `--height` sets the size of the window, and the picture always shows the whole page.
