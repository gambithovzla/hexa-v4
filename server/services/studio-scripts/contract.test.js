import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODELS, makePrompt, modelIds, scriptRequest, scriptResult } from './contract.js';
import { resultFromCli, subscriptionEnvironment } from './runners.js';
import { runOne, makeBridgeClient } from '../../../scripts/ops/hexa-studio-bridge.mjs';

const sample = {
  title: 'Todavía hay tiempo para jugar', cover: 'Jugar en modo papá',
  caption: 'No dejé de jugar. Cambió cuándo y con quién.', hashtags: ['#Paternidad', '#Videojuegos', '#Historias'],
  beats: ['Gancho', 'Cambio', 'Contraste', 'Cierre'].map(label => ({ label, headline: 'Un rato para jugar', line: 'Ahora juego cuando se puede.' })),
  review: [],
};
const input = { model: 'claude-sonnet', mode: 'libre', seconds: 45, topic: 'Cómo cambia jugar cuando eres papá' };

test('accepts only known models and inputs sized for the teleprompter', () => {
  assert.equal(scriptRequest(input).context, '');
  assert.throws(() => scriptRequest({ ...input, model: ['claude-sonnet'] }));
  assert.throws(() => scriptRequest({ ...input, topic: 'x'.repeat(261) }));
  assert.throws(() => scriptRequest({ ...input, seconds: 120 }));
  assert.deepEqual(modelIds(['gemini-neon', 'gemini-neon', 'not-a-model', '__proto__']), ['gemini-neon']);
  assert.equal(MODELS['gemini-neon'].slug, 'gemini-4-neon-medium');
  assert.match(makePrompt(input), /No inventes cifras/);
});

test('rejects incomplete or oversized results and discards extra fields', () => {
  assert.deepEqual(scriptResult({ ...sample, runtimeInfo: 'never return this' }), sample);
  assert.throws(() => scriptResult({ ...sample, beats: sample.beats.slice(1) }));
  assert.throws(() => scriptResult({ ...sample, hashtags: ['#A', '#A', '#A'] }));
  assert.throws(() => scriptResult({ ...sample, title: 'x'.repeat(65) }));
});

test('parses structured video scripts and rejects a Claude model substitution', () => {
  const codex = JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(sample) } });
  assert.deepEqual(resultFromCli('codex', codex), { result: sample });
  const ca = JSON.stringify({ structured_output: sample, modelUsage: { 'claude-sonnet-5-5': {} } });
  assert.deepEqual(resultFromCli('claude', ca, 'claude-sonnet-5-5'), { result: sample });
  assert.deepEqual(resultFromCli('claude', ca, 'claude-opus-5-5'), { error: 'model_unavailable' });
  assert.deepEqual(resultFromCli('google', JSON.stringify({ status: 'SUCCESS', structured_output: sample })), { result: sample });
});

test('normalizes provider hashtag formatting without inventing tags or changing the script', () => {
  const ca = hashtags => JSON.stringify({ structured_output: { ...sample, hashtags }, modelUsage: { 'claude-sonnet-5-5': {} } });
  assert.deepEqual(resultFromCli('claude', ca(['Paternidad', '#Video juegos', '##Historias', 'paternidad', '#no-url!']), 'claude-sonnet-5-5'), { result: sample });
  assert.deepEqual(resultFromCli('claude', ca(['#Paternidad', 'paternidad', '##Paternidad', '#no-url!']), 'claude-sonnet-5-5'), { error: 'invalid_output' });
});

test('uses only home/tool location environment, never provider or bridge keys', () => {
  assert.deepEqual(subscriptionEnvironment({
    PATH: '/tools', OPENAI_API_KEY: 'dummy', ANTHROPIC_API_KEY: 'dummy', GEMINI_API_KEY: 'dummy',
    HEXA_STUDIO_BRIDGE_KEY: 'dummy', ANTHROPIC_BASE_URL: 'https://example.com',
  }), { PATH: '/tools' });
  assert.throws(() => makeBridgeClient({ endpoint: 'http://example.com', key: '0'.repeat(64) }));
});

test('does not automatically substitute a different model or resend a generation', async () => {
  const requests = [], calls = [];
  const post = async (route, payload) => {
    requests.push([route, payload]);
    if (route === 'claim') return { job: { id: 'job', lease: 'lease', input } };
    return null;
  };
  const runners = { run: async request => { calls.push(request.model); return { error: 'model_limit' }; } };
  assert.equal(await runOne({ post, runners, models: ['claude-opus', 'claude-sonnet'] }), true);
  assert.deepEqual(calls, ['claude-sonnet']);
  assert.deepEqual(requests.at(-1), ['finish', { id: 'job', lease: 'lease', error: 'model_limit' }]);
  await runOne({ post, runners, models: ['claude-opus'] });
  assert.deepEqual(calls, ['claude-sonnet']);
  assert.equal(requests.at(-1)[1].error, 'model_unavailable');
});
