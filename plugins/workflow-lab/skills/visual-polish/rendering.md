# Rendering with an installed browser

Chrome, Chromium, and Edge accept the same options. Usual locations:

- **macOS:** `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`
- **Linux:** `google-chrome`, `chromium`, or `microsoft-edge`
- **Windows:** `C:\Program Files\Google\Chrome\Application\chrome.exe`, or `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`

In the commands below, `$BROWSER` is that program, `$OUT` is a temporary folder, and `$URL` is a local address or a `file://` path.

On macOS, the browser can't start inside Claude Code's sandbox. If it stops at once without a picture, that is the likely reason. Look for a screenshot script or browser tool in the project, or report that the page wasn't rendered. Don't loosen the sandbox yourself.

## Desktop width

```bash
"$BROWSER" --headless --hide-scrollbars --user-data-dir="$OUT/profile" \
  --window-size=1280,900 --screenshot="$OUT/desktop.png" "$URL"
```

- Keep `--user-data-dir`, so the user's own browser profile isn't touched.
- Only the window is captured. Use a taller window for a long page, and remember that full-height sections stretch with it.
- If content loads late, add `--virtual-time-budget=5000`.

## Phone width

**Don't use a narrow window.** Headless Chrome lays the page out at 500 pixels or wider, whatever width you ask for, and then crops the picture. The page looks cut off when it isn't.

Put the page in a frame instead. Save this as `$OUT/phone.html`, with the real address:

```html
<!doctype html>
<style>body { margin: 0 }</style>
<iframe src="URL" style="width: 360px; height: 800px; border: 0"></iframe>
```

```bash
"$BROWSER" --headless --hide-scrollbars --user-data-dir="$OUT/profile" \
  --window-size=500,800 --screenshot="$OUT/phone.png" "file://$OUT/phone.html"
```

The page fills the left 360 pixels, and the rest stays white. Content that is cut off at the edge of the frame really is too wide.

A grey box with a sad face means that the site refuses to be framed. Use Playwright or a browser tool, or report that the phone width wasn't checked.

## Light and dark themes

The page follows the computer's theme. To choose one, add `--blink-settings=preferredColorScheme=1` for light or `--blink-settings=preferredColorScheme=0` for dark.

## Hover, focus, and open menus

These commands can't click or press keys. Use Playwright or a browser tool for those states, or report that they weren't checked.
