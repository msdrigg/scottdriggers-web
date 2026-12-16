import { draftDate } from "./dates.js";
import { split, changeFields, slugify } from "./post.js";
import { postFolder } from "../src/lib/post-folder.cjs";

const repo = "/repos/msdrigg/scottdriggers-web";
export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function github(token) {
  return async (path, body, method = body ? "POST" : "GET") => {
    const res = await fetch(
      "https://api.github.com" +
        (path === "/graphql" || path === "/user" ? path : repo + path),
      {
        method,
        headers: {
          "User-Agent": "scottdriggers-editor",
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
      },
    );
    if (res.status === 401) throw new Problem("Sign in again to save.", 401);
    if (method === "PATCH" && [409, 422].includes(res.status))
      throw new Problem(
        "The branch changed or is protected. Refresh before retrying.",
        409,
      );
    if (!res.ok)
      throw new Problem(
        "GitHub returned " +
          res.status +
          ". Check app permissions and try again.",
        502,
      );
    const result = await res.json();
    if (result.errors)
      throw new Problem("Could not read the repository from GitHub.", 502);
    return result;
  };
}
let lastBlog;
// Resolve every post and its directory revision at the same branch snapshot.
export async function readBlog(api) {
  const { data } = await api("/graphql", {
    query: `{
    repository(owner:"msdrigg",name:"scottdriggers-web") {
      ref(qualifiedName:"refs/heads/main") {
        target { ... on Commit {
          oid tree { oid }
          file(path:"blog") { oid object { ... on Tree {
            entries { name oid object { ... on Tree { entries { name } } } }
          } } }
        } }
      }
    }
  }`,
  });
  const commit = data.repository.ref.target;
  const snapshot = { head: commit.oid, tree: commit.tree.oid };
  // Reuse only immutable content. Always resolve the actual branch tip for saves.
  if (lastBlog?.oid === commit.file.oid)
    return { ...snapshot, posts: lastBlog.posts };
  const dirs = commit.file.object.entries.filter((dir) =>
    dir.object?.entries?.some((e) => /^index\.mdx?$/.test(e.name)),
  );
  const indices = dirs.map((dir, i) => {
    const file = dir.object.entries.find((e) => /^index\.mdx?$/.test(e.name));
    const path = JSON.stringify(
      commit.oid + ":blog/" + dir.name + "/" + file.name,
    );
    return `p${i}:object(expression:${path}){ ... on Blob { isTruncated text } }`;
  });
  const result = await api("/graphql", {
    query: `{repository(owner:"msdrigg",name:"scottdriggers-web"){${indices.join(" ")}}}`,
  });
  const posts = [];
  for (const [i, dir] of dirs.entries()) {
    const index = dir.object?.entries?.find((e) =>
      /^index\.mdx?$/.test(e.name),
    );
    if (!index) continue;
    const blob = result.data.repository["p" + i];
    const source = blob.text;
    if (!source || blob.isTruncated)
      throw new Problem("Cannot load " + dir.name + " in full.", 502);
    const { data: meta } = split(source);
    const state = postFolder(dir.name, meta);
    posts.push({
      folder: dir.name,
      revision: dir.oid,
      filename: index.name,
      source,
      title: meta.title,
      shortUrl: meta.shortUrl,
      ...state,
      date: state.date ?? draftDate(meta.date),
    });
  }
  lastBlog = { oid: commit.file.oid, posts };
  return { ...snapshot, posts };
}
function conflict() {
  throw new Problem(
    "This post changed on GitHub. Your copy is still here. Compare the versions before saving.",
    409,
  );
}
function check(condition, message) {
  if (!condition) throw new Problem(message);
}
export async function save(api, input, images) {
  const { posts, head, tree } = await readBlog(api);
  const previous = posts.find((p) => p.folder === input.folder);
  if (input.folder && (!previous || previous.revision !== input.revision))
    conflict();
  let source = input.source;
  check(
    typeof source === "string" && source.length < 500000,
    "Check the document size.",
  );
  const { data } = split(source);
  check(
    typeof data.title === "string" && data.title.trim(),
    "Add a title before saving.",
  );
  const slug =
    data.slug ??
    previous?.folder.replace(/^(draft|\d{4}-\d\d-\d\d)-/, "") ??
    slugify(data.title);
  const used = new Set([
    "archive",
    "tags",
    "authors",
    "page",
    ...posts.filter((p) => p !== previous).flatMap((p) => [p.slug, p.shortUrl]),
  ]);
  for (const value of [slug, data.shortUrl].filter((v) => v !== undefined)) {
    check(
      typeof value === "string" &&
        /^[a-z0-9][a-z0-9-]*$/.test(value) &&
        !used.has(value),
      "Use a unique slug and short URL with lowercase letters, numbers or hyphens.",
    );
    used.add(value);
  }
  check(
    data.tags === undefined ||
      (Array.isArray(data.tags) &&
        data.tags.every((t) => typeof t === "string" && /[a-z0-9]/i.test(t))),
    "Check your tags.",
  );
  check(
    data.draft === undefined || typeof data.draft === "boolean",
    "Draft must be true or false.",
  );
  check(
    data.date === undefined || draftDate(data.date),
    "Write the date as YYYY-MM-DD.",
  );
  // The folder carries the slug and publication date. Changing either field
  // renames the folder; dated folders take a date field and drop it again.
  const [, stamp = "draft"] =
    /^(draft|\d{4}-\d\d-\d\d)-/.exec(previous?.folder ?? "") ?? [];
  let folder = previous?.folder ?? "draft-" + slug;
  if (previous && slug !== previous.slug) folder = stamp + "-" + slug;
  if (input.publish) {
    check(
      previous?.draft !== false && draftDate(input.date),
      "Check the publication date.",
    );
    folder = input.date + "-" + slug;
    if (data.draft !== undefined || data.date !== undefined)
      source = changeFields(source, { draft: undefined, date: undefined });
  } else if (stamp !== "draft" && data.date !== undefined) {
    folder = data.date + "-" + slug;
    source = changeFields(source, { date: undefined });
  }
  if (
    !input.publish &&
    previous?.draft &&
    !postFolder(folder, split(source).data).draft
  ) {
    throw new Problem("Use Publish to make this draft public.");
  }
  check(
    !posts.some((p) => p !== previous && p.folder === folder),
    "This folder already exists.",
  );
  const filename = previous?.filename ?? "index.md";
  const state = postFolder(folder, split(source).data);
  const files = [
    { path: filename, mode: "100644", type: "blob", content: source },
  ];
  for (const [name, image] of images) {
    check(
      /^assets\/[a-f0-9-]{36}\.(jpg|png)$/.test(name) &&
        source.includes("./" + name) &&
        image.size <= 6000000,
      "Invalid photo.",
    );
    const bytes = new Uint8Array(await image.arrayBuffer());
    check(
      name.endsWith(".png")
        ? bytes[0] === 137 && bytes[1] === 80
        : bytes[0] === 255 && bytes[1] === 216,
      "Invalid photo format.",
    );
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const blob = await api("/git/blobs", {
      encoding: "base64",
      content: btoa(binary),
    });
    files.push({ path: name, mode: "100644", type: "blob", sha: blob.sha });
  }
  // Reuse the entire subtree, including arbitrary MDX components and assets.
  const subtree = await api("/git/trees", {
    base_tree: previous?.revision,
    tree: files,
  });
  const changes = [
    { path: "blog/" + folder, mode: "040000", type: "tree", sha: subtree.sha },
  ];
  if (previous && previous.folder !== folder)
    changes.push({
      path: "blog/" + previous.folder,
      mode: "040000",
      type: "tree",
      sha: null,
    });
  const root = await api("/git/trees", { base_tree: tree, tree: changes });
  const commit = await api("/git/commits", {
    author: { name: "Scott Driggers", email: "code@msd3.io" },
    tree: root.sha,
    parents: [head],
    message:
      (input.publish ? "Publish " : previous ? "Edit " : "Draft ") + data.title,
  });
  // A concurrent commit makes this a non-fast-forward update. Never force.
  await api("/git/refs/heads/main", { sha: commit.sha, force: false }, "PATCH");
  return {
    head: commit.sha,
    post: {
      folder,
      filename,
      source,
      title: data.title,
      revision: subtree.sha,
      ...state,
      date: state.date ?? draftDate(data.date),
    },
  };
}
