'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'

import { ICategory } from '@/types/category.type'

import { TransactionModal } from '../transactions/transaction-modal'
import { CategoryItem } from './category-item'
import { CategoryItemSkeleton } from './category-item-skeleton'
import { CategoryModal } from './category-modal'

interface CategoryGridProps {
  categories: ICategory[]
  isExpense: boolean
  isEditMode: boolean
  donutData?: { id: number; value: number; color?: string }[]
  isLoading?: boolean
  activeCategoryId?: number | null
}

export function CategoryGrid({
  categories,
  isExpense,
  isEditMode,
  donutData,
  isLoading,
  activeCategoryId
}: CategoryGridProps) {
  const filteredCategories = categories.filter(category => category.isExpense === isExpense)
  const rootCategories = filteredCategories.filter(category => !category.parentId)
  // Only dim the grid when the hovered slice maps to a visible category.
  const effectiveActiveId =
    activeCategoryId != null &&
    rootCategories.some(category => category.id === activeCategoryId)
      ? activeCategoryId
      : null

  const donutSummaryByCategoryId = new Map(
    donutData?.map(entry => [entry.id, { amount: entry.value, color: entry.color }]) || []
  )

  const [editCategory, setEditCategory] = useState<ICategory | null>(null)
  const [transactionCategory, setTransactionCategory] =
    useState<ICategory | null>(null)

  const skeletonCount = 9

  return (
    <>
      <div className="h-[560px] grow overflow-y-auto pr-2 pt-1">
        <div className="grid grid-cols-3 gap-6">
          {isLoading
            ? Array.from({ length: skeletonCount }).map((_, index) => (
                <CategoryItemSkeleton key={`skeleton-${index}`} />
              ))
            : rootCategories.map(category => {
                const summary = donutSummaryByCategoryId.get(category.id) || {
                  amount: 0,
                  color: undefined
                }

                return (
                  <CategoryItem
                    amount={summary.amount}
                    color={summary.color}
                    icon={category.icon}
                    isActive={effectiveActiveId === category.id}
                    isDimmed={
                      effectiveActiveId !== null &&
                      effectiveActiveId !== category.id
                    }
                    isEditMode={isEditMode}
                    key={category.id}
                    name={category.name}
                    onClick={() => {
                      if (isEditMode) {
                        setEditCategory(category)
                      } else {
                        setTransactionCategory(category)
                      }
                    }}
                  />
                )
              })}

          {!isLoading && (
            <CategoryModal
              isExpense={isExpense}
              trigger={
                <button className="flex flex-col items-center gap-2 group cursor-pointer">
                  <div className="size-16 rounded-full border border-dashed flex items-center justify-center transition-all group-hover:bg-primary/10">
                    <Plus className="size-6 text-muted-foreground transition-all duration-500 group-hover:rotate-90" />
                  </div>
                  <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                    Добавить
                  </span>
                </button>
              }
            />
          )}
        </div>
      </div>

      {editCategory && (
        <CategoryModal
          category={editCategory}
          isExpense={isExpense}
          mode="edit"
          onClose={() => setEditCategory(null)}
        />
      )}

      {transactionCategory && (
        <TransactionModal
          category={transactionCategory}
          isExpense={isExpense}
          isOpen={!!transactionCategory}
          mode="create"
          onOpenChange={open => {
            if (!open) setTransactionCategory(null)
          }}
        />
      )}
    </>
  )
}
