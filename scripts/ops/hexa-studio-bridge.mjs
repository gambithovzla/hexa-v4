import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { subscriptionRunners } from '../../server/services/studio-scripts/runners.js';

export function makeBridgeClient({ endpoint, key, fetcher = fetch }) {
  const base = new URL(endpoint);
  const local = base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if ((!local && base.protocol !== 'https:') || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
    throw new Error('Configura la URL base HTTPS del backend de HEXA.');
  }
  if (typeof key !== 'string' || !/^[0-9a-f]{64}$/i.test(key)) throw new Error('Falta la clave privada del puente.');
  return async (path, data) => {
    const response = await fetcher(new URL('/api/studio-scripts/worker/' + path, base), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('El backend rechazó el puente (' + response.status + ').');
    return response.status === 204 ? null : response.json();
  };
}

export async function runOne({ post, runners, models }) {
  const { job } = await post('claim', { models });
  if (!job) return false;
  const output = models.includes(job.input?.model)
    ? await runners.run(job.input)
    : { error: 'model_unavailable' };
  // Do not re-run a model if a network failure prevents returning its result.
  await post('finish', { id: job.id, lease: job.lease, ...output });
  return true;
}

async function main() {
  const runners = subscriptionRunners();
  if (process.argv.includes('--check')) {
    console.log('Modelos con sesión detectada: ' + ((await runners.available()).join(', ') || 'ninguno'));
    return;
  }
  const post = makeBridgeClient({ endpoint: process.env.HEXA_STUDIO_ENDPOINT, key: process.env.HEXA_STUDIO_BRIDGE_KEY });
  let exiting = false, models = [], refreshed = 0, networkWasOffline = false;
  process.once('SIGINT', () => { exiting = true; });
  process.once('SIGTERM', () => { exiting = true; });
  while (!exiting) {
    try {
      if (Date.now() - refreshed >= 90_000) {
        models = await runners.available();
        refreshed = Date.now();
      }
      await post('ping', { models });
      if (networkWasOffline) console.log('Puente de HEXA conectado.');
      networkWasOffline = false;
      const heartbeat = setInterval(() => post('ping', { models }).catch(() => {}), 14000);
      try {
        if (models.length) await runOne({ post, runners, models });
      } finally { clearInterval(heartbeat); }
    } catch {
      if (!networkWasOffline) console.error('Sin conexión con el puente de HEXA; reintento de conexión, no del guion.');
      networkWasOffline = true;
    }
    if (!exiting) await pause(networkWasOffline ? 20000 : 7500);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(e => { console.error(e.message); process.exitCode = 1; });
}
