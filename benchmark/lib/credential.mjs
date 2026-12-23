// Finds the credential for a paid run.
//
// A session can't use your sign-in by itself: it gets an empty configuration folder, and
// Claude Code looks for the sign-in there. Copying the sign-in would hand over its refresh
// token, which works only once, so a session could sign you out. Instead, the runner reads
// the access token, which lasts for hours, and passes on nothing else. It goes into a
// variable that the sandbox hides from shell commands, and the file itself stays closed.

import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { CREDENTIALS } from './session.mjs'

export const signInFile = () => path.join(homedir(), '.claude/.credentials.json')

// `minutes` is how long the next run may take. Returns the variable for the session.
export function readCredential({ env = process.env, file = signInFile(), minutes = 0, now = Date.now() } = {}) {
  const found = CREDENTIALS.filter((name) => env[name])
  if (found.length > 1) throw new Error(`set only one of ${CREDENTIALS.join(' and ')}`)
  if (found.length) return { [found[0]]: env[found[0]] }

  const signIn = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).claudeAiOauth : null
  if (!signIn?.accessToken) throw new Error('sign in with `claude auth login` first. On macOS, or without a browser, set CLAUDE_CODE_OAUTH_TOKEN')
  if (!signIn.subscriptionType || !signIn.scopes?.includes('user:inference')) throw new Error("the sign-in doesn't belong to a Claude subscription. Use `claude auth login --claudeai`")
  const left = Math.max(0, Math.floor((signIn.expiresAt - now) / 60_000))
  if (!(left >= minutes)) throw new Error(`the sign-in is valid for ${left} more minutes, and the next run may take ${minutes}. Run \`claude auth login\` again`)
  return { CLAUDE_CODE_OAUTH_TOKEN: signIn.accessToken }
}
