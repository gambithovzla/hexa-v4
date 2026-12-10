import { randomUUID } from 'node:crypto';

export const STUDIO_SQL = `
  CREATE TABLE IF NOT EXISTS studio_script_jobs (
    id UUID PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    model TEXT NOT NULL,
    payload JSONB,
    state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','done','failed')),
    lease UUID,
    result JSONB,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + interval '3 minutes'
  );
  CREATE UNIQUE INDEX IF NOT EXISTS studio_script_open_per_owner
    ON studio_script_jobs(owner_id) WHERE state IN ('queued','running');
  CREATE INDEX IF NOT EXISTS studio_script_owner_created
    ON studio_script_jobs(owner_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS studio_script_workers (
    owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    model_ids TEXT[] NOT NULL,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

export function studioStore(db, ownerId) {
  const expire = () => db.query(`
    UPDATE studio_script_jobs SET state = 'failed', payload = NULL, lease = NULL, error = 'timeout'
    WHERE owner_id = $1 AND state IN ('queued','running') AND expires_at <= NOW()
  `, [ownerId]);
  return {
    async models() {
      const { rows } = await db.query(`
        SELECT model_ids FROM studio_script_workers
        WHERE owner_id = $1 AND seen_at > NOW() - interval '40 seconds'
      `, [ownerId]);
      return rows[0]?.model_ids ?? null;
    },
    async ping(models) {
      await db.query(`
        INSERT INTO studio_script_workers(owner_id, model_ids) VALUES ($1, $2)
        ON CONFLICT (owner_id) DO UPDATE SET model_ids = EXCLUDED.model_ids, seen_at = NOW()
      `, [ownerId, models]);
    },
    async create(input) {
      await expire();
      const { rows } = await db.query(`
        INSERT INTO studio_script_jobs(id, owner_id, model, payload)
        SELECT $1, $2, $3, $4::jsonb
        WHERE (SELECT count(*) FROM studio_script_jobs
          WHERE owner_id = $2 AND created_at > NOW() - interval '1 hour') < 20
        ON CONFLICT DO NOTHING RETURNING id, state
      `, [randomUUID(), ownerId, input.model, JSON.stringify(input)]);
      return rows[0] ?? null;
    },
    async get(id) {
      await expire();
      const { rows } = await db.query(`
        SELECT id, model, state, result, error FROM studio_script_jobs
        WHERE id = $1 AND owner_id = $2 AND created_at > NOW() - interval '24 hours'
      `, [id, ownerId]);
      return rows[0] ?? null;
    },
    async claim(models) {
      await expire();
      // Only one worker can reserve a job. Expired jobs fail instead of being rerun.
      const { rows } = await db.query(`
        WITH next_job AS (
          SELECT id FROM studio_script_jobs
          WHERE owner_id = $1 AND state = 'queued' AND expires_at > NOW()
            AND model = ANY($2::text[])
            AND EXISTS (SELECT 1 FROM users WHERE id = $1 AND is_admin IS TRUE)
          ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED
        )
        UPDATE studio_script_jobs AS jobs
        SET state = 'running', lease = $3, expires_at = NOW() + interval '4 minutes'
        FROM next_job WHERE jobs.id = next_job.id
        RETURNING jobs.id, jobs.lease, jobs.payload AS input
      `, [ownerId, models, randomUUID()]);
      return rows[0] ?? null;
    },
    async finish(id, lease, result, error) {
      const { rowCount } = await db.query(`
        UPDATE studio_script_jobs
        SET state = $4, result = $5, error = $6, lease = NULL, payload = NULL
        WHERE owner_id = $1 AND id = $2 AND lease = $3 AND state = 'running' AND expires_at > NOW()
      `, [ownerId, id, lease, error ? 'failed' : 'done', result ? JSON.stringify(result) : null, error]);
      return rowCount > 0;
    },
    async purge() {
      await db.query("DELETE FROM studio_script_jobs WHERE owner_id = $1 AND created_at <= NOW() - interval '24 hours'", [ownerId]);
    },
  };
}
