---
slug: dissecting-rokus-headphones-mode
title: Dissecting Roku's Headphones Mode
authors: msdrigg
tags:
    - projects
    - ios
    - roam
---

<!--
OUTLINE. Hook: Roku quietly replaced the RTP stream behind private listening
with an undocumented protocol called mobile SAS. I reverse engineered it,
shipped it in Roam, and published the receiver as a Swift package
(swift-roku-sas, GPLv3).
-->

## What is it

-   Roku's private listening mode, mobile-sas (LibSAS), is an audio streaming framework built to replace the RTP/RTCP implementation used before
-   Screenshots of headphones mode in the official remote (assets/remote-screenshots)

## Why do I care

-   I make the best Roku remote, and it supports private listening mode
-   I already have the previous RTP/RTCP path in my app
-   But what if Roku stops supporting it? Where would I go?
-   Also: lower latency and better behaviour on bad Wi-Fi

## How can we learn more

-   ![0 google results for "Roku LibSAS" or "Roku mobile-sas"](assets/roku-libsas-google.png)
-   ![Nothing on the internet about it](assets/roku-libsas-rokudev.png)

Let's try reverse engineering it.

-   Download the ipa with ipatool
-   Find libsas. Looks promising
-   Open in Ghidra: garbage

Ohh, it's encrypted. Google "Decrypted download ios app". Find https://decrypt.day/

-   Download it
-   Looks much more promising: `Roku::SimpleAudioV2::MobileReceiverImpl`, `OpusDepacketizer`, `ConvolutionalFec<80,20>`
-   Find the private listening mode and investigate

<!-- truncate -->

## Starting a session (ECP side)

-   The app asks the TV over the `ecp-session` websocket: `set-audio-output` with `audioOutput=mobile-sas`, its IP and UDP port, a min/max protocol version and a per-device guid
-   Check first: `query-device-capabilities` lists `mobile-sas` as a destination
-   Teardown matters: send `mobile-sas-disconnect`, or the TV leaves its own speakers muted. (War story here, if there is a good one)
-   Compare with the old path: `set-audio-output` `datagram` → RTP on 6970 plus RTCP

## The wire format

-   Uses a UDP protocol to send/receive the data stream
    -   The TV sends first, and the receiver replies to wherever the latest datagram came from. The source port changes mid-session!
-   Data packets: audio header (timestamp, stream id, frame size, flags), sync entries, FEC headers
-   Status packets back to the TV: ACK windows (64-bit masks over link and audio sequence numbers), timing reports, FEC status, retry requests
-   Protocol versions 43 to 45
-   Show a parsed datagram from a real capture (hex dump + annotated fields)

## Audio: Opus with home-grown FEC

-   Opus at 48 kHz stereo, 10 ms frames, decode only. It doesn't use Opus's own FEC
-   Its own FEC: is it convolutional, over a binary finite field? Answer: a sliding-window random linear erasure code over GF(16)
    -   Two 4-bit symbols per byte, addition is XOR
    -   Decoder: incremental Gaussian elimination over a window of up to 80 packets
    -   Background reading: https://ocw.mit.edu/courses/6-451-principles-of-digital-communication-ii-spring-2005/43162a4e10d73639903282f4dd58001b_chap9.pdf
-   Worked example: lose a packet, recover it from the coded ones

## Playout: the TV drives the clock

-   The TV tells the receiver which sender timestamp belongs at each output sample: `ts = W + syncOffset + delay`
-   Jitter ring, rate adjustment, underrun refill, concealment (libopus PLC for two frames, fade on the third, then silence)
-   Headset delay: `set-mobile-pl-headset-delay` keeps audio in sync with the picture as Bluetooth routes change

## Testing without a TV in the room

-   Trimmed captures of real sessions, replayed in unit tests
-   Byte-exact round trips, ACK windows matching the official receiver, every FEC packet re-encoding
-   A live-TV test that checks the TV's speakers come back after teardown

## Shipping it

-   Roam uses mobile SAS when the TV lists it, and falls back to RTP otherwise
-   Apple Watch: relayed through the iPhone
-   The `roam headphones` CLI can record the TV's audio to a WAV file
-   Open source: [swift-roku-sas](https://github.com/msdrigg/swift-roku-sas) (GPLv3). Code sample of starting a session

## Can we get anything else out of reversing the Android app?

-   <!-- TODO: what the Android build confirmed or added, if anything -->

## Takeaways

-   Undocumented doesn't mean unknowable. Captures plus a decrypted binary got there
-   Replay tests from real captures made it possible to iterate without the TV
