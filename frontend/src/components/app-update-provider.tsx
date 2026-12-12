'use client'

import { releaseService } from '@/services/release.service'
import {
  type PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from 'react'
import { toast } from 'sonner'

import { useAppVersion } from '@/hooks/use-app-version'

import { isTauri } from '@/lib/platform'
import {
  RELEASES_PAGE_URL,
  type ReleaseInfo,
  isNewerVersion
} from '@/lib/release'

interface AppUpdateContextValue {
  currentVersion: string | null
  release: ReleaseInfo | null
  updateAvailable: boolean
  isChecking: boolean
  checkError: string | null
  openReleasePage: () => void
}

const AppUpdateContext = createContext<AppUpdateContextValue | undefined>(
  undefined
)

export function AppUpdateProvider({ children }: PropsWithChildren) {
  const currentVersion = useAppVersion()

  const [release, setRelease] = useState<ReleaseInfo | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)
  const lastNotifiedVersion = useRef<string | null>(null)

  const checkForUpdate = useCallback(async (bypassCache: boolean) => {
    if (!isTauri()) return

    setIsChecking(true)

    try {
      setRelease(await releaseService.getLatestRelease(bypassCache))
      setCheckError(null)
    } catch (cause) {
      // Startup failures stay silent in the toast; Settings shows the error.
      try {
        setRelease(await releaseService.getLatestRelease(false))
      } catch {}

      setCheckError(
        cause instanceof Error
          ? cause.message
          : 'Не удалось проверить обновления'
      )
    } finally {
      setIsChecking(false)
    }
  }, [])

  useEffect(() => {
    if (!currentVersion || !isTauri()) return

    // Force one fresh check per launch; later reads use the service cache.
    void checkForUpdate(true)
  }, [checkForUpdate, currentVersion])

  const updateAvailable = Boolean(
    release && currentVersion && isNewerVersion(release.version, currentVersion)
  )

  const openReleasePage = useCallback(() => {
    void releaseService.openReleasePage(release?.url ?? RELEASES_PAGE_URL)
  }, [release])

  useEffect(() => {
    if (
      !updateAvailable ||
      !release ||
      lastNotifiedVersion.current === release.version
    ) {
      return
    }

    lastNotifiedVersion.current = release.version

    toast(`Доступна версия MyMoney ${release.version}`, {
      duration: 12000,
      action: { label: 'Открыть', onClick: openReleasePage }
    })
  }, [openReleasePage, release, updateAvailable])

  return (
    <AppUpdateContext.Provider
      value={{
        currentVersion,
        release,
        updateAvailable,
        isChecking,
        checkError,
        openReleasePage
      }}
    >
      {children}
    </AppUpdateContext.Provider>
  )
}

export function useAppUpdate(): AppUpdateContextValue {
  const context = useContext(AppUpdateContext)

  if (!context) {
    throw new Error('useAppUpdate must be used within AppUpdateProvider')
  }

  return context
}
