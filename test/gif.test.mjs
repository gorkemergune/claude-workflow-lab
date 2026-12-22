import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { deflateSync } from 'node:zlib'
import { encodeGif, readComment } from '../scripts/lib/gif.mjs'
import { decodePng } from '../scripts/lib/png.mjs'

const chunk = (type, data) => {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)])
}
const png = (rows, { width, colorType = 2 }) => {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(rows.length, 4)
  header.set([8, colorType], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))])
}

// Reads our own GIF files back: one shared palette, and frames that hold only changes.
function decodeGif(gif) {
  const [width, height] = [gif.readUInt16LE(6), gif.readUInt16LE(8)]
  const color = (index) => gif.readUIntBE(13 + index * 3, 3)
  const canvas = new Uint32Array(width * height)
  const frames = []
  let at = 13 + 768
  let delay
  while (gif[at] !== 0x3b) {
    if (gif[at] === 0x21) {
      if (gif[at + 1] === 0xf9) delay = gif.readUInt16LE(at + 4)
      at += 2
      while (gif[at]) at += gif[at] + 1
      at++
      continue
    }
    const [x, y, w] = [1, 3, 5].map((offset) => gif.readUInt16LE(at + offset))
    at += 11
    const data = []
    for (; gif[at]; at += gif[at] + 1) data.push(gif.subarray(at + 1, at + 1 + gif[at]))
    at++
    unpack(Buffer.concat(data)).forEach((index, i) => {
      if (index !== 255) canvas[(y + Math.floor(i / w)) * width + x + (i % w)] = color(index)
    })
    frames.push({ pixels: canvas.slice(), delay })
  }
  return frames
}

function unpack(data) {
  const output = []
  let [table, size, bit, previous] = [[], 9, 0, null]
  for (;;) {
    let code = 0
    for (let i = 0; i < size; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i
    if (code === 257) return output
    if (code === 256) {
      table = Array.from({ length: 258 }, (_, i) => [i])
      ;[size, previous] = [9, null]
      continue
    }
    const entry = table[code] ?? [...previous, previous[0]]
    output.push(...entry)
    if (previous && table.length < 4096) table.push([...previous, entry[0]])
    if (table.length === 1 << size && size < 12) size++
    previous = entry
  }
}

describe('GIF', () => {
  const [width, height] = [120, 90]
  let seed = 7
  const random = (limit) => (seed = (seed * 48271) % 2147483647) % limit
  const colors = Array.from({ length: 200 }, () => random(0xffffff))
  const first = Uint32Array.from({ length: width * height }, () => colors[random(200)])
  const second = first.slice()
  for (let i = 0; i < 500; i++) second[30 * width + random(20 * width)] = colors[random(200)]

  test('keeps every pixel, stores changes only, and joins equal frames', () => {
    const gif = encodeGif({ width, height, comment: 'version 1', frames: [first, first, second, first].map((pixels) => ({ pixels, delay: 4 })) })
    assert.deepEqual(decodeGif(gif), [{ pixels: first, delay: 8 }, { pixels: second, delay: 4 }, { pixels: first, delay: 4 }])
    assert.equal(readComment(gif), 'version 1')
  })
  test('finds close colours when there are more than fit', () => {
    const pixels = Uint32Array.from({ length: 4096 }, (_, i) => (i % 64) * 0x040000 + Math.floor(i / 64) * 0x000400)
    const [{ pixels: shown }] = decodeGif(encodeGif({ width: 64, height: 64, frames: [{ pixels, delay: 4 }] }))
    for (let i = 0; i < pixels.length; i++) {
      assert.ok(Math.abs((shown[i] >> 16) - (pixels[i] >> 16)) < 32 && Math.abs(((shown[i] >> 8) & 255) - ((pixels[i] >> 8) & 255)) < 32)
    }
  })
})

describe('PNG', () => {
  test('reads all five row filters', () => {
    const rows = [
      [0, 10, 20, 30, 40, 50, 60],
      [1, 10, 20, 30, 1, 1, 1],
      [2, 1, 1, 1, 1, 1, 1],
      [3, 5, 5, 5, 5, 5, 5],
      [4, 1, 1, 1, 1, 1, 1],
    ]
    assert.deepEqual([...decodePng(png(rows, { width: 2 })).pixels].map((pixel) => pixel.toString(16)), ['a141e', '28323c', 'a141e', 'b151f', 'b151f', 'c1620', 'a0f14', '10171f', 'b1015', '111820'])
  })
  test('refuses formats it cannot read', () => assert.throws(() => decodePng(png([[0, 1]], { width: 1, colorType: 0 })), /cannot read/))
})
