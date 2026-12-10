import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { MODELS, PROVIDER_ERRORS, modelIds, scriptRequest, scriptResult } from '../services/studio-scripts/contract.js';
import { studioStore } from '../services/studio-scripts/store.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function createStudioScriptsRouter({ pool, verifyToken, env = process.env }) {
  const router = Router();
  const ownerId = env.HEXA_STUDIO_OWNER_ID;
  const key = env.HEXA_STUDIO_BRIDGE_KEY;
  const configured = typeof ownerId === 'string' && ownerId.length > 0 && /^[0-9a-f]{64}$/i.test(key ?? '');
  const store = studioStore(pool, ownerId);
  let lastPurge = 0;

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(() => {
    res.status(503).json({ error: 'No se pudo comunicar con el generador de HEXA.' });
  });
  const owner = wrap(async (req, res, next) => {
    if (!configured) return res.status(503).json({ error: 'El puente del Panteón todavía no está configurado.' });
    if (req.user?.id !== ownerId) return res.status(403).json({ error: 'El generador está reservado a la cuenta editorial.' });
    const { rows } = await pool.query('SELECT is_admin FROM users WHERE id = $1', [ownerId]);
    if (rows[0]?.is_admin !== true) return res.status(403).json({ error: 'Necesitas sesión de administrador.' });
    next();
  });
  const worker = (req, res, next) => {
    if (!configured) return res.sendStatus(503);
    const match = /^Bearer ([0-9a-f]{64})$/i.exec(req.get('authorization') ?? '');
    if (!match || !timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(match[1], 'hex'))) return res.sendStatus(401);
    next();
  };

  router.get('/models', verifyToken, owner, wrap(async (_req, res) => {
    const active = await store.models();
    res.json({ online: active !== null, models: Object.entries(MODELS).map(([id, def]) => ({
      id, label: def.label, enabled: active?.includes(id) ?? false,
    })) });
  }));
  router.post('/jobs', verifyToken, owner, wrap(async (req, res) => {
    let input;
    try { input = scriptRequest(req.body); } catch (err) { return res.status(400).json({ error: err.message }); }
    const active = await store.models();
    if (!active) return res.status(503).json({ error: 'El Panteón no está conectado. No se creó la solicitud.' });
    if (!active.includes(input.model)) return res.status(409).json({ error: PROVIDER_ERRORS.model_unavailable });
    const job = await store.create(input);
    if (!job) return res.status(429).json({ error: 'Ya hay un guion en curso o llegaste al límite temporal. No se creó otra solicitud.' });
    res.status(202).json(job);
  }));
  router.get('/jobs/:id', verifyToken, owner, wrap(async (req, res) => {
    const job = UUID.test(req.params.id) ? await store.get(req.params.id) : null;
    if (!job) return res.sendStatus(404);
    res.json({ ...job, error: job.error ? PROVIDER_ERRORS[job.error] || PROVIDER_ERRORS.provider_error : null });
  }));

  router.post('/worker/ping', worker, wrap(async (req, res) => {
    await store.ping(modelIds(req.body?.models));
    if (Date.now() - lastPurge > 3600000) {
      lastPurge = Date.now();
      await store.purge();
    }
    res.sendStatus(204);
  }));
  router.post('/worker/claim', worker, wrap(async (req, res) => {
    res.json({ job: await store.claim(modelIds(req.body?.models)) });
  }));
  router.post('/worker/finish', worker, wrap(async (req, res) => {
    const { id, lease, result, error } = req.body ?? {};
    if (typeof id !== 'string' || !UUID.test(id) || typeof lease !== 'string' || !UUID.test(lease)) return res.sendStatus(400);
    let output;
    let failure = typeof error === 'string' && Object.hasOwn(PROVIDER_ERRORS, error) ? error : null;
    if (!failure) {
      try { output = scriptResult(result); } catch { failure = 'invalid_output'; }
    }
    const completed = await store.finish(id, lease, output, failure);
    res.sendStatus(completed ? 204 : 409);
  }));
  return router;
}
