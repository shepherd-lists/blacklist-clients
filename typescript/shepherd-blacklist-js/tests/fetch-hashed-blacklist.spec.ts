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

const TXID_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const TXID_B = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

const buildBlob = (txids: string[]) => Buffer.concat([...txids.map(txidToDigest)].sort(Buffer.compare))
const digestOf = (body: Buffer) => `sha-256=:${createHash('sha256').update(body).digest('base64')}:`

/**
 * Drives the factory through a scripted sequence of GQL POSTs and gateway GETs.
 * Each script entry is matched against the next fetch call in order.
 */
type Step =
	| { kind: 'gql'; txid: string; digest: string }
	| { kind: 'get'; url: string; body: Buffer; status?: number }

const makeFetchStub = (steps: Step[]) => {
	const calls: Array<{ url: string; method: string }> = []
	let i = 0
	const fetchImpl: typeof fetch = async (input, init) => {
		const url = typeof input === 'string' ? input : input.toString()
		const method = init?.method ?? 'GET'
		calls.push({ url, method })
		const step = steps[i++]
		if (!step) throw new Error(`fetch stub exhausted at call ${i} (${method} ${url})`)
		if (step.kind === 'gql') {
			if (method !== 'POST') throw new Error(`expected POST (gql) at call ${i}, got ${method}`)
			return new Response(JSON.stringify({
				data: { transactions: { edges: [{ node: { id: step.txid, tags: [{ name: 'Content-Digest', value: step.digest }] } }] } },
			}), { status: 200, headers: { 'content-type': 'application/json' } })
		}
		if (method !== 'GET') throw new Error(`expected GET at call ${i}, got ${method}`)
		if (url !== step.url) throw new Error(`expected GET ${step.url} at call ${i}, got ${url}`)
		return new Response(step.body, { status: step.status ?? 200 })
	}
	return { fetchImpl, calls }
}

test('factory discovers latest txid and loads its blob', async () => {
	const body = buildBlob(TXIDS)
	const digest = digestOf(body)
	const { fetchImpl, calls } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest },
		{ kind: 'get', url: `https://arweave.net/${TXID_A}`, body },
	])

	const list = await fetchHashedBlacklist({ refreshIntervalMs: 0, fetchImpl })

	assert.equal(list.count, TXIDS.length)
	assert.deepEqual(list.blob, body)
	assert.equal(list.txid, TXID_A)
	assert.equal(list.url, `https://arweave.net/${TXID_A}`)
	assert.deepEqual(calls.map(c => c.method), ['POST', 'GET'])
})

test('factory honours custom gatewayBase', async () => {
	const body = buildBlob(TXIDS)
	const digest = digestOf(body)
	const { fetchImpl } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest },
		{ kind: 'get', url: `https://my-gateway.example/${TXID_A}`, body },
	])

	const list = await fetchHashedBlacklist({
		refreshIntervalMs: 0,
		gatewayBase: 'https://my-gateway.example',
		fetchImpl,
	})

	assert.equal(list.url, `https://my-gateway.example/${TXID_A}`)
})

test('contains finds present txids and misses absent ones', async () => {
	const body = buildBlob(TXIDS)
	const digest = digestOf(body)
	const { fetchImpl } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest },
		{ kind: 'get', url: `https://arweave.net/${TXID_A}`, body },
	])
	const list = await fetchHashedBlacklist({ refreshIntervalMs: 0, fetchImpl })

	for (const txid of TXIDS) {
		assert.equal(list.contains(txid), true, `should contain ${txid}`)
	}
	assert.equal(list.contains('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false)
})

test('refresh skips GET when GQL digest matches', async () => {
	const body = buildBlob(TXIDS)
	const digest = digestOf(body)
	const { fetchImpl, calls } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest },
		{ kind: 'get', url: `https://arweave.net/${TXID_A}`, body },
		{ kind: 'gql', txid: TXID_A, digest },
	])

	const list = await fetchHashedBlacklist({ refreshIntervalMs: 0, fetchImpl })
	const changed = await list.refresh()

	assert.equal(changed, false)
	assert.deepEqual(calls.map(c => c.method), ['POST', 'GET', 'POST'])
})

test('refresh re-downloads when GQL digest changes', async () => {
	const body1 = buildBlob(TXIDS.slice(0, 2))
	const body2 = buildBlob(TXIDS)
	const digest1 = digestOf(body1)
	const digest2 = digestOf(body2)
	const { fetchImpl, calls } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest: digest1 },
		{ kind: 'get', url: `https://arweave.net/${TXID_A}`, body: body1 },
		{ kind: 'gql', txid: TXID_B, digest: digest2 },
		{ kind: 'get', url: `https://arweave.net/${TXID_B}`, body: body2 },
	])

	const list = await fetchHashedBlacklist({ refreshIntervalMs: 0, fetchImpl })
	assert.equal(list.count, 2)

	const changed = await list.refresh()
	assert.equal(changed, true)
	assert.equal(list.count, TXIDS.length)
	assert.deepEqual(list.blob, body2)
	assert.equal(list.txid, TXID_B)
	assert.equal(list.url, `https://arweave.net/${TXID_B}`)
	assert.deepEqual(calls.map(c => c.method), ['POST', 'GET', 'POST', 'GET'])
})

test('factory rejects when GET returns a tampered body that mismatches digest', async () => {
	const real = buildBlob(TXIDS)
	const tampered = Buffer.from(real)
	tampered[0] ^= 0xff
	const { fetchImpl } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest: digestOf(real) },
		{ kind: 'get', url: `https://arweave.net/${TXID_A}`, body: tampered },
	])

	await assert.rejects(
		() => fetchHashedBlacklist({ refreshIntervalMs: 0, fetchImpl }),
		/Content-Digest mismatch/,
	)
})

test('stop clears the refresh interval', async () => {
	const body = buildBlob(TXIDS)
	const { fetchImpl } = makeFetchStub([
		{ kind: 'gql', txid: TXID_A, digest: digestOf(body) },
		{ kind: 'get', url: `https://arweave.net/${TXID_A}`, body },
	])
	const list = await fetchHashedBlacklist({ refreshIntervalMs: 5 * 60_000, fetchImpl })
	list.stop()
})
