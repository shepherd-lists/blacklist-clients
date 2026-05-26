import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoverLatestList } from '../src/discover-latest-list.js'

const TXID = 'BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ'
const DIGEST = 'sha-256=:7sQfMnVqEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=:'

const makeGqlStub = (response: unknown, status = 200) => {
	const calls: Array<{ url: string; init?: RequestInit }> = []
	const fetchImpl: typeof fetch = async (input, init) => {
		calls.push({ url: typeof input === 'string' ? input : input.toString(), init })
		return new Response(JSON.stringify(response), { status, headers: { 'content-type': 'application/json' } })
	}
	return { fetchImpl, calls }
}

const okEdge = (id: string, tags: Array<{ name: string; value: string }>) => ({
	data: { transactions: { edges: [{ node: { id, tags } }] } },
})

test('discoverLatestList returns txid, gateway url and Content-Digest tag', async () => {
	const tags = [
		{ name: 'App-Name', value: 'shepherd' },
		{ name: 'List-Name', value: 'hashes' },
		{ name: 'Content-Digest', value: DIGEST },
	]
	const { fetchImpl, calls } = makeGqlStub(okEdge(TXID, tags))

	const result = await discoverLatestList({ fetchImpl })

	assert.equal(result.txid, TXID)
	assert.equal(result.url, `https://arweave.net/${TXID}`)
	assert.equal(result.contentDigest, DIGEST)
	assert.deepEqual(result.tags, tags)
	assert.equal(calls.length, 1)
	assert.equal(calls[0].url, 'https://arweave-search.goldsky.com/graphql')
	assert.equal(calls[0].init?.method, 'POST')
})

test('discoverLatestList uses test profile variables', async () => {
	const { fetchImpl, calls } = makeGqlStub(okEdge(TXID, [{ name: 'Content-Digest', value: DIGEST }]))
	await discoverLatestList({ fetchImpl, listProfile: 'test' })
	const body = JSON.parse(calls[0].init!.body as string)
	assert.deepEqual(body.variables, { listName: 'test-hashes', appName: 'shepherd-test' })
})

test('discoverLatestList honours custom gateway base and strips trailing slash', async () => {
	const { fetchImpl } = makeGqlStub(okEdge(TXID, [{ name: 'Content-Digest', value: DIGEST }]))
	const result = await discoverLatestList({ fetchImpl, gatewayBase: 'https://my-gateway.example/' })
	assert.equal(result.url, `https://my-gateway.example/${TXID}`)
})

test('discoverLatestList throws when GraphQL returns errors', async () => {
	const { fetchImpl } = makeGqlStub({ errors: [{ message: 'boom' }] })
	await assert.rejects(() => discoverLatestList({ fetchImpl }), /GraphQL errors: boom/)
})

test('discoverLatestList throws when no edges are returned', async () => {
	const { fetchImpl } = makeGqlStub({ data: { transactions: { edges: [] } } })
	await assert.rejects(() => discoverLatestList({ fetchImpl }), /no transactions found/)
})

test('discoverLatestList throws when Content-Digest tag is missing', async () => {
	const { fetchImpl } = makeGqlStub(okEdge(TXID, [{ name: 'App-Name', value: 'shepherd' }]))
	await assert.rejects(() => discoverLatestList({ fetchImpl }), /missing Content-Digest tag/)
})

test('discoverLatestList throws on non-2xx GQL response', async () => {
	const { fetchImpl } = makeGqlStub({}, 500)
	await assert.rejects(() => discoverLatestList({ fetchImpl }), /POST .* failed 500/)
})
