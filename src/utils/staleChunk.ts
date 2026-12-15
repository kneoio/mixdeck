const RELOAD_AT_KEY = '__mixdeck_chunk_reload_at__'
/** A second failure this soon after a reload is a real outage, not a stale deploy. */
const RELOAD_GUARD_MS = 10_000

const CHUNK_ERROR_PATTERNS = [
  'Failed to fetch dynamically imported module',
  'Importing a module script failed',
  'error loading dynamically imported module',
  'Unable to preload CSS',
]

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return CHUNK_ERROR_PATTERNS.some((pattern) => message.includes(pattern))
}

/**
 * After a deploy the old hashed chunks are gone, so a tab left open keeps asking for them.
 * Reloads (to `targetPath` when given) to pick up the new build. Returns false when a reload
 * just happened, so the caller can show an error instead of looping.
 */
export function reloadForStaleChunk(targetPath?: string): boolean {
  const last = Number(sessionStorage.getItem(RELOAD_AT_KEY)) || 0
  if (Date.now() - last < RELOAD_GUARD_MS) return false
  sessionStorage.setItem(RELOAD_AT_KEY, String(Date.now()))
  if (targetPath) {
    window.location.assign(targetPath)
  } else {
    window.location.reload()
  }
  return true
}
