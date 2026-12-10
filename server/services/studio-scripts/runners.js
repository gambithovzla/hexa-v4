import { execFile, spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { MODELS, SCRIPT_SCHEMA, makePrompt, modelIds, scriptResult } from './contract.js';

const exec = promisify(execFile);
const windows = process.platform === 'win32';
const allowEnv = /^(PATH|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|USERNAME|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|LANG|LC_ALL|XDG_DATA_HOME|XDG_CONFIG_HOME|PROGRAMFILES(\(X86\))?|PROGRAMDATA)$/i;

export function subscriptionEnvironment(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => allowEnv.test(key)));
}

function latestCodex(env) {
  try {
    const directory = join(env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin');
    return readdirSync(directory).map(v => join(directory, v, 'codex.exe')).filter(existsSync)
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  } catch { return null; }
}

function executable(kind, env) {
  const custom = env['HEXA_STUDIO_' + kind.toUpperCase() + '_BIN'];
  if (custom) {
    if (!isAbsolute(custom) || (windows && !/\.exe$/i.test(custom)) || !existsSync(custom)) throw new Error('Executable unavailable');
    return custom;
  }
  if (!windows) return kind === 'google' ? 'agy' : kind;
  if (kind === 'codex') return latestCodex(env) ?? 'codex.exe';
  if (kind === 'claude' && env.APPDATA) {
    const native = join(env.APPDATA, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
    if (existsSync(native)) return native;
  }
  return kind === 'google' ? 'agy.exe' : 'claude.exe';
}

export function classifyCliFailure(value) {
  if (/model.+(unavailable|not found|not available|permission)|not logged|log in|sign in|login required|UNAUTHENTICATED/i.test(value)) return 'model_unavailable';
  if (/rate.limit|quota|limit reached|usage limit|out of credits|limit resets|429/i.test(value)) return 'model_limit';
  return 'provider_error';
}

function normalizeProviderHashtags(values) {
  if (!Array.isArray(values)) return values;
  const tags = new Map();
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const tag = '#' + value.normalize('NFC').trim().replace(/^#+\s*/, '').replace(/\s+/gu, '');
    if (tag.length <= 40 && /^#[\p{L}\p{N}_]+$/u.test(tag) && !tags.has(tag.toLowerCase())) {
      tags.set(tag.toLowerCase(), tag);
    }
  }
  return [...tags.values()].slice(0, 7);
}

export function resultFromCli(provider, output, slug) {
  try {
    let value;
    if (provider === 'codex') {
      const rows = output.split(/\r?\n/).flatMap(line => {
        try { return [JSON.parse(line)]; } catch { return []; }
      });
      if (rows.some(row => row.type === 'turn.failed')) throw new Error('Provider failure');
      const message = rows.filter(row => row.type === 'item.completed' && row.item?.type === 'agent_message').at(-1);
      value = JSON.parse(message.item.text);
    } else if (provider === 'claude') {
      const row = JSON.parse(output);
      if (row.is_error) return { error: classifyCliFailure(String(row.result ?? '')) };
      const actual = Object.keys(row.modelUsage ?? {});
      if (actual.length && !actual.some(name => name === slug || name.startsWith(slug + '-'))) return { error: 'model_unavailable' };
      value = row.structured_output ?? JSON.parse(row.result);
    } else {
      const row = JSON.parse(output);
      if (row.status !== 'SUCCESS') return { error: classifyCliFailure(String(row.error ?? row.status)) };
      value = row.structured_output ?? JSON.parse(row.response);
    }
    return { result: scriptResult({ ...value, hashtags: normalizeProviderHashtags(value?.hashtags) }) };
  } catch { return { error: 'invalid_output' }; }
}

const googleSettings = {
  modelProvider: '', useG1Credits: false, allowNonWorkspaceAccess: false, toolPermission: 'strict',
  permissions: { allow: [], ask: [], deny: [
    'read_file(*)', 'write_file(*)', 'command(*)', 'unsandboxed(*)', 'read_url(*)',
    'execute_url(*)', 'download_url(*)', 'mcp(*)',
  ] },
  historySize: 0, notifications: false,
};
const claudeSettings = { disableAllHooks: true, enableAllProjectMcpServers: false };

function callCli(binary, args, { cwd, env, input, timeout = 135000 }) {
  return new Promise((resolve) => {
    const child = spawn(binary, args, { cwd, env, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const parts = [];
    let stderr = '', size = 0, timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout);
    const end = (value) => { clearTimeout(timer); resolve(value); };
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > 1_500_000) child.kill('SIGKILL');
      else parts.push(chunk);
    });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString('utf8')).slice(-16000); });
    child.stdin.on('error', () => {});
    child.on('error', () => end({ error: 'model_unavailable' }));
    child.on('close', code => {
      if (timedOut) return end({ error: 'timeout' });
      const output = Buffer.concat(parts).toString('utf8').trim();
      if (code !== 0 || !output) return end({ error: classifyCliFailure(output.slice(-10000) + '\n' + stderr) });
      end({ output });
    });
    child.stdin.end(input, 'utf8');
  });
}

export function subscriptionRunners({ settings = process.env } = {}) {
  const env = subscriptionEnvironment(settings);
  const enabled = modelIds((settings.HEXA_STUDIO_MODELS ?? 'chatgpt,claude-opus,claude-sonnet,gemini-neon,gemini-carbon,gemini-hydrogen').split(',').map(s => s.trim()));
  const probe = async (kind, args) => {
    try {
      const out = await exec(executable(kind, settings), args, { env, cwd: tmpdir(), timeout: 13000, maxBuffer: 80000, windowsHide: true });
      return [out.stdout, out.stderr];
    } catch { return ['', '']; }
  };
  async function available() {
    const kindEnabled = kind => enabled.some(id => MODELS[id].provider === kind);
    const [codex, claude, google] = await Promise.all([
      kindEnabled('codex') ? probe('codex', ['login', 'status']) : ['', ''],
      kindEnabled('claude') ? probe('claude', ['auth', 'status']) : ['', ''],
      kindEnabled('google') ? probe('google', ['--settings', JSON.stringify(googleSettings), 'models']) : ['', ''],
    ]);
    let subscribed = false;
    try {
      const status = JSON.parse(claude[0].trim());
      subscribed = status.loggedIn === true && status.authMethod === 'claude.ai' && status.apiProvider === 'firstParty';
    } catch {}
    const googleSlugs = new Set(google[0].split(/\r?\n/).map(line => line.trim().split(/\s+/)[0]));
    return enabled.filter(id => {
      const model = MODELS[id];
      if (model.provider === 'codex') return /logged in using chatgpt/i.test(codex.join('\n'));
      if (model.provider === 'claude') return subscribed;
      return googleSlugs.has(model.slug) && !/not logged|login required/i.test(google.join('\n'));
    });
  }
  async function run(input) {
    const model = Object.hasOwn(MODELS, input.model) ? MODELS[input.model] : null;
    if (!model || !enabled.includes(input.model)) return { error: 'model_unavailable' };
    let cwd;
    try {
      cwd = await mkdtemp(join(tmpdir(), 'hexa-studio-'));
      const schema = join(cwd, 'schema.json');
      await writeFile(schema, JSON.stringify(SCRIPT_SCHEMA));
      const prompt = makePrompt(input);
      const options = { cwd, env, input: prompt };
      let args;
      if (model.provider === 'codex') {
        args = ['--ask-for-approval', 'never', 'exec', '--json', '--ephemeral', '--ignore-user-config',
          '--skip-git-repo-check', '--sandbox', 'read-only', '--color', 'never', '-c', 'mcp_servers={}',
          '-c', 'web_search="disabled"', '--disable', 'shell_tool', '--disable', 'unified_exec',
          '--disable', 'apps', '--disable', 'multi_agent', '--disable', 'multi_agent_v2',
          '--output-schema', schema, '-'];
      } else if (model.provider === 'claude') {
        args = ['-p', '--model', model.slug, '--effort', 'low', '--permission-mode', 'plan',
          '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--settings', JSON.stringify(claudeSettings),
          '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json',
          '--json-schema', JSON.stringify(SCRIPT_SCHEMA)];
      } else {
        args = ['-p', prompt, '--model', model.slug, '--mode', 'plan', '--sandbox', '--disable-slash-commands',
          '--settings', JSON.stringify(googleSettings), '--output-format', 'json', '--json-schema', schema,
          '--print-timeout', '120s'];
        options.input = '';
      }
      const output = await callCli(executable(model.provider, settings), args, options);
      return output.error ? output : resultFromCli(model.provider, output.output, model.slug);
    } catch { return { error: 'provider_error' }; }
    finally { if (cwd) await rm(cwd, { recursive: true, force: true }).catch(() => {}); }
  }
  return { available, run };
}
