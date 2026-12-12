'use client'

import {
  Database,
  Download,
  Loader2,
  Monitor,
  Moon,
  Palette,
  Settings,
  Sun
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { ReactNode, useEffect, useState } from 'react'

import {
  SettingsRow,
  SettingsSection
} from '@/components/dashboard/settings/settings-section'
import { UpdateSection } from '@/components/dashboard/settings/update-section'
import { AccentButton } from '@/components/ui/buttons/accent-button'
import { GlassCard } from '@/components/ui/cards/glass-card'
import { ModalHeader } from '@/components/ui/modal/modal-header'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Dialog,
  DialogContent,
  DialogHeader
} from '@/components/ui/shadui/dialog'

import { useDatabaseBackup } from '@/hooks/use-database-backup'

import { isTauri } from '@/lib/platform'

type ThemeOption = 'light' | 'dark' | 'system'

const themeOptions: { value: ThemeOption; label: ReactNode }[] = [
  {
    value: 'light',
    label: (
      <>
        <Sun className="hidden size-4 sm:block" />
        Светлая
      </>
    )
  },
  {
    value: 'dark',
    label: (
      <>
        <Moon className="hidden size-4 sm:block" />
        Тёмная
      </>
    )
  },
  {
    value: 'system',
    label: (
      <>
        <Monitor className="hidden size-4 sm:block" />
        Системная
      </>
    )
  }
]

interface SettingsModalProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

export function SettingsModal({ isOpen, onOpenChange }: SettingsModalProps) {
  const { theme, setTheme } = useTheme()

  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => setIsMounted(true), [])

  // Desktop-only: the local file is not available in the web build
  const isDesktop = isMounted && isTauri()
  const { createBackup, isBackingUp } = useDatabaseBackup()

  const currentTheme: ThemeOption =
    theme === 'light' || theme === 'dark' ? theme : 'system'

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        className="max-h-[90vh] w-[95vw] max-w-3xl overflow-y-auto p-0"
        showCloseButton={false}
      >
        <GlassCard
          className="rounded-3xl p-8 md:p-10"
          variant="solid"
        >
          <DialogHeader className="mb-6">
            <ModalHeader
              icon={<Settings className="size-6 text-white" />}
              title="Настройки"
              onClose={() => onOpenChange(false)}
            />
          </DialogHeader>

          <div className="space-y-7">
            <SettingsSection
              icon={<Palette className="size-4" />}
              title="Внешний вид"
            >
              <div className="space-y-3 px-5 py-4">
                <div className="space-y-1">
                  <p className="text-sm font-medium">Тема оформления</p>
                  <p className="text-xs text-muted-foreground">
                    Выберите светлую, тёмную или системную тему
                  </p>
                </div>

                <SegmentedControl
                  className="w-full"
                  options={themeOptions}
                  value={currentTheme}
                  onChange={nextTheme => setTheme(nextTheme)}
                />
              </div>
            </SettingsSection>

            {isDesktop && (
              <>
                <SettingsSection
                  icon={<Database className="size-4" />}
                  title="Данные"
                >
                  <SettingsRow
                    action={
                      <AccentButton
                        className="w-full shrink-0 sm:w-auto"
                        disabled={isBackingUp}
                        size="default"
                        type="button"
                        onClick={() => createBackup()}
                      >
                        {isBackingUp ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Download className="size-4" />
                        )}
                        {isBackingUp ? 'Сохранение...' : 'Сохранить копию'}
                      </AccentButton>
                    }
                    description="Сохраните снимок базы в отдельный файл"
                    title="Резервная копия базы данных"
                  />
                </SettingsSection>

                <UpdateSection />
              </>
            )}
          </div>
        </GlassCard>
      </DialogContent>
    </Dialog>
  )
}
