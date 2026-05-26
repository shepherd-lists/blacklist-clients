import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchHashedBlacklist } from '../src/fetch-hashed-blacklist.js'

test('live: discover + load test list via GQL', async () => {
	const list = await fetchHashedBlacklist({ listProfile: 'test', refreshIntervalMs: 0 })
	try {
		assert.ok(list.count > 0, `expected non-zero count, got ${list.count}`)
		assert.equal(list.blob.length % 32, 0)
		console.log(`live test list: txid=${list.txid} ${list.count} digests, ${list.blob.length} bytes`)
	} finally {
		list.stop()
	}
})

test('live: test a positive txid', async () => {
	const list = await fetchHashedBlacklist({ listProfile: 'test', refreshIntervalMs: 0 })
	try {
		assert.equal(list.contains('DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew'), true) // positive txid
		assert.equal(list.contains('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false) // negative txid
	} finally {
		list.stop()
	}
})
