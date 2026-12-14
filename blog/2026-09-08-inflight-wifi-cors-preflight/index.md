---
slug: inflight-wifi-cors-preflight
title: Getting back onto in-flight Wi-Fi by disabling CORS
authors: msdrigg
coverCredit:
    label: United app illustration via r/unitedairlines
    url: https://www.reddit.com/r/unitedairlines/s/sPdC6Yc5d9
tags:
    - networking
    - debugging
---

I had a flight for work today, and the in-flight Wi-Fi was free, sponsored by T-Mobile ©. Praise be to our corporate sponsors.

About halfway through the flight the connection dropped and wouldn't let me sign back in. Every time I entered my Delta SkyMiles login on the Wi-Fi access page, it came back with a cheerful **"Something's wrong, try again"** and no other information.

<!-- truncate -->

## Initial Troubleshooting

I really wanted my internet back, so I opened dev tools on the sign-in page and started looking for failing or rejected requests. There were plenty of unhealthy-looking things in the network tab: a few requests were timing out, and some were failing the TLS handshake outright. But none of them told me *why*. No status code, no response body, no rejection reason.

My first theory was a device-based restriction of some kind, so I reset my Wi-Fi MAC address and tried again. Same error. I also thought it could be my account, but I doubted this because my phone was on the same portal and logged in fine. I tried the other standard things like clearing cookies, using a different browser, incognito mode, etc. to no success.

## Curl to the rescue

After clicking "Login" about twenty more times just to see if that would fix it, I noticed something I'd been glossing over: the failing requests weren't being *rejected*. Nothing was returning a 403 or a 429 or an error page. They were just hanging until they timed out.

My first thought was to copy those requests out of Chrome to see to see how they behaved on their own. Chrome provides a "Copy as cURL" context-menu button for this. This button copies a curl command to duplicate the HTTP request including headers/cookies. And when we run this in curl, we can see the repsonse codes and any TLS/TCP session setup logs as well to troubleshoot if one of those layers is causing the problem.

I copied the OAuth2 request first and ran it in a terminal:

```sh
curl 'https://.../oauth2/token' -X POST -H '...' --data '...'
```

It succeeded, which was weird, because that's the exact request the page couldn't get through.

Then I did the same thing for the `OPTIONS` request for this `POST`:

```sh
curl 'https://.../oauth2/token' -X OPTIONS -H 'Origin: ...' -H 'Access-Control-Request-Method: POST' -v
```

The remote server closed the connection before finishing the TLS handshake. So this was the problem, as a security measure Chrome sends `OPTIONS` requests before any HTTP requests as a security measure to allow sites to prevent malicious Cross-Origin daata theft, or some kinds of Cross-origin request forgery (CSRF). This typically protects a server from a malicious third-party site attempting to exfil data from a signed-in browser session on another site. But for some reason it was being used (intentionally or unintentionally) to block me from logging into the in-flight wifi. 

## Success!

A preflight is a browser thing. `curl` doesn't send one, which is why my hand-run POST had succeeded. So if I could convince Chrome not to send one either, the login should work the way it did from my terminal.

```sh
open -na "Google Chrome" --args --disable-web-security --user-data-dir="/tmp/chrome-nocors"
```

That launches a completely separate Chrome instance with same-origin policy turned off. In that window, the sign-in page skipped the preflight, sent the POST directly, got its token, and logged me in. 

## What I think was actually happening

My guess is that the connection reset on `OPTIONS` was a half-hearted attempt at rate-limiting logins, or at kicking sessions off after some threshold. 

What I don't understand is why they only did it to the preflight and not to the `POST` as well. Dropping the preflight blocks the browser but leaves the actual credential-accepting endpoint open, which is a strange place to draw the line if you're trying to slow down login attempts. If the goal was rate limiting, I guess this would stop normal users, but not anyone who would actually be a problem (me).
