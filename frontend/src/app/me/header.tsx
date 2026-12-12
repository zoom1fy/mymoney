'use client'

import { LogOut, Settings, User } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useAppUpdate } from '@/components/app-update-provider'
import { useDashboard } from '@/components/dashboard/dashboard-provider'
import { ProfileModal } from '@/components/dashboard/profile/profile-modal'
import { SettingsModal } from '@/components/dashboard/settings/settings-modal'
import { Avatar, AvatarFallback } from '@/components/ui/shadui/avatar'
import { Button } from '@/components/ui/shadui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/shadui/dropdown-menu'
import { SidebarTrigger } from '@/components/ui/shadui/sidebar'

import { useProfile } from '@/hooks/use-profile'

import { isTauri } from '@/lib/platform'

export function DashboardHeader() {
  const { profile } = useDashboard()
  const { logout, isLoggingOut } = useProfile()
  const { updateAvailable } = useAppUpdate()
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  // Desktop has no auth flow; the mounted gate keeps SSR and first render equal.
  const isDesktop = isMounted && isTauri()

  const getProfileInitials = () => {
    if (profile?.name) {
      return profile.name
        .split(' ')
        .map(name => name[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    }
    if (profile?.email) {
      return profile.email.slice(0, 2).toUpperCase()
    }
    return 'U'
  }

  const handleLogout = () => {
    logout()
  }

  return (
    <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-4 border-b bg-background/70 backdrop-blur-sm px-4 sm:px-6">
      <SidebarTrigger className="md:hidden" />

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <Button
          className="cursor-pointer shadow-sm hover:shadow transition-all"
          size="sm"
          onClick={() => window.dispatchEvent(new Event('open-transactions'))}
        >
          <span className="hidden sm:inline">Список транзакций</span>
          <span className="sm:hidden">Транзакции</span>
        </Button>

        <Button
          aria-label="Настройки"
          className="relative size-8 cursor-pointer"
          size="sm"
          title="Настройки"
          variant="ghost"
          onClick={() => setIsSettingsOpen(true)}
        >
          <Settings className="size-4" />
          {updateAvailable && (
            <span
              aria-hidden
              className="absolute right-0.5 top-0.5 size-2 rounded-full bg-accent ring-2 ring-background"
            />
          )}
        </Button>

        {isDesktop ? (
          <Avatar className="h-8 w-8">
            <AvatarFallback className="bg-primary/10 text-primary text-xs">
              {getProfileInitials()}
            </AvatarFallback>
          </Avatar>
        ) : (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  className="relative h-8 w-8 rounded-full cursor-pointer"
                  size="sm"
                  variant="ghost"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {getProfileInitials()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                forceMount
                align="end"
                className="w-56 bg-background"
              >
                <DropdownMenuLabel>
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {profile?.name || 'Пользователь'}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => setIsProfileOpen(true)}
                >
                  <User className="mr-2 h-4 w-4" />
                  Профиль
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer text-destructive focus:text-destructive"
                  disabled={isLoggingOut}
                  onClick={handleLogout}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  {isLoggingOut ? 'Выход...' : 'Выйти'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <ProfileModal
              isOpen={isProfileOpen}
              onOpenChange={setIsProfileOpen}
            />
          </>
        )}

        <SettingsModal
          isOpen={isSettingsOpen}
          onOpenChange={setIsSettingsOpen}
        />
      </div>
    </header>
  )
}
