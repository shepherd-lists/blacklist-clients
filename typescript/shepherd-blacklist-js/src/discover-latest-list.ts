export const DEFAULT_GQL_URL = 'https://arweave-search.goldsky.com/graphql'
export const DEFAULT_GATEWAY_BASE = 'https://arweave.net'

export type ListProfile = 'production' | 'test'

interface ProfileTags {
	listName: string
	appName: string
}

export const LIST_PROFILES: Record<ListProfile, ProfileTags> = {
	production: { listName: 'hashes', appName: 'shepherd' },
	test: { listName: 'test-hashes', appName: 'shepherd-test' },
}

export interface DiscoveredList {
	txid: string
	url: string
	contentDigest: string
	tags: Array<{ name: string; value: string }>
}

export interface DiscoverLatestListOptions {
	listProfile?: ListProfile
	gqlUrl?: string
	gatewayBase?: string
	fetchImpl?: typeof fetch
}

const GQL_QUERY = `query($listName: String!, $appName: String!) {
  transactions(
    first: 1
    tags: [
      { name: "App-Name", values: [$appName] }
      { name: "List-Name", values: [$listName] }
    ]
  ) {
    edges {
      node {
        id
        tags { name value }
      }
    }
  }
}`

export const tagValue = (tags: Array<{ name: string; value: string }>, name: string): string | undefined =>
	tags.find(t => t.name === name)?.value

export const discoverLatestList = async (options: DiscoverLatestListOptions = {}): Promise<DiscoveredList> => {
	const profile = options.listProfile ?? 'production'
	const { listName, appName } = LIST_PROFILES[profile]
	const gqlUrl = options.gqlUrl ?? DEFAULT_GQL_URL
	const gatewayBase = (options.gatewayBase ?? DEFAULT_GATEWAY_BASE).replace(/\/+$/, '')
	const fetchImpl = options.fetchImpl ?? fetch

	const res = await fetchImpl(gqlUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ query: GQL_QUERY, variables: { listName, appName } }),
	})
	if (!res.ok) throw new Error(`POST ${gqlUrl} failed ${res.status}:${res.statusText}`)

	const json = await res.json() as {
		data?: { transactions?: { edges?: Array<{ node: { id: string; tags: Array<{ name: string; value: string }> } }> } }
		errors?: Array<{ message: string }>
	}

	if (json.errors && json.errors.length > 0) {
		throw new Error(`GraphQL errors: ${json.errors.map(e => e.message).join('; ')}`)
	}

	const node = json.data?.transactions?.edges?.[0]?.node
	if (!node) {
		throw new Error(`no transactions found for List-Name=${listName} App-Name=${appName}`)
	}

	const contentDigest = tagValue(node.tags, 'Content-Digest')
	if (!contentDigest) {
		throw new Error(`transaction ${node.id} missing Content-Digest tag`)
	}

	return {
		txid: node.id,
		url: `${gatewayBase}/${node.id}`,
		contentDigest,
		tags: node.tags,
	}
}