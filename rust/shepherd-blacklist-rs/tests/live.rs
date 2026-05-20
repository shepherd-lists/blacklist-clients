use std::time::Duration;

use shepherd_blacklist_rs::{ENTRY_BYTES, FetchHashedBlacklistOptions, HashUrl, fetch_hashed_blacklist};

#[tokio::test]
async fn live_load_test_hashes_and_validate() {
    let list = fetch_hashed_blacklist(FetchHashedBlacklistOptions {
        url: HashUrl::TEST.to_string(),
        refresh_interval: Duration::ZERO,
    })
    .await
    .expect("fetch test list");

    let count = list.count().await;
    let blob = list.blob().await;
    assert!(count > 0, "expected non-zero count, got {count}");
    assert_eq!(blob.len() % ENTRY_BYTES, 0);
    println!("live {}: {} digests, {} bytes", HashUrl::TEST, count, blob.len());
}

#[tokio::test]
async fn live_positive_and_negative_txid() {
    let list = fetch_hashed_blacklist(FetchHashedBlacklistOptions {
        url: HashUrl::TEST.to_string(),
        refresh_interval: Duration::ZERO,
    })
    .await
    .expect("fetch test list");

    assert!(list.contains("DHaCjxGfJfx_LEmRig2MRjG91NJh49CeZq8y7IrWXew").await.unwrap()); // positive
    assert!(!list.contains("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA").await.unwrap()); // negative
}
