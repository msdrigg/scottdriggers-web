---
slug: roku-remote-pairing
title: What Happens When You Pair a Roku Voice Remote?
authors: msdrigg
tags:
    - projects
    - networking
    - roam
---

:::warning
Work in progress: outline
:::

I wanted to see what my Roku Voice Remote Pro sent to the TV when I held down the microphone button and said “Open Netflix.” I got sidetracked by a different button. The one that pairs the remote.

Somewhere in my notes from 2025 there's a string of six zeroes. For a while I thought I'd found a PIN.

## Why I bought a Wi-Fi adapter for a Linux box

-   Start with the question I was trying to answer for Roam. Does the remote send audio, a transcript, or a command?
-   Draw the two networks in my living room. My phone talks to the Roku over my home network. The remote joins a separate Wi-Fi Direct group hosted by the Roku.
-   Explain what I hoped to see over the air. Even if I could recognize a burst of traffic every time I spoke, I still couldn't tell what was inside it.

## The six zeroes

-   Revisit the note that ruled out the PIN theory. The pairing flow used Wi-Fi Protected Setup (WPS) in push-button mode.
-   Walk through what the person on the couch does. Put the Roku in pairing mode, press the button on the remote, and wait for the TV to recognize it. Where did either device learn a secret about the other?
-   Explain the tradeoff. WPS can protect the credentials from someone listening in. The button opens a brief enrollment window, but the devices have no shared PIN to prove they're talking to the intended peer. See the [WPS specification, sections on push-button configuration and security](https://www.scribd.com/document/768847493/Wi-Fi-Protected-Setup-Specification-v2-0-8).

## What I got wrong about “the AES key”

-   Sketch a timeline with two events. Pairing provisions a Wi-Fi credential. When the remote connects, the [WPA2 four-way handshake](https://www.cisco.com/c/dam/en/us/td/docs/wireless/controller/technotes/8-5/cisco-enterprise-mobility-design-guide-8-5.pdf#page=202) derives fresh traffic keys for that connection. AES-CCMP protects the frames.
-   Use a second remote as a thought experiment. My notes say the Roku kept a separate pre-shared key for each remote's MAC address. If I paired a second remote, I'd have a credential for the second remote. What would that tell me about the first one?
-   That's why MAC addresses show up in my notes. The address identified a credential record. Knowing the address alone wouldn't prove possession of the key.

## Where the experiment ended

-   I considered an active intermediary during pairing. My write-up describes the idea and lists half the implementation as a TODO. I haven't found a decrypted voice capture from that experiment.
-   Return to “Open Netflix.” In a later test I sent microphone audio over the LAN to a Streaming Stick and Netflix launched. That answered a useful question for Roam, even though it left the original question about the physical remote's exact packets open.
-   Close with the companion post on bringing voice search to Roam.

<!--
Before publishing, check the adapter purchase and find the original trace for
the zeroes. Verify the per-MAC PSK observation against the specific model and
firmware before generalizing. Link the voice search post once it's public.

Source notes relative to ../reverse-engineering/roku/
- analysis/2025-voice-search/VoiceRemotePro/Readme.md (original checklist)
- notes/voice-remote-audio-findings.md (firmware clues, AI-generated, provisional)
- notes/wifi-remote-udp-7700.md (separate live test on 3840R, Roku OS 16.0.4)
-->
