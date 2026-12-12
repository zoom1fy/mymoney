import { describe, expect, it } from 'vitest'

import {
  RELEASES_PAGE_URL,
  formatReleaseDate,
  isNewerVersion,
  parseVersion,
  toReleaseInfo
} from './release'

describe('parseVersion', () => {
  it('accepts the v-prefixed tags the release workflow produces', () => {
    expect(parseVersion('v0.1.1')).toEqual({
      core: [0, 1, 1],
      prerelease: []
    })
  })

  it('rejects anything that is not a version', () => {
    expect(parseVersion('latest')).toBeNull()
    expect(parseVersion('1.2')).toBeNull()
  })
})

describe('isNewerVersion', () => {
  it('detects a higher patch, minor and major version', () => {
    expect(isNewerVersion('v0.1.2', '0.1.1')).toBe(true)
    expect(isNewerVersion('0.2.0', '0.1.9')).toBe(true)
    expect(isNewerVersion('1.0.0', '0.9.9')).toBe(true)
  })

  it('compares numeric segments as numbers, not strings', () => {
    expect(isNewerVersion('0.1.10', '0.1.9')).toBe(true)
    expect(isNewerVersion('0.1.9', '0.1.10')).toBe(false)
  })

  it('treats the same version as up to date', () => {
    expect(isNewerVersion('v0.1.1', '0.1.1')).toBe(false)
  })

  it('ranks a final release above its prerelease', () => {
    expect(isNewerVersion('1.0.0', '1.0.0-beta.2')).toBe(true)
    expect(isNewerVersion('1.0.0-beta.2', '1.0.0')).toBe(false)
  })

  it('orders prerelease identifiers using semver rules', () => {
    expect(isNewerVersion('1.0.0-beta.10', '1.0.0-beta.2')).toBe(true)
    expect(isNewerVersion('1.0.0-beta', '1.0.0-alpha')).toBe(true)
    expect(isNewerVersion('1.0.0-alpha', '1.0.0-alpha.1')).toBe(false)
  })

  it('never reports an update for unparsable tags', () => {
    expect(isNewerVersion('nightly', '0.1.1')).toBe(false)
    expect(isNewerVersion('0.2.0', 'dev')).toBe(false)
  })
})

describe('toReleaseInfo', () => {
  it('maps the GitHub releases payload', () => {
    const release = toReleaseInfo({
      tag_name: 'v0.2.0',
      html_url: 'https://github.com/zoom1fy/mymoney/releases/tag/v0.2.0',
      body: '### Added\n- Something',
      published_at: '2026-11-24T22:49:46Z'
    })

    expect(release).toEqual({
      version: '0.2.0',
      url: 'https://github.com/zoom1fy/mymoney/releases/tag/v0.2.0',
      notes: '### Added\n- Something',
      publishedAt: '2026-11-24T22:49:46Z'
    })
  })

  it('falls back to the releases page when the payload URL is foreign', () => {
    const release = toReleaseInfo({
      tag_name: 'v0.2.0',
      html_url: 'https://example.com/download'
    })

    expect(release?.url).toBe(RELEASES_PAGE_URL)
  })

  it('rejects payloads without a usable tag', () => {
    expect(toReleaseInfo(null)).toBeNull()
    expect(toReleaseInfo({ tag_name: 'latest' })).toBeNull()
  })
})

describe('formatReleaseDate', () => {
  it('formats an ISO timestamp for the Russian UI', () => {
    expect(formatReleaseDate('2026-11-24T22:49:46Z')).toBe('24.11.2026')
  })

  it('returns null for missing or invalid input', () => {
    expect(formatReleaseDate(null)).toBeNull()
    expect(formatReleaseDate('not-a-date')).toBeNull()
  })
})
