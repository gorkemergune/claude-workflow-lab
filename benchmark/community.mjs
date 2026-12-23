// Track 3, the community benchmark. Runs two or three topics on your own computer and
// Claude account. The guide is docs/COMMUNITY_BENCHMARK.md.
//
//   node benchmark/community.mjs                                       lists the topics
//   node benchmark/community.mjs --topics <a,b> --model <id>           shows the plan. Runs nothing
//   … --mock                                                           rehearses without a model
//   … --paid --max-total-usd <n>                                       runs it. Uses your account
//   … --with-combined                                                  adds condition D
//   node benchmark/community.mjs --resume <folder> --paid --max-total-usd <n>
//   node benchmark/community.mjs --finish <folder> --name <short-name>  writes your submission
//   node benchmark/community.mjs --verify <folder>                     repeats the checks of a submission

import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { hashResult } from '../scripts/lib/community.mjs'
import { CONDITIONS } from './lib/conditions.mjs'
import { gradeTask, readTask } from './lib/grading.mjs'
import { applyPatch } from './lib/patch.mjs'
import { createGroups } from './lib/plan.mjs'
import { modelName } from './lib/report.mjs'
import { prepareReview, readReview } from './lib/review.mjs'
import { executeRuns, limitOf, mark, nameOf, print, row, title } from './lib/runner.mjs'
import { copyOriginal, repository } from './lib/session.mjs'

const REQUIRED = ['baseline', 'toolkit', 'third-party']
const base = path.join(repository, 'community-benchmarks')
const { models, effort: defaultEffort } = JSON.parse(readFileSync(path.join(repository, 'benchmark/plan.json'), 'utf8'))
const topics = readdirSync(path.join(base, 'topics'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => readTask(path.join(base, 'topics', entry.name)))

const { values: options } = parseArgs({
  options: {
    topics: { type: 'string' },
    model: { type: 'string' },
    effort: { type: 'string', default: defaultEffort },
    'with-combined': { type: 'boolean', default: false },
    mock: { type: 'boolean', default: false },
    paid: { type: 'boolean', default: false },
    'max-total-usd': { type: 'string' },
    resume: { type: 'string' },
    finish: { type: 'string' },
    name: { type: 'string' },
    verify: { type: 'string' },
  },
})

try {
  if (options.verify) await verify(path.resolve(options.verify))
  else if (options.finish) finish(path.resolve(options.finish))
  else if (options.topics || options.resume) await start()
  else listTopics()
} catch (error) {
  console.error(`\n[×] ${error.message}`)
  process.exitCode = 1
}

function listTopics() {
  print('[ ] Claude Workflow Lab, community track. Choose 2 or 3 topics:\n')
  for (const topic of topics) row([topic.id, topic.category, topic.title], [21, 24, 0])
  title('Next')
  print(`  node benchmark/community.mjs --topics ${topics[2].id},${topics[3].id} --model ${models[1].id}`)
}

async function start() {
  const saved = options.resume && JSON.parse(readFileSync(path.join(options.resume, 'results.json'), 'utf8')).meta
  const choice = saved?.choice ?? {
    topics: [...new Set(options.topics.split(','))],
    model: options.model,
    arms: [...REQUIRED, ...(options['with-combined'] ? ['combined'] : [])],
    effort: options.effort,
  }
  const seed = saved?.seed ?? Math.floor(Math.random() * 1e9)
  const chosen = choice.topics.map((id) => topics.find((topic) => topic.id === id) ?? fail(`there is no topic called ${id}`))
  if (chosen.length < 2 || chosen.length > 3) fail('choose 2 or 3 topics')
  if (!models.some(({ id }) => id === choice.model)) fail(`choose a model with --model: ${models.map(({ id }) => id).join(', ')}`)
  if (!['low', 'medium', 'high', 'xhigh', 'max'].includes(choice.effort)) fail(`there is no effort level called ${choice.effort}`)
  if (options.mock && options.paid) fail('choose either --mock or --paid')
  const runs = createGroups({ tasks: chosen, model: choice.model, arms: choice.arms, seed })

  if (!options.mock && !options.paid) return showPlan({ chosen, choice, runs })
  const { folder, results } = await executeRuns({
    track: 'community',
    runs,
    tasks: chosen,
    effort: choice.effort,
    seed,
    choice,
    isMock: options.mock,
    isBlind: !options.mock,
    maxTotal: options.paid ? Number(options['max-total-usd']) : Infinity,
    resume: options.resume,
  })
  prepareReview(folder, results, chosen)
  const shown = path.relative(process.cwd(), folder)
  title('Next')
  print(`  1. Look at the numbered copies in ${shown}/review and answer the questions in review.json.`)
  print('     They are in random order. Look at results.json and report.html only afterwards.')
  print(`  2. node benchmark/community.mjs --finish ${shown} --name <short-name>`)
}

function showPlan({ chosen, choice, runs }) {
  print(`[ ] Claude Workflow Lab, community track. Nothing has been run.`)
  title(`${runs.length} sessions with ${modelName(choice.model)}, effort ${choice.effort}`)
  for (const topic of chosen) row([topic.id, `up to ${topic.timeoutMinutes} min and $${topic.maxUsd.toFixed(2)} each`], [21, 0])
  title('Conditions')
  for (const arm of choice.arms) row([nameOf(arm), CONDITIONS[arm].name], [14, 0])
  title('Limits')
  const most = runs.reduce((sum, run) => sum + limitOf(chosen.find(({ id }) => id === run.task)), 0)
  print(`  All sessions together can't pass $${most.toFixed(2)}. This is a limit, not an estimate.`)
  title('Usage')
  const similar = similarSessions(choice.model)
  if (similar.length) {
    const [least, longest] = [Math.min(...similar.map(({ usd }) => usd)), Math.max(...similar.map(({ usd }) => usd))]
    print(`  ${similar.length} sessions of our own follow-up with ${modelName(choice.model)}, on other tasks of a similar size, took`)
    print(`  $${least.toFixed(2)} to $${longest.toFixed(2)} each. With a subscription, this isn't a bill: it counts towards the limits`)
    print('  of your plan. Type /usage in Claude Code to see how much is left.')
  } else print(`  We have no published sessions with ${modelName(choice.model)} on tasks of this size, so start with the shortest topics.`)
  title('Next')
  const same = `--topics ${choice.topics.join(',')} --model ${choice.model}${choice.effort === defaultEffort ? '' : ` --effort ${choice.effort}`}${choice.arms.includes('combined') ? ' --with-combined' : ''}`
  print(`  node benchmark/community.mjs ${same} --mock`)
  print(`  node benchmark/community.mjs ${same} --paid --max-total-usd ${Math.ceil(most)}`)
}

// Our published sessions with the same model, for a rough idea of the usage.
function similarSessions(model) {
  const folder = path.join(repository, 'benchmark/results/controlled')
  const published = readdirSync(folder).map((name) => path.join(folder, name, 'results.json')).filter((file) => existsSync(file)).map((file) => JSON.parse(readFileSync(file, 'utf8')))
  return published.filter(({ meta }) => meta.set === 'follow-up' && meta.effort === defaultEffort).flatMap(({ runs }) => runs).filter((run) => run.model === model && run.usd !== null)
}

// Turns a finished folder into the files of a pull request.
function finish(folder) {
  const results = JSON.parse(readFileSync(path.join(folder, 'results.json'), 'utf8'))
  const { meta, runs } = results
  if (meta.track !== 'community') fail('this folder belongs to another track')
  if (runs.length !== meta.plannedRuns) fail(`only ${runs.length} of ${meta.plannedRuns} sessions are finished`)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(options.name ?? '')) fail('choose a short name with --name, in lowercase letters, numbers, and hyphens')
  const { points, feedback, isProjectContributor } = readReview(folder, results)
  const isMock = meta.mode === 'mock'
  const date = new Date().toISOString().slice(0, 10)
  const target = isMock ? path.join(folder, 'submission') : path.join(base, 'results', `${date}-${options.name}`)
  if (existsSync(target) && !isMock) fail(`${path.relative(process.cwd(), target)} already exists`)

  const count = (run, isSkill, isPassed) => run.checks.filter((check) => (check.kind === 'skill') === isSkill && (!isPassed || check.passed)).length
  const describe = (run) => ({
    outcome: run.outcome,
    score: Math.round(run.score * 1000) / 1000,
    checks: { passed: count(run, false, true), total: count(run, false) },
    skillChecks: { passed: count(run, true, true), total: count(run, true) },
    coverage: run.coverage,
    codeQuality: points[run.id].code,
    visualQuality: points[run.id].visual,
    skillQuality: { points: points[run.id].own, most: points[run.id].ownMost },
    wallSeconds: Math.max(1, Math.round(run.wallMs / 1000)),
    apiSeconds: run.apiMs === null ? null : Math.round(run.apiMs / 1000),
    tokens: { input: run.tokens.input, output: run.tokens.output, cacheRead: run.tokens.cacheRead, cacheWrite: run.tokens.cacheWrite },
    skillsLoaded: [...run.skill.loaded.map((name) => `workflow-lab:${name}`), ...run.skill.others],
  })
  const submission = {
    $schema: '../../schema.json',
    ...(isMock ? { isSimulated: true } : {}), // The format has no such field, so a rehearsal can't be sent in.
    date,
    platform: { darwin: 'macos', linux: 'linux', wsl2: 'wsl2' }[meta.platform.split('-')[0]],
    claudeCode: meta.claudeCode,
    toolkitCommit: meta.commit,
    thirdParty: meta.thirdParty,
    model: meta.choice.model,
    effort: meta.effort,
    seed: meta.seed,
    isProjectContributor,
    topics: meta.choice.topics.map((topic) => {
      const own = runs.filter((run) => run.task === topic)
      return { topic, order: own.map(({ arm }) => arm), runs: Object.fromEntries(meta.choice.arms.map((arm) => [arm, describe(own.find((run) => run.arm === arm))])) }
    }),
    feedback,
  }
  mkdirSync(path.join(target, 'work'), { recursive: true })
  writeFileSync(path.join(target, 'result.json'), `${JSON.stringify(submission, null, 2)}\n`)
  for (const run of runs) cpSync(path.join(folder, run.id, 'work.patch'), path.join(target, 'work', `${run.task}-${run.arm}.patch`))
  print(`${mark(true)} ${path.relative(process.cwd(), target)}`)
  title('Next')
  if (isMock) print('  This was a rehearsal. Its numbers mean nothing, so they stay in this folder.')
  else {
    print('  1. Read the files. They will be public.')
    print('  2. node scripts/check-community.mjs')
    print('  3. Open a pull request with this folder.')
  }
}

// Repeats the hidden checks on the submitted work. Run it only where strangers' code can't
// do harm, such as in CI or a container.
async function verify(folder) {
  const file = path.join(folder, 'result.json')
  const { topics: sent } = JSON.parse(readFileSync(file, 'utf8'))
  let isSame = true
  for (const { topic: id, runs } of sent) {
    const topic = topics.find((one) => one.id === id) ?? fail(`there is no topic called ${id}`)
    for (const [arm, run] of Object.entries(runs)) {
      const temp = mkdtempSync(path.join(realpathSync(tmpdir()), 'verify-')) // Node's permissions need the real path.
      try {
        const [original, project] = ['original', 'project'].map((name) => path.join(temp, name))
        for (const target of [original, project]) copyOriginal(topic, target)
        applyPatch(project, readFileSync(path.join(folder, 'work', `${id}-${arm}.patch`), 'utf8'))
        const { checks, score } = await gradeTask(topic.folder, { project, original, scratch: path.join(temp, 'scratch') })
        const passed = checks.filter((check) => check.kind !== 'skill' && check.passed).length
        // A session that ran out of time or money scores 0, whatever it had finished.
        const isRight = passed === run.checks.passed && (run.outcome === 'completed' ? Math.abs(score - run.score) < 0.001 : run.score === 0)
        isSame &&= isRight
        row([mark(isRight), id, nameOf(arm), `${passed} of ${checks.filter((check) => check.kind !== 'skill').length} checks pass, and ${run.checks.passed} were reported`], [3, 21, 14, 0])
      } finally {
        rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
      }
    }
  }
  if (!isSame) fail('the work and the reported results differ')
  title('Verified. To show this result in the README, a maintainer adds this line to community-benchmarks/verified.json:')
  print(`  "${path.basename(folder)}": "${hashResult(folder)}"`)
}

function fail(message) {
  throw new Error(message)
}
