// A stand-in for the Claude API on this computer. It lets the real Claude Code run a
// scripted session, so the runner, the sandbox, and the measurements can be tested
// without a model. It never contacts another server.

import { createServer } from 'node:http'

// `steps` lists tool calls as { name, input }. After the last one, the session ends.
export async function startMockApi(steps) {
  const requests = []
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      if (request.method !== 'POST' || !request.url.startsWith('/v1/messages') || request.url.includes('count_tokens')) {
        response.writeHead(404, { 'content-type': 'application/json' }).end('{}')
        return
      }
      const data = JSON.parse(body)
      requests.push(data)
      const done = data.messages.flatMap(({ content }) => (Array.isArray(content) ? content : [])).filter(({ type }) => type === 'tool_result').length
      const step = data.tools?.length ? steps[done] : undefined
      reply(response, data.model, step ? { type: 'tool_use', id: `toolu_mock_${done}`, name: step.name, input: step.input } : { type: 'text', text: 'This is a scripted answer.' }, requests.length)
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    requests,
    url: `http://127.0.0.1:${server.address().port}`,
    stop: () => new Promise((resolve) => (server.close(resolve), server.closeAllConnections())),
  }
}

function reply(response, model, block, count) {
  const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
  const isTool = block.type === 'tool_use'
  const delta = isTool ? { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } : { type: 'text_delta', text: block.text }
  const usage = { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 500 * count, output_tokens: 1 }

  response.writeHead(200, { 'content-type': 'text/event-stream' })
  send('message_start', { message: { id: `msg_mock_${count}`, type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage } })
  send('content_block_start', { index: 0, content_block: isTool ? { ...block, input: {} } : { type: 'text', text: '' } })
  send('content_block_delta', { index: 0, delta })
  send('content_block_stop', { index: 0 })
  send('message_delta', { delta: { stop_reason: isTool ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 50 } })
  send('message_stop', {})
  response.end()
}
