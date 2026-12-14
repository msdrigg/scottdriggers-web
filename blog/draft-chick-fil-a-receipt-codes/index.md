---
title: Reverse engineering Chick-fil-A receipt codes
slug: chick-fil-a-receipt-codes
authors: msdrigg
tags: [python, reverse engineering]
---

In January of 2020 I wrote some Python to generate Chick-fil-A survey codes. Apparently I used to measure performance in sandwiches per night.

<!-- truncate -->

If you got a survey on your Chick-fil-A receipt, you could fill it out and get a free chicken sandwich. The part I was interested in was the long number you had to type in to start the survey. How much of that number could I figure out from the rest of the receipt?

## The rest of the receipt

Say I handed you two survey codes and asked you what the difference was between the two orders. Good luck.

Now say I handed you both receipts. You could tell me the orders were from the same Chick-fil-A, but one was a drive-thru order and the other was inside. You could even tell me which register rang me up. That gives you a much more interesting question to ask. If I go back tomorrow and order at the same register, which parts of the code will stay the same?

What I remembered about this project was that I could give my Python script a store number and a survey code off of one receipt and it would generate more codes to try for that store. What I didn't remember was that at some point I was maintaining an inventory of Chick-fil-A cash registers.

I found it in `stores.json`. Each store number had a list of the different types of orders we’d seen there and, for each type of order, the registers we’d seen it come from.

## Getting it to work

On January 25th I checked in a file called `scotts_work.py` with a pretty thorough description of what it did.

> Added my file
>
> it does things

By the next morning I’d narrowed down the list of things it did.

> Scotts work runs but doesn't get results for some reason

26 minutes later I found a bug.

> Fixed checksum

Seven hours later I was apparently still looking for a bug.

> Running tests on why the frick we aren't getting results

One problem with generating codes at random is that the longer you let the program run, the more time it spends trying codes it’s already tried. You can have a very impressive number of codes per minute scrolling by in your terminal while accomplishing progressively less.

By the 28th I’d gotten rid of the repeats and changed how I was checking the codes. Thankfully I included some performance numbers in the commit message.

> I got 6 sandwhiches last night, and with these optimizations, I think I can pull 10 a night. I think I'm fine with that.

## I think I'm fine with that

The very next morning I made this commit.

> Updated a few things. I might get multiple stores up and running soon.

An hour and 50 minutes later I made another one.

> Using multiple stores now

There were two stores in `stores.json` that day. By the end of the year there were 18.

I went looking for the code six years later and I can still tell you which cash registers I knew about at each of those 18 Chick-fil-As. I have no idea if I ever hit 10 sandwiches.
