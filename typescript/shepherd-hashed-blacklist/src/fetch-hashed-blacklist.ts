import { HashUrl, ENTRY_BYTES, txidToDigest, binarySearch } from './core.js'
import { verifyBlobResponse } from './content-digest.js'

export interface FetchHashedBlacklistOptions {
	url?: typeof HashUrl[keyof typeof HashUrl]
	refreshIntervalMs?: number
	/** dependency injection for tests; defaults to global fetch */
	fetchImpl?: typeof fetch
}

export interface HashedBlacklist {
	refresh(): Promise<boolean>
	contains(txid: string): boolean
	readonly blob: Buffer
	readonly count: number
	stop(): void
	readonly url: string
}

/**
 * Fetch the sorted SHA-256 digest blob and return a ready-to-use handle.
 * The blob is in memory by the time the promise resolves, so `contains` is
 * synchronous. If `refreshIntervalMs` is non-zero, the handle re-checks the
 * source on that interval until `stop()` is called.
 */
export const fetchHashedBlacklist = async (options: FetchHashedBlacklistOptions = {}): Promise<HashedBlacklist> => {
	const url = options.url ?? HashUrl.ario
	const fetchImpl = options.fetchImpl ?? fetch
	const refreshIntervalMs = options.refreshIntervalMs ?? 5 * 60_000

	let blob: Buffer
	let contentDigest: string
	let intervalId: ReturnType<typeof setInterval> | undefined

	const downloadAndStore = async () => {
		const res = await fetchImpl(url)
		if (!res.ok) throw new Error(`GET ${url} failed ${res.status}:${res.statusText}`)
		const buf = Buffer.from(await res.arrayBuffer())
		contentDigest = verifyBlobResponse(res.headers, buf) //validates shape + sha256(buf) match
		blob = buf
	}

	const refresh = async (): Promise<boolean> => {
		const head = await fetchImpl(url, { method: 'HEAD' })
		if (!head.ok) throw new Error(`HEAD ${url} failed ${head.status}:${head.statusText}`)
		const headDigest = verifyBlobResponse(head.headers) //no body => digest read only, no verify
		if (headDigest === contentDigest) return false
		await downloadAndStore()
		return true
	}

	const contains = (txid: string): boolean => binarySearch(blob, txidToDigest(txid))

	const stop = (): void => {
		if (intervalId !== undefined) {
			clearInterval(intervalId)
			intervalId = undefined
		}
	}

	await downloadAndStore()
	if (refreshIntervalMs !== 0) {
		intervalId = setInterval(() => {
			refresh().catch(err => {
				console.error('shepherd-hashed-blacklist refresh failed:', err)
			})
		}, refreshIntervalMs)
	}

	return {
		refresh,
		contains,
		stop,
		get blob() {
			return blob
		},
		get count() {
			return blob.length / ENTRY_BYTES
		},
		url,
	}
}
