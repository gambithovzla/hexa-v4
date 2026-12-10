import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { MODELS, PROVIDER_ERRORS, modelIds, scriptRequest, scriptResult } from '../services/studio-scripts/contract.js';
import { studioStore } from '../services/studio-scripts/store.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function createStudioScriptsRouter({ pool, verifyToken, env = process.env }) {
  const router = Router();
  const ownerId = env.HEXA_STUDIO_OWNER_ID?.trim();
  const ownerEmail = env.HEXA_STUDIO_OWNER_EMAIL?.trim().toLowerCase();
  const key = env.HEXA_STUDIO_BRIDGE_KEY;
  const configured = Boolean(ownerId || /^[^\s@]+@[^\s@]+$/.test(ownerEmail ?? '')) && /^[0-9a-f]{64}$/i.test(key ?? '');
  const resolveOwner = async () => {
    if (ownerId) {
      const { rows } = await pool.query('SELECT is_admin FROM users WHERE id = $1', [ownerId]);
      return rows[0]?.is_admin === true ? ownerId : null;
    }
    const { rows } = await pool.query(
      'SELECT id FROM users WHERE lower(email) = $1 AND is_admin IS TRUE AND email_verified IS TRUE LIMIT 2',
      [ownerEmail],
    );
    return rows.length === 1 ? rows[0].id : null;
  };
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
    const resolved = await resolveOwner();
    if (!resolved || req.user?.id !== resolved) return res.status(403).json({ error: 'El generador está reservado a la cuenta editorial.' });
    req.studioScriptStore = studioStore(pool, resolved);
    next();
  });
  const worker = wrap(async (req, res, next) => {
    if (!configured) return res.sendStatus(503);
    const match = /^Bearer ([0-9a-f]{64})$/i.exec(req.get('authorization') ?? '');
    if (!match || !timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(match[1], 'hex'))) return res.sendStatus(401);
    const resolved = await resolveOwner();
    if (!resolved) return res.sendStatus(403);
    req.studioScriptStore = studioStore(pool, resolved);
    next();
  });

  router.get('/models', verifyToken, owner, wrap(async (req, res) => {
    const active = await req.studioScriptStore.models();
    res.json({ online: active !== null, models: Object.entries(MODELS).map(([id, def]) => ({
      id, label: def.label, enabled: active?.includes(id) ?? false,
    })) });
  }));
  router.post('/jobs', verifyToken, owner, wrap(async (req, res) => {
    let input;
    try { input = scriptRequest(req.body); } catch (err) { return res.status(400).json({ error: err.message }); }
    const active = await req.studioScriptStore.models();
    if (!active) return res.status(503).json({ error: 'El Panteón no está conectado. No se creó la solicitud.' });
    if (!active.includes(input.model)) return res.status(409).json({ error: PROVIDER_ERRORS.model_unavailable });
    const job = await req.studioScriptStore.create(input);
    if (!job) return res.status(429).json({ error: 'Ya hay un guion en curso o llegaste al límite temporal. No se creó otra solicitud.' });
    res.status(202).json(job);
  }));
  router.get('/jobs/:id', verifyToken, owner, wrap(async (req, res) => {
    const job = UUID.test(req.params.id) ? await req.studioScriptStore.get(req.params.id) : null;
    if (!job) return res.sendStatus(404);
    res.json({ ...job, error: job.error ? PROVIDER_ERRORS[job.error] || PROVIDER_ERRORS.provider_error : null });
  }));

  router.post('/worker/ping', worker, wrap(async (req, res) => {
    await req.studioScriptStore.ping(modelIds(req.body?.models));
    if (Date.now() - lastPurge > 3600000) {
      lastPurge = Date.now();
      await req.studioScriptStore.purge();
    }
    res.sendStatus(204);
  }));
  router.post('/worker/claim', worker, wrap(async (req, res) => {
    res.json({ job: await req.studioScriptStore.claim(modelIds(req.body?.models)) });
  }));
  router.post('/worker/finish', worker, wrap(async (req, res) => {
    const { id, lease, result, error } = req.body ?? {};
    if (typeof id !== 'string' || !UUID.test(id) || typeof lease !== 'string' || !UUID.test(lease)) return res.sendStatus(400);
    let output;
    let failure = typeof error === 'string' && Object.hasOwn(PROVIDER_ERRORS, error) ? error : null;
    if (!failure) {
      try { output = scriptResult(result); } catch { failure = 'invalid_output'; }
    }
    const completed = await req.studioScriptStore.finish(id, lease, output, failure);
    res.sendStatus(completed ? 204 : 409);
  }));
  return router;
}
