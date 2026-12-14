---
slug: roku-voice-search
title: Bringing Voice Search to a Third-Party Roku Remote
authors: msdrigg
tags:
    - projects
    - ios
    - roam
---

:::warning
Work in progress: outline
:::

<!--
OUTLINE. Hook: voice search was the last big feature separating Roam from the
official Roku app. It took years of dead ends to get audio and commands to the
TV. What finally shipped: on-device speech recognition, plus handing the
microphone to the TV's own voice search where the network allows it.

BEFORE PUBLISHING: the TV-voice route relies on a LAN remote link with no
pairing. Decide whether to tell Roku first, and keep this post at the level of
"what Roam does", not a protocol spec.
-->

## Why voice matters

-   It's the most requested feature, and the official app has it
-   No documentation and no third-party implementations, open source or otherwise
-   Screenshot: Roam's mic button and voice HUD

## How voice reaches a Roku (the three paths)

-   Physical voice remote → the TV, over its own private link
-   Official mobile app → Roku's cloud voice service. That path requires app attestation, so a third-party app can't use it
-   Audio over the local network to the TV itself
-   Diagram of the three paths

<!-- truncate -->

## Dead ends (the fun part)

-   2025: the options I wrote down, from "mishmash of Apple models" to "no Roku APIs at all"
-   The `ecp-session` microphone events (`ecs-microphone-*`)
    -   The official app answers TV-initiated mic requests with 16 kHz PCM
    -   Got authentication working. The gotcha: every field needs a `param-` prefix
    -   The TV accepts the stream open, but nothing comes of the audio
-   `send-intent` / `send-voice-events`
    -   They return 200 OK for anything, including an intent I made up. A status of OK proves nothing
    -   They show the voice overlay, then say "something went wrong" or "not yet supported". Fulfilment seems to need Roku's cloud
-   Lesson: separate "the TV accepted it" from "the TV did it". Check the screen, not the status code

## What shipped, part 1: on-device recognition

-   Apple's `SpeechAnalyzer` / `SpeechTranscriber` (OS 27). Runs on device, no speech-permission prompt, one-time model download
-   A small interpreter: phrase templates per language and recipes, tried in order
    -   Remote keys, playback, "open X" with fuzzy app matching (sound-alikes like "Netflicks", aliases like "Prime"), then search
    -   Anything unmatched becomes a Roku search
-   How actions reach the TV: documented ECP where possible (`launch`, key presses, search plus the text field), voice intents only where verified on screen
-   Testing: synthesised speech through the recogniser, a live-TV test suite, snapshot tests for every HUD state

## What shipped, part 2: the TV's own voice search

-   When the network routes the TV's Wi-Fi Direct address to it, Roam acts like a Wi-Fi voice remote. The TV does the recognition and runs the command, so it understands far more than Roam's recipes
-   Setup: a one-line route on a Mac, or a static route on the router. Show Roam's settings screen that explains it
-   Roam checks for this per command, with the mic already running, and falls back to on-device recognition without losing what you said
-   Demo video: "Open Netflix", "Search for Star Trek"

## Takeaways

-   A fallback that always works (on-device) let me ship before the better path was solved
-   Verify effects, not acknowledgements
-   Related posts: headphones mode (audio from the TV), and App Clip Codes
