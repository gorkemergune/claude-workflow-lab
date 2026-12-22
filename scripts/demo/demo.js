// All motion is sampled by the recorder. Nothing depends on the previous frame.
const select = selector => document.querySelector(selector)
const phone = matchMedia('(max-width: 600px)')
const clamp = x => Math.min(1, Math.max(0, x))
const smooth = x => x * x * (3 - 2 * x)

function seek(seconds) {
  const progress = (start, end) => smooth(clamp((seconds - start) / (end - start)))
  const move = (selector, y) => select(selector).style.transform = `translateY(${y}px)`
  const fade = (selector, opacity) => select(selector).style.opacity = opacity

  // Start with just the request and two names. Both results appear as one.
  const open = progress(.56, 1.24) - progress(9.96, 10.64)
  const expand = progress(2.56, 3.12) - progress(9.88, 10.44)
  const pass = progress(2.86, 3.16) - progress(9.84, 10.12)
  const split = progress(3.64, 4.16) - progress(9.4, 9.88)
  const projects = select('.projects')
  projects.style.setProperty('--expand', expand)
  projects.style.setProperty('--pass', pass)
  const rise = Math.round(phone.matches
    ? 46 * (1 - open) + 35 * (1 - expand) + 40 * (1 - split)
    : 66 * (1 - open) + 21 * (1 - expand))
  move('header', rise)
  move('.projects', rise)
  move('aside', rise)

  // Unfold the skill under Workflow Lab. Once both tests pass, slide it
  // left (or open downward on phones) to make room for the temporary copy.
  const branch = progress(.86, 1.24) - progress(10.06, 10.34)
  select('.branch').style.transform = `scaleY(${branch})`
  const reveal = progress(1.14, 1.66) - progress(9.84, 10.18)
  const sheet = select('aside')
  const tip = select('.branch').offsetLeft + 1
  const left = phone.matches ? 0 : select('section:last-of-type').offsetLeft * (1 - split)
  const bottom = phone.matches ? select('.copy').offsetHeight * (1 - split) : 0
  const hidden = 1 - reveal
  select('.skill').style.transform = `translateX(${left}px)`
  const rightInset = (sheet.offsetWidth - tip) * hidden
  const bottomInset = sheet.offsetHeight * hidden + bottom * reveal
  const leftInset = tip * hidden + left * reveal
  sheet.style.clipPath = reveal === 1 && split === 1 ? 'none'
    : `inset(0 ${rightInset}px ${bottomInset}px ${leftInset}px round 12px)`
  const label = progress(1.54, 2.04) - progress(9.56, 9.8)
  const mark = progress(1.54, 1.88) - progress(9.56, 9.8)
  fade('.skill svg', mark)
  move('.skill path:first-child', -16 * (1 - mark))
  move('.skill path:last-child', 16 * (1 - mark))
  fade('.skill span', label)
  select('.skill code').style.clipPath = `inset(0 ${(1 - label) * 100}% 0 0)`

  // Check the unmodified copy before introducing the fault.
  const travel = progress(4.36, 5.12)
  const lift = progress(4.16, 4.4) - progress(5.02, 5.26)
  const copy = progress(5.08, 5.28) - progress(9.16, 9.4)
  const change = progress(6.5, 7.08)
  const rule = select('.copy code')
  // Align the duplicate with the source rule, then slide it under the phone's skill label.
  rule.style.transform = 'translate(0, 0)'
  if (lift > 0 && travel < 1) {
    const source = select('section:last-of-type code').getBoundingClientRect()
    const target = rule.getBoundingClientRect()
    const x = (source.left - target.left) * (1 - progress(4.56, 4.98))
    const y = (source.top - target.top) * (1 - travel)
    rule.style.transform = `translate(${x}px, ${y}px)`
  }
  rule.style.setProperty('--lift', lift)
  rule.style.setProperty('--highlight', `color-mix(in srgb, var(--orange) ${100 * progress(6.16, 6.5)}%, white)`)
  rule.style.opacity = progress(4.16, 4.4) - progress(9.16, 9.4)
  fade('.original', copy * (1 - progress(6.32, 6.52)))
  fade('.changed', copy * progress(6.52, 6.82))
  fade('.valid', progress(5.22, 5.42) - progress(6.16, 6.4))
  fade('.equals', 1 - change)
  move('.equals', 14 * change)
  select('.number').style.transform = `translateX(-${change}ch)`
  fade('.fail', copy * progress(7.24, 7.66))
}

window.demo = {
  duration: 11,
  still: 8,
  sizes: { wide: { width: 830, height: 368 }, phone: { width: 358, height: 390 } },
  seek,
}
seek(window.demo.still)
