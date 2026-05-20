import { test } from 'node:test'
import assert from 'node:assert/strict'
import { binarySearch, txidToDigest } from '../src/core.js'

const TXIDS = [
	'BNttzDav3jHVnNiV7nYbQv-GY0HQ-4XXsdkE5K9ylHQ',
	'AaZqu_uG0YsBe11rxnFhWZjxZmJ8zVqYxZCgmO5XbgQ',
	'_FmIo3rRr4WyaUSP_w1d9YMHrPJxAghw5gmcXdKrW8U',
]

const buildSorted = () => Buffer.concat([...TXIDS.map(txidToDigest)].sort(Buffer.compare))

test('binarySearch finds every present digest', () => {
	const blob = buildSorted()
	for (const txid of TXIDS) {
		assert.equal(binarySearch(blob, txidToDigest(txid)), true, `should find ${txid}`)
	}
})

test('binarySearch misses absent digests', () => {
	const blob = buildSorted()
	const absent = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
	assert.equal(binarySearch(blob, txidToDigest(absent)), false)
})

test('binarySearch throws on wrong needle length', () => {
	const blob = buildSorted()
	assert.throws(() => binarySearch(blob, Buffer.alloc(16)), /needle must be 32 bytes/)
})
