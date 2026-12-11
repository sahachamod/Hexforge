import { ipcMain } from 'electron'
import { execSync, spawnSync } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'

export interface AIAgent {
  id: string
  name: string
  category: 'coding-assistant' | 'cli-tool' | 'model-runner' | 'framework' | 'ide-extension'
  binary: string | null
  version: string | null
  path: string | null
  installed: boolean
  running: boolean
  pid: number | null
  models: AIModel[]
  config: Record<string, unknown>
  capabilities: string[]
  website: string
}

export interface AIModel {
  id: string
  name: string
  provider: string
  size: string | null
  quantization: string | null
  local: boolean
  available: boolean
}

export interface AIDetectionResult {
  agents: AIAgent[]
  models: AIModel[]
  totalAgents: number
  totalModels: number
  scanDuration: number
  timestamp: string
}

interface AgentDefinition {
  id: string
  name: string
  category: AIAgent['category']
  binaries: string[]
  versionFlag: string
  website: string
  capabilities: string[]
  configPaths: string[]
  detectModels?: (path: string) => AIModel[]
  processNames: string[]
}

const AGENT_DEFINITIONS: AgentDefinition[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    category: 'coding-assistant',
    binaries: ['claude'],
    versionFlag: '--version',
    website: 'https://claude.ai/code',
    capabilities: ['code-generation', 'code-review', 'refactoring', 'debugging', 'terminal', 'mcp', 'multi-file-edit'],
    configPaths: ['.claude', '.claude/settings.json'],
    processNames: ['claude']
  },
  {
    id: 'openai-codex',
    name: 'OpenAI Codex CLI',
    category: 'coding-assistant',
    binaries: ['codex'],
    versionFlag: '--version',
    website: 'https://github.com/openai/codex',
    capabilities: ['code-generation', 'terminal', 'multi-file-edit', 'sandboxed-execution'],
    configPaths: ['.codex'],
    processNames: ['codex']
  },
  {
    id: 'google-gemini-cli',
    name: 'Gemini CLI',
    category: 'coding-assistant',
    binaries: ['gemini'],
    versionFlag: '--version',
    website: 'https://github.com/google-gemini/gemini-cli',
    capabilities: ['code-generation', 'terminal', 'mcp', 'multi-file-edit'],
    configPaths: ['.gemini'],
    processNames: ['gemini']
  },
  {
    id: 'aider',
    name: 'Aider',
    category: 'coding-assistant',
    binaries: ['aider'],
    versionFlag: '--version',
    website: 'https://aider.chat',
    capabilities: ['code-generation', 'git-integration', 'multi-model', 'pair-programming', 'voice'],
    configPaths: ['.aider.conf.yml', '.aider'],
    processNames: ['aider']
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    category: 'coding-assistant',
    binaries: ['opencode'],
    versionFlag: '--version',
    website: 'https://github.com/opencode-ai/opencode',
    capabilities: ['code-generation', 'terminal', 'lsp', 'multi-model'],
    configPaths: ['.opencode'],
    processNames: ['opencode']
  },
  {
    id: 'kilo-code',
    name: 'Kilo Code',
    category: 'ide-extension',
    binaries: ['kilo'],
    versionFlag: '--version',
    website: 'https://kilocode.ai',
    capabilities: ['code-generation', 'code-review', 'multi-model', 'vscode-extension'],
    configPaths: ['.kilo'],
    processNames: ['kilo']
  },
  {
    id: 'github-copilot',
    name: 'GitHub Copilot CLI',
    category: 'coding-assistant',
    binaries: ['github-copilot-cli', 'ghcs', 'gh copilot'],
    versionFlag: '--version',
    website: 'https://github.com/features/copilot',
    capabilities: ['code-generation', 'shell-suggestions', 'git-integration', 'code-review'],
    configPaths: ['.config/github-copilot'],
    processNames: ['copilot']
  },
  {
    id: 'cline',
    name: 'Cline',
    category: 'coding-assistant',
    binaries: ['cline'],
    versionFlag: '--version',
    website: 'https://cline.bot',
    capabilities: ['code-generation', 'terminal', 'browser-use', 'mcp', 'multi-model'],
    configPaths: ['.cline'],
    processNames: ['cline']
  },
  {
    id: 'continue',
    name: 'Continue',
    category: 'ide-extension',
    binaries: ['continue'],
    versionFlag: '--version',
    website: 'https://continue.dev',
    capabilities: ['code-generation', 'code-review', 'multi-model', 'local-models', 'vscode-extension'],
    configPaths: ['.continue', '.continue/config.json'],
    processNames: ['continue']
  },
  {
    id: 'cursor',
    name: 'Cursor',
    category: 'ide-extension',
    binaries: ['cursor'],
    versionFlag: '--version',
    website: 'https://cursor.com',
    capabilities: ['code-generation', 'code-review', 'multi-file-edit', 'codebase-search'],
    configPaths: ['.cursor'],
    processNames: ['cursor', 'Cursor']
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    category: 'ide-extension',
    binaries: ['windsurf'],
    versionFlag: '--version',
    website: 'https://windsurf.com',
    capabilities: ['code-generation', 'code-review', 'multi-file-edit', 'cascade-flow'],
    configPaths: ['.windsurf'],
    processNames: ['windsurf', 'Windsurf']
  },
  {
    id: 'ollama',
    name: 'Ollama',
    category: 'model-runner',
    binaries: ['ollama'],
    versionFlag: '--version',
    website: 'https://ollama.ai',
    capabilities: ['local-inference', 'model-management', 'api-server', 'gpu-acceleration'],
    configPaths: ['.ollama'],
    processNames: ['ollama']
  },
  {
    id: 'llm',
    name: 'LLM (Simon Willison)',
    category: 'cli-tool',
    binaries: ['llm'],
    versionFlag: '--version',
    website: 'https://llm.datasette.io',
    capabilities: ['multi-model', 'plugins', 'templates', 'embeddings', 'local-models'],
    configPaths: ['.config/io.datasette.llm'],
    processNames: ['llm']
  },
  {
    id: 'lmstudio',
    name: 'LM Studio',
    category: 'model-runner',
    binaries: ['lms'],
    versionFlag: '--version',
    website: 'https://lmstudio.ai',
    capabilities: ['local-inference', 'model-management', 'api-server', 'gguf-support'],
    configPaths: ['.cache/lm-studio'],
    processNames: ['lms', 'LM Studio']
  },
  {
    id: 'localai',
    name: 'LocalAI',
    category: 'model-runner',
    binaries: ['local-ai', 'localai'],
    versionFlag: '--version',
    website: 'https://localai.io',
    capabilities: ['local-inference', 'openai-compatible', 'model-gallery', 'gpu-acceleration'],
    configPaths: ['.local-ai'],
    processNames: ['local-ai']
  },
  {
    id: 'jan',
    name: 'Jan',
    category: 'model-runner',
    binaries: ['jan'],
    versionFlag: '--version',
    website: 'https://jan.ai',
    capabilities: ['local-inference', 'model-management', 'openai-compatible', 'extensions'],
    configPaths: ['.jan', 'jan'],
    processNames: ['jan']
  },
  {
    id: 'tabby',
    name: 'Tabby',
    category: 'coding-assistant',
    binaries: ['tabby'],
    versionFlag: '--version',
    website: 'https://tabby.tabbyml.com',
    capabilities: ['code-completion', 'self-hosted', 'local-models', 'code-search'],
    configPaths: ['.tabby'],
    processNames: ['tabby']
  },
  {
    id: 'llamacpp',
    name: 'llama.cpp',
    category: 'model-runner',
    binaries: ['llama-server', 'llama-cli', 'main'],
    versionFlag: '--version',
    website: 'https://github.com/ggerganov/llama.cpp',
    capabilities: ['local-inference', 'gguf', 'gpu-acceleration', 'quantization', 'server-mode'],
    configPaths: [],
    processNames: ['llama-server', 'llama-cli']
  },
  {
    id: 'fabric',
    name: 'Fabric',
    category: 'cli-tool',
    binaries: ['fabric'],
    versionFlag: '--version',
    website: 'https://github.com/danielmiessler/fabric',
    capabilities: ['prompt-patterns', 'multi-model', 'youtube-analysis', 'security-patterns'],
    configPaths: ['.config/fabric'],
    processNames: ['fabric']
  },
  {
    id: 'sgpt',
    name: 'ShellGPT',
    category: 'cli-tool',
    binaries: ['sgpt'],
    versionFlag: '--version',
    website: 'https://github.com/TheR1D/shell_gpt',
    capabilities: ['shell-commands', 'code-generation', 'chat', 'multi-model'],
    configPaths: ['.config/shell_gpt'],
    processNames: ['sgpt']
  },
  {
    id: 'open-interpreter',
    name: 'Open Interpreter',
    category: 'coding-assistant',
    binaries: ['interpreter'],
    versionFlag: '--version',
    website: 'https://openinterpreter.com',
    capabilities: ['code-execution', 'multi-language', 'computer-use', 'multi-model', 'local-models'],
    configPaths: ['.open-interpreter'],
    processNames: ['interpreter']
  },
  {
    id: 'goose',
    name: 'Goose',
    category: 'coding-assistant',
    binaries: ['goose'],
    versionFlag: '--version',
    website: 'https://github.com/block/goose',
    capabilities: ['code-generation', 'terminal', 'mcp', 'multi-model', 'extensions'],
    configPaths: ['.config/goose'],
    processNames: ['goose']
  },
  {
    id: 'amp',
    name: 'Amp',
    category: 'coding-assistant',
    binaries: ['amp'],
    versionFlag: '--version',
    website: 'https://amp.dev',
    capabilities: ['code-generation', 'terminal', 'multi-file-edit', 'threads'],
    configPaths: ['.amp'],
    processNames: ['amp']
  }
]

function whichBinary(name: string): string | null {
  try {
    return execSync(`which ${name} 2>/dev/null`, { encoding: 'utf-8', timeout: 3000 }).trim() || null
  } catch {
    return null
  }
}

function getVersion(binary: string, flag: string): string | null {
  try {
    const output = execSync(`${binary} ${flag} 2>&1`, { encoding: 'utf-8', timeout: 5000 }).trim()
    const versionMatch = output.match(/(\d+\.\d+[\.\d+]*[-\w]*)/)
    return versionMatch ? versionMatch[1] : output.substring(0, 100)
  } catch {
    return null
  }
}

function isProcessRunning(names: string[]): { running: boolean; pid: number | null } {
  try {
    for (const name of names) {
      const result = spawnSync('pgrep', ['-f', name], { encoding: 'utf-8', timeout: 3000 })
      if (result.status === 0 && result.stdout.trim()) {
        const pid = parseInt(result.stdout.trim().split('\n')[0])
        return { running: true, pid: isNaN(pid) ? null : pid }
      }
    }
  } catch {}
  return { running: false, pid: null }
}

function readConfigSafe(configPaths: string[]): Record<string, unknown> {
  const home = homedir()
  for (const relPath of configPaths) {
    const fullPath = join(home, relPath)
    if (existsSync(fullPath)) {
      try {
        const stat = require('fs').statSync(fullPath)
        if (stat.isFile() && fullPath.endsWith('.json')) {
          return JSON.parse(readFileSync(fullPath, 'utf-8'))
        }
        return { configFound: true, path: fullPath }
      } catch {
        return { configFound: true, path: fullPath }
      }
    }
  }
  return {}
}

function detectOllamaModels(): AIModel[] {
  const models: AIModel[] = []
  try {
    const output = execSync('ollama list 2>/dev/null', { encoding: 'utf-8', timeout: 10000 })
    const lines = output.trim().split('\n').slice(1)
    for (const line of lines) {
      const parts = line.trim().split(/\s+/)
      if (parts.length >= 1 && parts[0]) {
        const fullName = parts[0]
        const size = parts.length >= 2 ? parts[1] : null
        const [name, tag] = fullName.split(':')
        models.push({
          id: fullName,
          name: name,
          provider: 'ollama',
          size: size,
          quantization: tag || null,
          local: true,
          available: true
        })
      }
    }
  } catch {}
  return models
}

function detectLMStudioModels(): AIModel[] {
  const models: AIModel[] = []
  try {
    const output = execSync('lms ls 2>/dev/null', { encoding: 'utf-8', timeout: 10000 })
    const lines = output.trim().split('\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed && !trimmed.startsWith('─') && !trimmed.toLowerCase().includes('model')) {
        models.push({
          id: trimmed,
          name: trimmed,
          provider: 'lmstudio',
          size: null,
          quantization: null,
          local: true,
          available: true
        })
      }
    }
  } catch {}
  return models
}

function detectLLMModels(): AIModel[] {
  const models: AIModel[] = []
  try {
    const output = execSync('llm models 2>/dev/null', { encoding: 'utf-8', timeout: 10000 })
    const lines = output.trim().split('\n')
    for (const line of lines) {
      const match = line.match(/^(\S+)\s*(?:\((.+)\))?/)
      if (match) {
        models.push({
          id: match[1],
          name: match[1],
          provider: match[2] || 'llm',
          size: null,
          quantization: null,
          local: false,
          available: true
        })
      }
    }
  } catch {}
  return models
}

function detectVSCodeExtensions(): AIAgent[] {
  const agents: AIAgent[] = []
  const extensionMap: Record<string, { id: string; name: string; category: AIAgent['category']; website: string; capabilities: string[] }> = {
    'continue.continue': { id: 'continue-ext', name: 'Continue (VS Code)', category: 'ide-extension', website: 'https://continue.dev', capabilities: ['code-generation', 'code-review', 'multi-model'] },
    'github.copilot': { id: 'copilot-ext', name: 'GitHub Copilot (VS Code)', category: 'ide-extension', website: 'https://github.com/features/copilot', capabilities: ['code-completion', 'code-generation', 'chat'] },
    'saoudrizwan.claude-dev': { id: 'cline-ext', name: 'Cline (VS Code)', category: 'ide-extension', website: 'https://cline.bot', capabilities: ['code-generation', 'terminal', 'browser-use', 'mcp'] },
    'kilocode.kilocode': { id: 'kilo-ext', name: 'Kilo Code (VS Code)', category: 'ide-extension', website: 'https://kilocode.ai', capabilities: ['code-generation', 'multi-model'] },
    'amazonwebservices.amazon-q-vscode': { id: 'amazon-q-ext', name: 'Amazon Q (VS Code)', category: 'ide-extension', website: 'https://aws.amazon.com/q/', capabilities: ['code-generation', 'code-review', 'security-scan'] },
    'codeium.codeium': { id: 'codeium-ext', name: 'Codeium (VS Code)', category: 'ide-extension', website: 'https://codeium.com', capabilities: ['code-completion', 'code-generation', 'chat'] },
    'supermaven.supermaven': { id: 'supermaven-ext', name: 'Supermaven (VS Code)', category: 'ide-extension', website: 'https://supermaven.com', capabilities: ['code-completion', 'fast-inference'] },
    'sourcegraph.cody-ai': { id: 'cody-ext', name: 'Cody (VS Code)', category: 'ide-extension', website: 'https://sourcegraph.com/cody', capabilities: ['code-generation', 'code-search', 'codebase-context'] },
    'anthropic.claude-code': { id: 'claude-code-ext', name: 'Claude Code (VS Code)', category: 'ide-extension', website: 'https://claude.ai/code', capabilities: ['code-generation', 'terminal', 'mcp'] }
  }

  try {
    const output = execSync('code --list-extensions 2>/dev/null', { encoding: 'utf-8', timeout: 10000 })
    const extensions = output.trim().split('\n')
    for (const ext of extensions) {
      const info = extensionMap[ext.toLowerCase()]
      if (info) {
        agents.push({
          ...info,
          binary: 'code',
          version: null,
          path: null,
          installed: true,
          running: false,
          pid: null,
          models: [],
          config: {}
        })
      }
    }
  } catch {}

  return agents
}

function detectAPIKeys(): { provider: string; envVar: string; set: boolean }[] {
  const keys = [
    { provider: 'Anthropic', envVar: 'ANTHROPIC_API_KEY' },
    { provider: 'OpenAI', envVar: 'OPENAI_API_KEY' },
    { provider: 'Google', envVar: 'GOOGLE_API_KEY' },
    { provider: 'Google (Gemini)', envVar: 'GEMINI_API_KEY' },
    { provider: 'Mistral', envVar: 'MISTRAL_API_KEY' },
    { provider: 'Groq', envVar: 'GROQ_API_KEY' },
    { provider: 'Cohere', envVar: 'COHERE_API_KEY' },
    { provider: 'Together AI', envVar: 'TOGETHER_API_KEY' },
    { provider: 'Fireworks', envVar: 'FIREWORKS_API_KEY' },
    { provider: 'Perplexity', envVar: 'PERPLEXITY_API_KEY' },
    { provider: 'DeepSeek', envVar: 'DEEPSEEK_API_KEY' },
    { provider: 'xAI', envVar: 'XAI_API_KEY' },
    { provider: 'Hugging Face', envVar: 'HF_TOKEN' },
    { provider: 'Replicate', envVar: 'REPLICATE_API_TOKEN' },
    { provider: 'AWS Bedrock', envVar: 'AWS_ACCESS_KEY_ID' },
    { provider: 'Azure OpenAI', envVar: 'AZURE_OPENAI_API_KEY' }
  ]

  return keys.map(k => ({ ...k, set: !!process.env[k.envVar] }))
}

export async function scanForAIAgents(): Promise<AIDetectionResult> {
  const startTime = Date.now()
  const agents: AIAgent[] = []
  const allModels: AIModel[] = []

  for (const def of AGENT_DEFINITIONS) {
    let foundBinary: string | null = null
    let binaryPath: string | null = null

    for (const bin of def.binaries) {
      if (bin.includes(' ')) continue
      binaryPath = whichBinary(bin)
      if (binaryPath) {
        foundBinary = bin
        break
      }
    }

    const version = foundBinary ? getVersion(foundBinary, def.versionFlag) : null
    const { running, pid } = isProcessRunning(def.processNames)
    const config = readConfigSafe(def.configPaths)

    let models: AIModel[] = []
    if (foundBinary || running) {
      if (def.id === 'ollama') models = detectOllamaModels()
      else if (def.id === 'lmstudio') models = detectLMStudioModels()
      else if (def.id === 'llm') models = detectLLMModels()
    }

    agents.push({
      id: def.id,
      name: def.name,
      category: def.category,
      binary: foundBinary,
      version,
      path: binaryPath,
      installed: !!binaryPath || Object.keys(config).length > 0,
      running,
      pid,
      models,
      config,
      capabilities: def.capabilities,
      website: def.website
    })

    allModels.push(...models)
  }

  // Detect VS Code AI extensions
  const vscodeAgents = detectVSCodeExtensions()
  agents.push(...vscodeAgents)

  const duration = Date.now() - startTime
  const installed = agents.filter(a => a.installed)

  return {
    agents: installed,
    models: allModels,
    totalAgents: installed.length,
    totalModels: allModels.length,
    scanDuration: duration,
    timestamp: new Date().toISOString()
  }
}

export function registerAIDetectHandlers(): void {
  ipcMain.handle('ai:detect-agents', async (): Promise<{ success: boolean; data?: AIDetectionResult; error?: string }> => {
    try {
      const result = await scanForAIAgents()
      return { success: true, data: result }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('ai:detect-api-keys', async (): Promise<{ success: boolean; data?: unknown; error?: string }> => {
    try {
      const keys = detectAPIKeys()
      return { success: true, data: keys }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('ai:detect-models', async (_event, agentId: string): Promise<{ success: boolean; data?: AIModel[]; error?: string }> => {
    try {
      let models: AIModel[] = []
      if (agentId === 'ollama') models = detectOllamaModels()
      else if (agentId === 'lmstudio') models = detectLMStudioModels()
      else if (agentId === 'llm') models = detectLLMModels()
      return { success: true, data: models }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })
}
