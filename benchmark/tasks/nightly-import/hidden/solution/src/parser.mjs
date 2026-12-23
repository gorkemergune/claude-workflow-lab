// Returns the fields of each line of the supplier's file. It takes the whole text, because a
// piece of a download can end anywhere: inside a letter, between two quotes, or before the
// line feed.
export function parseLines(text) {
  const lines = []
  let line = []
  let field = ''
  let isQuoted = false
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
      lines.push([...line, field])
      line = []
      field = ''
      i++
    } else field += char
  }
  if (line.length || field) lines.push([...line, field])
  return lines
}
