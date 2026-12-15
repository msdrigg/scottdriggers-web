---
slug: swiftdata-to-json-files
title: Why I Moved Roam from SwiftData to JSON Files
authors: msdrigg
tags:
    - ios
    - roam
---

:::warning
Work in progress: outline
:::

<!--
OUTLINE. Hook: SwiftData looked like the obvious choice. After a year of
workarounds, plain JSON files fit Roam's data better.
-->

## In the beginning

-   Easy to set up, new and promoted by Apple, smooth SwiftUI integration
-   Nice `#Predicate` queries and relationships

## The thorns

-   Crashes deleting items from a list; switched to soft deletes plus a cleanup job
-   Relationship problems; moved to flat models linked by ID
-   Unique IDs per device and duplicate inserts
-   Slow image storage even with external storage

## Long-term issues

-   ModelContainer crashes and 0xdead10cc (link the earlier posts)
-   Non-sendable models and general ORM concerns

## Why JSON fits

-   The data model maps cleanly to files, no SQLite dependency
-   Messages are the hard case: line-delimited JSON with reverse seeking for paging
-   Single writer: `LSMultipleInstancesProhibited` or atomic writes

## How it turned out
