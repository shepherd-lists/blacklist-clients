import { createHash } from 'node:crypto'
import { ENTRY_BYTES } from './core.js'

/** RFC 9530-style `sha-256=:<base64>:` */
const SHA256_DIGEST_RE = /sha-256=:([A-Za-z0-9+/=]+):/

/**
 * Read the Content-Digest from a Response (preferring the standard header,
 * falling back to ario gateway's `x-arweave-tag-content-digest`). When `body`
 * is supplied, also validate its shape (non-empty, multiple of 32 bytes) and
 * verify sha256(body) matches the digest's sha-256 component.
 *
 * Returns the normalized digest string. Throws on missing header, malformed
 * digest, bad blob shape, or hash mismatch.
 *
 * Callers compare the returned digest against their cached value to decide
 * whether the body has changed.
 */
export const verifyBlobResponse = (headers: Headers, body?: Buffer): string => {
	const digest = (headers.get('content-digest') ?? headers.get('x-arweave-tag-content-digest'))?.trim()
	if (!digest) throw new Error('Content-Digest header missing from response')

	if (body !== undefined) {
		if (body.length === 0) throw new Error('blob is empty')
		if (body.length % ENTRY_BYTES !== 0) throw new Error(`blob length ${body.length} is not a multiple of ${ENTRY_BYTES}`)

		const match = digest.match(SHA256_DIGEST_RE)
		if (!match) throw new Error(`Content-Digest header missing sha-256 component: ${digest}`)
		const expected = match[1]
		const actual = createHash('sha256').update(body).digest('base64')
		if (expected !== actual) {
			throw new Error(`Content-Digest mismatch: expected sha-256=${expected} but body hashes to ${actual}`)
		}
	}

	return digest
}
