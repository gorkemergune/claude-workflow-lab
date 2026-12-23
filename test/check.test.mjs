import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { hashSkill } from '../benchmark/lib/conditions.mjs'
import { DEMO_FILES, demoVersion } from '../scripts/demo.mjs'
import { readComment } from '../scripts/lib/gif.mjs'
import { parseFrontmatter } from '../scripts/lib/frontmatter.mjs'
import { buildResults } from '../scripts/lib/results.mjs'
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
const task = { skill: 'find-fault', timeoutMinutes: 1, maxUsd: 1, protected: ['README.md'] }
const topic = { category: 'Testing', title: 'A', thirdParty: ['others:good-habit'], timeoutMinutes: 1, maxUsd: 1, review: ['Is it clear?'] }
const long = { stages: [{ id: '1-start', session: 'new', timeoutMinutes: 1, maxUsd: 1 }, { id: '2-more', session: 'same', timeoutMinutes: 1, maxUsd: 1 }] }
const others = { repository: 'https://github.com/someone/others', version: '3.2.1', commit: 'b'.repeat(40), date: '2030-01-15', license: 'MIT', licenseFile: 'LICENSE', skills: { 'good-habit': 'c'.repeat(64) } }
const thirdPartyPage = `# Others\n\nVersion 3.2.1, 2030-01-15, MIT: [\`others:good-habit\`](${others.repository}/tree/${others.commit}/skills/good-habit)\n`
const NOTHING = '# Sample\n\n<!-- results:start -->\n<!-- results:end -->\n'
const plan = {
  arms: ['baseline', 'toolkit'],
  models: [{ id: 'model-a', price }, { id: 'model-b', price }],
  excludedFamilies: ['fable'],
  crossModel: { candidate: { model: 'model-b', arm: 'toolkit' }, reference: { model: 'model-a', arm: 'baseline' } },
  pilot: { skills: ['find-fault'], tasks: ['sample'], tasksPerSkill: 1, trials: 1, runs: 4, estimate: { tasks: { sample: {} } } },
  followUp: { models: ['model-b'], tasks: ['harder'], controls: ['other', 'another'], runs: 6, estimate: { tasks: { harder: {}, other: {}, another: {} } } },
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
  longHorizon: { phases: [{ task: 'grows', approvedToRun: false }], models: ['model-b'], arms: ['baseline', 'toolkit'], skillVersion: '0.9.0', runs: 2, estimate: { sizes: { grows: [1, 1] } } },
}

const requests = { load: ['a', 'b', 'c', 'd', 'e'], skip: ['f', 'g', 'h', 'i', 'j'] }
const writePrompts = (...skills) => write('benchmark/loading-prompts.json', { skills: Object.fromEntries(skills.map((name) => [name, requests])) })

const loadingTest = { candidate: '1.1.0-rc.1', approvedToRun: false, cases: { one: { skill: 'find-fault', expect: 'load', prompt: 'k' } } }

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
  for (const name of ['sample', 'harder', 'other', 'another']) {
    write(`benchmark/tasks/${name}/task.json`, plan.followUp.controls.includes(name) ? { ...task, skill: null } : task)
    write(`benchmark/tasks/${name}/prompt.md`, 'Please repair this.')
    write(`benchmark/tasks/${name}/workspace/README.md`, 'text')
    write(`benchmark/tasks/${name}/hidden/grade.mjs`, '')
    write(`benchmark/tasks/${name}/hidden/solution/a.txt`, 'better')
  }
  write('benchmark/third-party.json', { others })
  write('docs/THIRD_PARTY.md', thirdPartyPage)
  for (const [folder, about, prompts, solutions] of [
    ['benchmark/long-horizon/grows', long, ['stages/1-start.md', 'stages/2-more.md'], ['1-start.patch', '2-more.patch']],
    ['community-benchmarks/topics/project', topic, ['prompt.md', 'README.md'], ['a.txt']],
  ]) {
    write(`${folder}/task.json`, about)
    for (const file of [...prompts, 'workspace/README.md', 'hidden/grade.mjs', ...solutions.map((name) => `hidden/solution/${name}`)]) write(`${folder}/${file}`, 'text')
  }
  write('README.md', NOTHING)
  for (const name of ['BENCHMARK', 'LONG_HORIZON', 'COMMUNITY_BENCHMARK']) write(`docs/${name}.md`, '# Three tracks\n')
  for (const [file, content] of Object.entries(buildResults(root))) if (content !== null) write(file, content)
  writePrompts('find-fault')
  write('benchmark/skill-versions.json', { plugin: 'sample', evaluated: { '0.9.0': { skills: {} } } })
  write('skill-candidates/1.1.0-rc.1/README.md', 'text')
  write('benchmark/loading-test.json', { ...loadingTest, cases: {} })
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
  test('requires controls in the follow-up, and tasks that the pilot did not use', () => {
    const change = (more) => write('benchmark/plan.json', { ...plan, followUp: { ...plan.followUp, ...more } })
    change({ runs: 8 })
    assertProblem(/followUp\.runs should be 6/)
    change({ models: ['model-c'] })
    assertProblem(/a follow-up model that is not in the list/)
    change({ tasks: ['harder', 'other'], controls: ['another'] })
    assert.match(messages().join('\n'), /needs a skill for the follow-up task other[\s\S]*at least 2 follow-up tasks that fit no skill/)
    change({ tasks: ['sample'] })
    assert.match(messages().join('\n'), /every folder in benchmark\/tasks exactly once/)
    write('benchmark/plan.json', plan)
    write('benchmark/tasks/other/task.json', task)
    assertProblem(/has the control other, which needs "skill": null/)
  })
  test('protects the skills that have published results', () => {
    write('benchmark/skill-versions.json', { plugin: 'sample', evaluated: { '0.9.0': { skills: {} }, '1.0.0': { skills: { 'find-fault': hashSkill(path.join(root, path.dirname(SKILL))) } } } })
    assert.deepEqual(messages(), [])
    write(SKILL, skill({ body: 'Run every test.' }))
    assertProblem(/differs from version 1\.0\.0, which has published results/)
    write('plugins/sample/.claude-plugin/plugin.json', { ...manifest, version: '1.1.0' })
    assert.deepEqual(messages(), [], 'a new version can have new skills')
  })
  test('checks a release candidate like the plugin', () => {
    const file = 'skill-candidates/1.1.0-rc.1/skills/find-fault/SKILL.md'
    write(file, skill({ description: `Finds a fault. ${'Use when a test fails. '.repeat(40)}` }))
    assertProblem(/skill-candidates.*together with the other skills/)
    write(file, skill({ extra: 'model: x\n' }))
    assertProblem(/"model" isn't allowed/)
    write(file, skill())
    write('skill-candidates/next/README.md', 'text')
    assertProblem(/needs a name like 1\.2\.3-rc\.1/)
  })
  test('keeps the loading test apart from the practice prompts', () => {
    const change = (one, more) => write('benchmark/loading-test.json', { ...loadingTest, cases: { one: { ...loadingTest.cases.one, ...one } }, ...more })
    change({ prompt: 'a' })
    assertProblem(/one is a practice prompt/)
    change({ prompt: 'Please use find-fault.' })
    assertProblem(/one names the skill/)
    change({ expect: 'maybe' })
    assertProblem(/one needs a "skill"/)
    change({}, { candidate: '2.0.0-rc.1' })
    assertProblem(/2\.0\.0-rc\.1, which doesn't exist/)
  })
  test('checks the plan of the long-horizon track', () => {
    const change = (more) => write('benchmark/plan.json', { ...plan, longHorizon: { ...plan.longHorizon, ...more } })
    change({ runs: 3 })
    assertProblem(/longHorizon\.runs should be 2/)
    change({ models: ['model-c'] })
    assertProblem(/a long-horizon model that is not in the list/)
    change({ skillVersion: '2.0.0' })
    assertProblem(/longHorizon\.skillVersion should be an evaluated version/)
    change({ phases: [{ task: 'grows' }] })
    assertProblem(/needs "approvedToRun" for every long-horizon phase/)
    change({ estimate: { sizes: { grows: [1] } } })
    assertProblem(/needs an estimate for every stage of grows/)
    change({ phases: [{ task: 'other', approvedToRun: false }], estimate: { sizes: { other: [] } } })
    assertProblem(/should name every folder in benchmark\/long-horizon/)
  })
  test('requires complete pilot tasks', () => {
    write('benchmark/tasks/sample/task.json', { ...task, protected: ['b.txt'] })
    assertProblem(/protects b.txt/)
    rmSync(path.join(root, 'benchmark/tasks/sample/hidden/grade.mjs'))
    write('benchmark/tasks/sample/task.json', task)
    assertProblem(/grade.mjs: is missing/)
  })
  test('reports a pilot skill without a task', () => {
    write('plugins/sample/skills/find-more/SKILL.md', skill({ name: 'find-more', extra: 'disable-model-invocation: true\n' }))
    write('benchmark/tasks/sample/task.json', { ...task, skill: 'find-more' })
    assertProblem(/1 pilot task\(s\) for find-fault/)
  })
  test('reports a task that gives away what is tested', () => {
    write('benchmark/tasks/sample/prompt.md', 'Use find-fault to repair this.')
    assertProblem(/mentions the skill/)
    write('benchmark/tasks/sample/prompt.md', 'Please repair this.')
    write('benchmark/tasks/sample/workspace/README.md', 'Part of a benchmark.')
    assertProblem(/mentions the skill/)
  })
  test('looks at topics and long-horizon tasks in the same way', () => {
    write('community-benchmarks/topics/project/prompt.md', 'Use good-habit.')
    assertProblem(/topics\/project\/prompt\.md: mentions the skill/)
    write('community-benchmarks/topics/project/prompt.md', 'Please add this.')
    write('community-benchmarks/topics/project/task.json', { ...topic, thirdParty: ['others:unknown'] })
    assertProblem(/third-party\.json doesn't list/)
    write('community-benchmarks/topics/project/task.json', topic)
    write('benchmark/long-horizon/grows/stages/2-more.md', 'This is a benchmark.')
    assertProblem(/2-more\.md: mentions/)
    rmSync(path.join(root, 'benchmark/long-horizon/grows/stages/2-more.md'))
    assertProblem(/2-more\.md: is missing/)
  })
  test('requires fixed and documented versions of third-party skills', () => {
    write('docs/THIRD_PARTY.md', thirdPartyPage.replace('3.2.1', '3.2.0'))
    assertProblem(/doesn't state 3\.2\.1 for others/)
    write('docs/THIRD_PARTY.md', thirdPartyPage.replace('/tree/b', '/tree/d'))
    assert.match(messages().join('\n'), /doesn't link others:good-habit at its fixed commit/)
    write('docs/THIRD_PARTY.md', thirdPartyPage)
    write('benchmark/third-party.json', { others: { ...others, commit: 'main' } })
    assertProblem(/needs a "repository", "version", full "commit"/)
    write('benchmark/third-party.json', { others: { ...others, skills: { 'good-habit': 'latest' } } })
    assertProblem(/needs the hash of its files/)
  })
  test('reports results that were edited by hand', () => {
    write('README.md', NOTHING.replace('<!-- results:end', 'Much better!\n<!-- results:end'))
    assertProblem(/README\.md: doesn't match the published results/)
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
