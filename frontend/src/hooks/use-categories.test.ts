import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCategories } from './use-categories'
import { categoryService } from '@/services/category.service'
import React from 'react'

vi.mock('@/services/category.service', () => ({
  categoryService: {
    create: vi.fn(),
    getAll: vi.fn(),
    getArchived: vi.fn(),
    unarchive: vi.fn(),
    getById: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
}

function createWrapper(queryClient = createQueryClient()) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children)
  }
}

describe('useCategories', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('returns empty arrays before data loads', () => {
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([])
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper() })
    expect(result.current.categories).toEqual([])
    expect(result.current.archived).toEqual([])
    expect(result.current.isLoading).toBe(true)
  })

  it('returns categories and archived lists', async () => {
    const categories = [{ id: 1, name: 'Food', icon: '🍕', color: '#ff0000', isExpense: true, isArchived: false }]
    const archived = [{ id: 2, name: 'Old', icon: '📦', color: '#ccc', isExpense: true, isArchived: true }]
    vi.mocked(categoryService.getAll).mockResolvedValueOnce(categories as any)
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce(archived as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    await waitFor(() => expect(result.current.archived).toEqual(archived))

    expect(result.current.categories).toEqual(categories)
  })

  it('shares the active categories query across hook instances', async () => {
    const queryClient = createQueryClient()
    const categories = [{ id: 1, name: 'Food', isExpense: true, isArchived: false }]
    vi.mocked(categoryService.getAll).mockResolvedValue(categories as any)
    vi.mocked(categoryService.getArchived).mockResolvedValue([] as any)

    const wrapper = createWrapper(queryClient)
    const first = renderHook(() => useCategories(), { wrapper })
    const second = renderHook(() => useCategories(), { wrapper })

    await waitFor(() => expect(first.result.current.isLoading).toBe(false))
    await waitFor(() => expect(second.result.current.isLoading).toBe(false))

    expect(first.result.current.categories).toEqual(categories)
    expect(second.result.current.categories).toEqual(categories)
    expect(categoryService.getAll).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryData(['categories'])).toEqual(categories)
  })

  it('createCategory calls service and returns', async () => {
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([])
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    vi.mocked(categoryService.create).mockResolvedValueOnce({ id: 3, name: 'New Cat' } as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await result.current.createCategory({ name: 'New Cat', isExpense: true } as any)

    expect(categoryService.create).toHaveBeenCalledWith({ name: 'New Cat', isExpense: true })
  })

  it('createCategory appends to the active cache and invalidates dashboard', async () => {
    const queryClient = createQueryClient()
    const created = { id: 3, name: 'New Cat', isExpense: true, isArchived: false }
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([])
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    vi.mocked(categoryService.create).mockResolvedValueOnce(created as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper(queryClient) })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined)

    await result.current.createCategory({ name: 'New Cat', isExpense: true } as any)

    expect(queryClient.getQueryData(['categories'])).toEqual([created])
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] })
  })

  it('updateCategory calls service with correct params', async () => {
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([{ id: 1, name: 'Old Cat' }] as any)
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    vi.mocked(categoryService.update).mockResolvedValueOnce({ id: 1, name: 'Updated' } as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await result.current.updateCategory({ id: 1, data: { name: 'Updated' } as any })

    expect(categoryService.update).toHaveBeenCalledWith(1, { name: 'Updated' })
  })

  it('updateCategory replaces the matching item and invalidates dashboard', async () => {
    const queryClient = createQueryClient()
    const updated = { id: 1, name: 'Updated', isExpense: true, isArchived: false }
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([{ id: 1, name: 'Old Cat' }] as any)
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    vi.mocked(categoryService.update).mockResolvedValueOnce(updated as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper(queryClient) })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined)

    await result.current.updateCategory({ id: 1, data: { name: 'Updated' } as any })

    expect(queryClient.getQueryData(['categories'])).toEqual([updated])
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] })
  })

  it('deleteCategory calls service', async () => {
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([{ id: 1, name: 'ToDelete' }] as any)
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    vi.mocked(categoryService.delete).mockResolvedValueOnce({ success: true })

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await result.current.deleteCategory(1)

    expect(categoryService.delete).toHaveBeenCalledWith(1)
  })

  it('deleteCategory removes category and descendants and invalidates active/archived caches', async () => {
    const queryClient = createQueryClient()
    const categories = [
      { id: 1, name: 'Parent', isExpense: true, isArchived: false },
      { id: 2, name: 'Child', parentId: 1, isExpense: true, isArchived: false },
      { id: 3, name: 'Grandchild', parentId: 2, isExpense: true, isArchived: false },
      { id: 4, name: 'Other', isExpense: true, isArchived: false },
    ]
    vi.mocked(categoryService.getAll).mockResolvedValueOnce(categories as any)
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([])
    vi.mocked(categoryService.delete).mockResolvedValueOnce({ success: true })

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper(queryClient) })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined)

    await result.current.deleteCategory(1)

    expect(queryClient.getQueryData(['categories'])).toEqual([categories[3]])
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories_archived'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] })
  })

  it('unarchiveCategory calls service and returns', async () => {
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([])
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce([{ id: 5, name: 'Archived' }] as any)
    vi.mocked(categoryService.unarchive).mockResolvedValueOnce({ id: 5, name: 'Unarchived' } as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await result.current.unarchiveCategory(5)

    expect(categoryService.unarchive).toHaveBeenCalledWith(5)
  })

  it('unarchiveCategory moves the item to active and invalidates both category caches', async () => {
    const queryClient = createQueryClient()
    const archived = [{ id: 5, name: 'Archived', isExpense: true, isArchived: true }]
    const unarchived = { id: 5, name: 'Unarchived', isExpense: true, isArchived: false }
    vi.mocked(categoryService.getAll).mockResolvedValueOnce([])
    vi.mocked(categoryService.getArchived).mockResolvedValueOnce(archived as any)
    vi.mocked(categoryService.unarchive).mockResolvedValueOnce(unarchived as any)

    const { result } = renderHook(() => useCategories(), { wrapper: createWrapper(queryClient) })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    await waitFor(() => expect(result.current.archived).toEqual(archived))
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined)

    await result.current.unarchiveCategory(5)

    expect(queryClient.getQueryData(['categories_archived'])).toEqual([])
    expect(queryClient.getQueryData(['categories'])).toEqual([unarchived])
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['categories_archived'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] })
  })
})
