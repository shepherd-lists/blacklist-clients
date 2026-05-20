import { fetchHashedBlacklist, HashUrl } from 'shepherd-hashed-blacklist'


const list = await fetchHashedBlacklist() // defaults to { url: HashUrl.ario, refreshIntervalMs: 5 * 60_000 }

console.log(`loaded ${list.count} digests from ${list.url}`)

const txid = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
if (list.contains(txid)) {
	console.log(`${txid}: is blacklisted`)
} else {
	console.log(`${txid}: is not blacklisted`)
}

list.stop() // stops the auto-refresh timer for the list


/** done real test. now positive test on the test-hashes list */

const testList = await fetchHashedBlacklist({ url: HashUrl.test, refreshIntervalMs: 0 }) // 0 means no auto-refresh

console.log(`loaded ${testList.count} digests from ${testList.url}`)

const testTxid = 'DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew' // postive test txid
if (testList.contains(testTxid)) {
	console.log(`${testTxid}: is test blacklisted`)
} else {
	console.log(`${testTxid}: is not test blacklisted`)
}

