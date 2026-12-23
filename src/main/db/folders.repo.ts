import type { Database as BetterSqlite3Database, Statement } from 'better-sqlite3'
import type { Folder } from '../../shared/types'
import {
  validateFolderCreate,
  validateFolderRename,
  validatePositiveIntId
} from '../../shared/validators'
import { CryptoVault, VaultLockedError } from '../security/crypto-vault'

interface FolderRow {
  id: number
  name: string
  created_at: number
  updated_at: number
}

export class FoldersRepository {
  private readonly vault: CryptoVault
  private readonly stmtListAll: Statement<[], FolderRow>
  private readonly stmtCreate: Statement<{ name: string; now: number }, FolderRow>
  private readonly stmtRename: Statement<{ id: number; name: string; now: number }, FolderRow>
  private readonly stmtDeleteById: Statement<{ id: number }>
  private readonly stmtClearAll: Statement<[]>

  constructor(db: BetterSqlite3Database, vault: CryptoVault) {
    this.vault = vault

    this.stmtListAll = db.prepare<[], FolderRow>(`
      SELECT id, name, created_at, updated_at
      FROM folders
      ORDER BY created_at ASC, id ASC
    `)

    this.stmtCreate = db.prepare<{ name: string; now: number }, FolderRow>(`
      INSERT INTO folders (name, created_at, updated_at)
      VALUES (@name, @now, @now)
      RETURNING id, name, created_at, updated_at
    `)

    this.stmtRename = db.prepare<{ id: number; name: string; now: number }, FolderRow>(`
      UPDATE folders
      SET name = @name, updated_at = @now
      WHERE id = @id
      RETURNING id, name, created_at, updated_at
    `)

    this.stmtDeleteById = db.prepare<{ id: number }>(`
      DELETE FROM folders
      WHERE id = @id
    `)

    this.stmtClearAll = db.prepare<[]>(`
      DELETE FROM folders
    `)
  }

  private assertUnlocked(): void {
    if (!this.vault.isUnlocked()) {
      throw new VaultLockedError()
    }
  }

  private tryDecryptRow(row: FolderRow): Folder | null {
    try {
      const name = this.vault.decryptText(row.name)
      return {
        id: row.id,
        name,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    } catch (err) {
      console.error(`[FoldersRepository] Failed to decrypt folder id=${row.id}:`, err)
      return null
    }
  }

  listFolders(): Folder[] {
    this.assertUnlocked()
    const rows = this.stmtListAll.all()
    const folders: Folder[] = []
    for (const row of rows) {
      const decrypted = this.tryDecryptRow(row)
      if (decrypted) {
        folders.push(decrypted)
      }
    }
    return folders
  }

  createFolder(rawName: string, now: number = Date.now()): Folder | null {
    this.assertUnlocked()
    const { name } = validateFolderCreate({ name: rawName })

    try {
      const encryptedName = this.vault.encryptText(name)
      const row = this.stmtCreate.get({ name: encryptedName, now })
      return row
        ? {
            id: row.id,
            name,
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }
        : null
    } catch (err) {
      console.error('[FoldersRepository] Failed to create folder:', err)
      return null
    }
  }

  renameFolder(rawId: number, rawName: string, now: number = Date.now()): Folder | null {
    this.assertUnlocked()
    const { id, name } = validateFolderRename({ id: rawId, name: rawName })

    try {
      const encryptedName = this.vault.encryptText(name)
      const row = this.stmtRename.get({ id, name: encryptedName, now })
      return row
        ? {
            id: row.id,
            name,
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }
        : null
    } catch (err) {
      console.error('[FoldersRepository] Failed to rename folder:', err)
      return null
    }
  }

  /**
   * Deletes a folder. Foreign key `ON DELETE SET NULL` on `clips.folder_id`
   * keeps all clips intact and moves them back to uncategorized.
   */
  deleteFolder(rawId: number): boolean {
    this.assertUnlocked()
    const { id } = validatePositiveIntId({ id: rawId })

    try {
      const info = this.stmtDeleteById.run({ id })
      return info.changes > 0
    } catch (err) {
      console.error('[FoldersRepository] Failed to delete folder:', err)
      return false
    }
  }

  clearAllFolders(): number {
    try {
      const info = this.stmtClearAll.run()
      return info.changes
    } catch (err) {
      console.error('[FoldersRepository] Failed to clear folders:', err)
      return 0
    }
  }
}
