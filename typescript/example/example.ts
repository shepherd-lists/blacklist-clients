import { fetchHashedBlacklist } from 'shepherd-blacklist-js'


const list = await fetchHashedBlacklist() // defaults to { listProfile: 'production', refreshIntervalMs: 5 * 60_000 }

const txid = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
if (list.contains(txid)) {
	console.log(`block this txid: ${txid}`)
} else {
	console.log(`dont block this txid: ${txid}`)
}

list.stop() // stops the auto-refresh timer for the list


/** done real test. now positive test on the test-hashes list */

const testList = await fetchHashedBlacklist({ listProfile: 'test', refreshIntervalMs: 0 }) // 0 means no auto-refresh

const testTxid = 'DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew' // postive test txid
if (testList.contains(testTxid)) {
	console.log(`${testTxid}: is in the test-hashes`)
} else {
	console.log(`${testTxid}: is not in the test-hashes`)
}

