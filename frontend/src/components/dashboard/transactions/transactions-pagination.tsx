import { AnimatePresence, motion } from 'framer-motion'
import { memo } from 'react'

import { Button } from '@/components/ui/shadui/button'

interface Props {
  currentPage: number
  totalCount: number
  pageSize: number
  onPageChange: (page: number) => void
}

// Windowed page switcher; the parent clamps the page so the range summary and
// active button always match the rendered rows.
export const TransactionsPagination = memo(function TransactionsPagination({
  currentPage,
  totalCount,
  pageSize,
  onPageChange
}: Props) {
  const totalPages = Math.ceil(totalCount / pageSize)

  // Keep the window centered around the current page and allocate only the
  // five buttons that can actually be shown.
  const windowStart = Math.max(1, Math.min(currentPage - 2, totalPages - 4))
  const windowEnd = Math.min(totalPages, windowStart + 4)
  const pages = Array.from(
    { length: Math.max(0, windowEnd - windowStart + 1) },
    (_, index) => windowStart + index
  )

  return (
    <AnimatePresence initial={false}>
      {totalPages > 1 && (
        <motion.div
          animate={{ height: 'auto', opacity: 1 }}
          className="overflow-hidden"
          exit={{ height: 0, opacity: 0 }}
          initial={{ height: 0, opacity: 0 }}
          key="pagination"
          transition={{ duration: 0.3, ease: 'easeInOut' }}
        >
          <div className="mt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm text-muted-foreground">
            <p>
              {(currentPage - 1) * pageSize + 1}-
              {Math.min(currentPage * pageSize, totalCount)} из {totalCount}
            </p>
            <div className="flex gap-1">
              {pages.map(page => (
                <Button
                  className="w-8 h-8 p-0"
                  key={page}
                  size="sm"
                  variant={currentPage === page ? 'default' : 'outline'}
                  onClick={() => onPageChange(page)}
                >
                  {page}
                </Button>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})
