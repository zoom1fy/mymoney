'use client'

import {
  Banknote,
  Coins,
  Folder,
  LayoutGrid,
  Palette,
  Wallet
} from 'lucide-react'
import { RefObject } from 'react'
import { UseFormReturn } from 'react-hook-form'
import { NumericFormat } from 'react-number-format'

import { IconPicker } from '@/components/ui/icon-picker/icon-picker'
import { Input } from '@/components/ui/shadui/input'
import { Label } from '@/components/ui/shadui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/shadui/select'
import { ICurrency } from '@/services/currency.service'

import {
  AccountCategoryEnum,
  AccountTypeEnum,
  ICreateAccount,
  accountCategories,
  accountCategoryNameMap,
  accountIcons,
  accountTypeNameMap,
  accountTypes
} from '@/types/account.type'

import { cn } from '@/lib/cn'

interface Props {
  currencies: ICurrency[]
  form: UseFormReturn<ICreateAccount>
  formHeight: number | undefined
  formRef: RefObject<HTMLDivElement | null>
  isEdit: boolean
  selectedIcon: string | undefined
}

const fieldClasses =
  '!h-14 w-full text-lg px-6 rounded-xl bg-background border-2'
const containerClasses = 'w-full min-w-0 space-y-2'

export function AccountFormFields({
  currencies,
  form,
  formHeight,
  formRef,
  isEdit,
  selectedIcon
}: Props) {
  const {
    register,
    watch,
    setValue,
    formState: { errors }
  } = form

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="self-start space-y-4" ref={formRef}>
        <div className={containerClasses}>
          <Label className="text-base font-medium ml-1 flex items-center gap-2">
            <Wallet className="size-4 opacity-70" /> Название
          </Label>
          <Input
            className={cn(fieldClasses)}
            placeholder="Зарплатная карта"
            {...register('name', { required: 'Обязательное поле' })}
          />
          {errors.name && (
            <p className="text-destructive text-sm">
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={containerClasses}>
            <Label className="text-base font-medium ml-1 flex items-center gap-2">
              <Banknote className="size-4 opacity-70" /> Баланс
            </Label>
            <NumericFormat
              allowNegative={false}
              className={cn(
                fieldClasses,
                'text-2xl font-bold border-2 focus-visible:ring-offset-0',
                errors.currentBalance && 'border-destructive'
              )}
              customInput={Input}
              decimalScale={2}
              decimalSeparator=","
              isAllowed={values => {
                const { value } = values
                const digits = value.replace(/\D/g, '')
                return digits.length <= 10
              }}
              placeholder="0,00"
              thousandSeparator=" "
              value={watch('currentBalance')}
              onValueChange={values => {
                setValue('currentBalance', values.floatValue || 0)
              }}
            />
            {errors.currentBalance && (
              <p className="text-destructive text-sm">
                {errors.currentBalance.message}
              </p>
            )}
          </div>

          <div className={containerClasses}>
            <Label className="text-base font-medium ml-1 flex items-center gap-2">
              <Coins className="size-4 opacity-70" /> Валюта
            </Label>
            <Select
              disabled={isEdit}
              value={watch('currencyCode')}
              onValueChange={v => setValue('currencyCode', v)}
            >
              <SelectTrigger
                className={cn(
                  fieldClasses,
                  'flex items-center justify-between cursor-pointer',
                  errors.currencyCode && 'border-destructive'
                )}
              >
                <SelectValue placeholder="Валюта" />
              </SelectTrigger>
              <SelectContent className="rounded-xl bg-background max-h-60">
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground mt-1 pt-2">
                  Фиат
                </div>
                {currencies
                  .filter(c => c.type === 'FIAT')
                  .map(c => (
                    <SelectItem
                      key={c.code}
                      value={c.code}
                    >
                      {c.symbol} {c.name}
                    </SelectItem>
                  ))}
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-t border-border mt-1 pt-2">
                  Криптовалюты
                </div>
                {currencies
                  .filter(c => c.type === 'CRYPTO')
                  .map(c => (
                    <SelectItem
                      key={c.code}
                      value={c.code}
                    >
                      {c.symbol} {c.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={containerClasses}>
            <Label className="text-base font-medium ml-1 flex items-center gap-2">
              <Folder className="size-4 opacity-70" /> Категория
            </Label>
            <Select
              value={watch('categoryId')?.toString()}
              onValueChange={v =>
                setValue('categoryId', Number(v) as AccountCategoryEnum)
              }
            >
              <SelectTrigger
                className={cn(
                  fieldClasses,
                  'flex items-center justify-between cursor-pointer',
                  errors.categoryId && 'border-destructive'
                )}
              >
                <SelectValue placeholder="Категория" />
              </SelectTrigger>
              <SelectContent className="rounded-xl bg-background">
                {accountCategories.map(category => (
                  <SelectItem
                    key={category}
                    value={String(category)}
                  >
                    {accountCategoryNameMap[category]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className={containerClasses}>
            <Label className="text-base font-medium ml-1 flex items-center gap-2">
              <LayoutGrid className="size-4 opacity-70" /> Тип
            </Label>
            <Select
              value={watch('typeId')?.toString()}
              onValueChange={v =>
                setValue('typeId', Number(v) as AccountTypeEnum)
              }
            >
              <SelectTrigger
                className={cn(
                  fieldClasses,
                  'flex items-center justify-between cursor-pointer',
                  errors.typeId && 'border-destructive'
                )}
              >
                <SelectValue placeholder="Тип" />
              </SelectTrigger>
              <SelectContent className="rounded-xl bg-background">
                {accountTypes.map(type => (
                  <SelectItem
                    key={type}
                    value={String(type)}
                  >
                    {accountTypeNameMap[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div
        className="flex flex-col"
        style={formHeight ? { height: formHeight } : undefined}
      >
        <Label className="text-base font-medium ml-1 mb-2 flex items-center gap-2">
          <Palette className="size-4 opacity-70" /> Иконка
        </Label>
        <IconPicker
          gridClassName="lg:grid-cols-5"
          icons={accountIcons}
          scrollAreaClassName="flex-1 min-h-0 max-h-[17rem]"
          value={selectedIcon}
          onChange={icon => setValue('icon', icon)}
        />
      </div>
    </div>
  )
}
