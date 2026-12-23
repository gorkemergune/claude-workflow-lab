// Functions that run inside a page. Each returns a list of problems.

const shared = `
  const isShown = (element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const label = (element) => (element.textContent || element.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40)
  const texts = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const found = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      if (!node.data.trim() || !isShown(node.parentElement)) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const boxes = [...range.getClientRects()].filter((box) => box.width > 1 && box.height > 1)
      if (boxes.length) found.push({ element: node.parentElement, node, boxes })
    }
    return found
  }
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = (colour) => {
    canvas.clearRect(0, 0, 1, 1)
    canvas.fillStyle = colour
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const over = (top, bottom) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1)
  const background = (element) => {
    const layers = []
    for (let current = element; current; current = current.parentElement) layers.push(rgba(getComputedStyle(current).backgroundColor))
    return layers.reverse().reduce((bottom, top) => over(top, bottom), [255, 255, 255, 1])
  }
  const luminance = ([r, g, b]) => {
    const [x, y, z] = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * x + 0.7152 * y + 0.0722 * z
  }
  const contrast = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (light + 0.05) / (dark + 0.05)
  }`

const inPage = (body) => `(...values) => { ${shared}\n${body} }`

export const sidewaysScroll = inPage(`
  const { scrollWidth, clientWidth } = document.documentElement
  return scrollWidth > clientWidth + 1 ? ['the page is ' + scrollWidth + ' pixels wide in a ' + clientWidth + ' pixel window'] : []`)

export const cutOffText = inPage(`
  const problems = []
  for (const { element, boxes } of texts()) {
    for (let current = element; current && current !== document.documentElement; current = current.parentElement) {
      const style = getComputedStyle(current)
      const box = current.getBoundingClientRect()
      const hides = (value) => ['hidden', 'clip', 'auto', 'scroll'].includes(value)
      const isCut = boxes.some((text) =>
        (hides(style.overflowX) && (text.right > box.right + 1 || text.left < box.left - 1)) ||
        (hides(style.overflowY) && (text.bottom > box.bottom + 2 || text.top < box.top - 2)))
      if (isCut) { problems.push(label(element)); break }
    }
  }
  return problems`)

export const overlappingText = inPage(`
  const found = texts()
  const problems = []
  for (const [index, first] of found.entries()) {
    for (const second of found.slice(index + 1)) {
      const isOverlap = first.boxes.some((a) => second.boxes.some((b) =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 5))
      if (isOverlap) problems.push(label(first.element) + ' / ' + label(second.element))
    }
  }
  return problems`)

export const lowContrast = inPage(`
  return texts().flatMap(({ element }) => {
    const style = getComputedStyle(element)
    const size = parseFloat(style.fontSize)
    const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
    const behind = background(element)
    const ratio = contrast(over(rgba(style.color), behind), behind)
    return ratio < (isLarge ? 3 : 4.5) - 0.01 ? [label(element) + ' has ' + ratio.toFixed(1) + ':1'] : []
  })`)

export const tinyText = inPage(`
  const [smallest] = values
  return texts().filter(({ element }) => parseFloat(getComputedStyle(element).fontSize) < smallest).map(({ element }) => label(element))`)

export const smallTargets = inPage(`
  const [smallest] = values
  return [...document.querySelectorAll('a[href], button, input, select')].filter(isShown).flatMap((element) => {
    const { width, height } = element.getBoundingClientRect()
    return width < smallest - 0.5 || height < smallest - 0.5 ? [label(element) + ' is ' + Math.round(width) + ' x ' + Math.round(height)] : []
  })`)

export const looks = inPage(`
  return [...document.querySelectorAll('a[href], button, input, select')].filter(isShown).map((element) => {
    const { outlineStyle, outlineWidth, outlineColor, boxShadow, backgroundColor, borderColor, borderWidth, textDecoration, color } = getComputedStyle(element)
    const outline = outlineStyle === 'none' || parseFloat(outlineWidth) === 0 ? 'none' : outlineStyle + outlineWidth + outlineColor
    return { label: label(element), look: [outline, boxShadow, backgroundColor, borderColor, borderWidth, textDecoration, color].join('|') }
  })`)

export const focused = inPage(`
  const all = [...document.querySelectorAll('a[href], button, input, select')].filter(isShown)
  return all.indexOf(document.activeElement)`)

// Soft hyphens are invisible, and a good way to break long words.
export const words = `() => document.body.innerText.replace(/\\u00AD/g, '').replace(/\\s+/g, ' ').trim().toLowerCase()`

export const colours = inPage(`
  const area = new Map()
  const add = (colour, weight) => {
    const [r, g, b, a] = rgba(colour)
    if (a > 0) area.set([r, g, b].join(), (area.get([r, g, b].join()) ?? 0) + weight)
  }
  const [names] = values
  const root = getComputedStyle(document.documentElement)
  const own = names.map((name) => rgba(root.getPropertyValue(name)).slice(0, 3).join())
  for (const { element } of texts()) add(getComputedStyle(element).color, 1)
  for (const element of document.querySelectorAll('body, body *')) if (isShown(element)) add(getComputedStyle(element).backgroundColor, 1)
  return [...area.keys()].map((colour) => ({ colour, isOwn: own.includes(colour) }))`)
