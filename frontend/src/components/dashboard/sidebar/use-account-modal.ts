'use client'

import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'

import {
  AccountCategoryEnum,
  AccountTypeEnum,
  IAccount,
  ICreateAccount
} from '@/types/account.type'

import { useAccounts } from '@/hooks/use-accounts'
import { useCurrencies } from '@/hooks/use-currencies'

interface UseAccountModalOptions {
  mode?: 'create' | 'edit'
  account?: IAccount
}

export function useAccountModal({
  mode = 'create',
  account
}: UseAccountModalOptions) {
  const isEdit = mode === 'edit'

  const {
    createAccount,
    updateAccount,
    deleteAccount,
    isCreating,
    isUpdating,
    isDeleting
  } = useAccounts()

  const { currencies } = useCurrencies()

  const [isOpen, setIsOpen] = useState(false)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)

  const handleDelete = async () => {
    if (!account) return

    try {
      await deleteAccount(account.id)
      setIsConfirmOpen(false)
      setIsOpen(false)
    } catch {
      // Toast shown by useAccounts hook.
    }
  }

  const form = useForm<ICreateAccount>({
    defaultValues: {
      name: '',
      currentBalance: 0,
      categoryId: AccountCategoryEnum.ACCOUNTS,
      typeId: AccountTypeEnum.BANK,
      currencyCode: 'RUB'
    }
  })
  const {
    handleSubmit,
    watch,
    reset,
    formState: { isDirty }
  } = form

  // Reset form when dialog opens (edit → prefill, create → defaults)
  useEffect(() => {
    if (!isOpen) return

    if (isEdit && account) {
      reset({
        name: account.name,
        currentBalance: account.currentBalance,
        categoryId: account.categoryId,
        typeId: account.typeId,
        currencyCode: account.currencyCode,
        icon: account.icon
      })
    } else {
      reset()
    }
  }, [isOpen, isEdit, account, reset])

  const onSubmit = async (data: ICreateAccount) => {
    try {
      if (isEdit && account) {
        await updateAccount({ id: account.id, data })
      } else {
        await createAccount(data)
      }

      setIsOpen(false)
      reset()
    } catch {
      // Toast shown by useAccounts hook.
    }
  }

  // Guard close with unsaved-changes confirmation
  const attemptClose = () => {
    if (isDirty) {
      setIsCloseConfirmOpen(true)
      return
    }
    setIsOpen(false)
  }

  const confirmClose = () => {
    setIsCloseConfirmOpen(false)
    setIsOpen(false)
  }

  const selectedIcon = watch('icon')
  const selectedName = watch('name')
  const isLoading = isCreating || isUpdating || isDeleting

  // Block submit until a name and an icon are chosen
  const canSubmit = !!selectedIcon && selectedName.trim().length > 0

  const formRef = useRef<HTMLDivElement>(null)
  const [formHeight, setFormHeight] = useState<number | undefined>(undefined)

  // Remeasure when the dialog opens because the form is only mounted then
  useEffect(() => {
    if (!isOpen) return

    const el = formRef.current
    if (!el) return

    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        setFormHeight(entry.contentRect.height)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isOpen])

  return {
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
    canSubmit,
    formRef,
    formHeight,
    submitForm: handleSubmit(onSubmit)
  }
}
