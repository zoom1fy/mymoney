export const RELEASE_REPOSITORY = 'zoom1fy/mymoney'
export const RELEASES_PAGE_URL = `https://github.com/${RELEASE_REPOSITORY}/releases/latest`
export const RELEASE_API_URL = `https://api.github.com/repos/${RELEASE_REPOSITORY}/releases/latest`

// The Rust command only opens URLs under this prefix.
export const RELEASE_URL_PREFIX = `https://github.com/${RELEASE_REPOSITORY}/releases`

export interface ReleaseInfo {
  version: string
  url: string
  notes: string | null
  publishedAt: string | null
}

interface ParsedVersion {
  core: [number, number, number]
  prerelease: string[]
}

const SEMVER_PATTERN =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

export function parseVersion(versionTag: string): ParsedVersion | null {
  const match = SEMVER_PATTERN.exec(versionTag.trim())
  if (!match) return null

  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : []
  }
}

function comparePrerelease(
  leftIdentifiers: string[],
  rightIdentifiers: string[]
): number {
  if (leftIdentifiers.length === 0 || rightIdentifiers.length === 0) {
    if (leftIdentifiers.length === rightIdentifiers.length) return 0

    return leftIdentifiers.length === 0 ? 1 : -1
  }

  for (
    let index = 0;
    index < Math.max(leftIdentifiers.length, rightIdentifiers.length);
    index++
  ) {
    const leftIdentifier = leftIdentifiers[index]
    const rightIdentifier = rightIdentifiers[index]

    if (leftIdentifier === undefined) return -1
    if (rightIdentifier === undefined) return 1
    if (leftIdentifier === rightIdentifier) continue

    const leftIsNumeric = /^\d+$/.test(leftIdentifier)
    const rightIsNumeric = /^\d+$/.test(rightIdentifier)

    if (leftIsNumeric && rightIsNumeric) {
      return Number(leftIdentifier) - Number(rightIdentifier)
    }
    if (leftIsNumeric !== rightIsNumeric) return leftIsNumeric ? -1 : 1

    return leftIdentifier < rightIdentifier ? -1 : 1
  }

  return 0
}

export function isNewerVersion(
  latestVersion: string,
  currentVersion: string
): boolean {
  const nextVersion = parseVersion(latestVersion)
  const previousVersion = parseVersion(currentVersion)
  if (!nextVersion || !previousVersion) return false

  for (let index = 0; index < nextVersion.core.length; index++) {
    if (nextVersion.core[index] !== previousVersion.core[index]) {
      return nextVersion.core[index] > previousVersion.core[index]
    }
  }

  return (
    comparePrerelease(nextVersion.prerelease, previousVersion.prerelease) > 0
  )
}

function isRecord(payload: unknown): payload is Record<string, unknown> {
  return typeof payload === 'object' && payload !== null
}

export function toReleaseInfo(payload: unknown): ReleaseInfo | null {
  if (!isRecord(payload)) return null

  const tag = payload.tag_name
  if (typeof tag !== 'string' || !parseVersion(tag)) return null

  const htmlUrl = payload.html_url

  return {
    version: tag.trim().replace(/^v/, ''),
    url:
      typeof htmlUrl === 'string' && htmlUrl.startsWith(RELEASE_URL_PREFIX)
        ? htmlUrl
        : RELEASES_PAGE_URL,
    notes:
      typeof payload.body === 'string' && payload.body.trim()
        ? payload.body
        : null,
    publishedAt:
      typeof payload.published_at === 'string' ? payload.published_at : null
  }
}

// Rendered in UTC so the day does not shift with the machine's timezone.
export function formatReleaseDate(timestamp: string | null): string | null {
  if (!timestamp) return null

  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return null

  return date.toLocaleDateString('ru-RU', { timeZone: 'UTC' })
}
