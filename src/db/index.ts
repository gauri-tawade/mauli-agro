import { drizzle } from 'drizzle-orm/node-postgres';
import { Client, Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _rateNotifyClient: Client | undefined;
  var _rateNotifyListeners: Set<(payload: string) => void> | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    console.log({
  SQL_HOST: process.env.SQL_HOST,
  SQL_USER: process.env.SQL_USER,
  SQL_PASSWORD: process.env.SQL_PASSWORD,
  SQL_DB_NAME: process.env.SQL_DB_NAME,
});
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });

// Lazy PostgreSQL LISTEN/NOTIFY subscriber for real-time live rate broadcasts.
// Never connects eagerly at module load; activates on demand when WS/API traffic arrives.
let listenerInitializing = false;

export function registerRateNotifyCallback(cb: (payload: string) => void) {
  if (!global._rateNotifyListeners) {
    global._rateNotifyListeners = new Set();
  }
  global._rateNotifyListeners.add(cb);
}

export async function ensureRateNotifyListener(): Promise<void> {
  if (global._rateNotifyClient || listenerInitializing) return;
  if (!process.env.SQL_HOST || !process.env.SQL_USER || !process.env.SQL_DB_NAME) return;

  listenerInitializing = true;
  try {
    const client = new Client({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      connectionTimeoutMillis: 15000,
    });

    client.on('error', (err) => {
      console.error('PostgreSQL LISTEN client error:', err);
      global._rateNotifyClient = undefined;
    });

    client.on('end', () => {
      global._rateNotifyClient = undefined;
    });

    client.on('notification', (msg) => {
      if (msg.channel === 'live_rate_changes' && msg.payload && global._rateNotifyListeners) {
        for (const listener of global._rateNotifyListeners) {
          try {
            listener(msg.payload);
          } catch (err) {
            console.error('Rate notification handler error:', err);
          }
        }
      }
    });

    await client.connect();
    await client.query('LISTEN live_rate_changes');
    global._rateNotifyClient = client;
  } catch (err) {
    console.error('Failed to attach PostgreSQL LISTEN live_rate_changes:', err);
  } finally {
    listenerInitializing = false;
  }
}

export async function notifyLiveRateChange(payload: Record<string, unknown>): Promise<void> {
  try {
    const serialized = JSON.stringify(payload).slice(0, 7500);
    await pool.query('SELECT pg_notify($1, $2)', ['live_rate_changes', serialized]);
  } catch (err) {
    console.error('pg_notify live_rate_changes failed:', err);
  }
}
