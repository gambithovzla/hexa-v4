import { once } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createStudioScriptsRouter } from './studio-scripts.js';

test('the configured email restricts studio and worker to a single verified administrator', async t => {
  let rows = [{ id: 'owner' }];
  const selected = [];
  const pool = { async query(sql, parameters) {
    if (sql.includes('lower(email)')) {
      assert.match(sql, /is_admin IS TRUE AND email_verified IS TRUE/);
      assert.deepEqual(parameters, ['owner@example.test']);
      selected.push('checked');
      return { rows };
    }
    assert.equal(parameters[0], 'owner');
    if (sql.includes('SELECT model_ids')) return { rows: [{ model_ids: ['chatgpt'] }] };
    if (sql.includes('INSERT INTO studio_script_workers') || sql.includes('DELETE FROM studio_script_jobs')) return {};
    throw new Error('Unexpected query');
  }};
  const key = 'a'.repeat(64);
  const app = express();
  app.use(express.json());
  app.use(createStudioScriptsRouter({
    pool,
    verifyToken(req, res, next) {
      const id = req.get('x-test-actor');
      if (!id) return res.sendStatus(401);
      req.user = { id };
      next();
    },
    env: { HEXA_STUDIO_OWNER_EMAIL: ' OWNER@example.test ', HEXA_STUDIO_BRIDGE_KEY: key },
  }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const models = (id) => fetch(base + '/models', { headers: id ? { 'x-test-actor': id } : {} });
  const ping = (provided) => fetch(base + '/worker/ping', {
    method: 'POST', headers: { authorization: 'Bearer ' + provided, 'content-type': 'application/json' },
    body: JSON.stringify({ models: ['chatgpt'] }),
  });
  assert.equal((await models()).status, 401);
  assert.equal((await ping('b'.repeat(64))).status, 401);
  assert.equal(selected.length, 0);
  assert.equal((await models('other-admin')).status, 403);
  const response = await models('owner');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).models.filter(model => model.enabled).map(model => model.id), ['chatgpt']);
  assert.equal((await ping(key)).status, 204);
  rows = [];
  assert.equal((await models('owner')).status, 403);
  assert.equal((await ping(key)).status, 403);
  rows = [{ id:'owner' }, { id:'duplicate' }];
  assert.equal((await models('owner')).status, 403);
  assert.equal((await ping(key)).status, 403);
});
