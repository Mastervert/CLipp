import fs from 'node:fs'
import path from 'node:path'
import Database, { type Database as BetterSqlite3Database } from 'better-sqlite3'
import { app } from 'electron'

let dbInstance: BetterSqlite3Database | null = null

export const SCHEMA_VERSION = 3

const SETTINGS_TABLE_BODY_SQL = `
  key        TEXT    PRIMARY KEY NOT NULL,
  value      TEXT    NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (
    (key = 'retention_days'       AND value IN ('1', '3', '7', '14', '30')) OR
    (key = 'pause_capture'        AND value IN ('true', 'false')) OR
    (key = 'hide_on_fullscreen'   AND value IN ('true', 'false')) OR
    (key = 'auto_paste_on_select' AND value IN ('true', 'false')) OR
    (key = 'widget_position'      AND length(value) <= 512) OR
    (key = 'vault_salt'           AND length(value) = 32) OR
    (key = 'vault_verifier'       AND length(value) = 64) OR
    (key = 'theme'                AND value IN ('light', 'dark', 'system')) OR
    (key = 'launch_at_login'      AND value IN ('true', 'false')) OR
    (key = 'auto_lock_minutes'    AND value IN ('0', '15', '30', '60')) OR
    (key = 'lock_on_sleep'        AND value IN ('true', 'false')) OR
    (key = 'quick_select_style'   AND value IN ('off', 'direct', 'alt', 'ctrl')) OR
    (key = 'quick_select_min'     AND CAST(value AS INTEGER) BETWEEN 1 AND 99 AND CAST(CAST(value AS INTEGER) AS TEXT) = value) OR
    (key = 'quick_select_max'     AND CAST(value AS INTEGER) BETWEEN 1 AND 99 AND CAST(CAST(value AS INTEGER) AS TEXT) = value)
  )
`

const FOLDERS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS folders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 4096),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
`

/**
 * Full v3 schema for fresh installations.
 * - `clips.content` ceiling (8,388,608 chars) accommodates AES-256-GCM hex ciphertext for up to 1,048,576-char plaintexts.
 * - `clips.title` stores AES-256-GCM encrypted custom heading (<= 120-char plaintext) or NULL.
 * - `clips.folder_id` references `folders(id)` with `ON DELETE SET NULL` so deleting a folder preserves clips.
 */
const SCHEMA_SQL = `
${FOLDERS_TABLE_SQL}

CREATE TABLE IF NOT EXISTS clips (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  content      TEXT    NOT NULL CHECK (length(trim(content)) > 0 AND length(content) <= 8388608),
  content_hash TEXT    NOT NULL UNIQUE CHECK (length(content_hash) = 64),
  title        TEXT    DEFAULT NULL CHECK (title IS NULL OR (length(trim(title)) > 0 AND length(title) <= 4096)),
  folder_id    INTEGER DEFAULT NULL REFERENCES folders(id) ON DELETE SET NULL,
  type         TEXT    NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'link')),
  is_pinned    INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
  copy_count   INTEGER NOT NULL DEFAULT 1 CHECK (copy_count >= 1),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_clips_updated_at     ON clips (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_pinned_updated ON clips (is_pinned, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_type_updated   ON clips (type, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_most_used      ON clips (copy_count DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_folder_id      ON clips (folder_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS settings (
${SETTINGS_TABLE_BODY_SQL}
) STRICT;
`

const DEFAULT_SETTINGS_SEED: ReadonlyArray<readonly [string, string]> = [
  ['retention_days', '7'],
  ['pause_capture', 'false'],
  ['hide_on_fullscreen', 'true'],
  ['auto_paste_on_select', 'false'],
  ['theme', 'light'],
  ['launch_at_login', 'true'],
  ['auto_lock_minutes', '0'],
  ['lock_on_sleep', 'true'],
  ['quick_select_style', 'direct'],
  ['quick_select_min', '1'],
  ['quick_select_max', '9'],
  ['widget_position', '{"edge":"right","yRatio":0.5,"displayId":null}']
]

function hasTable(db: BetterSqlite3Database, tableName: string): boolean {
  const row = db
    .prepare<{ name: string }, { name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = @name`
    )
    .get({ name: tableName })
  return Boolean(row)
}

function getColumnNames(db: BetterSqlite3Database, tableName: string): Set<string> {
  const rows = db.prepare<[], { name: string }>(`PRAGMA table_info(${tableName})`).all()
  return new Set(rows.map((r) => r.name))
}

/**
 * Safely migrates v2 -> v3 in-place while preserving ALL existing encrypted clips,
 * vault_salt, vault_verifier, and user settings.
 */
function migrateV2ToV3(db: BetterSqlite3Database): void {
  // 1. Create folders table
  db.exec(FOLDERS_TABLE_SQL)

  // 2. Rebuild settings table with expanded v3 CHECK constraint, preserving all rows (including vault_salt/vault_verifier)
  if (hasTable(db, 'settings')) {
    db.exec(`
      CREATE TABLE settings_v3 (
        ${SETTINGS_TABLE_BODY_SQL}
      ) STRICT;
      INSERT INTO settings_v3 (key, value, updated_at)
      SELECT key, value, updated_at FROM settings;
      DROP TABLE settings;
      ALTER TABLE settings_v3 RENAME TO settings;
    `)
  } else {
    db.exec(`CREATE TABLE settings (${SETTINGS_TABLE_BODY_SQL}) STRICT;`)
  }

  // 3. Add title and folder_id columns to clips in-place without losing any encrypted clips
  if (hasTable(db, 'clips')) {
    const clipCols = getColumnNames(db, 'clips')
    if (!clipCols.has('title')) {
      db.exec(
        `ALTER TABLE clips ADD COLUMN title TEXT DEFAULT NULL CHECK (title IS NULL OR (length(trim(title)) > 0 AND length(title) <= 4096));`
      )
    }
    if (!clipCols.has('folder_id')) {
      db.exec(
        `ALTER TABLE clips ADD COLUMN folder_id INTEGER DEFAULT NULL REFERENCES folders(id) ON DELETE SET NULL;`
      )
    }
    db.exec(`CREATE INDEX IF NOT EXISTS idx_clips_folder_id ON clips (folder_id, updated_at DESC);`)
  } else {
    db.exec(SCHEMA_SQL)
  }
}

export function migrateDatabaseIfNeeded(db: BetterSqlite3Database): void {
  const currentVersion = db.pragma('user_version', { simple: true }) as number
  if (currentVersion >= SCHEMA_VERSION) {
    return
  }

  // PRAGMA foreign_keys cannot be toggled inside an active transaction
  db.pragma('foreign_keys = OFF')

  try {
    const runMigrationTx = db.transaction(() => {
      if (currentVersion === 2) {
        migrateV2ToV3(db)
      } else if (currentVersion < 2 && hasTable(db, 'settings')) {
        // Legacy pre-vault v0/v1 table upgrade
        const existingSettings = db
          .prepare<[], { key: string; value: string; updated_at: number }>(
            `SELECT key, value, updated_at FROM settings`
          )
          .all()

        db.exec(`
          DROP TABLE IF EXISTS clips;
          DROP TABLE IF EXISTS folders;
          DROP TABLE IF EXISTS settings;
        `)
        db.exec(SCHEMA_SQL)

        const restoreStmt = db.prepare<{ key: string; value: string; updated_at: number }>(
          `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (@key, @value, @updated_at)`
        )
        for (const row of existingSettings) {
          restoreStmt.run(row)
        }
      } else {
        db.exec(SCHEMA_SQL)
      }

      db.pragma(`user_version = ${SCHEMA_VERSION}`)
    })

    runMigrationTx()
  } finally {
    db.pragma('foreign_keys = ON')
  }
}

export function seedDefaultSettings(db: BetterSqlite3Database): void {
  const seedTx = db.transaction(() => {
    const seedStmt = db.prepare<{ key: string; value: string; updatedAt: number }>(
      `INSERT OR IGNORE INTO settings (key, value, updated_at)
       VALUES (@key, @value, @updatedAt)`
    )

    const now = Date.now()
    for (const [key, value] of DEFAULT_SETTINGS_SEED) {
      seedStmt.run({ key, value, updatedAt: now })
    }
  })

  seedTx()
}

export function initDatabase(customDbPath?: string): BetterSqlite3Database {
  if (dbInstance && !customDbPath) {
    return dbInstance
  }

  const resolvedPath = customDbPath ?? path.join(app.getPath('userData'), 'clipp.db')
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true })

  const db = new Database(resolvedPath)

  // Performance and concurrency pragmas
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')

  migrateDatabaseIfNeeded(db)
  db.exec(SCHEMA_SQL)
  seedDefaultSettings(db)

  if (!customDbPath) {
    dbInstance = db
  }

  return db
}

export function getDatabase(): BetterSqlite3Database {
  if (!dbInstance) {
    throw new Error('SQLite database has not been initialized yet. Call initDatabase() first.')
  }
  return dbInstance
}

export function closeDatabase(): void {
  if (dbInstance) {
    try {
      dbInstance.close()
    } catch (err) {
      console.error('[Database] Error while closing SQLite connection:', err)
    } finally {
      dbInstance = null
    }
  }
}
