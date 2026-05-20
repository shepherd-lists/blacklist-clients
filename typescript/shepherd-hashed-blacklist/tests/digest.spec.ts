import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { txidToDigest } from '../src/core.js'

const TXIDS = [
	'BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ',
	'AaZqu_uG0YsBe11rxnFhWZjxZmJ8zVqYxZCgmO5XbgQ',
	'_FmIo3rRr4WyaUSP_w1d9YMHrPJxAghw5gmcXdKrW8U',
]

test('txidToDigest decodes base64url and hashes once', () => {
	for (const txid of TXIDS) {
		const expected = createHash('sha256').update(Buffer.from(txid, 'base64url')).digest()
		assert.deepEqual(txidToDigest(txid), expected)
	}
})

test('txidToDigest returns 32 bytes', () => {
	for (const txid of TXIDS) {
		assert.equal(txidToDigest(txid).length, 32)
	}
})

test('txidToDigest throws on wrong decoded length', () => {
	assert.throws(() => txidToDigest('too-short'), /invalid base64url txid/)
})
