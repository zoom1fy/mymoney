'use client'

import { CheckCircle2, Download, Loader2, RefreshCw } from 'lucide-react'

import { useAppUpdate } from '@/components/app-update-provider'
import { SettingsSection } from '@/components/dashboard/settings/settings-section'
import { AccentButton } from '@/components/ui/buttons/accent-button'

export function UpdateSection() {
  const {
    currentVersion,
    release,
    updateAvailable,
    isChecking,
    checkError,
    openReleasePage
  } = useAppUpdate()

  return (
    <SettingsSection
      icon={<RefreshCw className="size-4" />}
      title="Обновления"
    >
      <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {isChecking && !release ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Проверяем обновления…
              </p>
            ) : updateAvailable && release ? null : release ? (
              <p className="flex items-center gap-1.5 text-xs text-success">
                <CheckCircle2 className="size-3.5" />
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {checkError ?? 'Не удалось проверить обновления'}
              </p>
            )}

            <p className="text-sm font-medium">
              {currentVersion ? `Версия ${currentVersion}` : 'Версия MyMoney'}
            </p>

            {updateAvailable && release && (
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
                Доступно обновление {release.version}
              </span>
            )}
          </div>
        </div>

        {updateAvailable && release && (
          <AccentButton
            className="w-full shrink-0 sm:w-auto"
            size="default"
            type="button"
            onClick={openReleasePage}
          >
            <Download className="size-4" />
            Скачать {release.version}
          </AccentButton>
        )}
      </div>
    </SettingsSection>
  )
}
