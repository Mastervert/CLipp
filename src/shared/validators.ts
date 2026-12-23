import {
  AUTO_LOCK_MINUTES_OPTIONS,
  DEFAULT_QUERY_LIMIT,
  MAX_CLIP_LENGTH,
  MAX_CLIP_TITLE_LENGTH,
  MAX_FOLDER_NAME_LENGTH,
  MAX_MASTER_PASSWORD_LENGTH,
  MAX_QUERY_LIMIT,
  MAX_QUICK_SELECT_SLOT,
  MAX_SEARCH_LENGTH,
  MAX_URL_LENGTH,
  MIN_MASTER_PASSWORD_LENGTH,
  MIN_QUICK_SELECT_SLOT,
  QUICK_SELECT_STYLE_OPTIONS,
  RETENTION_DAYS_OPTIONS,
  THEME_OPTIONS,
  type AppTheme,
  type AutoLockMinutes,
  type ClearAllPayload,
  type ClipFilter,
  type ClipIdPayload,
  type ClipRenamePayload,
  type ClipSetFolderPayload,
  type ClipSortBy,
  type ClipType,
  type FolderCreatePayload,
  type FolderRenamePayload,
  type NormalizedClipsQuery,
  type PopoverClosePayload,
  type QuickSelectStyle,
  type RetentionDays,
  type ScreenPointPayload,
  type SettingsUpdatePayload,
  type VaultChangePasswordPayload,
  type VaultPasswordPayload,
  type WidgetPosition
} from './types'

const VALID_FILTERS = new Set<ClipFilter>(['all', 'pinned', 'links', 'text'])
const VALID_SORTS = new Set<ClipSortBy>(['newest', 'most_used'])
const VALID_RETENTION = new Set<number>(RETENTION_DAYS_OPTIONS)
const VALID_THEMES = new Set<string>(THEME_OPTIONS)
const VALID_AUTO_LOCK = new Set<number>(AUTO_LOCK_MINUTES_OPTIONS)
const VALID_QUICK_SELECT_STYLE = new Set<string>(QUICK_SELECT_STYLE_OPTIONS)
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/
const WHITESPACE_REGEX = /\s/
const MIN_SCREEN_COORD = -32_768
const MAX_SCREEN_COORD = 32_768

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Validates clipboard text prior to hashing, encryption, or SQLite storage.
 * Rejects non-strings, empty/whitespace-only copies, and oversized clips (> 1,048,576 chars).
 */
export function validateClipContent(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  if (raw.length === 0 || raw.length > MAX_CLIP_LENGTH) {
    return null
  }
  if (raw.trim().length === 0) {
    return null
  }
  return raw
}

function assertPasswordString(raw: unknown, label: string): string {
  if (typeof raw !== 'string') {
    throw new ValidationError(`${label} must be provided as a string.`)
  }
  if (raw.length < MIN_MASTER_PASSWORD_LENGTH) {
    throw new ValidationError(
      `${label} must be at least ${MIN_MASTER_PASSWORD_LENGTH} characters long.`
    )
  }
  if (raw.length > MAX_MASTER_PASSWORD_LENGTH) {
    throw new ValidationError(`${label} cannot exceed ${MAX_MASTER_PASSWORD_LENGTH} characters.`)
  }
  return raw
}

/**
 * Validates master password payloads for vault setup and unlock.
 * Enforces minimum length >= 6 characters and maximum <= 256 characters.
 */
export function validateMasterPassword(payload: unknown): VaultPasswordPayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Master password payload must be an object.')
  }
  return {
    password: assertPasswordString(payload.password, 'Master password')
  }
}

/**
 * Validates change-password payloads (`{ currentPassword, newPassword }`).
 */
export function validateChangePassword(payload: unknown): VaultChangePasswordPayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Change password payload must be an object.')
  }
  const currentPassword = assertPasswordString(payload.currentPassword, 'Current password')
  const newPassword = assertPasswordString(payload.newPassword, 'New password')
  return { currentPassword, newPassword }
}

/**
 * Parses and validates an external URL strictly allowing only http:// and https:// protocols.
 * Rejects javascript:, file:, ms-msdt:, custom protocols, control chars, and whitespace.
 */
export function parseSafeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_URL_LENGTH) {
    return null
  }
  if (WHITESPACE_REGEX.test(trimmed) || CONTROL_CHAR_REGEX.test(trimmed)) {
    return null
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    if (!parsed.hostname || parsed.hostname.length === 0) {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

export function assertSafeHttpUrl(raw: unknown): string {
  const safeUrl = parseSafeHttpUrl(raw)
  if (!safeUrl) {
    throw new ValidationError(
      'Invalid or disallowed external URL; only http:// and https:// are permitted.'
    )
  }
  return safeUrl
}

/**
 * Classifies clipboard text as 'link' if the entire trimmed text is a valid http/https URL,
 * otherwise 'text'.
 */
export function detectClipType(content: string): ClipType {
  return parseSafeHttpUrl(content) !== null ? 'link' : 'text'
}

export function validatePositiveIntId(payload: unknown): ClipIdPayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected an object payload with a numeric id.')
  }
  const { id } = payload
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
    throw new ValidationError('ID must be a positive safe integer.')
  }
  return { id }
}

export function validateClipRename(payload: unknown): ClipRenamePayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected a clip rename object payload.')
  }
  const { id } = validatePositiveIntId({ id: payload.id })
  const rawTitle = payload.title

  if (rawTitle === null) {
    return { id, title: null }
  }
  if (typeof rawTitle !== 'string') {
    throw new ValidationError('Clip title must be a string or null.')
  }
  const trimmed = rawTitle.trim()
  if (trimmed.length === 0) {
    return { id, title: null }
  }
  if (trimmed.length > MAX_CLIP_TITLE_LENGTH) {
    throw new ValidationError(`Clip title cannot exceed ${MAX_CLIP_TITLE_LENGTH} characters.`)
  }
  return { id, title: trimmed }
}

export function validateClipSetFolder(payload: unknown): ClipSetFolderPayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected a clip folder assignment object payload.')
  }
  const { id } = validatePositiveIntId({ id: payload.id })
  const rawFolderId = payload.folderId
  if (rawFolderId === null) {
    return { id, folderId: null }
  }
  if (typeof rawFolderId !== 'number' || !Number.isSafeInteger(rawFolderId) || rawFolderId <= 0) {
    throw new ValidationError('folderId must be a positive safe integer or null.')
  }
  return { id, folderId: rawFolderId }
}

function assertValidFolderName(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ValidationError('Folder name must be a string.')
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    throw new ValidationError('Folder name cannot be empty.')
  }
  if (trimmed.length > MAX_FOLDER_NAME_LENGTH) {
    throw new ValidationError(`Folder name cannot exceed ${MAX_FOLDER_NAME_LENGTH} characters.`)
  }
  return trimmed
}

export function validateFolderCreate(payload: unknown): FolderCreatePayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected a folder creation object payload.')
  }
  return { name: assertValidFolderName(payload.name) }
}

export function validateFolderRename(payload: unknown): FolderRenamePayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected a folder rename object payload.')
  }
  const { id } = validatePositiveIntId({ id: payload.id })
  const name = assertValidFolderName(payload.name)
  return { id, name }
}

export function validateClipsQuery(payload: unknown): NormalizedClipsQuery {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected a query object payload.')
  }

  const rawSearch = payload.search ?? ''
  if (typeof rawSearch !== 'string') {
    throw new ValidationError('Query search must be a string.')
  }
  const search = rawSearch.trim().slice(0, MAX_SEARCH_LENGTH)

  const filter = payload.filter
  if (typeof filter !== 'string' || !VALID_FILTERS.has(filter as ClipFilter)) {
    throw new ValidationError('Invalid filter: expected one of all, pinned, links, text.')
  }

  const sortBy = payload.sortBy
  if (typeof sortBy !== 'string' || !VALID_SORTS.has(sortBy as ClipSortBy)) {
    throw new ValidationError('Invalid sortBy: expected newest or most_used.')
  }

  let folderId: number | null = null
  if (payload.folderId !== undefined && payload.folderId !== null) {
    if (
      typeof payload.folderId !== 'number' ||
      !Number.isSafeInteger(payload.folderId) ||
      payload.folderId <= 0
    ) {
      throw new ValidationError('Query folderId must be a positive safe integer or null.')
    }
    folderId = payload.folderId
  }

  let limit = DEFAULT_QUERY_LIMIT
  if (payload.limit !== undefined) {
    if (
      typeof payload.limit !== 'number' ||
      !Number.isSafeInteger(payload.limit) ||
      payload.limit < 1 ||
      payload.limit > MAX_QUERY_LIMIT
    ) {
      throw new ValidationError(`Query limit must be an integer between 1 and ${MAX_QUERY_LIMIT}.`)
    }
    limit = payload.limit
  }

  return {
    search,
    filter: filter as ClipFilter,
    sortBy: sortBy as ClipSortBy,
    folderId,
    limit
  }
}

export function validateClearAllPayload(payload: unknown): ClearAllPayload {
  if (!isPlainObject(payload) || typeof payload.includePinned !== 'boolean') {
    throw new ValidationError('Expected { includePinned: boolean }.')
  }
  return { includePinned: payload.includePinned }
}

export function validateSettingsUpdate(payload: unknown): SettingsUpdatePayload {
  if (!isPlainObject(payload) || typeof payload.key !== 'string') {
    throw new ValidationError('Expected a settings update object with a valid key.')
  }

  switch (payload.key) {
    case 'retention_days': {
      const val = payload.value
      if (typeof val !== 'number' || !VALID_RETENTION.has(val)) {
        throw new ValidationError('retention_days must be one of 1, 3, 7, 14, or 30.')
      }
      return { key: 'retention_days', value: val as RetentionDays }
    }
    case 'pause_capture':
    case 'hide_on_fullscreen':
    case 'auto_paste_on_select':
    case 'launch_at_login':
    case 'lock_on_sleep': {
      if (typeof payload.value !== 'boolean') {
        throw new ValidationError(`${payload.key} value must be a boolean.`)
      }
      return { key: payload.key, value: payload.value }
    }
    case 'theme': {
      if (typeof payload.value !== 'string' || !VALID_THEMES.has(payload.value)) {
        throw new ValidationError('theme must be one of light, dark, or system.')
      }
      return { key: 'theme', value: payload.value as AppTheme }
    }
    case 'auto_lock_minutes': {
      const val = payload.value
      if (typeof val !== 'number' || !VALID_AUTO_LOCK.has(val)) {
        throw new ValidationError('auto_lock_minutes must be one of 0, 15, 30, or 60.')
      }
      return { key: 'auto_lock_minutes', value: val as AutoLockMinutes }
    }
    case 'quick_select_style': {
      if (typeof payload.value !== 'string' || !VALID_QUICK_SELECT_STYLE.has(payload.value)) {
        throw new ValidationError('quick_select_style must be one of off, direct, alt, or ctrl.')
      }
      return { key: 'quick_select_style', value: payload.value as QuickSelectStyle }
    }
    case 'quick_select_min':
    case 'quick_select_max': {
      const val = payload.value
      if (
        typeof val !== 'number' ||
        !Number.isSafeInteger(val) ||
        val < MIN_QUICK_SELECT_SLOT ||
        val > MAX_QUICK_SELECT_SLOT
      ) {
        throw new ValidationError(
          `${payload.key} must be an integer between ${MIN_QUICK_SELECT_SLOT} and ${MAX_QUICK_SELECT_SLOT}.`
        )
      }
      return { key: payload.key, value: val }
    }
    default:
      throw new ValidationError(`Unsupported setting key: ${payload.key}`)
  }
}

export function validateWidgetPosition(payload: unknown): WidgetPosition {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Widget position must be a plain object.')
  }
  const { edge, yRatio, displayId } = payload
  if (edge !== 'left' && edge !== 'right') {
    throw new ValidationError('Widget position edge must be "left" or "right".')
  }
  if (typeof yRatio !== 'number' || !Number.isFinite(yRatio)) {
    throw new ValidationError('Widget position yRatio must be a finite number.')
  }
  if (displayId !== null && (typeof displayId !== 'number' || !Number.isSafeInteger(displayId))) {
    throw new ValidationError('Widget position displayId must be a safe integer or null.')
  }
  return {
    edge,
    yRatio: Math.min(1, Math.max(0, yRatio)),
    displayId
  }
}

export function validateScreenPoint(payload: unknown): ScreenPointPayload {
  if (!isPlainObject(payload)) {
    throw new ValidationError('Expected screen coordinates object.')
  }
  const { screenX, screenY } = payload
  if (
    typeof screenX !== 'number' ||
    typeof screenY !== 'number' ||
    !Number.isFinite(screenX) ||
    !Number.isFinite(screenY)
  ) {
    throw new ValidationError('screenX and screenY must be finite numbers.')
  }

  const clampedX = Math.min(MAX_SCREEN_COORD, Math.max(MIN_SCREEN_COORD, Math.round(screenX)))
  const clampedY = Math.min(MAX_SCREEN_COORD, Math.max(MIN_SCREEN_COORD, Math.round(screenY)))

  return { screenX: clampedX, screenY: clampedY }
}

export function validatePopoverClose(payload: unknown): PopoverClosePayload {
  if (!isPlainObject(payload) || typeof payload.restoreFocus !== 'boolean') {
    throw new ValidationError('Expected { restoreFocus: boolean }.')
  }
  return { restoreFocus: payload.restoreFocus }
}
