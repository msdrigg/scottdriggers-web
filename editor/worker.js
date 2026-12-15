import { cleanPhoto } from "./photos.js";
import { authorize, installation, register, origin } from "./auth.js";
import { github, Problem, readBlog, save } from "./github.js";
async function handle(request, env) {
  const { pathname, origin: host } = new URL(request.url);
  if (
    host !== origin ||
    (request.method !== "GET" && request.headers.get("Origin") !== origin)
  )
    throw new Problem("Invalid origin.", 403);
  await authorize(request, env);
  if (
    request.method === "GET" &&
    (pathname === "/blog" || pathname === "/blog/")
  ) {
    const home = new URL(request.url);
    home.pathname = "/";
    return Response.redirect(home.href, 302);
  }
  if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
  if (pathname === "/api/register" || pathname === "/api/callback")
    return register(request, env);
  const app = await installation(env);
  if (!app.token)
    return Response.json(app, {
      status: pathname === "/api/posts" ? 200 : 503,
    });
  const api = github(app.token);
  if (pathname === "/api/posts") return Response.json(await readBlog(api));
  if (request.method !== "POST") throw new Problem("Use POST.", 405);
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 25000000)
    throw new Problem("Keep uploads below 25 MB.", 413);
  if (pathname === "/api/photo") {
    const png = request.headers.get("Content-Type") === "image/png";
    const result = await env.IMAGES.input(request.body)
      .transform({ width: 2560, height: 2560, fit: "scale-down" })
      .output({
        format: png ? "image/png" : "image/jpeg",
        quality: 90,
        anim: false,
      });
    return cleanPhoto(result.response(), png);
  }
  if (pathname === "/api/save") {
    const form = await request.formData();
    const input = JSON.parse(form.get("post"));
    form.delete("post");
    return Response.json(await save(api, input, form));
  }
  throw new Problem("Unknown endpoint.", 404);
}
export default {
  async fetch(request, env) {
    let result;
    try {
      result = await handle(request, env);
    } catch (error) {
      result = Response.json(
        {
          message:
            error instanceof Problem
              ? error.message
              : "Request failed. Check the source and try again.",
        },
        { status: error.status || 500 },
      );
    }
    const res = new Response(result.body, result);
    res.headers.set("Referrer-Policy", "same-origin");
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: https://raw.githubusercontent.com https://scottdriggers.com",
    );
    if (new URL(request.url).pathname.startsWith("/api/"))
      res.headers.set("Cache-Control", "no-store");
    return res;
  },
};
