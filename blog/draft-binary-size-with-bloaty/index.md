---
slug: binary-size-with-bloaty
title: Keeping Roam Small with Bloaty
authors: msdrigg
tags:
    - ios
    - roam
---

:::warning
Work in progress: outline
:::

<!--
OUTLINE. Hook: Roam started around 5 MB and crept toward 7.5 MB. Bloaty plus the
archive's dSYMs showed where the bytes went and what was worth cutting.
-->

## Where the size was going

-   App contents: the main binary is the biggest piece (about 5 MB), localizations about 0.3 MB compressed
-   Watch app and widget binaries add a few MB each; assets only a few MB

## Measuring with bloaty

-   Get the `.xcarchive` path from Xcode Organizer (Show in Finder)
-   `bloaty -d compileunits --debug-file=<dSYM DWARF> <binary> -n 0`
-   Widgets: `-d sections,compileunits -n 80` against `RoamWidgets.appex`

## What actually helped

-   Before bloaty: asset optimization
-   Biggest win: dropping third-party dependencies for small self-contained packages
-   Second: SwiftData handling
-   Third: SwiftUI views and related code

## Keeping it small

-   A repeatable check to run before each release
