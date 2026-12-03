import { ref } from 'vue'
import { createAuthenticatedOperationGuard } from '../utils/authenticatedOperation.js'
import { bookLimitDisplayError } from '../utils/bookLimit.js'

export function useRemoteBookAddToShelf(options) {
  const addingBookKey = ref('')
  let loadingRevision = 0
  const operations = options.operationGuard || createAuthenticatedOperationGuard({
    getIdentity: options.getAuthenticatedIdentity,
  })
  const saveOperations = options.saveOperationGuard || operations
  const shelf = options.shelfToRefresh

  async function addRemoteBook(book, context = {}) {
    return persistRemoteBook(book, context, normalizeCategoryIds(context.categoryIds))
  }

  async function addRemoteBookWithCategories(book, context = {}) {
    const operation = operations.begin('choose-remote-book-categories')
    let categoryIds
    try {
      categoryIds = await options.selectCategories([])
    } catch (error) {
      if (operations.canCommit(operation)) {
        options.onError(error, '选择分组失败')
      }
      return null
    }
    if (!operations.canCommit(operation) || categoryIds === null) return null
    return persistRemoteBook(book, context, normalizeCategoryIds(categoryIds))
  }

  async function persistRemoteBook(book, context, categoryIds) {
    const key = String(context.key || book?.id || book?.bookUrl || book?.url || '')
    const operation = saveOperations.begin(`add-remote-book:${key}`)
    const revision = ++loadingRevision
    addingBookKey.value = key
    const booksBeforeSave = shelf?.books
    let saved = false
    try {
      const payload = options.buildPayload(book, categoryIds, context)
      const { data } = await options.createRemoteBook(payload)
      if (!saveOperations.canCommit(operation)) return null
      saved = true
      if (shelf) {
        await refreshAfterSave(data, booksBeforeSave, operation)
        if (!saveOperations.canCommit(operation)) return null
      } else {
        options.upsertBook(data)
      }
      options.onSuccess('加入书架成功')
      return data
    } catch (error) {
      if (saveOperations.canCommit(operation)) {
        if (saved) options.onError(null, '加入书架成功，刷新书架失败')
        else options.onError(bookLimitDisplayError(error), '加入书架失败')
      }
      return null
    } finally {
      if (revision === loadingRevision) addingBookKey.value = ''
    }
  }

  async function refreshAfterSave(book, booksBeforeSave, operation) {
    try {
      await shelf.loadBooks({ all: true, requireNetwork: true })
    } catch (error) {
      if (!saveOperations.canCommit(operation)) return
      // A shelf update replaces the list. Preserve any changes seen since submission.
      if (shelf.books !== booksBeforeSave || [401, 403].includes(error?.response?.status)) throw error
      shelf.upsertBook(book)
    }
  }

  function resetOperations() {
    loadingRevision += 1
    addingBookKey.value = ''
    operations.reset()
    if (saveOperations !== operations) saveOperations.reset()
  }

  return {
    addingBookKey,
    addRemoteBook,
    addRemoteBookWithCategories,
    resetOperations,
  }
}

function normalizeCategoryIds(categoryIds) {
  const values = Array.isArray(categoryIds) ? categoryIds : [categoryIds]
  return [...new Set(values.map(Number).filter(id => Number.isInteger(id) && id > 0))]
}
