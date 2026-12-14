---
slug: kobo-wikipedia-dict
title: Fitting Wikipedia into a 2 GB Kobo dictionary
authors: msdrigg
tags:
    - projects
    - python
---

If a book mentions Einstein, I can long-press his name on my Kobo and read the first few paragraphs of his Wikipedia article. This works with Wi-Fi off, right in the same popup I use to look up words.

I built [a dictionary generator](https://github.com/msdrigg/kobo-wikipedia-dict) to do this. I gave myself about 2 GB for the dictionary, so I had to decide which articles to keep and how much of each one to show.

<!-- truncate -->

## Which articles make the cut?

I used [Wikimedia’s monthly clickstream data](https://dumps.wikimedia.org/other/clickstream/) to rank articles by how often people visit them. The packer starts with the most popular articles and works its way down the list until the dictionary zip reaches about 1.96 GB.

There’s an obvious tradeoff here. The more obscure a name is, the more likely I am to need help with it. It’s also more likely to fall below the cutoff.

## What fits in the popup?

Wikipedia puts a lot of useful information in the opening paragraphs. Sometimes the first thing you get, though, is a link to other uses of the same name. That’s a poor use of the first few lines on a small screen.

The build script strips those notes from the introduction. In some cases that left me with an empty entry because the note was the entire introduction in the data I downloaded. I wrote a [repair script](https://github.com/msdrigg/kobo-wikipedia-dict/blob/HEAD/repair_hatnotes.py) that fetches those introductions again from Wikipedia.

## Looking up a last name

There’s one more wrinkle in the Einstein example. The article is called _Albert Einstein_, but the only word I have under my finger is _Einstein_.

Wikipedia already has a redirect for that. I turn redirects into alternate spellings that Kobo calls variants. That lets both names point to the same entry without storing the article twice.

The [build and installation instructions](https://github.com/msdrigg/kobo-wikipedia-dict#building) walk through generating the dictionary and copying it to a Kobo over USB.
