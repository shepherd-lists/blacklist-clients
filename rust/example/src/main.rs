use std::time::Duration;

use shepherd_blacklist_rs::{FetchHashedBlacklistOptions, HashUrl, fetch_hashed_blacklist};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let list = fetch_hashed_blacklist(FetchHashedBlacklistOptions::default()).await?;

    println!("loaded {} digests from {}", list.count().await, list.url());

    let txid = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    if list.contains(txid).await? {
        println!("{txid}: is blacklisted");
    } else {
        println!("{txid}: is not blacklisted");
    }

    list.stop(); // stops the auto-refresh task for the list

    // done real test. now positive test on the test-hashes list
    let test_list = fetch_hashed_blacklist(FetchHashedBlacklistOptions {
        url: HashUrl::TEST.to_string(),
        refresh_interval: Duration::ZERO, // ZERO means no auto-refresh
    })
    .await?;

    println!("loaded {} digests from {}", test_list.count().await, test_list.url());

    let test_txid = "DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew"; // positive test txid
    if test_list.contains(test_txid).await? {
        println!("{test_txid}: is test blacklisted");
    } else {
        println!("{test_txid}: is not test blacklisted");
    }

    Ok(())
}
