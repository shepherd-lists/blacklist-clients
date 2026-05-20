import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fetchHashedBlacklist } from '../src/fetch-hashed-blacklist.js'
import { txidToDigest } from '../src/core.js'

const TXIDS = [
	'BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ',
	'AaZqu_uG0YsBe11rxnFhWZjxZmJ8zVqYxZCgmO5XbgQ',
	'_FmIo3rRr4WyaUSP_w1d9YMHrPJxAghw5gmcXdKrW8U',
]

const buildBlob = (txids: string[]) => Buffer.concat([...txids.map(txidToDigest)].sort(Buffer.compare))
const digestHeader = (body: Buffer) => `sha-256=:${createHash('sha256').update(body).digest('base64')}:`

/** records each call so tests can assert HEAD-vs-GET and call counts. */
const makeFetchStub = (responses: Array<{ method?: string; body?: Buffer; digest?: string; status?: number }>) => {
	const calls: Array<{ url: string; method: string }> = []
	let i = 0
	const fetchImpl: typeof fetch = async (input, init) => {
		const url = typeof input === 'string' ? input : input.toString()
		const method = init?.method ?? 'GET'
		calls.push({ url, method })
		const r = responses[i++]
		if (!r) throw new Error(`fetch stub exhausted at call ${i}`)
		if (r.method && r.method !== method) throw new Error(`expected ${r.method} but got ${method} at call ${i}`)
		const headers = new Headers()
		if (r.digest) headers.set('content-digest', r.digest)
		const body = r.body ?? Buffer.alloc(0)
		const status = r.status ?? 200
		return new Response(method === 'HEAD' ? null : body, { status, headers })
	}
	return { fetchImpl, calls }
}

test('factory resolves with a loaded blob', async () => {
	const body = buildBlob(TXIDS)
	const { fetchImpl, calls } = makeFetchStub([{ method: 'GET', body, digest: digestHeader(body) }])

	const list = await fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 0, fetchImpl })

	assert.equal(list.count, TXIDS.length)
	assert.deepEqual(list.blob, body)
	assert.deepEqual(calls, [{ url: 'https://example/x', method: 'GET' }])
})

test('contains finds present txids and misses absent ones', async () => {
	const body = buildBlob(TXIDS)
	const { fetchImpl } = makeFetchStub([{ method: 'GET', body, digest: digestHeader(body) }])
	const list = await fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 0, fetchImpl })

	for (const txid of TXIDS) {
		assert.equal(list.contains(txid), true, `should contain ${txid}`)
	}
	assert.equal(list.contains('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false)
})

test('refresh skips GET when HEAD digest matches', async () => {
	const body = buildBlob(TXIDS)
	const digest = digestHeader(body)
	const { fetchImpl, calls } = makeFetchStub([
		{ method: 'GET', body, digest },
		{ method: 'HEAD', digest },
	])

	const list = await fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 0, fetchImpl })
	const changed = await list.refresh()

	assert.equal(changed, false)
	assert.deepEqual(calls.map(c => c.method), ['GET', 'HEAD'])
})

test('refresh re-downloads when HEAD digest changes', async () => {
	const body1 = buildBlob(TXIDS.slice(0, 2))
	const body2 = buildBlob(TXIDS)
	const digest1 = digestHeader(body1)
	const digest2 = digestHeader(body2)
	const { fetchImpl, calls } = makeFetchStub([
		{ method: 'GET', body: body1, digest: digest1 },
		{ method: 'HEAD', digest: digest2 },
		{ method: 'GET', body: body2, digest: digest2 },
	])

	const list = await fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 0, fetchImpl })
	assert.equal(list.count, 2)

	const changed = await list.refresh()
	assert.equal(changed, true)
	assert.equal(list.count, TXIDS.length)
	assert.deepEqual(list.blob, body2)
	assert.deepEqual(calls.map(c => c.method), ['GET', 'HEAD', 'GET'])
})

test('refresh throws when HEAD omits Content-Digest', async () => {
	const body = buildBlob(TXIDS)
	const { fetchImpl, calls } = makeFetchStub([
		{ method: 'GET', body, digest: digestHeader(body) },
		{ method: 'HEAD' }, // no digest
	])

	const list = await fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 0, fetchImpl })
	await assert.rejects(() => list.refresh(), /Content-Digest header missing/)
	assert.deepEqual(calls.map(c => c.method), ['GET', 'HEAD'])
})

test('factory rejects when GET returns a tampered body that mismatches digest', async () => {
	const real = buildBlob(TXIDS)
	const tampered = Buffer.from(real)
	tampered[0] ^= 0xff
	const { fetchImpl } = makeFetchStub([{ method: 'GET', body: tampered, digest: digestHeader(real) }])

	await assert.rejects(
		() => fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 0, fetchImpl }),
		/Content-Digest mismatch/,
	)
})

test('stop clears the refresh interval', async () => {
	const body = buildBlob(TXIDS)
	const { fetchImpl } = makeFetchStub([{ method: 'GET', body, digest: digestHeader(body) }])
	const list = await fetchHashedBlacklist({ url: 'https://example/x', refreshIntervalMs: 5 * 60_000, fetchImpl })
	// no assertion on internals — just make sure stop() doesn't throw and process can exit
	list.stop()
})
