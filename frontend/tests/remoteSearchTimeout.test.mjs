import assert from 'node:assert/strict'
import test from 'node:test'
import api from '../src/api/client.js'
import { searchBooks } from '../src/api/search.js'

test('only remote book search gets the single-page or multi-source timeout on every page', async t => {
  const original = api.defaults.adapter
  t.after(() => { api.defaults.adapter = original })
  api.defaults.adapter = async config => ({ data: [], status: 200, headers: {}, config })
  const signal = new AbortController().signal
  for (const [params, timeout] of [
    [{ sourceIds: [7], page: 1 }, 30_000],
    [{ sourceIds: [7], page: 2 }, 30_000],
    [{ sourceIds: [7, 8], lastIndex: -1 }, 180_000],
    [{ sourceIds: [7, 8], lastIndex: 1 }, 180_000],
  ]) {
    const payload = { keyword: '搜索', ...params }
    const { config } = await searchBooks(payload, { signal })
    assert.equal(config.url, '/search')
    assert.equal(config.method, 'post')
    assert.deepEqual(JSON.parse(config.data), payload)
    assert.equal(config.timeout, timeout)
    assert.equal(config.signal, signal)
  }
  assert.equal((await api.get('/sources')).config.timeout, 12_000)
})
