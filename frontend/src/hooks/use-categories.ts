'use client'

import { catchError } from '@/api/error'
import { categoryService } from '@/services/category.service'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { ICategory, ICreateCategory } from '@/types/category.type'

// Active + archived are fetched separately so the UI can show/hide archived categories
export function useCategories() {
  const queryClient = useQueryClient()

  /** Active categories (visible in dropdowns and panel) */
  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: () => categoryService.getAll(),
    staleTime: 1000 * 60
  })

  /** Soft-deleted categories available for unarchive */
  const { data: archived = [] } = useQuery({
    queryKey: ['categories_archived'],
    queryFn: () => categoryService.getArchived(),
    staleTime: 1000 * 60
  })

  /** Create a new category and add it to the active list optimistically */
  const createMutation = useMutation({
    mutationFn: (data: ICreateCategory) => categoryService.create(data),
    onSuccess: newCategory => {
      queryClient.setQueryData<ICategory[]>(['categories'], old => [
        ...(old ?? []),
        newCategory
      ])
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Категория создана')
    },
    onError: (error: Error) => {
      const message = catchError(error) || 'Ошибка создания категории'
      toast.error(message)
    }
  })

  /** Update category in-place without refetch */
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: ICreateCategory }) =>
      categoryService.update(id, data),
    onSuccess: updated => {
      queryClient.setQueryData<ICategory[]>(['categories'], old =>
        (old ?? []).map(c => (c.id === updated.id ? updated : c))
      )
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Категория обновлена')
    },
    onError: (error: Error) => {
      const message = catchError(error) || 'Ошибка обновления'
      toast.error(message)
    }
  })

  /** Archive: remove the category and its descendants from active, then refresh */
  const deleteMutation = useMutation({
    mutationFn: (id: number) => categoryService.delete(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<ICategory[]>(['categories'], old => {
        const list = old ?? []
        // Backend archives descendants recursively, so mirror that in the cache
        const removedIds = new Set<number>([id])
        let foundChild = true
        while (foundChild) {
          foundChild = false
          for (const category of list) {
            if (
              category.parentId != null &&
              removedIds.has(category.parentId) &&
              !removedIds.has(category.id)
            ) {
              removedIds.add(category.id)
              foundChild = true
            }
          }
        }
        return list.filter(c => !removedIds.has(c.id))
      })
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      queryClient.invalidateQueries({ queryKey: ['categories_archived'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })

      toast.success('Категория перемещена в архив')
    },
    onError: (error: Error) => {
      const message = catchError(error) || 'Ошибка архивирования'
      toast.error(message)
    }
  })

  /** Unarchive: move from archived list back to active */
  const unarchiveMutation = useMutation({
    mutationFn: (id: number) => categoryService.unarchive(id),
    onSuccess: unarchived => {
      queryClient.setQueryData<ICategory[]>(['categories_archived'], old =>
        (old ?? []).filter(c => c.id !== unarchived.id)
      )

      queryClient.setQueryData<ICategory[]>(['categories'], old => {
        const list = old ?? []
        return list.some(c => c.id === unarchived.id) ? list : [...list, unarchived]
      })
      queryClient.invalidateQueries({ queryKey: ['categories'] })
      queryClient.invalidateQueries({ queryKey: ['categories_archived'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })

      toast.success('Категория восстановлена')
    },
    onError: (error: Error) => {
      const message = catchError(error) || 'Ошибка восстановления'
      toast.error(message)
    }
  })

  return {
    /** активные */
    categories,
    isLoading,

    /** архивные */
    archived,

    /** CRUD */
    createCategory: createMutation.mutateAsync,
    updateCategory: updateMutation.mutateAsync,
    deleteCategory: deleteMutation.mutateAsync,
    unarchiveCategory: unarchiveMutation.mutateAsync,

    /** состояния */
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isUnarchiving: unarchiveMutation.isPending
  }
}
