import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import {
  InfiniteData,
  QueryClient,
  QueryClientProvider
} from '@tanstack/react-query'
import React from 'react'

import {
  useTransactionsForPeriod,
  useTransactions,
  useTransactionMutations
} from './use-transactions'
import { transactionService } from '@/services/transaction.service'
import {
  AccountCategoryEnum,
  AccountTypeEnum,
  IAccount
} from '@/types/account.type'
import {
  ITransaction,
  ITransactionResponse,
  TransactionType
} from '@/types/transaction.type'

vi.mock('@/services/transaction.service', () => ({
  transactionService: {
    getAll: vi.fn(),
    getForPeriod: vi.fn(),
    getSummary: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn()
  }
}))

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() }
}))

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  })
}

function createWrapper(queryClient = createQueryClient()) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      QueryClientProvider,
      { client: queryClient },
      children
    )
  }
}

function makeAccount(id: number, currentBalance: number): IAccount {
  return {
    id,
    name: `Account ${id}`,
    categoryId: AccountCategoryEnum.ACCOUNTS,
    typeId: AccountTypeEnum.BANK,
    currencyCode: 'RUB',
    currentBalance,
    isDeleted: false,
    currencySymbol: '₽',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z'
  }
}

function makeTransaction(
  transaction: Pick<
    ITransaction,
    'id' | 'type' | 'amount' | 'accountId'
  > &
    Partial<ITransaction>
): ITransaction {
  return {
    currencyCode: 'RUB',
    transactionDate: '2024-01-15T00:00:00.000Z',
    createdAt: '2024-01-15T00:00:00.000Z',
    updatedAt: '2024-01-15T00:00:00.000Z',
    ...transaction
  }
}

const periodKey = [
  'transactions-period',
  '2024-01-01T00:00:00.000Z',
  '2024-01-31T00:00:00.000Z'
] as const

function seedAccounts(queryClient: QueryClient, accounts: IAccount[]) {
  queryClient.setQueryData(['accounts'], accounts)
}

function seedTransactions(
  queryClient: QueryClient,
  transactions: ITransaction[]
) {
  queryClient.setQueryData<InfiniteData<ITransactionResponse>>(
    ['transactions'],
    {
      pages: [{ data: transactions, nextCursor: null }],
      pageParams: [undefined]
    }
  )
}

function seedPeriod(queryClient: QueryClient, transactions: ITransaction[]) {
  queryClient.setQueryData(periodKey, transactions)
}

function getAccounts(queryClient: QueryClient): IAccount[] {
  return queryClient.getQueryData<IAccount[]>(['accounts']) ?? []
}

function getTransactions(queryClient: QueryClient): ITransaction[] {
  const data = queryClient.getQueryData<
    InfiniteData<ITransactionResponse>
  >(['transactions'])
  return data?.pages.flatMap(page => page.data) ?? []
}

function getPeriodTransactions(queryClient: QueryClient): ITransaction[] {
  return queryClient.getQueryData<ITransaction[]>(periodKey) ?? []
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useTransactionsForPeriod', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('fetches transactions for a date range', async () => {
    const from = new Date('2024-01-01')
    const to = new Date('2024-01-31')
    const txs = [{ id: 1, amount: 100, type: TransactionType.INCOME }]
    vi.mocked(transactionService.getForPeriod).mockResolvedValueOnce(
      txs as any
    )

    const { result } = renderHook(() => useTransactionsForPeriod(from, to), {
      wrapper: createWrapper()
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(txs)
  })
})

describe('useTransactions', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('returns empty transactions before data loads', () => {
    vi.mocked(transactionService.getAll).mockResolvedValueOnce({
      data: [],
      nextCursor: null
    } as any)
    const { result } = renderHook(() => useTransactions(), {
      wrapper: createWrapper()
    })
    expect(result.current.transactions).toEqual([])
    expect(result.current.isLoading).toBe(true)
  })

  it('fetches initial page of transactions', async () => {
    const pageData = {
      data: [{ id: 1, amount: 100, type: TransactionType.INCOME }],
      nextCursor: null
    }
    vi.mocked(transactionService.getAll).mockResolvedValueOnce(pageData as any)

    const { result } = renderHook(() => useTransactions(), {
      wrapper: createWrapper()
    })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.transactions).toHaveLength(1)
  })

  it('createTransaction calls service', async () => {
    vi.mocked(transactionService.getAll).mockResolvedValueOnce({
      data: [],
      nextCursor: null
    } as any)
    vi.mocked(transactionService.create).mockResolvedValueOnce({ id: 1 } as any)

    const { result } = renderHook(() => useTransactions(), {
      wrapper: createWrapper()
    })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    const txData = {
      amount: 100,
      type: TransactionType.INCOME,
      accountId: 1
    } as any
    await result.current.createTransaction(txData)

    expect(transactionService.create).toHaveBeenCalledWith(txData)
  })

  it('updateTransaction calls service with correct params', async () => {
    vi.mocked(transactionService.getAll).mockResolvedValueOnce({
      data: [{ id: 1, amount: 50 }],
      nextCursor: null
    } as any)
    vi.mocked(transactionService.update).mockResolvedValueOnce({
      id: 1,
      amount: 100
    } as any)

    const { result } = renderHook(() => useTransactions(), {
      wrapper: createWrapper()
    })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await result.current.updateTransaction({
      id: 1,
      data: { amount: 100 } as any
    })

    expect(transactionService.update).toHaveBeenCalledWith(1, { amount: 100 })
  })

  it('deleteTransaction calls service', async () => {
    vi.mocked(transactionService.getAll).mockResolvedValueOnce({
      data: [
        {
          id: 1,
          amount: 50,
          type: TransactionType.INCOME,
          accountId: 1
        }
      ],
      nextCursor: null
    } as any)
    vi.mocked(transactionService.delete).mockResolvedValueOnce(undefined)

    const { result } = renderHook(() => useTransactions(), {
      wrapper: createWrapper()
    })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await result.current.deleteTransaction(1)

    expect(transactionService.delete).toHaveBeenCalledWith(1)
  })
})

describe('useTransactionMutations', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('does not fetch the transactions list', async () => {
    const queryClient = createQueryClient()
    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await Promise.resolve()

    expect(result.current.createTransaction).toBeTypeOf('function')
    expect(transactionService.getAll).not.toHaveBeenCalled()
  })

  it('applies TRANSFER optimistically to source and target accounts', async () => {
    const pending = deferred<ITransaction>()
    vi.mocked(transactionService.create).mockReturnValueOnce(pending.promise)

    const queryClient = createQueryClient()
    seedAccounts(queryClient, [makeAccount(1, 1000), makeAccount(2, 500)])
    seedTransactions(queryClient, [])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    const mutation = result.current.createTransaction({
      type: TransactionType.TRANSFER,
      amount: 200,
      accountId: 1,
      targetAccountId: 2,
      currencyCode: 'RUB'
    })

    await waitFor(() =>
      expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
        800, 700
      ])
    )

    pending.resolve(
      makeTransaction({
        id: 10,
        type: TransactionType.TRANSFER,
        amount: 200,
        accountId: 1,
        targetAccountId: 2
      })
    )
    await mutation

    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      800, 700
    ])
    expect(getTransactions(queryClient).map(tx => tx.id)).toEqual([10])
  })

  it('applies INCOME and EXPENSE signs correctly on create', async () => {
    vi.mocked(transactionService.create)
      .mockResolvedValueOnce(
        makeTransaction({
          id: 11,
          type: TransactionType.INCOME,
          amount: 100,
          accountId: 1
        })
      )
      .mockResolvedValueOnce(
        makeTransaction({
          id: 12,
          type: TransactionType.EXPENSE,
          amount: 40,
          accountId: 1
        })
      )

    const queryClient = createQueryClient()
    seedAccounts(queryClient, [makeAccount(1, 1000), makeAccount(2, 500)])
    seedTransactions(queryClient, [])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await result.current.createTransaction({
      type: TransactionType.INCOME,
      amount: 100,
      accountId: 1,
      currencyCode: 'RUB'
    })
    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1100, 500
    ])

    await result.current.createTransaction({
      type: TransactionType.EXPENSE,
      amount: 40,
      accountId: 1,
      currencyCode: 'RUB'
    })
    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1060, 500
    ])
  })

  it('reverts a deleted TRANSFER on source and target accounts and removes it from caches', async () => {
    vi.mocked(transactionService.delete).mockResolvedValueOnce(undefined)

    const queryClient = createQueryClient()
    seedAccounts(queryClient, [makeAccount(1, 800), makeAccount(2, 700)])
    const transfer = makeTransaction({
      id: 5,
      type: TransactionType.TRANSFER,
      amount: 200,
      accountId: 1,
      targetAccountId: 2
    })
    seedTransactions(queryClient, [transfer])
    seedPeriod(queryClient, [transfer])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await result.current.deleteTransaction(5)

    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1000, 500
    ])
    expect(getTransactions(queryClient)).toEqual([])
    expect(getPeriodTransactions(queryClient)).toEqual([])
  })

  it('reverts deleted EXPENSE and INCOME with the correct signs', async () => {
    vi.mocked(transactionService.delete)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)

    const queryClient = createQueryClient()
    seedAccounts(queryClient, [makeAccount(1, 900), makeAccount(2, 1100)])
    seedTransactions(queryClient, [
      makeTransaction({
        id: 21,
        type: TransactionType.EXPENSE,
        amount: 100,
        accountId: 1
      }),
      makeTransaction({
        id: 22,
        type: TransactionType.INCOME,
        amount: 100,
        accountId: 2
      })
    ])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await result.current.deleteTransaction(21)
    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1000, 1100
    ])

    await result.current.deleteTransaction(22)
    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1000, 1000
    ])
  })

  it('reverts the old effect and applies the new effect on update using previous', async () => {
    vi.mocked(transactionService.update).mockResolvedValueOnce(
      makeTransaction({
        id: 10,
        type: TransactionType.TRANSFER,
        amount: 300,
        accountId: 1,
        targetAccountId: 2
      })
    )

    const queryClient = createQueryClient()
    // Balances after the old EXPENSE of 200 from account 1
    seedAccounts(queryClient, [makeAccount(1, 800), makeAccount(2, 500)])
    const oldTransaction = makeTransaction({
      id: 10,
      type: TransactionType.EXPENSE,
      amount: 200,
      accountId: 1
    })
    seedTransactions(queryClient, [oldTransaction])
    seedPeriod(queryClient, [oldTransaction])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    const data = {
      type: TransactionType.TRANSFER,
      amount: 300,
      targetAccountId: 2
    }
    await result.current.updateTransaction({
      id: 10,
      data,
      previous: oldTransaction
    })

    expect(transactionService.update).toHaveBeenCalledWith(10, data)
    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      700, 800
    ])
    expect(getTransactions(queryClient)).toEqual([
      {
        ...oldTransaction,
        ...data,
        id: 10
      }
    ])
    expect(getPeriodTransactions(queryClient)).toEqual([
      {
        ...oldTransaction,
        ...data,
        id: 10
      }
    ])
  })

  it('finds the old transaction in period caches when previous is omitted', async () => {
    vi.mocked(transactionService.update).mockResolvedValueOnce(
      makeTransaction({
        id: 8,
        type: TransactionType.INCOME,
        amount: 250,
        accountId: 1
      })
    )

    const queryClient = createQueryClient()
    // Balances after the old INCOME of 100 to account 1
    seedAccounts(queryClient, [makeAccount(1, 1100)])
    const oldTransaction = makeTransaction({
      id: 8,
      type: TransactionType.INCOME,
      amount: 100,
      accountId: 1
    })
    seedPeriod(queryClient, [oldTransaction])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await result.current.updateTransaction({
      id: 8,
      data: { amount: 250 }
    })

    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1250
    ])
    expect(getPeriodTransactions(queryClient)).toEqual([
      { ...oldTransaction, amount: 250 }
    ])
  })

  it('rolls back transactions and accounts on create error', async () => {
    vi.mocked(transactionService.create).mockRejectedValueOnce(
      new Error('create failed')
    )

    const queryClient = createQueryClient()
    seedAccounts(queryClient, [makeAccount(1, 1000), makeAccount(2, 500)])
    const existing = makeTransaction({
      id: 1,
      type: TransactionType.INCOME,
      amount: 50,
      accountId: 1
    })
    seedTransactions(queryClient, [existing])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await expect(
      result.current.createTransaction({
        type: TransactionType.TRANSFER,
        amount: 200,
        accountId: 1,
        targetAccountId: 2,
        currencyCode: 'RUB'
      })
    ).rejects.toThrow('create failed')

    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      1000, 500
    ])
    expect(getTransactions(queryClient)).toEqual([existing])
  })

  it('rolls back transactions, period caches and accounts on update error', async () => {
    vi.mocked(transactionService.update).mockRejectedValueOnce(
      new Error('update failed')
    )

    const queryClient = createQueryClient()
    seedAccounts(queryClient, [makeAccount(1, 800), makeAccount(2, 500)])
    const oldTransaction = makeTransaction({
      id: 10,
      type: TransactionType.EXPENSE,
      amount: 200,
      accountId: 1
    })
    seedTransactions(queryClient, [oldTransaction])
    seedPeriod(queryClient, [oldTransaction])

    const { result } = renderHook(() => useTransactionMutations(), {
      wrapper: createWrapper(queryClient)
    })

    await expect(
      result.current.updateTransaction({
        id: 10,
        data: { type: TransactionType.TRANSFER, amount: 300 },
        previous: oldTransaction
      })
    ).rejects.toThrow('update failed')

    expect(getAccounts(queryClient).map(a => a.currentBalance)).toEqual([
      800, 500
    ])
    expect(getTransactions(queryClient)).toEqual([oldTransaction])
    expect(getPeriodTransactions(queryClient)).toEqual([oldTransaction])
  })
})
