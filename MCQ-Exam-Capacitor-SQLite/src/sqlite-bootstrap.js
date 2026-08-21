import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

const DB_NAME = 'mcq_exam';
const DB_VERSION = 1;
const KEY_PREFIX = 'mcqkv:';

let sqlite;
let db;
let readyResolve;
let readyReject;
window.MCQSQLiteReady = new Promise((resolve, reject) => {
  readyResolve = resolve;
  readyReject = reject;
});

function safeJson(value) {
  try { return JSON.parse(value); } catch { return value; }
}

async function openDatabase() {
  sqlite = new SQLiteConnection(CapacitorSQLite);
  const consistency = await sqlite.checkConnectionsConsistency();
  const exists = (await sqlite.isConnection(DB_NAME, false)).result;
  if (consistency.result && exists) {
    db = await sqlite.retrieveConnection(DB_NAME, false);
  } else {
    db = await sqlite.createConnection(DB_NAME, false, 'no-encryption', DB_VERSION, false);
  }
  await db.open();
  await db.execute(`
    CREATE TABLE IF NOT EXISTS app_kv (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS results (
      id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attempts (
      username TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
}

async function queryValue(key) {
  const res = await db.query('SELECT value FROM app_kv WHERE key = ?', [key]);
  return res.values?.[0]?.value ?? null;
}

async function setValue(key, value) {
  await db.run(
    'INSERT OR REPLACE INTO app_kv(key,value,updated_at) VALUES (?,?,?)',
    [key, value, Date.now()]
  );
}

async function hydrateCache() {
  const res = await db.query('SELECT key,value FROM app_kv');
  const rows = res.values || [];
  if (!rows.length) {
    // First run: preserve any existing browser cache by importing it into SQLite.
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const value = localStorage.getItem(key);
      if (value != null) await setValue(key, value);
    }
    return;
  }

  // SQLite is authoritative when it contains data.
  for (const row of rows) {
    if (row.key && row.value != null) {
      localStorage.setItem(row.key, row.value);
    }
  }
}

function installWriteThrough() {
  const proto = Storage.prototype;
  const originalSet = proto.setItem;
  const originalRemove = proto.removeItem;
  const originalClear = proto.clear;
  let ready = false;
  window.__mcqSqliteWriteThrough = { set: originalSet, remove: originalRemove, clear: originalClear };

  proto.setItem = function(key, value) {
    originalSet.call(this, key, value);
    if (ready && db && !String(key).startsWith('__sqlite_internal__')) {
      setValue(String(key), String(value)).catch(e => console.warn('SQLite write failed:', e));
    }
  };
  proto.removeItem = function(key) {
    originalRemove.call(this, key);
    if (ready && db) {
      db.run('DELETE FROM app_kv WHERE key = ?', [String(key)]).catch(e => console.warn('SQLite delete failed:', e));
    }
  };
  proto.clear = function() {
    originalClear.call(this);
    if (ready && db) {
      db.execute('DELETE FROM app_kv').catch(e => console.warn('SQLite clear failed:', e));
    }
  };
  return () => { ready = true; };
}

async function normalizeTablesFromKeys() {
  const map = {
    'offline_mcq_qs_v1': 'questions',
    'offline_mcq_users_v1': 'users',
    'offline_mcq_results_v1': 'results',
    'offline_mcq_attempt_locks_v1': 'attempts'
  };
  for (const [key, table] of Object.entries(map)) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const data = safeJson(raw);
    if (table === 'attempts' && data && typeof data === 'object') {
      for (const [username, item] of Object.entries(data)) {
        await db.run(
          'INSERT OR REPLACE INTO attempts(username,data,updated_at) VALUES (?,?,?)',
          [username, JSON.stringify(item), Date.now()]
        );
      }
    } else if (Array.isArray(data)) {
      for (const item of data) {
        if (!item || item.id == null) continue;
        await db.run(
          `INSERT OR REPLACE INTO ${table}(id,data,updated_at) VALUES (?,?,?)`,
          [String(item.id), JSON.stringify(item), Date.now()]
        );
      }
    }
  }

  const settings = localStorage.getItem('offline_mcq_settings_v1');
  if (settings) {
    await db.run(
      'INSERT OR REPLACE INTO settings(id,data,updated_at) VALUES (1,?,?)',
      [settings, Date.now()]
    );
  }
}

async function init() {
  const platform = Capacitor.getPlatform();
  if (platform === 'web') {
    // SQLite is intended for the Android/iOS Capacitor build. In browser preview,
    // keep the existing localStorage fallback so the app remains testable.
    console.info('MCQ SQLite: browser preview uses localStorage fallback.');
    readyResolve(true);
    return;
  }

  try {
    const enableWrites = installWriteThrough();
    await openDatabase();
    await hydrateCache();
    await normalizeTablesFromKeys();
    enableWrites();
    window.MCQSQLite = {
      db,
      sqlite,
      name: DB_NAME,
      async get(key) { return queryValue(key); },
      async set(key, value) { return setValue(key, value); },
      async exportDatabase() {
        return sqlite.exportToJson({ database: DB_NAME });
      }
    };
    console.info('MCQ SQLite database ready:', DB_NAME);
    readyResolve(true);
  } catch (err) {
    console.error('MCQ SQLite initialization failed:', err);
    readyReject(err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
