'use client'

import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'

import { IAccount } from '@/types/account.type'
import { ICategory } from '@/types/category.type'
import { ITransaction, TransactionType } from '@/types/transaction.type'

import { useAccountById, useAccounts } from '@/hooks/use-accounts'
import { useTransactionMutations } from '@/hooks/use-transactions'

export interface ITransactionForm {
  amount: number | ''
  description: string
  accountId: string
  date: Date
}

interface UseTransactionModalOptions {
  mode?: 'create' | 'edit'
  transaction?: ITransaction
  category: ICategory
  isExpense: boolean
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

export function normalizeDate(date: Date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

// Form is disabled when editing a transaction on a deleted account (no edits allowed)
export function useTransactionModal({
  mode = 'create',
  transaction,
  category,
  isExpense,
  isOpen,
  onOpenChange
}: UseTransactionModalOptions) {
  const isEdit = mode === 'edit'
  const { accounts, isLoading: accountsLoading } = useAccounts()
  const {
    createTransaction,
    updateTransaction,
    deleteTransaction,
    isCreating,
    isUpdating,
    isDeleting
  } = useTransactionMutations()

  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)

  const transactionType = isExpense
    ? TransactionType.EXPENSE
    : TransactionType.INCOME

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    control,
    formState: { errors, isValid, isDirty }
  } = useForm<ITransactionForm>({
    mode: 'onChange',
    defaultValues: {
      amount: '',
      description: '',
      accountId: '',
      date: normalizeDate(new Date())
    }
  })

  // Reset form when dialog opens (edit → prefill, create → defaults)
  useEffect(() => {
    if (!isOpen) return

    if (isEdit && transaction) {
      reset({
        amount: transaction.amount,
        description: transaction.description || '',
        accountId: String(transaction.accountId),
        date: normalizeDate(new Date(transaction.transactionDate))
      })
    } else {
      reset({
        amount: '',
        description: '',
        accountId: '',
        date: normalizeDate(new Date())
      })
    }
  }, [isOpen, isEdit, transaction, reset])

  const accountId = watch('accountId')

  // Deleted accounts are absent from the list, so fetch the full record to keep the preview working
  const { data: remoteAccount } = useAccountById(
    accountId && !accounts.find(a => a.id === Number(accountId))
      ? Number(accountId)
      : undefined
  )

  const selectedAccount = useMemo<IAccount | undefined>(() => {
    if (accountsLoading) return undefined
    if (!accountId) return undefined

    const local = accounts.find(a => a.id === Number(accountId))
    return local || remoteAccount || undefined
  }, [accounts, accountsLoading, accountId, remoteAccount])

  const isFormDisabled = isEdit && selectedAccount?.isDeleted === true

  const onSubmit = async (data: ITransactionForm) => {
    if (isFormDisabled) return

    const payload = {
      accountId: Number(data.accountId),
      categoryId: category.id,
      amount: Number(data.amount),
      description: data.description.trim() || undefined,
      type: transactionType,
      currencyCode: selectedAccount?.currencyCode || 'RUB',
      // Send the date as UTC midnight so the selected day survives timezone shifts
      transactionDate: new Date(
        Date.UTC(
          data.date.getFullYear(),
          data.date.getMonth(),
          data.date.getDate()
        )
      ).toISOString()
    }

    try {
      if (isEdit && transaction) {
        await updateTransaction({
          id: transaction.id,
          data: payload,
          previous: transaction
        })
      } else {
        await createTransaction(payload)
      }

      onOpenChange?.(false)
      reset()
    } catch {}
  }

  const handleDelete = async () => {
    if (!transaction) return

    await deleteTransaction(transaction.id)
    setIsConfirmOpen(false)
    onOpenChange?.(false)
  }

  const attemptClose = () => {
    if (isDirty) {
      setIsCloseConfirmOpen(true)
      return
    }
    onOpenChange?.(false)
  }

  const confirmClose = () => {
    setIsCloseConfirmOpen(false)
    onOpenChange?.(false)
  }

  const isLoading = isCreating || isUpdating || isDeleting

  return {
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
    submitForm: handleSubmit(onSubmit)
  }
}
