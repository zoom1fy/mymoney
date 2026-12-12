'use client'

import { ReactNode } from 'react'

interface SettingsSectionProps {
  icon: ReactNode
  title: string
  children: ReactNode
}

export function SettingsSection({
  icon,
  title,
  children
}: SettingsSectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-muted/20">
      <h3 className="flex items-center gap-2 border-b border-border/50 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {icon}
        {title}
      </h3>
      <div className="divide-y divide-border/50">{children}</div>
    </section>
  )
}

interface SettingsRowProps {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}

export function SettingsRow({ title, description, action }: SettingsRowProps) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="text-sm font-medium">{title}</div>
        {description && (
          <div className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </div>
        )}
      </div>

      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
