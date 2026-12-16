import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { split, changeFields } from "../post.js";
import { save } from "../github.js";
import { cleanPhoto } from "../photos.js";
import worker from "../worker.js";
import sharp from "sharp";

test("all current Markdown and MDX sources survive a body edit", () => {
  for (const folder of readdirSync("../blog"))
    for (const file of ["index.md", "index.mdx"]) {
      const path = "../blog/" + folder + "/" + file;
      if (!existsSync(path)) continue;
      const source = readFileSync(path, "utf8");
      const { prefix, body, data } = split(source);
      assert.equal(prefix + body, source);
      const updated = split(changeFields(source, { title: "A: title" }));
      assert.equal(updated.body, body);
      assert.deepEqual(updated.data, { ...data, title: "A: title" });
    }
});
const source = "---\ntitle: Test\nslug: test\n---\n\nBody";
function repository(folder = "draft-test", text = source) {
  const writes = [];
  const api = async (path, body, method) => {
    if (path === "/graphql")
      return {
        data: {
          repository: {
            ref: {
              target: {
                oid: "HEAD",
                tree: { oid: "root" },
                file: {
                  oid: "blog:" + folder + text,
                  object: {
                    entries: [
                      {
                        name: folder,
                        oid: "rev",
                        object: { entries: [{ name: "index.mdx" }] },
                      },
                    ],
                  },
                },
              },
            },
            p0: { text },
          },
        },
      };
    writes.push({ path, body, method });
    return { sha: "sha" + writes.length };
  };
  return { api, writes };
}
test("editor saves credit Scott Driggers as the author", async () => {
  const { api, writes } = repository();
  await save(api, { source, folder: "draft-test", revision: "rev" }, []);
  const commit = writes.find((write) => write.path === "/git/commits");
  assert.deepEqual(commit.body.author, {
    name: "Scott Driggers",
    email: "code@msd3.io",
  });
});
test("publish moves the complete existing subtree in a single non-forced commit", async () => {
  const { api, writes } = repository();
  const result = await save(
    api,
    {
      source,
      folder: "draft-test",
      revision: "rev",
      publish: true,
      date: "2026-12-15",
    },
    [],
  );
  assert.equal(result.post.folder, "2026-12-15-test");
  assert.equal(writes[0].body.base_tree, "rev");
  assert.equal(writes[0].body.tree[0].path, "index.mdx");
  assert.equal(writes[1].body.tree[1].sha, null);
  assert.equal(writes[1].body.tree[1].path, "blog/draft-test");
  assert.deepEqual(writes[2].body.parents, ["HEAD"]);
  assert.deepEqual(writes.at(-1), {
    method: "PATCH",
    path: "/git/refs/heads/main",
    body: { sha: "sha3", force: false },
  });
});
test("changing the slug renames the folder and keeps its date", async () => {
  const dated = "---\ntitle: Test\nslug: test\n---\n\nBody";
  const { api, writes } = repository("2026-01-02-test", dated);
  const result = await save(
    api,
    {
      source: dated.replace("slug: test", "slug: renamed"),
      folder: "2026-01-02-test",
      revision: "rev",
    },
    [],
  );
  assert.equal(result.post.folder, "2026-01-02-renamed");
  assert.equal(result.post.slug, "renamed");
  assert.equal(writes[1].body.tree[0].path, "blog/2026-01-02-renamed");
  assert.deepEqual(writes[1].body.tree[1], {
    path: "blog/2026-01-02-test",
    mode: "040000",
    type: "tree",
    sha: null,
  });
});
test("a mismatched folder is not renamed unless the slug changes", async () => {
  const { api } = repository("draft-old-name");
  const result = await save(
    api,
    { source, folder: "draft-old-name", revision: "rev" },
    [],
  );
  assert.equal(result.post.folder, "draft-old-name");
});
test("a date field moves a published post and leaves the frontmatter", async () => {
  const dated = "---\ntitle: Test\nslug: test\n---\n\nBody";
  const { api } = repository("2026-01-02-test", dated);
  const result = await save(
    api,
    {
      source: dated.replace("slug: test", "slug: test\ndate: 2025-07-04"),
      folder: "2026-01-02-test",
      revision: "rev",
    },
    [],
  );
  assert.equal(result.post.folder, "2025-07-04-test");
  assert.equal(result.post.date, "2025-07-04");
  assert.equal(result.post.source, dated);
});
test("drafts keep a planned date until publication", async () => {
  const planned = source.replace("slug: test", "slug: test\ndate: 2027-03-01");
  const { api } = repository();
  const draft = await save(
    api,
    { source: planned, folder: "draft-test", revision: "rev" },
    [],
  );
  assert.equal(draft.post.folder, "draft-test");
  assert.equal(draft.post.date, "2027-03-01");
  assert.equal(draft.post.draft, true);
  const published = await save(
    repository().api,
    {
      source: planned,
      folder: "draft-test",
      revision: "rev",
      publish: true,
      date: "2027-03-01",
    },
    [],
  );
  assert.equal(published.post.folder, "2027-03-01-test");
  assert.doesNotMatch(published.post.source, /date:/);
  await assert.rejects(
    save(
      repository().api,
      {
        source: source.replace("slug: test", "slug: test\ndate: soon"),
        folder: "draft-test",
        revision: "rev",
      },
      [],
    ),
    /YYYY-MM-DD/,
  );
});
test("stale revisions and duplicate slugs cannot overwrite another post", async () => {
  const { api, writes } = repository();
  await assert.rejects(
    save(api, { source, folder: "draft-test", revision: "old" }, []),
    { status: 409 },
  );
  await assert.rejects(save(api, { source }, []), /unique/);
  assert.equal(writes.length, 0);
});
test("photos and post share a commit", async () => {
  const { api, writes } = repository();
  const name = "assets/" + crypto.randomUUID() + ".jpg";
  await save(
    api,
    {
      source:
        source.replace("slug: test", "slug: new") + "\n![](./" + name + ")",
    },
    [[name, new Blob([new Uint8Array([255, 216, 255])])]],
  );
  assert.equal(writes[1].body.tree[1].sha, "sha1");
  assert.equal(writes.filter((w) => w.method === "PATCH").length, 1);
});
test("JPEG output removes camera metadata and decodes", async () => {
  const jpeg = await sharp("../public/img/scott-hiking.webp")
    .resize(250)
    .withMetadata()
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(jpeg).metadata()).exif);
  const clean = await cleanPhoto(new Response(jpeg), false);
  const decoded = await sharp(await clean.arrayBuffer()).metadata();
  assert.equal(decoded.width, 250);
  assert.equal(decoded.exif, undefined);
});
test("deny unsigned and cross-origin requests before accessing GitHub", async () => {
  const env = {
    ACCESS_ISSUER: "https://example.cloudflareaccess.com",
    ACCESS_AUD: "aud",
    AUTHOR: "me@example.org",
  };
  const url = "https://edit.scottdriggers.com/api/save";
  assert.equal((await worker.fetch(new Request(url), env)).status, 401);
  assert.equal(
    (
      await worker.fetch(
        new Request(url, {
          method: "POST",
          headers: { Origin: "https://example.com" },
        }),
        env,
      )
    ).status,
    403,
  );
});

test("only an authenticated registration can mint a repo-scoped app token", async (t) => {
  const { generateKeyPairSync, randomBytes } = await import("node:crypto");
  const { register, installation, origin } = await import("../auth.js");
  const { jwtVerify } = await import("jose");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const pem = privateKey.export({ format: "pem", type: "pkcs1" });
  const kv = new Map();
  const env = { CONFIG: kv, APP_KEY: randomBytes(32).toString("base64url") };
  kv.put = kv.set;
  const start = await register(
    new Request(origin + "/api/register", { method: "POST" }),
    env,
  );
  const { state } = await start.json();
  const url = origin + "/api/callback?code=test&state=" + state;
  await assert.rejects(register(new Request(url), env), /expired/);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/conversions"))
      return Response.json({
        id: 1,
        slug: "test",
        owner: { login: "msdrigg" },
        pem,
      });
    const { payload } = await jwtVerify(
      init.headers.Authorization.slice(7),
      publicKey,
    );
    assert.equal(payload.iss, "1");
    if (url.endsWith("/installation")) return Response.json({ id: 2 });
    assert.deepEqual(JSON.parse(init.body), {
      repositories: ["scottdriggers-web"],
      permissions: { contents: "write" },
    });
    return Response.json({
      token: "short-lived",
      expires_at: new Date(Date.now() + 3600000),
    });
  });
  const result = await register(
    new Request(url, {
      headers: { Cookie: start.headers.get("Set-Cookie").split(";")[0] },
    }),
    env,
  );
  assert.equal(result.status, 303);
  assert.equal(kv.get("app").includes("PRIVATE KEY"), false);
  assert.equal((await installation(env)).token, "short-lived");
});

test("unchanged blog trees reuse post contents but update the parent commit", async () => {
  const { readBlog } = await import("../github.js");
  const { api } = repository();
  let tip = "before";
  let reads = 0;
  const fetchSnapshot = () =>
    readBlog(async (path, body) => {
      const result = await api(path, body);
      const commit = result.data.repository.ref.target;
      commit.oid = tip;
      commit.file.oid = "same-blog-tree";
      commit.tree.oid = tip + "-root";
      if (body.query.includes("p0:")) reads++;
      return result;
    });
  await fetchSnapshot();
  tip = "after";
  const latest = await fetchSnapshot();
  assert.equal(reads, 1);
  assert.equal(latest.head, "after");
  assert.equal(latest.tree, "after-root");
  assert.equal(latest.posts[0].source, source);
});

test("a renamed Access team uses its own keys and redirects authorized blog links only", async (t) => {
  const { generateKeyPair, exportJWK, SignJWT } = await import("jose");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const issuer = "https://scottdriggers.cloudflareaccess.com";
  const env = {
    ACCESS_ISSUER: issuer,
    ACCESS_AUD: "blog-audience",
    AUTHOR: "me@example.org",
  };
  const jwk = await exportJWK(publicKey);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    return Response.json({ keys: [{ ...jwk, kid: "test" }] });
  });
  async function visit(
    path,
    iss = issuer,
    email = env.AUTHOR,
    aud = env.ACCESS_AUD,
  ) {
    const token = await new SignJWT({ email })
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer(iss)
      .setAudience(aud)
      .setExpirationTime("5m")
      .sign(privateKey);
    return worker.fetch(
      new Request("https://edit.scottdriggers.com" + path, {
        headers: { "Cf-Access-Jwt-Assertion": token },
      }),
      env,
    );
  }
  const res = await visit("/blog/");
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "https://edit.scottdriggers.com/");
  assert.equal(
    (await visit("/blog?post=draft-test")).headers.get("Location"),
    "https://edit.scottdriggers.com/?post=draft-test",
  );
  assert.equal(
    (await visit("/blog/", "https://previous.cloudflareaccess.com")).status,
    401,
  );
  assert.equal(
    (await visit("/blog/", issuer, "other@example.org")).status,
    401,
  );
  assert.equal(
    (await visit("/blog/", issuer, env.AUTHOR, "different-app")).status,
    401,
  );
  assert.deepEqual(requests, [issuer + "/cdn-cgi/access/certs"]);
});
