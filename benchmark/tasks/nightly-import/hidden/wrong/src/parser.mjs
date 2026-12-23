// Reads the supplier's file piece by piece and returns the fields of each line.
export async function* parseLines(feed) {
  let line = []
  let field = ''
  let isQuoted = false
  const pieces = []
  for await (const piece of feed) pieces.push(piece)
  for (const text of [Buffer.concat(pieces).toString('utf8')]) {
    for (let i = 0; i < text.length; i++) {
      const [char, next] = [text[i], text[i + 1]]
      if (isQuoted) {
        if (char === '"' && next === '"') {
          field += '"'
          i++
        } else if (char === '"') isQuoted = false
        else field += char
      } else if (char === '"') isQuoted = true
      else if (char === ';') {
        line.push(field)
        field = ''
      } else if (char === '\r' && next === '\n') {
        yield [...line, field]
        line = []
        field = ''
        i++
      } else field += char
    }
  }
  if (line.length || field) yield [...line, field]
}
