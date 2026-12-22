// Writes an animated GIF that repeats. All frames share one palette, and each frame
// stores only the area that changed, which keeps text sharp and the file small.

const TRANSPARENT = 255

// `frames` is a list of { pixels, delay }, with pixels as 0xRRGGBB and the delay in
// hundredths of a second. `comment` is stored in the file.
export function encodeGif({ width, height, frames, comment }) {
  const merged = mergeEqual(frames)
  const palette = choosePalette(merged)
  const nearest = matcher(palette)
  const parts = [Buffer.from('GIF89a'), words(width, height), Buffer.from([0xf7, 0, 0])]
  parts.push(Buffer.from(Array.from({ length: 256 }, (_, i) => palette[i] ?? 0).flatMap((color) => [color >> 16, (color >> 8) & 255, color & 255])))
  parts.push(Buffer.from([0x21, 0xff, 11]), Buffer.from('NETSCAPE2.0'), Buffer.from([3, 1, 0, 0, 0]))
  if (comment) parts.push(Buffer.from([0x21, 0xfe]), blocks(Buffer.from(comment, 'latin1')))

  let previous
  for (const { pixels, delay } of merged) {
    const indexes = Uint8Array.from(pixels, nearest)
    const area = previous ? changedArea(previous, indexes, width, height) : { x: 0, y: 0, w: width, h: height }
    const cut = new Uint8Array(area.w * area.h)
    for (let y = 0; y < area.h; y++) {
      for (let x = 0; x < area.w; x++) {
        const at = (area.y + y) * width + area.x + x
        cut[y * area.w + x] = previous && previous[at] === indexes[at] ? TRANSPARENT : indexes[at]
      }
    }
    parts.push(Buffer.from([0x21, 0xf9, 4, 0b101]), words(delay), Buffer.from([TRANSPARENT, 0]))
    parts.push(Buffer.from([0x2c]), words(area.x, area.y, area.w, area.h), Buffer.from([0, 8]), blocks(compress(cut)))
    previous = indexes
  }
  parts.push(Buffer.from([0x3b]))
  return Buffer.concat(parts)
}

export function readComment(gif) {
  const at = gif.indexOf(Buffer.from([0x21, 0xfe]))
  return at < 0 ? null : gif.toString('latin1', at + 3, at + 3 + gif[at + 2])
}

const words = (...values) => Buffer.from(values.flatMap((value) => [value & 255, value >> 8]))

function mergeEqual(frames) {
  const merged = []
  for (const frame of frames) {
    const last = merged.at(-1)
    if (last && Buffer.compare(bytes(last.pixels), bytes(frame.pixels)) === 0) last.delay += frame.delay
    else merged.push({ ...frame })
  }
  return merged
}

const bytes = (pixels) => Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength)
const distance = (a, b) => ((a >> 16) - (b >> 16)) ** 2 + (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + ((a & 255) - (b & 255)) ** 2

// Keeps the most common colours, and skips those that look like one already kept.
function choosePalette(frames) {
  const counts = new Map()
  for (const { pixels } of frames) for (const color of pixels) counts.set(color, (counts.get(color) ?? 0) + 1)
  const colors = [...counts].sort((a, b) => b[1] - a[1]).map(([color]) => color)
  for (let gap = 0; ; gap++) {
    const palette = []
    for (const color of colors) {
      if (palette.every((kept) => distance(kept, color) > gap * gap)) palette.push(color)
      if (palette.length > TRANSPARENT) break
    }
    if (palette.length <= TRANSPARENT) return palette
  }
}

function matcher(palette) {
  const known = new Map()
  return (color) => {
    if (!known.has(color)) {
      let best = 0
      for (let i = 1; i < palette.length; i++) if (distance(palette[i], color) < distance(palette[best], color)) best = i
      known.set(color, best)
    }
    return known.get(color)
  }
}

function changedArea(before, after, width, height) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let i = 0; i < after.length; i++) {
    if (before[i] === after[i]) continue
    const [x, y] = [i % width, Math.floor(i / width)]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = y
  }
  return right < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }
}

// The LZW compression that GIF uses, for 8-bit values.
function compress(values) {
  const [CLEAR, END] = [256, 257]
  const output = []
  const table = new Int16Array(4096 * 256)
  let [bits, held, size, next] = [0, 0, 9, 258]
  const write = (code) => {
    held |= code << bits
    bits += size
    for (; bits >= 8; bits -= 8, held >>>= 8) output.push(held & 255)
  }
  write(CLEAR)
  let prefix = values[0]
  for (let i = 1; i < values.length; i++) {
    const key = (prefix << 8) | values[i]
    if (table[key]) {
      prefix = table[key]
      continue
    }
    write(prefix)
    if (next < 4096) {
      table[key] = next
      if (next === 1 << size) size++
      next++
    } else {
      write(CLEAR)
      table.fill(0)
      size = 9
      next = 258
    }
    prefix = values[i]
  }
  write(prefix)
  write(END)
  if (bits) output.push(held & 255)
  return Buffer.from(output)
}

function blocks(data) {
  const parts = []
  for (let at = 0; at < data.length; at += 255) {
    const part = data.subarray(at, at + 255)
    parts.push(Buffer.from([part.length]), part)
  }
  return Buffer.concat([...parts, Buffer.from([0])])
}
