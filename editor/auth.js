import { createPrivateKey } from "node:crypto";
import {
  createRemoteJWKSet,
  jwtVerify,
  SignJWT,
  EncryptJWT,
  jwtDecrypt,
  base64url,
} from "jose";
import { Problem } from "./github.js";
export const origin = "https://edit.scottdriggers.com";
let keySet;
export async function authorize(request, env) {
  if (!env.ACCESS_ISSUER || !env.ACCESS_AUD || !env.AUTHOR)
    throw new Problem("Access configuration pending.", 503);
  if (keySet?.issuer !== env.ACCESS_ISSUER) {
    keySet = {
      issuer: env.ACCESS_ISSUER,
      keys: createRemoteJWKSet(
        new URL(env.ACCESS_ISSUER + "/cdn-cgi/access/certs"),
      ),
    };
  }
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  const verified =
    jwt &&
    (await jwtVerify(jwt, keySet.keys, {
      issuer: env.ACCESS_ISSUER,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
      requiredClaims: ["exp"],
    }).catch(() => null));
  if (!verified || verified.payload.email?.toLowerCase() !== env.AUTHOR)
    throw new Problem("Your session expired. Reload to sign in again.", 401);
}
const headers = {
  "User-Agent": "scottdriggers-editor",
  Accept: "application/vnd.github+json",
};
const encrypt = (data, key) =>
  new EncryptJWT(data)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(base64url.decode(key));
function install(slug) {
  return "https://github.com/apps/" + slug + "/installations/new";
}
export async function register(request, env) {
  const url = new URL(request.url);
  const saved = await env.CONFIG.get("app");
  if (saved) throw new Problem("GitHub App already registered.");
  if (url.pathname === "/api/register" && request.method === "POST") {
    const state = crypto.randomUUID();
    return Response.json(
      { state },
      {
        headers: {
          "Set-Cookie":
            "__Host-registration=" +
            state +
            "; Max-Age=600; Secure; HttpOnly; SameSite=Lax; Path=/",
        },
      },
    );
  }
  const state = url.searchParams.get("state"),
    code = url.searchParams.get("code");
  if (
    !state ||
    !code ||
    !request.headers
      .get("Cookie")
      ?.split(/; */)
      .includes("__Host-registration=" + state)
  )
    throw new Problem("Registration expired. Start again from the editor.");
  const res = await fetch(
    "https://api.github.com/app-manifests/" +
      encodeURIComponent(code) +
      "/conversions",
    { method: "POST", headers },
  );
  if (!res.ok) throw new Problem("GitHub registration failed.");
  const { owner, slug, pem, id } = await res.json();
  if (owner.login !== "msdrigg")
    throw new Problem("Register the app as msdrigg.", 403);
  await env.CONFIG.put("app", await encrypt({ slug, pem, id }, env.APP_KEY));
  return Response.redirect(install(slug), 303);
}
let cached;
export async function installation(env) {
  if (cached?.expires > Date.now()) return cached;
  const saved = await env.CONFIG.get("app");
  if (!saved) return { setup: true };
  const { payload: app } = await jwtDecrypt(
    saved,
    base64url.decode(env.APP_KEY),
  );
  const now = Math.floor(Date.now() / 1000);
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 540)
    .setIssuer(String(app.id))
    .sign(createPrivateKey(app.pem));
  const auth = { ...headers, Authorization: "Bearer " + jwt };
  const lookup = await fetch(
    "https://api.github.com/repos/msdrigg/scottdriggers-web/installation",
    { headers: auth },
  );
  if (lookup.status === 404) return { install: install(app.slug) };
  if (!lookup.ok)
    throw new Problem("Could not find the GitHub App installation.", 502);
  const { id } = await lookup.json();
  const res = await fetch(
    "https://api.github.com/app/installations/" + id + "/access_tokens",
    {
      headers: { ...auth, "Content-Type": "application/json" },
      method: "POST",
      body: JSON.stringify({
        repositories: ["scottdriggers-web"],
        permissions: { contents: "write" },
      }),
    },
  );
  if (!res.ok) throw new Problem("Could not authorize the GitHub App.", 502);
  const { token, expires_at } = await res.json();
  return (cached = { token, expires: Date.parse(expires_at) - 60000 });
}
