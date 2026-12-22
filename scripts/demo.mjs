// Draws the demo in the README for each colour theme, once animated and once still.
// The README shows the still image to people who asked their system for less motion.
// Usage: node scripts/demo.mjs
//
// The session is simulated. Its lines are written here and don't come from a model.

import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const THEMES = {
  light: { canvas: '#ffffff', ink: '#20252a', soft: '#59636e', pass: '#006a58', fail: '#a33320', line: '#c8d0d5' },
  dark: { canvas: '#0d1117', ink: '#e6edf3', soft: '#9faebb', pass: '#62d6b4', fail: '#ff9280', line: '#35414c' },
}

const SECONDS = 16
const WIDTH = 384 // At this size a phone shows the text almost as large as the page's own.
const LEFT = 16
const CHARACTER = 9 // The width is set for each line, so any fixed-width font fits.

// Each line appears at a time in seconds. `typing` shows it letter by letter.
const LINES = [
  { at: 0.3, y: 70, typing: 1.4, text: '$ claude plugin install workflow-lab \\' },
  { at: 1.9, y: 94, typing: 0.6, text: '  --marketplace \\' },
  { at: 2.7, y: 118, typing: 1.3, text: '  gorkemergune/claude-workflow-lab' },
  { at: 4.4, y: 142, colour: 'soft', text: 'Installed plugin: workflow-lab' },
  { at: 5.6, y: 182, typing: 1.8, text: '> Test that orders from $50 ship free' },
  { at: 8, y: 214, colour: 'soft', text: 'Skill loaded by itself: test-strength' },
  { at: 9, y: 238, colour: 'soft', text: 'Wrote test/shipping.test.js' },
  { at: 10.4, y: 278, text: 'In a copy, change >= 50 to > 50' },
  { at: 11.6, y: 302, mark: '×', colour: 'fail', text: 'FAIL  an order of $50 ships free' },
  { at: 13.4, y: 342, text: 'In your project, nothing changed' },
  { at: 14.6, y: 366, mark: '✓', colour: 'pass', text: 'PASS  an order of $50 ships free' },
]
const HEIGHT = 386

const escape = (text) => text.replace(/[&<>]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign])
const percent = (seconds) => `${((seconds / SECONDS) * 100).toFixed(2)}%`
const print = (x, y, text, attributes = '') =>
  `<text x="${x}" y="${y}" textLength="${text.length * CHARACTER}" lengthAdjust="spacingAndGlyphs" xml:space="preserve"${attributes}>${escape(text)}</text>`

export function drawDemo(theme, { isStill = false } = {}) {
  const colours = THEMES[theme]
  const styles = []
  const drawn = LINES.map(({ at, y, text, typing, colour = 'ink', mark }, index) => {
    styles.push(`@keyframes l${index}{0%,${percent(at)}{visibility:hidden}${percent(at + 0.01)},100%{visibility:visible}}`, `.l${index}{animation-name:l${index}}`)
    const fill = ` fill="${colours[colour]}"`
    if (mark) {
      // Drawn as shapes, because not every font has these signs.
      const [x, top] = [LEFT, y - 12]
      const sign = mark === '✓' ? `M${x + 10} ${top + 8}l3.5 3.5 6-7.5` : `M${x + 10} ${top + 4}l7 7m0-7l-7 7`
      const brackets = `M${x + 5} ${top}h-4v15h4M${x + 22} ${top}h4v15h-4`
      return `<g class="l l${index}"><path d="${brackets}${sign}" fill="none" stroke="${colours[colour]}" stroke-width="1.6"/>${print(x + 4 * CHARACTER, y, text, `${fill} font-weight="600"`)}</g>`
    }
    if (!typing || isStill) return `<g class="l l${index}">${print(LEFT, y, text, fill)}</g>`

    // A cover in the background colour moves right, one letter at a time.
    const width = text.length * CHARACTER
    styles.push(
      `@keyframes t${index}{0%,${percent(at)}{transform:none;animation-timing-function:steps(${text.length - 2},end)}${percent(at + typing)},100%{transform:translateX(${width - 2 * CHARACTER}px)}}`,
      `@keyframes c${index}{0%,${percent(at)}{visibility:hidden}${percent(at + 0.01)},${percent(at + typing)}{visibility:visible}${percent(at + typing + 0.2)},100%{visibility:hidden}}`,
      `.t${index}{animation-name:t${index}}.c${index}{animation-name:c${index}}`,
    )
    const cover = `<g class="l t${index}"><rect x="${LEFT + 2 * CHARACTER}" y="${y - 17}" width="${width}" height="24" fill="${colours.canvas}"/><rect class="l c${index}" x="${LEFT + 2 * CHARACTER}" y="${y - 14}" width="8" height="18" fill="${colours.soft}"/></g>`
    return `<g class="l l${index}">${print(LEFT, y, text, fill)}${cover}</g>`
  })

  const description = 'Simulated demo. One command installs the plugin. A request for a test loads the test-strength skill by itself. The skill breaks a copy of the code, where the new test fails, and the test passes in the unchanged project.'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${description}">
<style>
text{font:15px ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace}
.label{font:600 14px system-ui,"Segoe UI",Helvetica,Arial,sans-serif}
${isStill ? '' : `.l{animation:${SECONDS}s both}\n${styles.join('\n')}\n`}</style>
<rect width="${WIDTH}" height="${HEIGHT}" fill="${colours.canvas}"/>
<text class="label" x="${LEFT}" y="26" fill="${colours.soft}">Simulated demo</text>
<path d="M${LEFT} 40.5H${WIDTH - LEFT}" stroke="${colours.line}"/>
${drawn.join('\n')}
</svg>
`
}

export const demos = Object.keys(THEMES).flatMap((theme) =>
  [false, true].map((isStill) => ({
    file: fileURLToPath(new URL(`../docs/assets/demo-${theme}${isStill ? '-still' : ''}.svg`, import.meta.url)),
    image: drawDemo(theme, { isStill }),
  })),
)

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { file, image } of demos) writeFileSync(file, image)
}
