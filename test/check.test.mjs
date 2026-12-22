import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { DEMO_FILES, demoVersion } from '../scripts/demo.mjs'
import { readComment } from '../scripts/lib/gif.mjs'
import { parseFrontmatter } from '../scripts/lib/frontmatter.mjs'
import { checkRepository } from '../scripts/lib/rules.mjs'
import { settingsChanges } from '../scripts/lib/settings.mjs'

const SKILL = 'plugins/sample/skills/find-fault/SKILL.md'
const HASH = 'a'.repeat(40)

const manifest = {
  name: 'sample',
  version: '1.0.0',
  license: 'Apache-2.0',
  engines: { 'claude-code': '>=2.0.0' },
}
const price = { cacheWrite: 1, cacheRead: 1, output: 1 }
const task = { skill: 'find-fault', timeoutMinutes: 1, maxUsd: 1, protected: ['a.txt'] }
const plan = {
  arms: ['baseline', 'toolkit'],
  models: [{ id: 'model-a', price }, { id: 'model-b', price }],
  excludedFamilies: ['fable'],
  crossModel: { candidate: { model: 'model-b', arm: 'toolkit' }, reference: { model: 'model-a', arm: 'baseline' } },
  pilot: { skills: ['find-fault'], tasks: ['sample'], tasksPerSkill: 1, trials: 1, runs: 4, estimate: { tasks: { sample: {} } } },
  full: {
    skills: ['find-fault'],
    tasksPerSkill: 2,
    trials: 3,
    unrelated: { tasks: 1, trials: 1 },
    compatibility: { projects: 1, trials: 1 },
    loading: { promptsPerSkill: 4, trials: 2 },
    runsPerModel: 15,
    loadingRunsPerModel: 8,
  },
}

const requests = { load: ['a', 'b', 'c', 'd', 'e'], skip: ['f', 'g', 'h', 'i', 'j'] }
const writePrompts = (...skills) => write('benchmark/loading-prompts.json', { skills: Object.fromEntries(skills.map((name) => [name, requests])) })

let root
const write = (file, content) => {
  const full = path.join(root, file)
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content))
}
const skill = ({ name = 'find-fault', description = 'Finds a fault. Use when a test fails.', extra = '', body = 'Run the test.' } = {}) =>
  `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n${body}\n`

const messages = () => checkRepository(root).map(({ file, message }) => `${file}: ${message}`)
const assertProblem = (pattern) => {
  const found = messages()
  assert.equal(found.length, 1, `expected one problem, got:\n${found.join('\n')}`)
  assert.match(found[0], pattern)
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'check-test-'))
  write('.claude-plugin/marketplace.json', { plugins: [{ name: 'sample', source: './plugins/sample' }] })
  write('plugins/sample/.claude-plugin/plugin.json', manifest)
  write('plugins/sample/README.md', '# Sample\n')
  write(SKILL, skill())
  write('package.json', { private: true })
  write('benchmark/plan.json', plan)
  write('benchmark/tasks/sample/task.json', task)
  write('benchmark/tasks/sample/prompt.md', 'Please repair this.')
  write('benchmark/tasks/sample/workspace/a.txt', 'text')
  write('benchmark/tasks/sample/hidden/grade.mjs', '')
  write('benchmark/tasks/sample/hidden/solution/a.txt', 'better')
  writePrompts('find-fault')
  write('.github/workflows/ci.yml', `steps:\n  - uses: actions/checkout@${HASH}\n`)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

test('this repository follows its own rules', () => {
  assert.deepEqual(checkRepository(fileURLToPath(new URL('..', import.meta.url))), [])
})

test('the four simulated demo GIFs match the page and respect the size limit', () => {
  const version = demoVersion()
  const page = readFileSync(new URL('../scripts/demo/index.html', import.meta.url), 'utf8')
  assert.match(page, />Simulated</)
  assert.match(version, /^Simulated demo,/)
  assert.equal(DEMO_FILES.length, 4)
  for (const file of DEMO_FILES) {
    const image = readFileSync(new URL(`../docs/assets/${file}`, import.meta.url))
    assert.equal(image.toString('ascii', 0, 6), 'GIF89a')
    assert.equal(readComment(image), version, 'run "node scripts/demo.mjs"')
    assert.ok(image.length < 2_000_000, file)
    // Our encoder writes one graphic control extension per frame.
    const frame = Buffer.from([0x21, 0xf9, 4, 5])
    const first = image.indexOf(frame)
    assert.ok(first >= 0, file)
    assert.equal(image.includes(frame, first + frame.length), !file.includes('-still'), file)
  }
})

test('a correct sample repository has no problems', () => assert.deepEqual(messages(), []))

describe('plugins', () => {
  test('reports a plugin missing from the marketplace', () => {
    write('.claude-plugin/marketplace.json', { plugins: [] })
    assertProblem(/plugins\/sample isn't listed/)
  })
  test('reports a listed plugin that does not exist', () => {
    write('.claude-plugin/marketplace.json', {
      plugins: [{ name: 'sample', source: './plugins/sample' }, { name: 'gone', source: './plugins/gone' }],
    })
    assertProblem(/"gone" must point to/)
  })
  test('reports invalid JSON', () => {
    write('plugins/sample/.claude-plugin/plugin.json', '{')
    assert.ok(messages().some((message) => /isn't valid JSON/.test(message)))
  })
  test('rejects manifest fields that add hooks or options', () => {
    write('plugins/sample/.claude-plugin/plugin.json', { ...manifest, hooks: {} })
    assertProblem(/"hooks" isn't allowed/)
  })
  for (const entry of ['settings.json', 'hooks/hooks.json', '.mcp.json', 'bin/tool.js']) {
    test(`rejects ${entry} in a plugin`, () => {
      write(`plugins/sample/${entry}`, '{}')
      assertProblem(/isn't allowed in a plugin/)
    })
  }
})

describe('skills', () => {
  const cases = {
    'a name that differs from its folder': [skill({ name: 'other' }), /must match the folder name/],
    'a model override': [skill({ extra: 'model: opus\n' }), /"model" isn't allowed/],
    'an effort override': [skill({ extra: 'effort: high\n' }), /"effort" isn't allowed/],
    'tool permissions': [skill({ extra: 'allowed-tools: Bash\n' }), /"allowed-tools" isn't allowed/],
    'a model name in the text': [skill({ body: 'Works best on Opus 5.' }), /names a model/],
    'a command that runs on load': [skill({ body: 'Status: !`git status`' }), /must not run commands/],
    'a body with too many tokens': [skill({ body: 'word '.repeat(1200) }), /limit is 1500/],
    'a body with too many lines': [skill({ body: 'a\n'.repeat(151) }), /limit is 150/],
    'an empty body': [skill({ body: '' }), /has no instructions/],
    'a value that needs quotes': [skill({ description: 'Use when: a test fails' }), /in quotes/],
  }
  for (const [name, [content, pattern]] of Object.entries(cases)) {
    test(`reports ${name}`, () => {
      write(SKILL, content)
      assertProblem(pattern)
    })
  }

  test('reports a built-in name', () => {
    write('plugins/sample/skills/verify/SKILL.md', skill({ name: 'verify' }))
    writePrompts('find-fault', 'verify')
    assertProblem(/built-in command/)
  })
  test('reports files that are not Markdown', () => {
    write('plugins/sample/skills/find-fault/run.sh', 'echo hi')
    assertProblem(/only Markdown files/)
  })
  test('reports links to files outside the skill', { skip: process.platform === 'win32' }, () => {
    symlinkSync(path.join(root, 'package.json'), path.join(root, 'plugins/sample/skills/find-fault/link.md'))
    assertProblem(/only Markdown files/)
  })
  test('adds up discovery cost over automatic skills', () => {
    const description = 'word '.repeat(110).trim()
    write(SKILL, skill({ description }))
    assert.deepEqual(messages(), [])
    write('plugins/sample/skills/find-more/SKILL.md', skill({ name: 'find-more', description }))
    writePrompts('find-fault', 'find-more')
    assertProblem(/in every session; the limit is 300/)
  })
  test('leaves user-only skills out of the discovery cost', () => {
    const description = 'word '.repeat(110).trim()
    write(SKILL, skill({ description }))
    write('plugins/sample/skills/find-more/SKILL.md', skill({ name: 'find-more', description, extra: 'disable-model-invocation: true\n' }))
    assert.deepEqual(messages(), [])
  })
})

describe('repository', () => {
  test('reports broken links and headings, but not links in code', () => {
    write('docs/a.md', '# One Two\n\n[ok](b.md#it-works) [self](#one-two) `[code](no.md)`\n\n```text\n[code](no.md)\n```\n')
    write('docs/b.md', '# It works!\n')
    assert.deepEqual(messages(), [])
    write('docs/a.md', '[missing](c.md)\n')
    assertProblem(/broken link: c\.md/)
    write('docs/a.md', '[missing](b.md#nope)\n')
    assertProblem(/no such heading/)
  })
  test('reports private data', () => {
    for (const text of [['', 'Users', 'sam', 'x'].join('/'), ['sam', 'example.com'].join('@'), ['sk', 'ant', 'abcdefgh12'].join('-')]) {
      write('notes.md', text)
      assertProblem(/notes\.md:1: contains/)
    }
  })
  test('reports packages', () => {
    write('package.json', { devDependencies: {} })
    assertProblem(/"devDependencies" isn't allowed/)
    write('package.json', {})
    write('scripts/a.mjs', "import x from 'left-pad'\nimport fs from 'node:fs'\n")
    assertProblem(/imports "left-pad"/)
    write('scripts/a.mjs', "import {\n  x,\n} from 'left-pad'\nexport const y = ['not-an-import']\n")
    assertProblem(/imports "left-pad"/)
  })
  test('keeps CI away from models and credentials', () => {
    for (const line of ['run: claude -p "hi"', 'run: claude --model x --print hi', 'run: claude plugin eval .', 'run: node benchmark/run.mjs --paid --max-total-usd 5', 'key: ${{ secrets.KEY }}', 'uses: actions/checkout@v7']) {
      write('.github/workflows/ci.yml', `${line}\n`)
      assertProblem(/ci\.yml:1/)
    }
  })
  test('reports benchmark totals that do not add up', () => {
    write('benchmark/plan.json', { ...plan, pilot: { ...plan.pilot, runs: 5 } })
    assertProblem(/pilot\.runs should be 4/)
    write('benchmark/plan.json', { ...plan, full: { ...plan.full, runsPerModel: 1 } })
    assertProblem(/runsPerModel should be 15/)
  })
  test('requires complete pilot tasks', () => {
    write('benchmark/tasks/sample/task.json', { ...task, protected: ['b.txt'] })
    assertProblem(/protects b.txt/)
    rmSync(path.join(root, 'benchmark/tasks/sample/hidden/grade.mjs'))
    write('benchmark/tasks/sample/task.json', task)
    assertProblem(/grade.mjs: is missing/)
  })
  test('reports a pilot skill without a task', () => {
    write('benchmark/tasks/sample/task.json', { ...task, skill: 'other' })
    assertProblem(/1 pilot task\(s\) for find-fault/)
  })
  test('reports a task that gives away what is tested', () => {
    write('benchmark/tasks/sample/prompt.md', 'Use find-fault to repair this.')
    assertProblem(/mentions the skill/)
    write('benchmark/tasks/sample/prompt.md', 'Please repair this.')
    write('benchmark/tasks/sample/workspace/README.md', 'Part of a benchmark.')
    assertProblem(/mentions the skill/)
  })
  test('requires loading prompts for automatic skills only', () => {
    writePrompts()
    assertProblem(/at least 5 "load" and 5 "skip" prompts for find-fault/)
    writePrompts('find-fault', 'gone')
    assertProblem(/has prompts for gone/)
    write('benchmark/loading-prompts.json', { skills: { 'find-fault': { ...requests, load: ['a', 'b', 'c', 'd', 'Use find-fault here'] } } })
    assertProblem(/names the skill/)
  })
  test('reports an excluded model', () => {
    write('benchmark/plan.json', { ...plan, models: [...plan.models, { id: 'claude-fable-9', price }], pilot: { ...plan.pilot, runs: 6 } })
    assertProblem(/excluded fable family/)
  })
})

describe('frontmatter', () => {
  test('reads quoted values, true and false, nesting, and Windows line endings', () => {
    const { data, body } = parseFrontmatter('---\r\nname: "a: b"\r\nflag: true\r\nmetadata:\r\n  metric: \'it\'\'s\'\r\n---\r\nText\r\n')
    assert.deepEqual(data, { name: 'a: b', flag: true, metadata: { metric: "it's" } })
    assert.equal(body, 'Text\n')
  })
  test('rejects what it cannot read exactly', () => {
    for (const lines of ['name: >-', 'name: [a]', 'name: a # note', '  name: a', 'name: a\nname: b', '- item']) {
      assert.throws(() => parseFrontmatter(`---\n${lines}\n---\n`), undefined, lines)
    }
    assert.throws(() => parseFrontmatter('No frontmatter'), /must start with/)
  })
})

describe('settings comparison', () => {
  const before = { model: 'sonnet', permissions: { deny: ['Read(.env)'] }, enabledPlugins: { 'other@x': false } }
  const added = { enabledPlugins: ['sample@y'], extraKnownMarketplaces: ['y'] }

  test('accepts the entries Claude Code adds, in any key order', () => {
    const after = { enabledPlugins: { 'sample@y': true, 'other@x': false }, extraKnownMarketplaces: { y: {} }, permissions: before.permissions, model: 'sonnet' }
    assert.deepEqual(settingsChanges(before, after, { added }), [])
  })
  test('accepts empty entries after an uninstall', () => {
    assert.deepEqual(settingsChanges(before, { ...before, extraKnownMarketplaces: {} }), [])
  })
  test('reports changed, removed, and unexpected settings', () => {
    assert.deepEqual(settingsChanges(before, { ...before, model: 'opus' }), ['"model" changed'])
    assert.deepEqual(settingsChanges(before, { ...before, hooks: {} }), ['"hooks" changed'])
    assert.deepEqual(settingsChanges(before, { ...before, enabledPlugins: { 'other@x': true } }), ['"enabledPlugins" entry "other@x" changed'])
    assert.equal(settingsChanges(before, { ...before, enabledPlugins: { 'other@x': false, 'extra@z': true } }).length, 1)
  })
})
