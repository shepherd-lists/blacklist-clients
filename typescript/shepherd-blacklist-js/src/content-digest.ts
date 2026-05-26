import { createHash } from 'node:crypto'
import { ENTRY_BYTES } from './core.js'

/** RFC 9530-style `sha-256=:<base64>:` */
const SHA256_DIGEST_RE = /sha-256=:([A-Za-z0-9+/=]+):/

/**
 * Verify a body against a `Content-Digest` value sourced from the GQL tag.
 * Checks blob shape (non-empty, multiple of 32 bytes), parses the `sha-256`
 * component, and confirms `sha256(body)` matches. Returns the trimmed digest.
 */
export const verifyBlobDigest = (digestTag: string, body: Buffer): string => {
	const digest = digestTag.trim()
	if (!digest) throw new Error('Content-Digest tag is empty')

	if (body.length === 0) throw new Error('blob is empty')
	if (body.length % ENTRY_BYTES !== 0) throw new Error(`blob length ${body.length} is not a multiple of ${ENTRY_BYTES}`)

	const match = digest.match(SHA256_DIGEST_RE)
	if (!match) throw new Error(`Content-Digest tag missing sha-256 component: ${digest}`)
	const expected = match[1]
	const actual = createHash('sha256').update(body).digest('base64')
	if (expected !== actual) {
		throw new Error(`Content-Digest mismatch: expected sha-256=${expected} but body hashes to ${actual}`)
	}

	return digest
}
