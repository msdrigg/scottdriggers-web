---
slug: swift-async-channels
title: Wanting Rust-Style Async in Swift
authors: msdrigg
tags:
    - ios
---

:::warning
Work in progress: outline
:::

<!--
OUTLINE. Hook: I wanted to write Swift concurrency the way I write async Rust,
and kept reaching for channels.
-->

## Why channels

-   The pattern I use in Rust and why it maps well to network code

## Where actors fall short

-   Actors don't solve the problems I wanted them to solve

## Cancellation

-   Cancellation is much harder than in Rust
-   For low-level code I fall back to synchronous mutexes surprisingly often

## What I use now
