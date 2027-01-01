'use client'

import { Pencil, Plus } from 'lucide-react'
import { ReactNode } from 'react'
import { Control, useWatch } from 'react-hook-form'

import { AccentButton } from '@/components/ui/buttons/accent-button'
import { GlassCard } from '@/components/ui/cards/glass-card'
import { ModalHeader } from '@/components/ui/modal/modal-header'
import { Button } from '@/components/ui/shadui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTrigger
} from '@/components/ui/shadui/dialog'

import { IAccount, ICreateAccount } from '@/types/account.type'

import { ConfirmAlert } from '../../ui/dialogs/confirm-alert'
import { AccountFormFields } from './account-form-fields'
import { useAccountModal } from './use-account-modal'

interface Props {
  mode?: 'create' | 'edit'
  account?: IAccount
  trigger?: ReactNode
}

// Isolated so typing the name only re-renders the action buttons, not the form
// and the icon grid.
function AccountFormActions({
  control,
  isEdit,
  isLoading,
  onCancel
}: {
  control: Control<ICreateAccount>
  isEdit: boolean
  isLoading: boolean
  onCancel: () => void
}) {
  const [name, icon] = useWatch({ control, name: ['name', 'icon'] })
  const canSubmit = !!icon && (name ?? '').trim().length > 0

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
      <AccentButton
        className="h-14 sm:flex-1"
        disabled={!canSubmit || isLoading}
        size="lg"
        type="submit"
        variant="outline"
      >
        {isEdit ? 'Сохранить' : 'Создать'}
      </AccentButton>

      <AccentButton
        className="h-14 sm:flex-1"
        disabled={isLoading}
        size="lg"
        type="button"
        variant="outline"
        onClick={onCancel}
      >
        Отмена
      </AccentButton>
    </div>
  )
}

export function AccountModal({ mode = 'create', account, trigger }: Props) {
  const {
    isEdit,
    isOpen,
    setIsOpen,
    isConfirmOpen,
    setIsConfirmOpen,
    isCloseConfirmOpen,
    setIsCloseConfirmOpen,
    handleDelete,
    form,
    currencies,
    attemptClose,
    confirmClose,
    selectedIcon,
    isDeleting,
    isLoading,
    submitForm
  } = useAccountModal({ mode, account })

  return (
    <Dialog
      open={isOpen}
      onOpenChange={newOpen => {
        if (!newOpen) {
          attemptClose()
          return
        }
        setIsOpen(true)
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            className="w-full justify-center cursor-pointer hover:[&_svg]:rotate-90 [&_svg]:transition-transform [&_svg]:duration-500"
            variant="outline"
          >
            <Plus className="size-5" />
            <span className="text-base">Добавить счёт</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent
        className="w-[95vw] max-w-5xl xl:max-w-6xl p-0 max-h-[90vh] overflow-y-auto"
        showCloseButton={false}
      >
        <GlassCard
          className="rounded-2xl p-8 md:p-10 shadow-xl"
          variant="solid"
        >
          <DialogHeader className="mb-4">
            <ModalHeader
              icon={
                isEdit ? (
                  <Pencil className="size-6 text-white" />
                ) : (
                  <Plus className="size-6 text-white" />
                )
              }
              isDeleteLoading={isDeleting}
              isDeleteVisible={isEdit && !!account}
              title={isEdit ? 'Редактирование счёта' : 'Создание нового счёта'}
              onClose={attemptClose}
              onDelete={() => setIsConfirmOpen(true)}
            />
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={submitForm}
          >
            <AccountFormFields
              currencies={currencies}
              form={form}
              isEdit={isEdit}
              selectedIcon={selectedIcon}
            />

            <AccountFormActions
              control={form.control}
              isEdit={isEdit}
              isLoading={isLoading}
              onCancel={() => setIsOpen(false)}
            />

            <ConfirmAlert
              cancelText="Отмена"
              confirmText="Удалить"
              description={
                <>
                  Счёт <b>«{account?.name}»</b> будет удалён навсегда.
                  <br />
                  Это действие нельзя отменить.
                </>
              }
              isLoading={isDeleting}
              isOpen={isConfirmOpen}
              title="Удалить счёт?"
              onConfirm={handleDelete}
              onOpenChange={setIsConfirmOpen}
            />

            <ConfirmAlert
              cancelText="Остаться"
              confirmText="Закрыть"
              description="У вас есть несохранённые изменения. Вы уверены, что хотите закрыть?"
              isDestructive={false}
              isOpen={isCloseConfirmOpen}
              title="Несохранённые изменения"
              onConfirm={confirmClose}
              onOpenChange={setIsCloseConfirmOpen}
            />
          </form>
        </GlassCard>
      </DialogContent>
    </Dialog>
  )
}
