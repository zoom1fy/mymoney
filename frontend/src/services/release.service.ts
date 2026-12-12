import { invoke } from '@tauri-apps/api/core'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'

import { isTauri } from '@/lib/platform'
import { RELEASE_API_URL, type ReleaseInfo, toReleaseInfo } from '@/lib/release'

const CACHE_KEY = 'mymoney.release.latest'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000

// Unauthenticated GitHub API allows 60 requests per hour
const FAILURE_RETRY_MS = 10 * 60 * 1000

interface CachedRelease {
  checkedAt: number
  release: ReleaseInfo | null
}

let inFlightRequest: Promise<ReleaseInfo | null> | null = null
let lastFailureAt = 0

function isStoredRelease(storedRelease: unknown): storedRelease is ReleaseInfo {
  if (typeof storedRelease !== 'object' || storedRelease === null) return false

  const releaseCandidate = storedRelease as Partial<ReleaseInfo>

  return (
    typeof releaseCandidate.version === 'string' &&
    typeof releaseCandidate.url === 'string' &&
    (releaseCandidate.notes === null ||
      typeof releaseCandidate.notes === 'string') &&
    (releaseCandidate.publishedAt === null ||
      typeof releaseCandidate.publishedAt === 'string')
  )
}

function readCachedRelease(): CachedRelease | null {
  if (typeof window === 'undefined') return null

  try {
    const rawCache = window.localStorage.getItem(CACHE_KEY)
    if (!rawCache) return null

    const cacheEntry = JSON.parse(rawCache) as Partial<CachedRelease>
    if (typeof cacheEntry.checkedAt !== 'number') return null
    if (cacheEntry.release !== null && !isStoredRelease(cacheEntry.release)) {
      return null
    }

    return {
      checkedAt: cacheEntry.checkedAt,
      release: cacheEntry.release ?? null
    }
  } catch {
    return null
  }
}

function writeCachedRelease(release: ReleaseInfo | null) {
  if (typeof window === 'undefined') return

  try {
    const cacheEntry: CachedRelease = { checkedAt: Date.now(), release }
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cacheEntry))
  } catch {
    // Cache writes are optional
  }
}

async function requestLatestRelease(): Promise<ReleaseInfo | null> {
  const response = await tauriFetch(RELEASE_API_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      // plugin-http uses reqwest, which sends no User-Agent by default and the
      // GitHub API rejects such requests with 403
      'User-Agent': 'MyMoney-Desktop'
    }
  })

  if (!response.ok) {
    throw new Error(`GitHub ответил ${response.status}`)
  }

  return toReleaseInfo(await response.json())
}

export const releaseService = {
  async getLatestRelease(bypassCache = false): Promise<ReleaseInfo | null> {
    if (!isTauri()) return null

    const cachedRelease = readCachedRelease()

    if (!bypassCache && cachedRelease) {
      const cacheLifetime = cachedRelease.release
        ? CACHE_TTL_MS
        : FAILURE_RETRY_MS
      if (Date.now() - cachedRelease.checkedAt < cacheLifetime) {
        return cachedRelease.release
      }
    }

    if (!bypassCache && Date.now() - lastFailureAt < FAILURE_RETRY_MS) {
      return cachedRelease?.release ?? null
    }

    if (!inFlightRequest) {
      inFlightRequest = requestLatestRelease()
        .then(release => {
          writeCachedRelease(release)
          return release
        })
        .catch((cause: unknown) => {
          lastFailureAt = Date.now()
          throw cause
        })
        .finally(() => {
          inFlightRequest = null
        })
    }

    return inFlightRequest
  },

  // Rust opens the page and re-checks the URL so the webview never navigates.
  async openReleasePage(url: string): Promise<void> {
    await invoke('open_release_page', { url })
  }
}
