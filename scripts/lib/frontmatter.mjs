// Reads the small part of YAML that skills in this repository may use: one-line
// values, and one level of nesting for `metadata`. Anything else is an error, so
// a value that YAML would read differently never passes unnoticed.

export function parseFrontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text.replaceAll('\r\n', '\n'))
  if (!match) throw new Error('must start with frontmatter between two --- lines')

  const data = {}
  let parent = null
  for (const line of match[1].split('\n')) {
    if (line.trim() === '') continue
    const field = /^( *)([A-Za-z][\w-]*):(?: +(.*))?$/.exec(line)
    if (!field) throw new Error(`can't read this frontmatter line: ${line}`)
    const [, indent, key, raw = ''] = field

    if (indent !== '' && parent === null) throw new Error(`unexpected indentation: ${line}`)
    const target = indent === '' ? data : parent
    if (Object.hasOwn(target, key)) throw new Error(`"${key}" appears twice`)

    if (indent === '' && raw.trim() === '') {
      parent = data[key] = {}
    } else {
      if (indent === '') parent = null
      target[key] = parseValue(raw.trim(), key)
    }
  }
  return { data, body: text.replaceAll('\r\n', '\n').slice(match[0].length) }
}

function parseValue(raw, key) {
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^"(?:[^"\\]|\\.)*"$/.test(raw)) return JSON.parse(raw)
  if (/^'(?:[^']|'')*'$/.test(raw)) return raw.slice(1, -1).replaceAll("''", "'")
  if (raw === '' || /^[[\]{}>|*&!%@`"'#,?-]/.test(raw) || /: | #|:$/.test(raw)) {
    throw new Error(`put the value of "${key}" in quotes on one line`)
  }
  return raw
}
