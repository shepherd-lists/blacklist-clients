import { ENTRY_BYTES, txidToDigest, binarySearch } from './core.js'
import { verifyBlobDigest } from './content-digest.js'
import { discoverLatestList, type ListProfile } from './discover-latest-list.js'

export interface FetchHashedBlacklistOptions {
	listProfile?: ListProfile
	gqlUrl?: string
	gatewayBase?: string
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
	readonly txid: string
}

/**
 * Discover the latest hashed-blacklist transaction via GraphQL, download the
 * blob from the configured gateway, and return a ready-to-use handle. The
 * blob is in memory by the time the promise resolves, so `contains` is
 * synchronous. If `refreshIntervalMs` is non-zero, the handle re-checks GQL
 * on that interval until `stop()` is called.
 */
export const fetchHashedBlacklist = async (options: FetchHashedBlacklistOptions = {}): Promise<HashedBlacklist> => {
	const fetchImpl = options.fetchImpl ?? fetch
	const refreshIntervalMs = options.refreshIntervalMs ?? 5 * 60_000
	const discoverOpts = {
		listProfile: options.listProfile,
		gqlUrl: options.gqlUrl,
		gatewayBase: options.gatewayBase,
		fetchImpl,
	}

	let blob: Buffer
	let contentDigest: string
	let currentUrl: string
	let currentTxid: string
	let intervalId: ReturnType<typeof setInterval> | undefined

	const downloadAndStore = async (url: string, digestTag: string) => {
		const res = await fetchImpl(url)
		if (!res.ok) throw new Error(`GET ${url} failed ${res.status}:${res.statusText}`)
		const buf = Buffer.from(await res.arrayBuffer())
		verifyBlobDigest(digestTag, buf)
		blob = buf
		contentDigest = digestTag
		currentUrl = url
	}

	const refresh = async (): Promise<boolean> => {
		const discovered = await discoverLatestList(discoverOpts)
		if (discovered.contentDigest === contentDigest) return false
		await downloadAndStore(discovered.url, discovered.contentDigest)
		currentTxid = discovered.txid
		return true
	}

	const contains = (txid: string): boolean => binarySearch(blob, txidToDigest(txid))

	const stop = (): void => {
		if (intervalId !== undefined) {
			clearInterval(intervalId)
			intervalId = undefined
		}
	}

	const initial = await discoverLatestList(discoverOpts)
	currentTxid = initial.txid
	await downloadAndStore(initial.url, initial.contentDigest)

	if (refreshIntervalMs !== 0) {
		intervalId = setInterval(() => {
			refresh().catch(err => {
				console.error('shepherd-blacklist-js refresh failed:', err)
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
		get url() {
			return currentUrl
		},
		get txid() {
			return currentTxid
		},
	}
}
