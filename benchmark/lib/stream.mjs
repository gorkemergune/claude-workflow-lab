// Reads the events that `claude -p --output-format stream-json` prints.

import { createHash } from 'node:crypto'
import { PLUGIN_NAMES } from './conditions.mjs'

const isAdded = (name) => PLUGIN_NAMES.some((plugin) => String(name) === plugin || String(name).startsWith(`${plugin}:`))

export function parseEvents(text) {
  return text.split('\n').flatMap((line) => {
    try {
      return line.trim() ? [JSON.parse(line)] : []
    } catch {
      return []
    }
  })
}

export function measure(events, { model, skill, isTimeout = false }) {
  const start = events.find((event) => event.type === 'system' && event.subtype === 'init')
  const answers = events.filter((event) => event.type === 'assistant')
  // A background task can start another turn, which reports a result of its own.
  // Its cost and tokens are running totals, so the last result counts.
  const results = events.filter((event) => event.type === 'result')
  const result = results.at(-1)

  const calls = new Map()
  for (const { message } of answers) {
    for (const block of message.content) if (block.type === 'tool_use') calls.set(block.id, block)
  }
  const tools = {}
  for (const { name } of calls.values()) tools[name] = (tools[name] ?? 0) + 1
  const skills = [...calls.values()].filter(({ name }) => name === 'Skill').map(({ input }) => input.skill)
  // Claude can leave out the name of the plugin if nothing else has the same name.
  const known = start?.skills ?? []
  const isOurs = (name) => name?.startsWith('workflow-lab:') || (!known.includes(name) && known.includes(`workflow-lab:${name}`))
  const ours = skills.filter(isOurs).map((name) => name.split(':').at(-1))

  const usage = Object.values(result?.modelUsage ?? {})
  const sum = (key) => usage.reduce((total, entry) => total + (entry[key] ?? 0), 0)
  const first = answers[0]?.message.usage
  const own = answers.filter((event) => !event.parent_tool_use_id).map((event) => event.message.model)

  return {
    claudeCode: start?.claude_code_version ?? null,
    models: {
      requested: model,
      started: start?.model ?? null,
      answered: [...new Set(own)].filter((name) => name !== '<synthetic>'),
      billed: Object.keys(result?.modelUsage ?? {}),
    },
    tokens: {
      input: sum('inputTokens'),
      cacheWrite: sum('cacheCreationInputTokens'),
      cacheRead: sum('cacheReadInputTokens'),
      output: sum('outputTokens'),
      firstRequest: first ? (first.input_tokens ?? 0) + (first.cache_creation_input_tokens ?? 0) + (first.cache_read_input_tokens ?? 0) : null,
      // What an earlier session had left in the cache. It makes this one look cheaper.
      firstCached: first?.cache_read_input_tokens ?? null,
    },
    usd: result?.total_cost_usd ?? null,
    apiMs: result?.duration_api_ms ?? null,
    retries: events.filter((event) => event.type === 'system' && event.subtype === 'api_retry').length,
    compactions: events.filter((event) => event.type === 'system' && event.subtype === 'compact_boundary').length,
    turns: results.reduce((total, { num_turns = 0 }) => total + num_turns, 0),
    toolCalls: { total: calls.size, byTool: tools },
    denied: (result?.permission_denials ?? []).map(({ tool_name }) => tool_name),
    skill: {
      expected: skill,
      loaded: [...new Set(ours)],
      isActivated: ours.includes(skill),
      others: skills.filter((name) => !isOurs(name)),
    },
    // Whether requests were billed as usage credits, after the plan's own usage ran out.
    usedCredits: events.some((event) => event.type === 'rate_limit_event' && event.rate_limit_info?.isUsingOverage === true),
    outcome: isTimeout ? (isWaiting(events) ? 'service-error' : 'timeout') : outcomeOf(result, answers),
    message: result?.result ?? null,
  }
}

// What a session took in before its first change to the project. For a session that takes
// over, this is the effort of finding its way with the notes that it was left.
export function beforeFirstChange(events, { note = '' } = {}) {
  const answers = events.filter((event) => event.type === 'assistant' && !event.parent_tool_use_id && event.message.model !== '<synthetic>')
  const size = ({ usage = {} }) => (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0)
  const calls = new Set(answers.flatMap(({ message }) => message.content.filter(({ type }) => type === 'tool_use').map(({ id }) => id)))
  const telling = note.split('\n').map((line) => line.trim()).filter((line) => line.length >= 30).slice(0, 3)
  const shown = JSON.stringify(events.filter(({ type }) => type === 'user').map(({ message }) => message.content))
  return {
    toolCalls: calls.size,
    addedTokens: answers.length ? size(answers.at(-1).message) - size(answers[0].message) : 0,
    hasReadNote: telling.length ? telling.some((line) => shown.includes(JSON.stringify(line).slice(1, -1))) : null,
  }
}

function outcomeOf(result, answers) {
  if (!result) return 'no-result'
  if (result.subtype === 'error_max_budget_usd') return 'budget'
  // Claude Code recovers from some errors, so only the last answer counts.
  if (result.is_error || answers.at(-1)?.error) return 'service-error'
  return result.subtype === 'success' ? 'completed' : 'stopped'
}

// The service had stopped answering when the time was up. That isn't the model's fault.
const isWaiting = (events) =>
  events.findLast((event) => (event.type === 'assistant' && event.message.model !== '<synthetic>') || event.subtype === 'api_retry')?.subtype === 'api_retry'

// What all conditions of a task must have in common. The plugins are the only difference.
export function conditions(events) {
  const start = events.find((event) => event.type === 'system' && event.subtype === 'init') ?? {}
  return {
    model: start.model,
    claudeCode: start.claude_code_version,
    permissionMode: start.permissionMode,
    tools: [...(start.tools ?? [])].sort(),
    mcpServers: (start.mcp_servers ?? []).map(({ name }) => name),
    agents: [...(start.agents ?? [])].sort(),
    skills: (start.skills ?? []).filter((name) => !isAdded(name)).sort(),
    plugins: (start.plugins ?? []).map(({ name }) => name).filter((name) => !isAdded(name)).sort(),
  }
}

// The parts of a session's first request that must be the same in all conditions. Each
// plugin causes two differences, and only these are allowed: lines that name its
// skills, and one more folder in the sandbox's list, because Claude Code protects the
// plugin's folder from changes.
export function comparableRequest(request, { base, repository, plugins }) {
  const cleaned = JSON.stringify(request).replaceAll(base, '<session>').replaceAll(repository, '<repository>')
  const { system, tools, thinking, output_config: output, max_tokens: maxTokens, messages } = JSON.parse(cleaned)
  const common = JSON.stringify(messages)
    .split('\\n')
    .filter((line) => !PLUGIN_NAMES.some((name) => line.includes(name)))
    .join('\n')
    .replace(/and (\d+) more \(truncated/g, (_, count) => `and ${count - plugins} more (truncated`)
  return { system: hash(system), tools: hash(tools), settings: hash([thinking, output, maxTokens]), messages: hash(common), characters: { fixed: JSON.stringify([system, tools]).length, messages: common.length } }
}

export const hash = (value) => createHash('sha256').update(JSON.stringify(value) ?? '').digest('hex').slice(0, 16)
