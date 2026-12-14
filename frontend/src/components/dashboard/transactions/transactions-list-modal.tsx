'use client'

import debounce from 'lodash/debounce'
import { ReceiptText, Search } from 'lucide-react'
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import { GlassCard } from '@/components/ui/cards/glass-card'
import { ModalHeader } from '@/components/ui/modal/modal-header'
import {
  Dialog,
  DialogContent,
  DialogHeader
} from '@/components/ui/shadui/dialog'
import { Input } from '@/components/ui/shadui/input'

import { ICategory } from '@/types/category.type'
import { ITransaction, TransactionType } from '@/types/transaction.type'

import { DateRangePicker } from './date-range-picker'
import { FilterType, TransactionFilters } from './transaction-filters'
import { TransactionModal } from './transaction-modal'
import { TransactionsFeed } from './transactions-feed'
import { TransactionsPagination } from './transactions-pagination'

const getCurrentMonthRange = () => {
  const now = new Date()
  return {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
  }
}

interface Props {
  transactions: ITransaction[]
  categories: ICategory[]
  isOpen: boolean
  onClose: () => void
  range: { from: Date; to: Date }
  onRangeChange: (range: { from: Date; to: Date }) => void
  pageSize?: number
}

// Transaction history modal with search, period selection, category filters
// and a paginated list.
export function TransactionsListModal({
  transactions,
  categories,
  isOpen,
  onClose,
  range,
  onRangeChange,
  pageSize = 20
}: Props) {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filterType, setFilterType] = useState<FilterType>('all')
  const [filterCategory, setFilterCategory] = useState<number | 'all'>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [editingTx, setEditingTx] = useState<ITransaction | null>(null)
  const listScrollRef = useRef<HTMLDivElement>(null)

  // Debounce search input by 350ms before filtering to avoid UI lag
  const updateDebounced = useMemo(
    () =>
      debounce((value: string) => {
        setDebouncedSearch(value)
        setCurrentPage(1)
      }, 350),
    []
  )

  // Reset all filters when dialog opens; cancel debounce on unmount
  useEffect(() => {
    if (isOpen) {
      setSearch('')
      setDebouncedSearch('')
      setFilterType('all')
      setFilterCategory('all')
      onRangeChange(getCurrentMonthRange())
      setCurrentPage(1)
    }
    return () => updateDebounced.cancel()
  }, [isOpen, updateDebounced, onRangeChange])

  // Category lookup map avoids O(n·m) search per transaction and per render
  const categoryMap = useMemo(
    () => new Map(categories.map(c => [c.id, c])),
    [categories]
  )

  // Segment and chips respond immediately; rebuilding the list is deferred so
  // a long transaction set cannot block the click frame.
  const deferredFilterType = useDeferredValue(filterType)
  const deferredFilterCategory = useDeferredValue(filterCategory)

  // Normalize searchable text and parse dates once per data/category change,
  // not on every filter switch or keystroke.
  const indexedTransactions = useMemo(
    () =>
      transactions.map(tx => ({
        tx,
        timestamp: new Date(tx.transactionDate).getTime(),
        searchText: `${tx.description ?? ''} ${
          tx.categoryId != null
            ? (categoryMap.get(tx.categoryId)?.name ?? '')
            : ''
        }`.toLowerCase()
      })),
    [transactions, categoryMap]
  )

  const filteredTransactions = useMemo(() => {
    const normalizedSearch = debouncedSearch.trim().toLowerCase()
    const fromTime = range.from.getTime()
    const toTime = range.to.getTime()
    const result: ITransaction[] = []

    // Apply cheap numeric checks before string matching so most rows skip
    // search work entirely.
    for (const { tx, timestamp, searchText } of indexedTransactions) {
      if (
        deferredFilterType === 'income' &&
        tx.type !== TransactionType.INCOME
      ) {
        continue
      }
      if (
        deferredFilterType === 'expense' &&
        tx.type !== TransactionType.EXPENSE
      ) {
        continue
      }
      if (
        deferredFilterCategory !== 'all' &&
        tx.categoryId !== deferredFilterCategory
      ) {
        continue
      }
      if (timestamp < fromTime || timestamp > toTime) continue
      if (normalizedSearch && !searchText.includes(normalizedSearch)) continue

      result.push(tx)
    }

    return result
  }, [
    indexedTransactions,
    debouncedSearch,
    deferredFilterType,
    deferredFilterCategory,
    range
  ])

  const totalPages = Math.ceil(filteredTransactions.length / pageSize)

  // Edits/deletions can shrink the result set below the active page; clamp
  // instead of leaving the user on a blank page.
  const effectivePage = Math.min(currentPage, Math.max(totalPages, 1))

  useEffect(() => {
    if (currentPage > Math.max(totalPages, 1)) {
      setCurrentPage(Math.max(totalPages, 1))
    }
  }, [currentPage, totalPages])

  // A new page or filter should start from the top of the list.
  useEffect(() => {
    listScrollRef.current?.scrollTo({ top: 0 })
  }, [
    effectivePage,
    deferredFilterType,
    deferredFilterCategory,
    debouncedSearch,
    range.from,
    range.to
  ])

  const paginatedTransactions = useMemo(() => {
    return filteredTransactions.slice(
      (effectivePage - 1) * pageSize,
      effectivePage * pageSize
    )
  }, [filteredTransactions, effectivePage, pageSize])

  // Stable callbacks keep memoized list items and the date picker from
  // re-rendering on every unrelated filter change.
  const handleEdit = useCallback((tx: ITransaction) => setEditingTx(tx), [])

  const handleCategoryChange = useCallback((value: number | 'all') => {
    setFilterCategory(value)
    setCurrentPage(1)
  }, [])

  const handleFilterTypeChange = useCallback((value: FilterType) => {
    setFilterType(value)
    setCurrentPage(1)
  }, [])

  const handleRangeChange = useCallback(
    (nextRange: { from: Date; to: Date }) => {
      onRangeChange(nextRange)
      setCurrentPage(1)
    },
    [onRangeChange]
  )

  // Scroll before switching pages so the new page starts at the top.
  const handlePageChange = useCallback((page: number) => {
    listScrollRef.current?.scrollTo({ top: 0 })
    setCurrentPage(page)
  }, [])

  // Transactions without a category cannot open the edit modal, which requires
  // a category to render the form.
  const categoryForEditing =
    editingTx?.categoryId != null
      ? categoryMap.get(editingTx.categoryId)
      : undefined

  // A new key restarts the feed entrance animation without keeping exiting
  // rows absolutely positioned inside the scroll container.
  const feedKey = `${effectivePage}-${deferredFilterType}-${deferredFilterCategory}-${debouncedSearch}`

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onClose}
    >
      <DialogContent
        className="w-[95vw] max-w-5xl sm:max-w-5xl xl:max-w-6xl p-0 max-h-[90vh] overflow-y-auto border-none bg-transparent shadow-none"
        showCloseButton={false}
      >
        <GlassCard
          className="rounded-3xl p-4 sm:p-6 md:p-10 lg:p-14 shadow-2xl"
          variant="solid"
        >
          <DialogHeader className="mb-6">
            <ModalHeader
              icon={<ReceiptText className="size-6 text-white" />}
              title="Список транзакций"
              onClose={onClose}
            />
          </DialogHeader>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4 lg:h-[60vh] lg:flex lg:flex-col">
              <div className="relative shrink-0">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  className="h-12 pl-12 text-[15px] rounded-xl bg-card/50 border-border/60"
                  placeholder="Поиск транзакций..."
                  value={search}
                  onChange={e => {
                    setSearch(e.target.value)
                    updateDebounced(e.target.value.trim())
                  }}
                />
              </div>

              <div className="shrink-0 rounded-2xl border border-border/60 bg-card/50 p-4">
                <DateRangePicker
                  value={range}
                  onChange={handleRangeChange}
                />
              </div>

              <div className="lg:flex-1 lg:min-h-0 lg:overflow-hidden">
                <TransactionFilters
                  categories={categories}
                  filterCategory={filterCategory}
                  filterType={filterType}
                  setFilterCategory={handleCategoryChange}
                  setFilterType={handleFilterTypeChange}
                />
              </div>
            </div>

            <div className="min-w-0 lg:h-[60vh] lg:flex lg:flex-col">
              <div
                className="relative max-h-[50vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-y-auto pr-1 rounded-2xl border border-border/60 bg-card/50 p-2"
                ref={listScrollRef}
              >
                <TransactionsFeed
                  categoryMap={categoryMap}
                  key={feedKey}
                  transactions={paginatedTransactions}
                  onEdit={handleEdit}
                />
              </div>

              <TransactionsPagination
                currentPage={effectivePage}
                pageSize={pageSize}
                totalCount={filteredTransactions.length}
                onPageChange={handlePageChange}
              />
            </div>
          </div>
        </GlassCard>

        {/* Single edit modal reused for any selected transaction */}
        {categoryForEditing && (
          <TransactionModal
            category={categoryForEditing}
            isExpense={editingTx!.type === TransactionType.EXPENSE}
            isOpen={!!editingTx}
            mode="edit"
            transaction={editingTx!}
            onOpenChange={isOpen => {
              if (!isOpen) setEditingTx(null)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
