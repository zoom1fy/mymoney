'use client'

import { Archive, Trash2, X } from 'lucide-react'
import { ReactNode } from 'react'

import { Button } from '@/components/ui/shadui/button'

type ModalActionType = 'delete' | 'archive'

interface ModalHeaderProps {
  icon: ReactNode
  title: string
  onClose: () => void
  onDelete?: () => void
  isDeleteLoading?: boolean
  isDeleteVisible?: boolean
  actionType?: ModalActionType
  deleteIcon?: ReactNode
}

export function ModalHeader({
  icon,
  title,
  onClose,
  onDelete,
  isDeleteLoading = false,
  isDeleteVisible = false,
  actionType = 'delete',
  deleteIcon
}: ModalHeaderProps) {
  const fallbackDeleteIcon =
    actionType === 'archive' ? (
      <Archive className="size-5" />
    ) : (
      <Trash2 className="size-5" />
    )

  return (
    <div className="relative">
      {/* Plain gradients instead of blur+mask: the desktop webview composites
          blurred, masked layers as a visible box around the close button. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 -left-10 h-40 w-40 bg-[radial-gradient(closest-side,var(--primary),transparent)] opacity-20"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-10 -right-10 h-40 w-40 bg-[radial-gradient(closest-side,var(--primary),transparent)] opacity-20"
      />

      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative hidden md:block">
            <div className="absolute inset-0 bg-primary/20 rounded-xl blur-lg" />
            <div className="relative bg-gradient-to-br from-primary to-primary/70 p-2.5 rounded-xl shadow-lg">
              {icon}
            </div>
          </div>

          <div>
            <h2 className="text-base sm:text-xl md:text-3xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
              {title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isDeleteVisible && onDelete && (
            <Button
              className="text-destructive hover:bg-destructive/10 cursor-pointer shrink-0 h-12 w-12 rounded-full hover:scale-110 transition-[background-color,transform] duration-200"
              disabled={isDeleteLoading}
              size="icon"
              type="button"
              variant="ghost"
              onClick={onDelete}
            >
              {deleteIcon || fallbackDeleteIcon}
            </Button>
          )}

          <Button
            className="rounded-full hover:bg-muted/50 transition-[background-color,transform] duration-200 hover:scale-110 cursor-pointer h-12 w-12"
            size="icon"
            type="button"
            variant="ghost"
            onClick={onClose}
          >
            <X className="size-5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
