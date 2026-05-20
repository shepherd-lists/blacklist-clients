import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { verifyBlobResponse } from '../src/content-digest.js'

const digestOf = (body: Buffer) => `sha-256=:${createHash('sha256').update(body).digest('base64')}:`

const headersWith = (header: string, value: string) => new Headers({ [header]: value })

test('verifyBlobResponse reads the standard content-digest header', () => {
	const body = Buffer.alloc(32)
	const headers = headersWith('content-digest', digestOf(body))
	assert.equal(verifyBlobResponse(headers, body), digestOf(body))
})

test('verifyBlobResponse falls back to the ario gateway header', () => {
	const body = Buffer.alloc(32)
	const headers = headersWith('x-arweave-tag-content-digest', digestOf(body))
	assert.equal(verifyBlobResponse(headers, body), digestOf(body))
})

test('verifyBlobResponse prefers the standard header over ario gateway', () => {
	const body = Buffer.alloc(32)
	const headers = new Headers({
		'content-digest': digestOf(body),
		'x-arweave-tag-content-digest': 'sha-256=:gateway-fallback:',
	})
	assert.equal(verifyBlobResponse(headers, body), digestOf(body))
})

test('verifyBlobResponse throws when no header present', () => {
	assert.throws(() => verifyBlobResponse(new Headers(), Buffer.alloc(32)), /Content-Digest header missing/)
})

test('verifyBlobResponse without body returns digest (HEAD path)', () => {
	const digest = 'sha-256=:any-base64-value:'
	const headers = headersWith('content-digest', digest)
	assert.equal(verifyBlobResponse(headers), digest)
})

test('verifyBlobResponse throws on hash mismatch', () => {
	const body = Buffer.alloc(32)
	const wrong = digestOf(Buffer.from('different'))
	const headers = headersWith('content-digest', wrong)
	assert.throws(() => verifyBlobResponse(headers, body), /Content-Digest mismatch/)
})

test('verifyBlobResponse throws on empty body', () => {
	const headers = headersWith('content-digest', digestOf(Buffer.alloc(0)))
	assert.throws(() => verifyBlobResponse(headers, Buffer.alloc(0)), /blob is empty/)
})

test('verifyBlobResponse throws when body length is not a multiple of 32', () => {
	const body = Buffer.alloc(31)
	const headers = headersWith('content-digest', digestOf(body))
	assert.throws(() => verifyBlobResponse(headers, body), /not a multiple of 32/)
})

test('verifyBlobResponse throws when digest header lacks sha-256 component', () => {
	const headers = headersWith('content-digest', 'md5=:abc:')
	assert.throws(() => verifyBlobResponse(headers, Buffer.alloc(32)), /missing sha-256 component/)
})
