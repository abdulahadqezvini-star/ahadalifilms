// The part of @netlify/blobs this site uses, stored in D1.
// A D1 row holds at most 2 MB, so values are split into 1 MB parts.
import { env } from 'cloudflare:workers';

const PART = 1_000_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBytes = value =>
  typeof value === 'string' ? encoder.encode(value) : new Uint8Array(value);

async function read(store, key) {
  const { results } = await env.DB.prepare(
    'SELECT b.etag, c.data FROM blobs b JOIN chunks c ON c.store=b.store AND c.key=b.key ' +
    'WHERE b.store=?1 AND b.key=?2 ORDER BY c.part').bind(store, key).all();
  if (!results.length) return null;
  const parts = results.map(row => new Uint8Array(row.data));
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { bytes.set(p, at); at += p.length; }
  return { etag: results[0].etag, bytes };
}

function decode(bytes, type) {
  if (type === 'arrayBuffer') return bytes.buffer;
  const text = decoder.decode(bytes);
  return type === 'json' ? JSON.parse(text) : text;
}

// One D1 batch is one transaction. Parts are written only if this call's etag
// won the row, so a refused conditional write changes nothing.
async function write(store, key, value, { onlyIfNew, onlyIfMatch } = {}) {
  const bytes = toBytes(value);
  const etag = crypto.randomUUID();
  const db = env.DB;
  const head = onlyIfMatch !== undefined
    ? db.prepare('UPDATE blobs SET etag=?3 WHERE store=?1 AND key=?2 AND etag=?4').bind(store, key, etag, onlyIfMatch)
    : db.prepare('INSERT INTO blobs (store,key,etag) VALUES (?1,?2,?3) ON CONFLICT (store,key) DO ' +
        (onlyIfNew ? 'NOTHING' : 'UPDATE SET etag=excluded.etag')).bind(store, key, etag);
  const won = 'EXISTS (SELECT 1 FROM blobs WHERE store=?1 AND key=?2 AND etag=?3)';
  const statements = [head,
    db.prepare('DELETE FROM chunks WHERE store=?1 AND key=?2 AND ' + won).bind(store, key, etag)];
  for (let part = 0, at = 0; part === 0 || at < bytes.length; part++, at += PART) {
    statements.push(db.prepare('INSERT INTO chunks (store,key,part,data) SELECT ?1,?2,?4,?5 WHERE ' + won)
      .bind(store, key, etag, part, bytes.slice(at, at + PART)));
  }
  const [result] = await db.batch(statements);
  const modified = result.meta.changes > 0;
  return modified ? { modified, etag } : { modified };
}

export function getStore(options) {
  const store = typeof options === 'string' ? options : options.name;
  return {
    async get(key, { type } = {}) {
      const found = await read(store, key);
      return found && decode(found.bytes, type);
    },
    async getWithMetadata(key, { type } = {}) {
      const found = await read(store, key);
      return found && { data: decode(found.bytes, type), etag: found.etag, metadata: {} };
    },
    set: (key, value, conditions) => write(store, key, value, conditions),
    setJSON: (key, value, conditions) => write(store, key, JSON.stringify(value), conditions),
    async delete(key) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM chunks WHERE store=?1 AND key=?2').bind(store, key),
        env.DB.prepare('DELETE FROM blobs WHERE store=?1 AND key=?2').bind(store, key),
      ]);
    },
    list({ prefix = '', paginate } = {}) {
      const query = async () => {
        const { results } = await env.DB.prepare(
          'SELECT key FROM blobs WHERE store=?1 AND key>=?2 AND key<?3 ORDER BY key')
          .bind(store, prefix, prefix + '\uffff').all();
        return { blobs: results.map(({ key }) => ({ key })), directories: [] };
      };
      if (!paginate) return query();
      return (async function* () { yield await query(); })();
    },
  };
}

export const getDeployStore = getStore;
