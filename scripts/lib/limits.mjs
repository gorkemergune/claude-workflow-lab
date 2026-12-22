// Limits and lists used by the checks. docs/ARCHITECTURE.md explains the reasons.

// Cost of the skill names and descriptions that every session carries.
export const DISCOVERY_TOKENS = 300

// Cost of one skill's body, paid only in sessions that use the skill.
export const ACTIVATION_TOKENS = 1500
export const BODY_LINES = 150

// `claude plugin details` 2.1.352 counted 3.5 to 4 characters per token in
// probes, so 3.5 errs on the high side.
export const CHARS_PER_TOKEN = 3.5

export const estimateTokens = (text) => Math.ceil(text.length / CHARS_PER_TOKEN)

export const PLUGIN_ENTRIES = ['.claude-plugin', 'README.md', 'skills', 'evals']

export const MANIFEST_KEYS = [
  'name',
  'displayName',
  'version',
  'description',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'engines',
]

export const SKILL_KEYS = ['name', 'description', 'license', 'metadata', 'disable-model-invocation']

export const RESERVED_PLUGIN_PREFIXES = ['claude-', 'anthropic-', 'anthropics-', 'cc-plugin-']

// Built-in commands and skills in Claude Code 2.1.352. A skill copied into a
// project has no namespace, so sharing one of these names could replace it.
export const BUILT_IN_NAMES = new Set(
  `access add-dir advisor agents artifact-capabilities artifact-diagramming artifacts auto-mode-setup
  autocompact autofix-pr background batch big-bets branch btw buddy bug cd changelog chrome claude-api
  claude-approvals claude-in-chrome clear code-review color compact config context copy cost dataviz debug
  deep-research design design-sync desktop diff doctor effort eval-builder exit export fast feedback
  fewer-permission-prompts focus fork goal heapdump help hooks ide import init insights install-github-app
  install-slack-app keybindings list-agents login logout loop mcp memory mobile model motion notifications
  output-style passes permissions plan plugin plugin-authoring powerup pr-comments privacy-settings project
  radio rate-limit-options recap reload-plugins reload-skills remote-control remote-env rename restart resume
  review rewind run run-skill-generator sandbox schedule scroll-speed security-review setup-bedrock
  setup-vertex ship simplify skill-doctor skills slides stats status statusline steward stickers stop subtask
  synced tags tasks team-onboarding teleport terminal-setup theme tui ultraplan ultrareview update-config
  upgrade usage usage-credits verify vim voice web-setup whiteboard workflow-authoring workflows`.split(/\s+/),
)
