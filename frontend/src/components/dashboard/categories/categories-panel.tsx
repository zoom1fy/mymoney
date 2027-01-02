'use client'

import { useState } from 'react'

import { ICategory } from '@/types/category.type'

import { DonutItem } from '@/lib/transactions-donut'

import { ArchiveModal } from './archive-modal'
import { CategoryGrid } from './category-grid'
import { CategoryToggle } from './category-toggle'
import { EditModeButton } from './edit-mode-button'

interface CategoriesPanelProps {
  isExpense: boolean
  onExpenseChange: (value: boolean) => void
  donutData?: DonutItem[]
  categories: ICategory[]
  isLoading?: boolean
  activeCategoryId?: number | null
}

export function CategoriesPanel({
  isExpense,
  onExpenseChange,
  donutData,
  categories,
  isLoading,
  activeCategoryId
}: CategoriesPanelProps) {
  const [isEditMode, setIsEditMode] = useState(false)

  return (
    <div className="flex w-full grow flex-col">
      <div className="flex flex-1 flex-col gap-6 rounded-2xl border bg-card/50 backdrop-blur-sm p-6">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <CategoryToggle
              isExpense={isExpense}
              onChange={onExpenseChange}
            />
          </div>
          <ArchiveModal isExpense={isExpense} />
          <EditModeButton
            isActive={isEditMode}
            onToggle={() => setIsEditMode(current => !current)}
          />
        </div>

        <CategoryGrid
          activeCategoryId={activeCategoryId}
          categories={categories}
          donutData={donutData}
          isEditMode={isEditMode}
          isExpense={isExpense}
          isLoading={isLoading}
        />
      </div>
    </div>
  )
}
