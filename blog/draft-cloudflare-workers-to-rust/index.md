---
slug: cloudflare-workers-to-rust
title: Moving Roam's Backend from Cloudflare Workers to Rust
authors: msdrigg
tags:
    - roam
    - rust
---

:::warning
Work in progress: outline
:::

<!--
OUTLINE. Hook: I rewrote Roam's backend from Cloudflare Workers to Rust in a
day or two and haven't looked back.
-->

## Why I left Workers

-   Concurrency across multiple workers: race conditions on the simplest writes
-   Durable Objects fixed that, but querying KV beyond the simplest case got awkward
-   No persistent websocket, so no Discord gateway bot
-   Outbound requests all come from one IP range, which Discord blocked for several days

## The rewrite

-   One to two days of work
-   Runs on Fly.io, cheaper than before
-   axum, tokio and tracing for the server
-   a2 for APNs push
-   serenity for the Discord gateway
-   samply-symbols for MetricKit crash symbolication

## Looking back
