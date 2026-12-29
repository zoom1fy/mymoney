'use client'

import { format } from 'date-fns'
import { ru } from 'date-fns/locale'
import type { DayPickerLocale } from 'react-day-picker/locale'
import { Banknote, Calendar as CalendarIcon, FileText, Wallet } from 'lucide-react'
import {
  Control,
  Controller,
  FieldErrors,
  UseFormRegister,
  UseFormSetValue,
  UseFormWatch
} from 'react-hook-form'
import { NumericFormat } from 'react-number-format'

import { Button } from '@/components/ui/shadui/button'
import { Calendar } from '@/components/ui/shadui/calendar'
import { Input } from '@/components/ui/shadui/input'
import { Label } from '@/components/ui/shadui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/shadui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/shadui/select'

import { IAccount } from '@/types/account.type'

import { cn } from '@/lib/cn'

import { ITransactionForm, normalizeDate } from './use-transaction-modal'

interface Props {
  accounts: IAccount[]
  control: Control<ITransactionForm>
  errors: FieldErrors<ITransactionForm>
  isFormDisabled: boolean
  register: UseFormRegister<ITransactionForm>
  setValue: UseFormSetValue<ITransactionForm>
  watch: UseFormWatch<ITransactionForm>
  onSubmit: () => void
}

const fieldClasses =
  '!h-14 w-full text-lg px-6 rounded-xl bg-background border-2'
const fieldClassesDisabled =
  '!h-14 w-full text-lg px-6 rounded-xl bg-muted border-2 opacity-70 cursor-not-allowed'
const containerClasses = 'w-full min-w-0 space-y-2'

export function TransactionModalForm({
  accounts,
  control,
  errors,
  isFormDisabled,
  register,
  setValue,
  watch,
  onSubmit
}: Props) {
  return (
    <div className="flex flex-col md:contents">
      <form
        className="space-y-4"
        id="transaction-form"
        onSubmit={onSubmit}
      >
        {isFormDisabled && (
          <div className="mb-4 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
            <p className="text-center font-medium">
              ⚠️ Этот счёт был удалён. Редактирование недоступно.
            </p>
          </div>
        )}
        <div className={containerClasses}>
          <Label className="text-base font-medium ml-1 flex items-center gap-2">
            <Banknote className="size-4 opacity-70" /> Сумма
          </Label>
          <Controller
            control={control}
            name="amount"
            render={({ field }) => (
              <NumericFormat
                allowNegative={false}
                className={cn(
                  isFormDisabled
                    ? fieldClassesDisabled
                    : fieldClasses,
                  'text-xl font-bold border-2 focus-visible:ring-offset-0',
                  errors.amount &&
                    !isFormDisabled &&
                    'border-destructive'
                )}
                customInput={Input}
                decimalScale={2}
                decimalSeparator=","
                disabled={isFormDisabled}
                isAllowed={values => {
                  const digits = values.value.replace(/\D/g, '')
                  return digits.length <= 10
                }}
                placeholder="0,00"
                thousandSeparator=" "
                value={field.value}
                onValueChange={values =>
                  !isFormDisabled &&
                  field.onChange(values.floatValue ?? '')
                }
              />
            )}
            rules={{ required: 'Введите сумму' }}
          />
        </div>

        <div className={containerClasses}>
          <Label className="text-base font-medium ml-1 flex items-center gap-2">
            <Wallet className="size-4 opacity-70" /> Счёт
          </Label>
          <Controller
            control={control}
            name="accountId"
            render={({ field }) => (
              <Select
                disabled={isFormDisabled}
                value={field.value}
                onValueChange={value => {
                  if (isFormDisabled) return
                  const acc = accounts.find(a => a.id === Number(value))
                  if (acc?.isDeleted) return
                  field.onChange(value)
                }}
              >
                <SelectTrigger
                  className={cn(
                    isFormDisabled
                      ? fieldClassesDisabled
                      : fieldClasses,
                    'cursor-pointer'
                  )}
                >
                  <SelectValue placeholder="Выберите счёт" />
                </SelectTrigger>

                <SelectContent className="rounded-xl bg-background">
                  {accounts
                    .filter(acc => !acc.isDeleted)
                    .map(acc => (
                      <SelectItem
                        className="text-base py-2.5 cursor-pointer"
                        key={acc.id}
                        value={String(acc.id)}
                      >
                        <div className="flex items-center justify-between w-full gap-3">
                          <span>{acc.name}</span>
                          <span className="text-muted-foreground font-medium text-sm">
                            {acc.currentBalance.toLocaleString('ru-RU')}{' '}
                            {acc.currencyCode}
                          </span>
                        </div>
                      </SelectItem>
                    ))}

                  {accounts.filter(acc => !acc.isDeleted).length ===
                    0 && (
                    <div className="text-center py-4 text-muted-foreground text-sm">
                      Нет доступных счетов
                    </div>
                  )}
                </SelectContent>
              </Select>
            )}
            rules={{ required: 'Выберите счёт' }}
          />
        </div>

        <div className={containerClasses}>
          <Label className="text-base font-medium ml-1 flex items-center gap-2">
            <CalendarIcon className="size-4 opacity-70" /> Дата
          </Label>
          <Popover>
            <PopoverTrigger asChild disabled={isFormDisabled}>
              <Button
                className={cn(
                  isFormDisabled
                    ? fieldClassesDisabled
                    : fieldClasses,
                  'justify-start font-normal text-left cursor-pointer'
                )}
                disabled={isFormDisabled}
                variant="outline"
              >
                <span className="truncate">
                  {format(watch('date'), 'd MMMM yyyy', { locale: ru })}
                </span>
              </Button>
            </PopoverTrigger>
            {!isFormDisabled && (
              <PopoverContent
                align="start"
                className="w-auto p-0 border border-border bg-card shadow-2xl rounded-2xl"
              >
                <Calendar
                  className="p-3"
                  locale={ru as unknown as DayPickerLocale}
                  mode="single"
                  selected={watch('date')}
                  onSelect={d =>
                    d &&
                    setValue('date', normalizeDate(d), {
                      shouldValidate: true
                    })
                  }
                />
              </PopoverContent>
            )}
          </Popover>
        </div>

        <div className={containerClasses}>
          <Label className="text-base font-medium ml-1 flex items-center gap-2">
            <FileText className="size-4 opacity-70" /> Заметка
          </Label>
          <Input
            className={cn(
              isFormDisabled ? fieldClassesDisabled : fieldClasses
            )}
            disabled={isFormDisabled}
            placeholder="На что потратили?"
            {...register('description')}
          />
        </div>
      </form>
    </div>
  )
}
