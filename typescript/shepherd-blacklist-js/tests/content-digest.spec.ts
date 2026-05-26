import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { verifyBlobDigest } from '../src/content-digest.js'

const digestOf = (body: Buffer) => `sha-256=:${createHash('sha256').update(body).digest('base64')}:`

test('verifyBlobDigest returns the trimmed digest on match', () => {
	const body = Buffer.alloc(32)
	const digest = digestOf(body)
	assert.equal(verifyBlobDigest(digest, body), digest)
})

test('verifyBlobDigest trims surrounding whitespace', () => {
	const body = Buffer.alloc(32)
	const digest = digestOf(body)
	assert.equal(verifyBlobDigest(`  ${digest}\n`, body), digest)
})

test('verifyBlobDigest throws on hash mismatch', () => {
	const body = Buffer.alloc(32)
	const wrong = digestOf(Buffer.from('different'))
	assert.throws(() => verifyBlobDigest(wrong, body), /Content-Digest mismatch/)
})

test('verifyBlobDigest throws on empty body', () => {
	assert.throws(() => verifyBlobDigest(digestOf(Buffer.alloc(0)), Buffer.alloc(0)), /blob is empty/)
})

test('verifyBlobDigest throws when body length is not a multiple of 32', () => {
	const body = Buffer.alloc(31)
	assert.throws(() => verifyBlobDigest(digestOf(body), body), /not a multiple of 32/)
})

test('verifyBlobDigest throws when digest lacks sha-256 component', () => {
	assert.throws(() => verifyBlobDigest('md5=:abc:', Buffer.alloc(32)), /missing sha-256 component/)
})

test('verifyBlobDigest throws on empty digest tag', () => {
	assert.throws(() => verifyBlobDigest('   ', Buffer.alloc(32)), /Content-Digest tag is empty/)
})
