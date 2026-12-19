// Email subscriptions for scottdriggers.com/blog, sent through Amazon SES.
//
//   POST /newsletter/subscribe            form or JSON { email } -> active at once, sends a welcome
//                                         email with an unsubscribe button (single opt-in)
//   GET/POST /newsletter/confirm?token=…  legacy double-opt-in links from before 2026-12-19
//   GET  /newsletter/unsubscribe?token=…  page with an "Unsubscribe" button
//   POST /newsletter/unsubscribe?token=…  unsubscribes (also RFC 8058 one-click from mail clients)
//
// A cron polls the blog's RSS feed. Any new item is queued and mailed to every
// active subscriber, BATCH_SIZE per run, resuming on the next run.

import { AwsClient } from "aws4fetch";

const DAY = 86_400_000;

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const path = url.pathname.replace(/\/+$/, "");
        try {
            if (path === "/newsletter/subscribe" && request.method === "POST")
                return await subscribe(request, env);
            if (path === "/newsletter/confirm") return await confirm(request, env, url);
            if (path === "/newsletter/unsubscribe")
                return await unsubscribe(request, env, url);
        } catch (error) {
            console.error("request failed", path, error);
            return respond(request, 500, "Something went wrong", "Please try again in a bit.");
        }
        return page(404, "Not found", "There's nothing here.", env);
    },

    async scheduled(_event, env, ctx) {
        ctx.waitUntil(run(env));
    },
};

// ---------------------------------------------------------------- subscribe

async function subscribe(request, env) {
    const origin = request.headers.get("Origin");
    if (origin && !allowedOrigin(origin, env))
        return respond(request, 403, "Not allowed", "Subscribe from scottdriggers.com.", env);

    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const { success } = await env.SUBSCRIBE_LIMIT.limit({ key: ip });
    if (!success)
        return respond(request, 429, "Slow down", "Too many attempts. Try again in a minute.", env);

    const body = await readBody(request);
    // Honeypot: a hidden field people never fill in.
    if (body.website) return respond(request, 200, "You're subscribed", subscribed(), env);

    const email = normalizeEmail(body.email);
    if (!email)
        return respond(request, 400, "That doesn't look right", "Please enter a valid email address.", env);

    const now = Date.now();
    const existing = await env.DB.prepare("SELECT * FROM subscribers WHERE email = ?")
        .bind(email)
        .first();

    // Already on the list: same answer, no second email, so the form can't be
    // used to mail someone repeatedly or to learn who subscribes.
    if (existing?.status === "active") return respond(request, 200, "You're subscribed", subscribed(), env);

    // Single opt-in: active straight away. The welcome email carries the
    // unsubscribe button, so anyone signed up by someone else can leave in one click.
    const token = existing?.token ?? newToken();
    await env.DB.prepare(
        `INSERT INTO subscribers (email, token, status, created_at, confirmed_at, last_confirm_sent_at)
         VALUES (?1, ?2, 'active', ?3, ?3, ?3)
         ON CONFLICT (email) DO UPDATE SET
           status = 'active', confirmed_at = ?3, last_confirm_sent_at = ?3, unsubscribed_at = NULL`,
    )
        .bind(email, token, now)
        .run();

    const unsub = `${env.SITE}/newsletter/unsubscribe?token=${token}`;
    try {
        await sendMail(env, {
            to: email,
            subject: "You're subscribed to Scott's Blog",
            headers: {
                "List-Unsubscribe": `<${unsub}>`,
                "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
            text:
                `Thanks for subscribing! New posts from ${env.SITE}/blog will land here when they're published. ` +
                `I post a few times a year, and that's all you'll get.\n\n` +
                `Didn't sign up, or changed your mind? Unsubscribe: ${unsub}`,
            html: emailShell(
                env,
                `<p>Thanks for subscribing! New posts from
                 <a href="${env.SITE}/blog/">scottdriggers.com/blog</a> will land here when they're published.
                 I post a few times a year, and that's all you'll get.</p>
                 <p style="color:#6b7280;font-size:14px;margin-top:24px">Didn't sign up, or changed your mind?</p>
                 <p><a href="${unsub}" style="${secondaryButtonStyle}">Unsubscribe</a></p>`,
            ),
        });
    } catch (error) {
        console.error("welcome send failed", error.code, error.message);
        // Undo: don't keep an address we couldn't reach.
        if (existing)
            await env.DB.prepare("UPDATE subscribers SET status = ?, confirmed_at = ? WHERE email = ?")
                .bind(existing.status, existing.confirmed_at, email)
                .run();
        else await env.DB.prepare("DELETE FROM subscribers WHERE email = ?").bind(email).run();
        if (error.suppressed)
            return respond(request, 400, "Can't send to that address", "That address has bounced before. Try another one.", env);
        return respond(request, 502, "Couldn't subscribe you", "Something went wrong sending the email. Please try again later.", env);
    }
    return respond(request, 200, "You're subscribed", subscribed(), env);
}

const subscribed = () =>
    "New posts will go to your inbox. I sent a welcome email with an unsubscribe link, in case you change your mind.";

// ---------------------------------------------------------------- confirm / unsubscribe

async function confirm(request, env, url) {
    const token = url.searchParams.get("token") ?? "";
    const row = token
        ? await env.DB.prepare("SELECT email, status FROM subscribers WHERE token = ?").bind(token).first()
        : null;
    if (!row) return page(404, "Link expired", "This confirmation link isn't valid anymore. Subscribe again from the blog.", env);

    if (request.method === "POST") {
        if (row.status !== "active")
            await env.DB.prepare(
                "UPDATE subscribers SET status = 'active', confirmed_at = ?, unsubscribed_at = NULL WHERE token = ?",
            )
                .bind(Date.now(), token)
                .run();
        return page(200, "You're subscribed", `New posts will go to <b>${esc(row.email)}</b>. Every email has a one-click unsubscribe link.`, env, true);
    }
    if (row.status === "active")
        return page(200, "You're subscribed", `<b>${esc(row.email)}</b> is already on the list.`, env, true);
    return page(
        200,
        "Confirm your subscription",
        `Get new posts from Scott's Blog at <b>${esc(row.email)}</b>?`,
        env,
        true,
        form(`/newsletter/confirm?token=${encodeURIComponent(token)}`, "Confirm subscription"),
    );
}

async function unsubscribe(request, env, url) {
    const token = url.searchParams.get("token") ?? "";
    const row = token
        ? await env.DB.prepare("SELECT email, status FROM subscribers WHERE token = ?").bind(token).first()
        : null;
    if (!row) return page(404, "Link not valid", "This unsubscribe link isn't valid. You may already be unsubscribed.", env);

    if (request.method === "POST") {
        if (row.status !== "unsubscribed")
            await env.DB.prepare("UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ? WHERE token = ?")
                .bind(Date.now(), token)
                .run();
        return page(200, "Unsubscribed", `<b>${esc(row.email)}</b> won't get any more emails.`, env, true);
    }
    if (row.status === "unsubscribed")
        return page(200, "Unsubscribed", `<b>${esc(row.email)}</b> is already unsubscribed.`, env, true);
    return page(
        200,
        "Unsubscribe?",
        `Stop sending new posts to <b>${esc(row.email)}</b>?`,
        env,
        true,
        form(`/newsletter/unsubscribe?token=${encodeURIComponent(token)}`, "Unsubscribe"),
    );
}

// ---------------------------------------------------------------- cron: feed -> queue -> send

async function run(env) {
    await queueNewPosts(env);
    await sendQueued(env);
}

async function queueNewPosts(env) {
    const response = await fetch(`${env.SITE}/blog/rss.xml`, { cf: { cacheTtl: 0 } });
    if (!response.ok) {
        console.error("feed fetch failed", response.status);
        return;
    }
    const items = parseFeed(await response.text());
    if (!items.length) return;

    const seen = new Set(
        (await env.DB.prepare("SELECT post_id FROM sent_posts").all()).results.map((r) => r.post_id),
    );
    const now = Date.now();
    // First run: record the existing archive without mailing anyone.
    const seeding = seen.size === 0;
    const maxAge = Number(env.MAX_POST_AGE_DAYS) * DAY;

    const statements = [];
    for (const item of items) {
        if (seen.has(item.id)) continue;
        const fresh = !seeding && item.date && Math.abs(now - item.date) <= maxAge;
        statements.push(
            env.DB.prepare(
                "INSERT INTO sent_posts (post_id, title, link, summary, sent_at, done) VALUES (?, ?, ?, ?, ?, ?)",
            ).bind(item.id, item.title, item.link, item.summary, now, fresh ? 0 : 1),
        );
        console.log(fresh ? "queued post" : "recorded post without mailing", item.id);
    }
    if (statements.length) await env.DB.batch(statements);
}

async function sendQueued(env) {
    let budget = Number(env.BATCH_SIZE);
    const posts = (
        await env.DB.prepare("SELECT * FROM sent_posts WHERE done = 0 ORDER BY sent_at").all()
    ).results;

    for (const post of posts) {
        // Only people who had confirmed when the post was queued.
        const recipients = (
            await env.DB.prepare(
                `SELECT s.email, s.token FROM subscribers s
                 WHERE s.status = 'active' AND s.confirmed_at <= ?1
                   AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.post_id = ?2 AND d.email = s.email)
                 LIMIT ?3`,
            )
                .bind(post.sent_at, post.post_id, budget)
                .all()
        ).results;

        for (const r of recipients) {
            let error = null;
            try {
                await sendMail(env, postEmail(env, post, r));
            } catch (e) {
                // Stop the run on errors that would hit every recipient; the
                // next cron picks up from here.
                if (e.retryable) {
                    console.error("stopping send run", e.code, e.message);
                    return;
                }
                console.error("send failed", r.email, e.code, e.message);
                error = e.code ?? String(e.message);
            }
            await env.DB.batch([
                env.DB.prepare("INSERT OR IGNORE INTO deliveries (post_id, email, sent_at, error) VALUES (?, ?, ?, ?)")
                    .bind(post.post_id, r.email, Date.now(), error),
                env.DB.prepare("UPDATE sent_posts SET recipients = recipients + ? WHERE post_id = ?")
                    .bind(error ? 0 : 1, post.post_id),
            ]);
            budget--;
        }
        if (budget <= 0) return;
        // Fewer recipients than the budget allowed means this post is finished.
        await env.DB.prepare("UPDATE sent_posts SET done = 1 WHERE post_id = ?").bind(post.post_id).run();
        console.log("finished post", post.post_id);
    }
}

function postEmail(env, post, { email, token }) {
    const unsub = `${env.SITE}/newsletter/unsubscribe?token=${token}`;
    return {
        to: email,
        subject: post.title,
        headers: {
            "List-Unsubscribe": `<${unsub}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        text:
            `New post on Scott's Blog:\n\n${post.title}\n\n${post.summary ?? ""}\n\n` +
            `Read it: ${post.link}\n\n--\nYou're getting this because you subscribed at ${env.SITE}/blog.\n` +
            `Unsubscribe: ${unsub}`,
        html: emailShell(
            env,
            `<p style="color:#6b7280;font-size:14px;margin:0 0 8px">New post on Scott's Blog</p>
             <h1 style="font-size:24px;line-height:1.3;margin:0 0 16px"><a href="${esc(post.link)}" style="color:#111827;text-decoration:none">${esc(post.title)}</a></h1>
             ${post.summary ? `<p>${esc(post.summary)}</p>` : ""}
             <p><a href="${esc(post.link)}" style="${buttonStyle}">Read the post</a></p>`,
            unsub,
        ),
    };
}

// Minimal RSS 2.0 reader for the feed this site generates.
function parseFeed(xml) {
    const items = [];
    for (const [, block] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const get = (tag) => {
            const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
            if (!m) return null;
            const v = m[1].trim();
            const cdata = v.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
            return cdata ? cdata[1] : decodeEntities(v);
        };
        const link = get("link");
        const id = get("guid") ?? link;
        if (!id || !link) continue;
        const date = Date.parse(get("pubDate") ?? "");
        items.push({
            id,
            link: link.endsWith("/") ? link : link + "/",
            title: get("title") ?? "New post",
            summary: get("description"),
            date: Number.isNaN(date) ? null : date,
        });
    }
    return items;
}

// ---------------------------------------------------------------- SES

let ses;
// SES v2 SendEmail. Throws an Error with .code, and .retryable when the
// problem would hit every recipient (throttling, quota, sandbox, outage).
async function sendMail(env, { to, subject, text, html, headers = {} }) {
    ses ??= new AwsClient({
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        region: env.AWS_REGION,
        service: "ses",
    });
    const response = await ses.fetch(
        `https://email.${env.AWS_REGION}.amazonaws.com/v2/email/outbound-emails`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                FromEmailAddress: `"${env.FROM_NAME}" <${env.FROM_EMAIL}>`,
                Destination: { ToAddresses: [to] },
                Content: {
                    Simple: {
                        Subject: { Data: subject, Charset: "UTF-8" },
                        Body: {
                            Text: { Data: text, Charset: "UTF-8" },
                            Html: { Data: html, Charset: "UTF-8" },
                        },
                        Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })),
                    },
                },
            }),
        },
    );
    if (response.ok) return response.json();
    const detail = await response.json().catch(() => ({}));
    const code = response.headers.get("x-amzn-ErrorType")?.split(":")[0] ?? `HTTP_${response.status}`;
    const error = new Error(`${code}: ${detail.message ?? response.statusText}`);
    error.code = code;
    // "not verified": the SES sandbox refusing a recipient, or the domain
    // identity lapsing. Either way every send would fail.
    const sandbox = /not verified/i.test(detail.message ?? "");
    error.retryable =
        response.status === 429 ||
        response.status >= 500 ||
        ["TooManyRequestsException", "LimitExceededException", "SendingPausedException", "AccountSuspendedException"].includes(code) ||
        sandbox;
    error.suppressed = /suppress/i.test(detail.message ?? "");
    throw error;
}

// ---------------------------------------------------------------- helpers

function allowedOrigin(origin, env) {
    return (
        origin === env.SITE ||
        origin === "https://mr.scot" ||
        origin === "https://msdrigg.pages.dev" ||
        /^http:\/\/localhost(:\d+)?$/.test(origin)
    );
}

async function readBody(request) {
    const type = request.headers.get("Content-Type") ?? "";
    if (type.includes("application/json")) return (await request.json().catch(() => ({}))) ?? {};
    const form = await request.formData().catch(() => null);
    return form ? Object.fromEntries(form) : {};
}

function normalizeEmail(value) {
    if (typeof value !== "string") return null;
    const email = value.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(email)) return null;
    return email;
}

function newToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function decodeEntities(s) {
    return s
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&amp;/g, "&");
}

// fetch() callers get JSON; a plain form post (no JS) gets a page.
function respond(request, status, title, message, env) {
    if ((request.headers.get("Accept") ?? "").includes("application/json"))
        return Response.json({ ok: status < 400, title, message }, { status });
    return page(status, title, esc(message), env ?? { SITE: "https://scottdriggers.com" }, status < 400);
}

function form(action, label) {
    return `<form method="post" action="${esc(action)}"><button type="submit">${esc(label)}</button></form>`;
}

function page(status, title, html, env, ok = false, extra = "") {
    const body = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)} · Scott's Blog</title>
<style>
:root{color-scheme:dark}
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#11171f;color:#e7ecf3;
font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:0 24px}
main{max-width:480px}
h1{font-size:28px;letter-spacing:-.02em;margin:0 0 12px}
p{color:#a1aec1;margin:0 0 24px}
b{color:#e7ecf3;font-weight:600}
a{color:#8bb5ff}
button{font:inherit;font-weight:600;background:#8bb5ff;color:#11171f;border:0;border-radius:6px;padding:10px 18px;cursor:pointer}
button:hover{background:#a9c8ff}
</style></head>
<body><main>
<h1>${esc(title)}</h1>
<p>${html}</p>
${extra}
<p style="margin-top:24px"><a href="${env.SITE}/blog/">← Back to the blog</a></p>
</main></body></html>`;
    return new Response(body, {
        status: ok ? status : status,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
}

const secondaryButtonStyle =
    "display:inline-block;background:#e5e7eb;color:#111827;text-decoration:none;font-weight:600;padding:8px 16px;border-radius:6px";

const buttonStyle =
    "display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:6px";

function emailShell(env, inner, unsub) {
    return `<!doctype html><html><body style="margin:0;background:#f5f7fa">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#111827">
${inner}
<hr style="border:0;border-top:1px solid #e5e7eb;margin:32px 0 16px">
<p style="color:#6b7280;font-size:13px;margin:0"><a href="${env.SITE}/blog/" style="color:#6b7280">Scott's Blog</a>${
        unsub ? ` · <a href="${unsub}" style="color:#6b7280">Unsubscribe</a>` : ""
    }</p>
</div></body></html>`;
}
