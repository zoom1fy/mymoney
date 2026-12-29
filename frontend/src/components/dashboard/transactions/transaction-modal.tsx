'use client'

import { Loader2, Wallet } from 'lucide-react'
import { ReactNode } from 'react'

import { AccentButton } from '@/components/ui/buttons/accent-button'
import { GlassCard } from '@/components/ui/cards/glass-card'
import { ModalHeader } from '@/components/ui/modal/modal-header'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTrigger
} from '@/components/ui/shadui/dialog'

import { ICategory } from '@/types/category.type'
import { ITransaction } from '@/types/transaction.type'

import { ConfirmAlert } from '../../ui/dialogs/confirm-alert'
import { TransactionModalForm } from './transaction-modal-form'
import { TransactionPreview } from './transaction-preview'
import { useTransactionModal } from './use-transaction-modal'

interface Props {
  mode?: 'create' | 'edit'
  transaction?: ITransaction
  category: ICategory
  isExpense: boolean
  trigger?: ReactNode
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

export function TransactionModal({
  mode = 'create',
  transaction,
  category,
  isExpense,
  trigger,
  isOpen,
  onOpenChange
}: Props) {
  const {
    isEdit,
    isDeleting,
    isConfirmOpen,
    setIsConfirmOpen,
    isCloseConfirmOpen,
    setIsCloseConfirmOpen,
    handleDelete,
    accounts,
    register,
    setValue,
    control,
    watch,
    errors,
    isValid,
    attemptClose,
    confirmClose,
    isLoading,
    selectedAccount,
    isFormDisabled,
    submitForm
  } = useTransactionModal({
    mode,
    transaction,
    category,
    isExpense,
    isOpen,
    onOpenChange
  })

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(newOpen) => {
        if (!newOpen) {
          attemptClose()
          return
        }
        onOpenChange?.(true)
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        className="w-[95vw] max-w-6xl sm:max-w-6xl p-0 max-h-[90vh] overflow-y-auto"
        showCloseButton={false}
      >
        <GlassCard
          className="rounded-2xl p-8 md:p-10 shadow-xl"
          variant="solid"
        >
          <DialogHeader className="mb-4">
            <ModalHeader
              icon={<Wallet className="size-6 text-white" />}
              isDeleteLoading={isDeleting}
              isDeleteVisible={isEdit}
              title={
                isEdit
                  ? `Редактировать ${isExpense ? 'расход' : 'доход'}`
                  : `Новый ${isExpense ? 'расход' : 'доход'}`
              }
              onClose={attemptClose}
              onDelete={() => setIsConfirmOpen(true)}
            />
          </DialogHeader>

          <div className="flex flex-col md:grid md:grid-cols-2 gap-8">
            <TransactionModalForm
              accounts={accounts}
              control={control}
              errors={errors}
              isFormDisabled={isFormDisabled}
              register={register}
              setValue={setValue}
              watch={watch}
              onSubmit={submitForm}
            />

            <div>
              <TransactionPreview
                isSidebar
                amount={watch('amount')}
                category={category}
                date={watch('date')}
                isEditMode={isEdit}
                isExpense={isExpense}
                originalTransaction={transaction}
                selectedAccount={selectedAccount}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:gap-4 pt-2 md:col-span-2">
              <AccentButton
                className="h-14 sm:flex-1"
                disabled={!isValid || isLoading || isFormDisabled}
                form="transaction-form"
                type="submit"
              >
                {isLoading ? (
                  <Loader2 className="animate-spin" />
                ) : isEdit ? (
                  'Сохранить'
                ) : (
                  'Добавить'
                )}
              </AccentButton>

              <AccentButton
                className="h-14 sm:flex-1"
                disabled={isLoading}
                type="button"
                variant="outline"
                onClick={() => onOpenChange?.(false)}
              >
                Отмена
              </AccentButton>
            </div>

            <ConfirmAlert
              cancelText="Отмена"
              confirmText="Удалить"
              description="Это действие нельзя отменить."
              isLoading={isDeleting}
              isOpen={isConfirmOpen}
              title="Удалить транзакцию?"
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
          </div>
        </GlassCard>
      </DialogContent>
    </Dialog>
  )
}
