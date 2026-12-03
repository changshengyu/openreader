import api from './client.js'

export function searchBooks(payload, { signal } = {}) {
  // A multi-source page can span several successive source batches.
  const timeout = payload.sourceIds?.length === 1 ? 30_000 : 180_000
  return api.post('/search', payload, { timeout, signal })
}
