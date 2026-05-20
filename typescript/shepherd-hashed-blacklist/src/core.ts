import { createHash } from 'node:crypto'

export const ENTRY_BYTES = 32

/** hashlist urls */
export const HashUrl = {
	ario: 'https://hashes_shepherd.ar.io',
	arweave: 'https://hashes_shepherd.arweave.net',
	test: 'https://test-hashes_shepherd.ar.io', // testing only
}

/**
 * Lookup-side hash: base64url txid → decoded 32 bytes → SHA-256 once → 32-byte needle.
 * Mirrors the publisher's per-line transformation exactly.
 */
export const txidToDigest = (txid: string): Buffer => {
	const raw = Buffer.from(txid, 'base64url')
	if (raw.length !== ENTRY_BYTES) {
		throw new Error(`invalid base64url txid (decoded ${raw.length} bytes, expected ${ENTRY_BYTES}): ${JSON.stringify(txid)}`)
	}
	return createHash('sha256').update(raw).digest()
}

/** binary search of a 32-byte-record sorted blob. needle must be 32 bytes. */
export const binarySearch = (sorted: Buffer, needle: Buffer): boolean => {
	if (needle.length !== ENTRY_BYTES) throw new Error(`needle must be ${ENTRY_BYTES} bytes (got ${needle.length})`)
	let lo = 0
	let hi = sorted.length / ENTRY_BYTES
	while (lo < hi) {
		const mid = (lo + hi) >>> 1
		const cmp = Buffer.compare(sorted.subarray(mid * ENTRY_BYTES, mid * ENTRY_BYTES + ENTRY_BYTES), needle)
		if (cmp === 0) return true
		if (cmp < 0) lo = mid + 1
		else hi = mid
	}
	return false
}

