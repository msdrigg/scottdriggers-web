---
slug: dissecting-apples-url-compression-private-framework
shortUrl: appclip
image: cover-1200.jpg
title: Dissecting Apples URL Compression Private Framework
authors: msdrigg
tags:
    - projects
    - ios
---

:::warning
Work in progress: outline
:::

<!--
OUTLINE. Hook: App Clip Codes can only be made with Apple's macOS-only tool or the
App Store Connect API. I reverse engineered the format and wrote a generator whose
SVGs are byte-identical to Apple's, then a Swift package that also renders them.
-->

## Why I care

-   Explain the options to generate these codes:
    -   Use the macOS-only `AppClipCodeGenerator` CLI to generate locally
    -   Call the App Store Connect API with a token
    -   No in-browser generation or scanning. The whole code SVG is sent over the wire to the device
-   My newfound interest came from Apple Pay using App Clip Codes
    -   Why aren't they recognized on the device?
        -   Could they be using v2, or not an encoded URL at all?
    -   No Apple Pay docs on the codes. Could I use the URLCompression framework to reverse engineer these codes and see which URL they were hitting?
-   (Aside) I first wanted a Roam App Clip for Roku control. App Clips can't use the local network (TN3179), so that idea died, but the codes stayed interesting

## What's out there

-   URLCompression framework
    -   Little to no reverse engineering
    -   Only a couple of short posts from a few people, and one public write-up (rs/appclipcode). I used it as a cross-reference only and checked every claim against the binary
    -   No documentation
-   So: reverse engineer `AppClipCodeGenerator` 1.3.6 and `URLCompression.framework` in Ghidra :/

<!-- truncate -->

## The pipeline, end to end

Diagram: URL → normalize → compress (≤128 bits) → codec (Reed-Solomon + permutation) → five rings → SVG

### 1. URL acceptance and normalization

-   Normalizes the way `NSURL` does. `https` only, no port or user info, lowercase `[a-z0-9.-]` host
-   Fun bug: Apple's CLI reads argv as MacRoman, so `café` becomes `caf%E2%88%9A%C2%A9`

### 2. URLCompression: fitting a URL into 128 bits

-   Three host encodings: a Huffman code over common TLDs, an 8-bit fixed TLD index, or the whole host
    -   A leading `appclip.` costs nothing
-   Template mode vs non-template mode for the path and query
    -   Template: one word from a 156-word wordbook (`menu`, `order`, `id`, ...) and `p`, `p1`, `p2` keys
    -   Non-template, segmented: LEB128 numbers, 6-bit `[.0-9A-Za-z]` tokens, wordbook, or an order-2 context Huffman coder
-   The frequency tries (`h.data`, `spq.data`, `cpq.data`) ship inside the framework
-   The encoder tries every representation and keeps the shortest
-   Practical section: how to shape a URL to fit (table of example URLs and their bit counts from `appclipcode bits`)

### 3. The codec (`cv3d::appcode::codec`)

-   Left-pad to 16 bytes, then pick version 0 or 1 from the significant byte count
-   Reverse the bytes and XOR with `0xA5`
-   Reed-Solomon over GF(256) for gaps and arcs, and over GF(16) for metadata
-   Optional gap inversion, then permute through `kGapsBitsOrderLUT`

### 4. Code structure (`FingerprintDesign`)

-   128 bits on five rings of 17, 23, 26, 29 and 33 slots
-   A `0` starts an arc that runs over the following `1`s
-   One colour bit per arc: foreground or "third" colour
    -   Data Color 0, 1, 2
    -   2 -> Empty
    -   1 -> Dark
    -   0 -> Bright
-   18 template colour pairs. Custom pairs look up the third colour in an 84 MB SQLite file (`ref_colors.bin`)

## Proving it: byte-identical output

-   Apple's CLI as the oracle: fuzzed ~2,100 URLs × random template, type and logo
    -   1,180 byte-identical SVGs, 958 rejected by both, 0 disagreements
-   What's still unverified: custom colours (Apple's CLI asserts on every custom pair on my machine)
-   Ghidra tips that helped (headless scripts, C++ name recovery)

## swift-appclipcode

-   Swift port: URL in, SVG out, on any platform including Linux. Link [the repo](https://github.com/msdrigg/swift-appclipcode)
-   Tests: 65 Apple golden SVGs byte-for-byte, plus 7,539 fuzzed URLs
-   Native rendering: SwiftUI `AppClipCodeView`, PNG, PDF, `CGImage`
    -   Pixel-diffed against Inkscape renders of Apple's SVGs: no pixel off by more than 64/255
-   Custom centre content (your logo instead of the camera glyph)
    -   Apple doesn't allow this, and I haven't checked that iOS still scans these. Show an example image
-   Code sample + screenshot

## Back to Apple Pay

-   Did decoding answer the original question? <!-- TODO: fill in what the Apple Pay codes contained, or say it is still open -->
-   No decoder in the package yet. Mention as future work

## Takeaways

-   Private frameworks with a good test oracle are very tractable
-   Byte-identical output is a great bar: it turns RE guesses into pass/fail tests
