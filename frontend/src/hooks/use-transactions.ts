'use client'

import {
  InfiniteData,
  QueryKey,
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import { toast } from 'sonner'

import { catchError } from '@/api/error'
import { applyTransactionToAccounts } from '@/lib/transaction-accounts'
import { transactionService } from '@/services/transaction.service'
import { IAccount } from '@/types/account.type'
import {
  ICreateTransaction,
  ITransaction,
  ITransactionResponse,
  IUpdateTransaction
} from '@/types/transaction.type'

export function useTransactionsForPeriod(from: Date, to: Date, enabled = true) {
  return useQuery<ITransaction[]>({
    queryKey: ['transactions-period', from.toISOString(), to.toISOString()],
    queryFn: () => transactionService.getForPeriod(from, to),
    // Avoid flashing an empty list while the new date range is loading.
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60,
    enabled
  })
}

export interface UpdateTransactionVariables {
  id: number
  data: ICreateTransaction | IUpdateTransaction
  previous?: ITransaction
}

interface TransactionCacheSnapshot {
  previousTransactions?: InfiniteData<ITransactionResponse>
  previousAccounts?: IAccount[]
  previousPeriods?: Array<[QueryKey, ITransaction[] | undefined]>
}

function snapshotCaches(queryClient: ReturnType<typeof useQueryClient>) {
  return {
    previousTransactions: queryClient.getQueryData<
      InfiniteData<ITransactionResponse>
    >(['transactions']),
    previousAccounts: queryClient.getQueryData<IAccount[]>(['accounts']),
    previousPeriods: queryClient.getQueriesData<ITransaction[]>({
      queryKey: ['transactions-period']
    })
  }
}

function restoreCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  snapshot?: TransactionCacheSnapshot
) {
  if (!snapshot) return

  if (snapshot.previousTransactions !== undefined) {
    queryClient.setQueryData(['transactions'], snapshot.previousTransactions)
  }
  if (snapshot.previousAccounts !== undefined) {
    queryClient.setQueryData(['accounts'], snapshot.previousAccounts)
  }
  snapshot.previousPeriods?.forEach(([key, data]) => {
    if (data !== undefined) {
      queryClient.setQueryData(key, data)
    }
  })
}

function findCachedTransaction(
  queryClient: ReturnType<typeof useQueryClient>,
  id: number
): ITransaction | undefined {
  const infinite = queryClient.getQueryData<
    InfiniteData<ITransactionResponse>
  >(['transactions'])
  const fromInfinite = infinite?.pages
    .flatMap(page => page.data)
    .find(item => item.id === id)
  if (fromInfinite) return fromInfinite

  const periodCaches = queryClient.getQueriesData<ITransaction[]>({
    queryKey: ['transactions-period']
  })
  for (const [, transactions] of periodCaches) {
    const found = transactions?.find(item => item.id === id)
    if (found) return found
  }

  return undefined
}

function invalidateTransactionQueries(
  queryClient: ReturnType<typeof useQueryClient>
) {
  queryClient.invalidateQueries({
    predicate: query => {
      const key = query.queryKey[0]
      return (
        key === 'accounts' ||
        key === 'dashboard' ||
        key === 'transactions-period'
      )
    },
    refetchType: 'active'
  })
}

export function useTransactionMutations() {
  const queryClient = useQueryClient()

  const createMutation = useMutation({
    mutationFn: (data: ICreateTransaction) => transactionService.create(data),
    onMutate: async newTransactionData => {
      await queryClient.cancelQueries({ queryKey: ['transactions'] })
      await queryClient.cancelQueries({ queryKey: ['accounts'] })

      const previousTransactions = queryClient.getQueryData<
        InfiniteData<ITransactionResponse>
      >(['transactions'])
      const previousAccounts = queryClient.getQueryData<IAccount[]>([
        'accounts'
      ])

      const tempId = Date.now()
      const optimisticTransaction: ITransaction = {
        ...newTransactionData,
        id: tempId,
        transactionDate:
          newTransactionData.transactionDate ?? new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      queryClient.setQueryData<InfiniteData<ITransactionResponse>>(
        ['transactions'],
        old => {
          if (!old) return old

          return {
            ...old,
            pages: old.pages.map((page, index) => {
              if (index === 0) {
                return {
                  ...page,
                  data: [optimisticTransaction, ...page.data]
                }
              }
              return page
            })
          }
        }
      )

      queryClient.setQueryData<IAccount[]>(['accounts'], old =>
        old ? applyTransactionToAccounts(old, optimisticTransaction, 1) : old
      )

      return {
        previousTransactions,
        previousAccounts,
        tempId
      }
    },
    onError: (error: Error, _variables, context) => {
      restoreCaches(queryClient, context)

      const apiError = error as { response?: { data?: { message?: string } } }
      let errorMessage = 'Ошибка при создании транзакции'
      if (apiError.response?.data?.message) {
        errorMessage = apiError.response.data.message
      } else if (error.message) {
        errorMessage = error.message
      }

      toast.error(errorMessage)
    },
    onSuccess: (createdTransaction, variables, context) => {
      queryClient.setQueryData<InfiniteData<ITransactionResponse>>(
        ['transactions'],
        old => {
          if (!old) return old

          return {
            ...old,
            pages: old.pages.map(page => ({
              ...page,
              data: page.data.map(item =>
                item.id === context?.tempId ? createdTransaction : item
              )
            }))
          }
        }
      )

      invalidateTransactionQueries(queryClient)

      toast.success('Транзакция успешно добавлена')
    }
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: UpdateTransactionVariables) =>
      transactionService.update(id, data),

    onMutate: async ({ id, data, previous }) => {
      await queryClient.cancelQueries({ queryKey: ['transactions'] })
      await queryClient.cancelQueries({ queryKey: ['accounts'] })
      await queryClient.cancelQueries({ queryKey: ['transactions-period'] })

      const snapshot = snapshotCaches(queryClient)
      const oldTransaction = previous ?? findCachedTransaction(queryClient, id)

      const mergeTransaction = (base: ITransaction): ITransaction =>
        ({ ...base, ...data, id: base.id }) as ITransaction

      const updatedTransaction = oldTransaction
        ? mergeTransaction(oldTransaction)
        : undefined

      queryClient.setQueryData<InfiniteData<ITransactionResponse>>(
        ['transactions'],
        old => {
          if (!old) return old

          return {
            ...old,
            pages: old.pages.map(page => ({
              ...page,
              data: page.data.map(item =>
                item.id === id
                  ? updatedTransaction ?? mergeTransaction(item)
                  : item
              )
            }))
          }
        }
      )

      queryClient.setQueriesData<ITransaction[]>(
        { queryKey: ['transactions-period'] },
        old =>
          old
            ? old.map(item =>
                item.id === id
                  ? updatedTransaction ?? mergeTransaction(item)
                  : item
              )
            : old
      )

      if (oldTransaction && updatedTransaction) {
        queryClient.setQueryData<IAccount[]>(['accounts'], old =>
          old
            ? applyTransactionToAccounts(
                applyTransactionToAccounts(old, oldTransaction, -1),
                updatedTransaction,
                1
              )
            : old
        )
      }

      return snapshot
    },

    onError: (error: Error, _variables, context) => {
      restoreCaches(queryClient, context)

      toast.error(catchError(error) || 'Ошибка обновления')
    },

    onSuccess: () => {
      invalidateTransactionQueries(queryClient)

      toast.success('Транзакция обновлена')
    }
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => transactionService.delete(id),

    onMutate: async id => {
      await queryClient.cancelQueries({ queryKey: ['transactions'] })
      await queryClient.cancelQueries({ queryKey: ['accounts'] })
      await queryClient.cancelQueries({ queryKey: ['transactions-period'] })

      const snapshot = snapshotCaches(queryClient)
      const deletedTransaction = findCachedTransaction(queryClient, id)

      queryClient.setQueryData<InfiniteData<ITransactionResponse>>(
        ['transactions'],
        old => {
          if (!old) return old

          return {
            ...old,
            pages: old.pages.map(page => ({
              ...page,
              data: page.data.filter(item => item.id !== id)
            }))
          }
        }
      )

      queryClient.setQueriesData<ITransaction[]>(
        { queryKey: ['transactions-period'] },
        old => (old ? old.filter(item => item.id !== id) : old)
      )

      if (deletedTransaction) {
        queryClient.setQueryData<IAccount[]>(['accounts'], old =>
          old
            ? applyTransactionToAccounts(old, deletedTransaction, -1)
            : old
        )
      }

      return snapshot
    },

    onError: (error: Error, _variables, context) => {
      restoreCaches(queryClient, context)

      const apiError = error as { response?: { data?: { message?: string } } }
      toast.error(apiError.response?.data?.message || 'Ошибка удаления')
    },

    onSuccess: () => {
      invalidateTransactionQueries(queryClient)

      toast.success('Транзакция удалена')
    }
  })

  return {
    createTransaction: createMutation.mutateAsync,
    updateTransaction: updateMutation.mutateAsync,
    deleteTransaction: deleteMutation.mutateAsync,

    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending
  }
}

export function useTransactions() {
  const query = useInfiniteQuery({
    queryKey: ['transactions'],

    queryFn: ({ pageParam }) =>
      transactionService.getAll(pageParam as number | undefined),

    initialPageParam: undefined as number | undefined,

    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,

    staleTime: 1000 * 30
  })

  const transactions = query.data?.pages.flatMap(page => page.data) ?? []
  const mutations = useTransactionMutations()

  return {
    transactions,
    isLoading: query.isLoading,

    fetchNextPage: query.fetchNextPage,
    hasNextPage: query.hasNextPage,

    ...mutations
  }
}
