'use client'

import { Check, HelpCircle, LayoutGrid } from 'lucide-react'
import { memo, useCallback, useDeferredValue, useMemo } from 'react'

import { SegmentedControl } from '@/components/ui/segmented-control'

import { ICategory, categoryIcons } from '@/types/category.type'

import { cn } from '@/lib/cn'
import { applyAlphaToHex } from '@/lib/color-utils'

export type FilterType = 'all' | 'income' | 'expense'

interface TransactionFiltersProps {
  filterType: FilterType
  setFilterType: (value: FilterType) => void
  filterCategory: number | 'all'
  setFilterCategory: (value: number | 'all') => void
  categories: ICategory[]
}

const FALLBACK_COLOR = '#8B5CF6'

// Keep expenses first in "all" mode so the grid order stays stable across
// segment switches.
function filterCategoriesByType(
  categories: ICategory[],
  type: FilterType
): ICategory[] {
  if (type === 'all') {
    return [
      ...categories.filter(category => category.isExpense),
      ...categories.filter(category => !category.isExpense)
    ]
  }

  return categories.filter(category =>
    type === 'expense' ? category.isExpense : !category.isExpense
  )
}

interface CategoryChipProps {
  category: ICategory
  isSelected: boolean
  onSelect: (id: number) => void
}

// Memoized so switching the segment only repaints chips whose selection changed
const CategoryChip = memo(function CategoryChip({
  category,
  isSelected,
  onSelect
}: CategoryChipProps) {
  const color = category.color || FALLBACK_COLOR
  const IconComponent =
    (category.icon && categoryIcons[category.icon]) || HelpCircle

  return (
    <button
      aria-pressed={isSelected}
      className={cn(
        'flex h-10 min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-left text-[13px] font-medium transition-colors duration-200',
        isSelected
          ? 'text-foreground shadow-sm'
          : 'border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground'
      )}
      style={
        isSelected
          ? {
              borderColor: applyAlphaToHex(color, 0.55),
              backgroundColor: applyAlphaToHex(color, 0.12)
            }
          : undefined
      }
      title={category.name}
      type="button"
      onClick={() => onSelect(category.id)}
    >
      <span
        className="flex size-6 shrink-0 items-center justify-center rounded-lg"
        style={{
          backgroundColor: applyAlphaToHex(color, isSelected ? 0.85 : 0.45)
        }}
      >
        <IconComponent className="size-3.5 text-white" />
      </span>
      <span className="truncate">{category.name}</span>
      {isSelected && (
        <Check
          className="ml-auto size-3.5 shrink-0"
          style={{ color }}
        />
      )}
    </button>
  )
})

// Type switch and scrollable category chip grid for the transaction list modal.
export const TransactionFilters = memo(function TransactionFilters({
  filterType,
  setFilterType,
  filterCategory,
  setFilterCategory,
  categories
}: TransactionFiltersProps) {
  // The active segment updates immediately; the heavier grid catches up in a
  // lower-priority render so the click does not block the frame.
  const deferredFilterType = useDeferredValue(filterType)

  // Keep the selected category valid when switching between income and expense
  const handleTypeChange = (value: FilterType) => {
    setFilterType(value)
    if (filterCategory === 'all') return

    const selected = categories.find(c => c.id === filterCategory)
    const isCompatible =
      selected &&
      (value === 'all' ||
        (value === 'expense' ? selected.isExpense : !selected.isExpense))

    if (!isCompatible) setFilterCategory('all')
  }

  const filteredCategories = useMemo(
    () => filterCategoriesByType(categories, deferredFilterType),
    [categories, deferredFilterType]
  )

  // Stable handler lets memoized chips skip re-rendering on selection changes.
  const handleSelectCategory = useCallback(
    (id: number) => setFilterCategory(id),
    [setFilterCategory]
  )

  return (
    <div className="flex h-full flex-col gap-4 rounded-2xl border border-border/60 bg-card/50 p-4">
      <SegmentedControl
        className="shrink-0"
        options={[
          { value: 'all', label: 'Все' },
          { value: 'expense', label: 'Расходы' },
          { value: 'income', label: 'Доходы' }
        ]}
        value={filterType}
        onChange={handleTypeChange}
      />

      <div className="min-h-0 flex-1">
        <div className="max-h-[280px] overflow-y-auto overscroll-contain rounded-xl border border-border/60 bg-background/40 p-2 lg:h-full lg:max-h-none">
          {filteredCategories.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              Категории не найдены
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                aria-pressed={filterCategory === 'all'}
                className={cn(
                  'col-span-2 flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-left text-[13px] font-medium transition-colors duration-200',
                  filterCategory === 'all'
                    ? 'border-primary/50 bg-primary/10 text-foreground shadow-sm'
                    : 'border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground'
                )}
                type="button"
                onClick={() => setFilterCategory('all')}
              >
                <span
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-lg',
                    filterCategory === 'all'
                      ? 'bg-primary/20 text-primary'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  <LayoutGrid className="size-3.5" />
                </span>
                <span className="truncate">Все категории</span>
                {filterCategory === 'all' && (
                  <Check className="ml-auto size-3.5 shrink-0 text-primary" />
                )}
              </button>

              {filteredCategories.map(category => (
                <CategoryChip
                  category={category}
                  isSelected={filterCategory === category.id}
                  key={category.id}
                  onSelect={handleSelectCategory}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
})
