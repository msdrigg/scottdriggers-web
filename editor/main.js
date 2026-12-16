import { linkedScroll, readingPosition } from "./panes.js";
import { dateLabel, draftDate, newestFirst } from "./dates.js";
import { setup } from "./setup.js";
import "./style.css";
import { get, set, del } from "idb-keyval";
import {
  createElement,
  ArrowLeft,
  Plus,
  ArrowUpRight,
  ImagePlus,
  Bold,
  Italic,
  Heading2,
  Code,
  Link,
  Undo2,
  Redo2,
  SlidersHorizontal,
  Check,
  CloudUpload,
  LogOut,
} from "lucide";
function loadWriter() {
  return Promise.all([import("./post.js"), import("./writing.js")]);
}

const $ = (s) => document.querySelector(s);
const root = $("main");
const icon = (node) =>
  createElement(node, { width: 19, height: 19, "aria-hidden": "true" })
    .outerHTML;
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const prefix = "editor-v1:";
const params = new URLSearchParams(location.search);
if (params.has("new")) {
  params.delete("new");
  params.set("post", "new-" + crypto.randomUUID());
  history.replaceState(null, "", "/?" + params);
}
const key = params.get("post");
const modules = key ? loadWriter() : null;
let blog;
async function api(path, options = {}) {
  const res = await fetch("/api/" + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(45000),
    ...options,
  });
  if (res.type === "opaqueredirect" || res.redirected)
    throw Object.assign(Error("Session expired. Sign in to continue."), {
      status: 401,
    });
  if (!res.ok) {
    const err = new Error(
      (await res.json().catch(() => null))?.message ||
        "Connection failed. Try again.",
    );
    err.status = res.status;
    throw err;
  }
  return path === "photo" ? res.blob() : res.json();
}
function login() {
  location.reload();
}
function message(text, action, handler) {
  const box = $("#notice");
  box.hidden = false;
  box.textContent = text + " ";
  if (action) {
    const button = document.createElement("button");
    button.textContent = action;
    button.onclick = handler;
    box.append(button);
  }
}
function link(id) {
  return "/?post=" + encodeURIComponent(id);
}
function decision(title, description, action, onAccept, danger = false) {
  const box = document.createElement("dialog");
  box.className = "decision";
  box.setAttribute("aria-labelledby", "decisionTitle");
  box.innerHTML = `<h2 id="decisionTitle"></h2><p></p><form class="line" method="dialog">
  <button value="cancel" autofocus>Keep editing</button>
  <button value="accept" class="primary"> </button></form>`;
  box.querySelector("h2").textContent = title;
  box.querySelector("p").textContent = description;
  const accept = box.querySelector(".primary");
  accept.textContent = action;
  accept.classList.toggle("danger", danger);
  box.onclose = () => {
    box.remove();
    if (box.returnValue === "accept") onAccept();
  };
  root.append(box);
  box.showModal();
}
function library() {
  const local = Object.keys(localStorage)
    .filter((k) => k.startsWith(prefix))
    .map((k) => ({
      ...JSON.parse(localStorage[k]),
      id: k.slice(prefix.length),
    }));
  const rows = [
    ...local,
    ...blog.posts.filter((p) => !local.some((v) => v.folder === p.folder)),
  ].sort(newestFirst);
  function rowInfo(p) {
    const day = draftDate(p.date);
    const label = day
      ? `<time datetime="${day}">${dateLabel(day)}</time>`
      : p.draft
        ? "Undated"
        : "";
    return (p.id ? '<span class="local">On device</span>' : "") + label;
  }
  root.className = "library";
  function list(title, items) {
    if (!items.length) return "";
    return (
      "<h2>" +
      title +
      "</h2>" +
      items
        .map(
          (p) =>
            `<a class="row" href="${link(p.id || p.folder)}"><span>${escape(p.title || "Untitled")}</span><small>${rowInfo(p)}</small>${icon(ArrowUpRight)}</a>`,
        )
        .join("")
    );
  }
  root.innerHTML = `<header><a href="https://scottdriggers.com/blog/?author=1">Scott Driggers ↗</a><button id="logout">Sign out ${icon(LogOut)}</button></header>
  <section><div class="line"><h1>Posts</h1><a class="primary" href="${link("new-" + crypto.randomUUID())}">${icon(Plus)} New post</a></div>
  <p id="notice" role="alert" hidden></p>
  ${list(
    "Drafts",
    rows.filter((p) => p.draft),
  )}
  ${list(
    "Unsaved changes",
    rows.filter((p) => !p.draft && p.id),
  )}
  ${list(
    "Published",
    rows.filter((p) => !p.draft && !p.id),
  )}</section>`;
  root.onpointerover = () => {
    loadWriter();
    root.onpointerover = null;
  };
  $("#logout").onclick = async () => {
    refreshActive = false;
    await del("library");
    location.assign("/cdn-cgi/access/logout");
  };
}

async function readPhoto(name) {
  const stored = await get(name);
  return stored && new Blob([stored.bytes], { type: stored.type });
}
async function edit() {
  const [{ split, slugify, changeFields, template }, { writer }] =
    await modules;
  let recovered = JSON.parse(localStorage.getItem(prefix + key));
  const original = blog.posts.find((p) => p.folder === key);
  if (!original && !recovered && !/^new-[a-f0-9-]{36}$/.test(key)) {
    library();
    message("This post moved. Choose it from the list.");
    return;
  }
  let post = recovered ||
    original || { source: template, draft: true, title: "" };
  let body, yaml;
  if (recovered && recovered.yaml !== undefined) {
    yaml = recovered.yaml;
    body = recovered.body;
  } else ({ body, prefix: yaml } = split(post.source));
  let photos = post.photos || [],
    dirty = !!recovered,
    busy = false,
    unsafe = false,
    uploading = false;
  const urls = new Map();
  for (const name of photos) {
    const blob = await readPhoto(name);
    if (blob) urls.set(name, URL.createObjectURL(blob));
  }
  function resolve(path) {
    const name = path.split("#")[0].replace(/^\.\//, "");
    if (urls.has(name)) return urls.get(name);
    if (!post.folder || !/^[\w./% -]+$/.test(name) || name.includes(".."))
      return "";
    return (
      "https://raw.githubusercontent.com/msdrigg/scottdriggers-web/" +
      blog.head +
      "/blog/" +
      post.folder +
      "/" +
      name
    );
  }
  const buttons = {
    heading: Heading2,
    bold: Bold,
    italic: Italic,
    link: Link,
    code: Code,
    photo: ImagePlus,
    undo: Undo2,
    redo: Redo2,
  };
  root.className = "writing";
  root.innerHTML = `<header>
  <a class="back" aria-label="All posts" href="/">${icon(ArrowLeft)}<span>Posts</span></a>
  <nav>${["Write", "Source", "Preview"].map((m) => `<button data-mode="${m}">${m}</button>`).join("")}</nav>
  <button class="primary" id="save">Save</button></header>
  <section class="workspace">
  <div class="line meta"><span id="state"></span><time hidden id="postDate"></time><span id="count"></span><span class="filetype">${post.filename === "index.mdx" ? "MDX" : "Markdown"}</span>
  <button id="settings">${icon(SlidersHorizontal)} Details</button>
  <button id="publish">Publish…</button></div>
  <p id="notice" role="alert" hidden></p>
  <div id="panes">
  <div id="compose">
  <div id="editScroll">
  <textarea id="title" rows="1" placeholder="Post title" aria-label="Post title"></textarea>
  <div id="fields" hidden><label>Tags, separated by commas<input id="tags"></label>
  <label>${post.draft ? "Planned date" : "Publication date"}<input type="date" id="day"></label>
  <label class="wide">Slug<input id="slug" autocapitalize="none"></label><label>Description<textarea id="description"></textarea></label>
  <small>${post.draft ? "" : "Changing the slug or date moves the post to a new URL. "}GitHub is public, including drafts. The website hides drafts until publication.</small></div>
  <div id="tools">${Object.entries(buttons)
    .map(
      ([id, node]) =>
        `<button id="${id}" title="${id}" aria-label="${id}">${icon(node)}</button>`,
    )
    .join("")}</div>
  <input hidden type="file" id="file" accept="image/*">
  <label hidden id="raw">Frontmatter<textarea id="yaml" spellcheck="false"></textarea></label>
  <div id="editor"></div>
  </div></div>
  <div id="reader" hidden>
    <div id="previewBar"><span>Live preview</span><small>${post.filename === "index.mdx" ? "Static MDX" : "Markdown"}</small></div>
    <div id="readScroll" tabindex="0" role="region" aria-label="Post preview">
      <div id="previewDoc"><h1 id="previewTitle"></h1><p id="previewWarning" role="status" hidden></p><article></article></div>
    </div>
  </div>
  </div>
  </section>
  <footer><span id="sync" role="status"></span><a id="commit" target="_blank" rel="noopener"></a></footer>
  <dialog><h2>Publish this draft?</h2><p>This commits the post and its files to GitHub and triggers the public site build. Future dates also publish immediately.</p><label>Publication date<input type="date" id="date"></label><div class="line"><button id="cancel">Cancel</button><button class="primary" id="confirm">Publish</button></div></dialog>`;
  const title = $("#title"),
    raw = $("#yaml"),
    status = $("#sync");
  const source = () => raw.value + body;
  const resize = (el) => {
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 3 + "px";
  };
  new ResizeObserver(() => {
    resize(title);
    if (mode === "Source") resize(raw);
  }).observe($("header"));
  function fields() {
    const { data } = split(raw.value);
    title.value = data.title || "";
    resize(title);
    $("#tags").value = Array.isArray(data.tags) ? data.tags.join(", ") : "";
    $("#slug").value =
      data.slug ?? post.folder?.replace(/^(draft|\d{4}-\d\d-\d\d)-/, "") ?? "";
    $("#description").value = data.description || "";
    $("#day").value = draftDate(data.date) ?? draftDate(post.date) ?? "";
  }
  // A date in the frontmatter wins over the folder until the next save.
  function postDay() {
    try {
      const { date } = split(raw.value).data;
      if (date !== undefined) return draftDate(date);
    } catch {}
    return draftDate(post.date);
  }
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (!$("dialog[open]")) save();
    }
  });
  function update() {
    root.dataset.draft = String(post.draft);
    root.dataset.dirty = String(dirty);
    $("#state").textContent = post.draft ? "Draft" : "Published";
    const date = postDay();
    const time = $("#postDate");
    time.hidden = !date;
    if (date) {
      time.dateTime = date;
      time.textContent = dateLabel(date);
    }

    $("#count").textContent = (body.match(/\S+/g) || []).length + " words";
    $("#publish").hidden = !post.draft;
    $("#confirm").disabled = $("#publish").disabled = busy || uploading;
    $("#save").disabled = !dirty || busy || uploading;
    $("#save").innerHTML = busy
      ? "Saving…"
      : dirty || !post.folder
        ? icon(CloudUpload) + " Save"
        : icon(Check) + " Saved";
    status.textContent = unsafe
      ? "Local backup failed"
      : uploading
        ? "Processing photo…"
        : busy
          ? "Saving to GitHub…"
          : dirty
            ? "Saved on this device · Pending GitHub save"
            : post.folder
              ? "Saved to GitHub"
              : "New draft · GitHub is public";
  }
  function backup() {
    dirty = true;
    try {
      localStorage.setItem(
        prefix + key,
        JSON.stringify({
          ...post,
          source: source(),
          yaml: raw.value,
          body,
          title: title.value,
          photos,
        }),
      );
      unsafe = false;
    } catch {
      unsafe = true;
      message(
        "Device storage full. Save to GitHub or copy your work before leaving.",
      );
    }
    update();
    queuePreview();
  }
  raw.value = yaml;
  let initialMode = "Write";
  try {
    if (!/\n---[ \t]*\n$/.test(raw.value)) throw Error();
    fields();
  } catch {
    initialMode = "Source";
    title.value = post.title;
  }
  const editor = writer(
    $("#editor"),
    body,
    resolve,
    (value) => {
      body = value;
      backup();
    },
    upload,
    () => save(),
    post.filename === "index.mdx",
  );
  for (const [name, fn] of Object.entries(editor.commands))
    $("#" + name).onclick = fn;
  $("#tools").onmousedown = (e) => e.preventDefault();
  $("#settings").onclick = () => {
    $("#fields").hidden = !$("#fields").hidden;
    if (isSplit() && !$("#fields").hidden) {
      left.scrollTop = 0;
      $("#tags").focus({ preventScroll: true });
    }
    refreshScroll();
  };
  const inputs = {
    title: "title",
    tags: "tags",
    day: "date",
    slug: "slug",
    description: "description",
  };
  for (const [id, field] of Object.entries(inputs)) {
    const input = $("#" + id);
    input.oninput = () => {
      if (id === "title") resize(title);
      const value =
        id === "tags"
          ? input.value
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean)
          : input.value;
      raw.value = changeFields(raw.value, { [field]: value || undefined });
      if (id === "day" && value) $("#date").value = value;
      backup();
    };
  }
  raw.oninput = () => {
    resize(raw);
    backup();
  };
  let mode,
    previewTimer,
    revision = 0;
  const desktop = matchMedia("(min-width: 1000px)");
  const left = $("#editScroll"),
    right = $("#readScroll");
  const isSplit = () => root.classList.contains("split");
  const refreshScroll = linkedScroll(editor.view, left, right, isSplit);
  const isMdx = post.filename === "index.mdx";
  let renderedBody;
  function queuePreview(immediate = false) {
    clearTimeout(previewTimer);
    const id = ++revision;
    if ($("#reader").hidden) return;
    async function draw() {
      const warning = $("#previewWarning");
      try {
        let titleText = title.value,
          invalid = false;
        if (mode === "Source") {
          try {
            titleText = split(raw.value).data.title || "";
          } catch {
            invalid = true;
          }
        }
        $("#previewTitle").textContent = titleText || "Untitled";
        if (renderedBody !== body) {
          const { render } = await import("./preview.js");
          if (id !== revision) return;
          const result = render(body, resolve, isMdx);
          $("#previewDoc").classList.toggle(
            "leadingBlank",
            /^\s*\n/.test(body),
          );
          const article = $("article");
          const expanded = [...article.querySelectorAll("details")].map(
            (el) => el.open,
          );
          const scroll = right.scrollTop;
          // Keep unchanged blocks mounted so typing doesn't reload photos.
          const template = document.createElement("template");
          template.innerHTML = result.html;
          const fresh = template.content;
          let start = 0;
          while (
            fresh.firstChild?.isEqualNode(article.childNodes[start] ?? null)
          ) {
            fresh.firstChild.remove();
            start++;
          }
          let end = article.childNodes.length;
          while (
            end > start &&
            fresh.lastChild?.isEqualNode(article.childNodes[end - 1])
          ) {
            fresh.lastChild.remove();
            end--;
          }
          while (end > start) article.childNodes[--end].remove();
          article.insertBefore(fresh, article.childNodes[start] ?? null);
          article.querySelectorAll("details").forEach((el, i) => {
            if (i < expanded.length) el.open = expanded[i];
          });
          right.scrollTop = scroll;
          renderedBody = body;
          warning.dataset.body = result.warning;
        }
        warning.textContent = invalid
          ? "Check the YAML frontmatter."
          : warning.dataset.body || "";
        warning.hidden = !warning.textContent;
        refreshScroll();
      } catch {
        warning.hidden = false;
        warning.textContent =
          "Preview unavailable. Your source is still editable.";
      }
    }
    if (immediate) draw();
    else previewTimer = setTimeout(draw, 90);
  }
  function layout() {
    const sideBySide = desktop.matches && mode !== "Preview";
    root.classList.toggle("split", sideBySide);
    $("#compose").hidden = mode === "Preview";
    $("#reader").hidden = !sideBySide && mode !== "Preview";
    if (sideBySide) $("#compose").prepend($("#tools"));
    else $("#file").before($("#tools"));
    resize(title);
    resize(raw);
    editor.view.requestMeasure();
    queuePreview(true);
    refreshScroll();
  }
  desktop.addEventListener("change", layout);
  function switchMode(next) {
    if (next !== "Source") {
      if (!/\n---[ \t]*\n$/.test(raw.value)) {
        message("Close frontmatter with --- followed by a newline.");
        return;
      }
      try {
        fields();
      } catch (e) {
        message(e.message);
        return;
      }
    }
    // While source formatting changes, keep the visible preview paragraph fixed.
    const keepReading =
      desktop.matches && mode && (mode === "Preview" || next === "Preview")
        ? readingPosition(right, isSplit())
        : null;
    const followPreview = isSplit() && right.scrollTop > 0;
    mode = next;
    root.dataset.mode = mode;
    for (const b of document.querySelectorAll("nav button"))
      b.setAttribute("aria-pressed", b.dataset.mode === mode);
    $("#fields").hidden = true;
    $("#settings").hidden = mode !== "Write";

    $("#raw").hidden = mode !== "Source";
    title.hidden = mode === "Source";
    if (mode !== "Preview") editor.mode(mode === "Source");
    layout();
    keepReading?.(isSplit());
    if (isSplit() && (followPreview || keepReading)) refreshScroll(1);
  }
  document
    .querySelectorAll("nav button")
    .forEach((b) => (b.onclick = () => switchMode(b.dataset.mode)));
  switchMode(initialMode);
  update();
  if (recovered)
    message(
      "Restored your unsaved changes from this device.",
      "Discard local edits",
      () => {
        if (busy || uploading) return;
        decision(
          "Discard local edits?",
          original
            ? "This removes your local changes and reopens the saved post. The GitHub version stays unchanged."
            : "This removes the unsaved draft from this device. You can’t undo this.",
          "Discard edits",
          () => {
            localStorage.removeItem(prefix + key);
            unsafe = false;
            location.replace(original ? link(key) : "/");
          },
          true,
        );
      },
    );
  window.addEventListener("beforeunload", (e) => {
    if (unsafe || uploading || busy) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  $("#photo").onclick = () => $("#file").click();
  $("#file").onchange = (e) => {
    upload(e.target.files[0]);
    e.target.value = "";
  };
  async function upload(file) {
    if (!file || uploading || busy) return;
    uploading = true;
    update();
    try {
      const image = await api("photo", { method: "POST", body: file });
      if (image.size > 6000000)
        throw Error("This image is too large. Choose a smaller photo.");
      const name =
        "assets/" +
        crypto.randomUUID() +
        (image.type === "image/png" ? ".png" : ".jpg");
      await set(name, { bytes: await image.arrayBuffer(), type: image.type });
      photos.push(name);
      urls.set(name, URL.createObjectURL(image));
      editor.insert("\n\n![", "](./" + name + ")\n\n", "Describe this photo");
    } catch (e) {
      if (e?.status === 401) failure(e);
      else message("Photo failed to upload. Select it again when online.");
    } finally {
      uploading = false;
      update();
    }
  }
  const dialog = $("dialog");
  const photoEditor = document.createElement("dialog");
  photoEditor.innerHTML = `<h2>Photo details</h2><label>Alt text<input id="alt"></label>
  <label><input type="checkbox" id="square"> Square corners</label>
  <label id="coverOption"><input type="checkbox" id="cover"> Use first photo as cover</label>
  <div class="line"><button id="remove">Remove</button><button id="dismiss">Cancel</button><button id="apply" class="primary">Apply</button></div>`;
  root.append(photoEditor);
  $("#editor").addEventListener("photoedit", (event) => {
    const line = editor.view.state.doc.lineAt(event.detail);
    const match = /^!\[([^\]]*)\]\(([^ )]+)\)$/.exec(line.text);
    if (!match) return;
    const path = match[2].split("#")[0];
    const isFirst = body.indexOf("![") === line.from;
    const cover = split(raw.value).data.cover === "inline";
    $("#alt").value = match[1];
    $("#square").checked = match[2].endsWith("#square");
    $("#coverOption").hidden = !isFirst;
    $("#cover").checked = cover;
    $("#dismiss").onclick = () => photoEditor.close();
    function replace(insert) {
      editor.view.dispatch({
        changes: { from: line.from, to: line.to, insert },
      });
      photoEditor.close();
    }
    $("#remove").onclick = () => {
      if (isFirst && cover)
        raw.value = changeFields(raw.value, { cover: undefined });
      replace("");
    };
    $("#apply").onclick = () => {
      if (isFirst && cover !== $("#cover").checked)
        raw.value = changeFields(raw.value, {
          cover: cover ? undefined : "inline",
        });
      const alt = $("#alt").value.replace(/[\[\]]/g, "");
      replace(
        "![" +
          alt +
          "](" +
          path +
          ($("#square").checked ? "#square" : "") +
          ")",
      );
      backup();
    };
    photoEditor.showModal();
  });
  $("#date").value =
    draftDate(post.date) ??
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  $("#publish").onclick = () => {
    $("#date").value = postDay() ?? $("#date").value;
    dialog.showModal();
  };
  $("#cancel").onclick = () => dialog.close();
  $("#confirm").onclick = () => {
    dialog.close();
    save(true);
  };
  $("#save").onclick = () => save();
  function failure(e) {
    e ??= Error("Could not store the file on this device.");
    if (e.status === 401) message(e.message, "Sign in", login);
    else if (e.status === 409) message(e.message, "Compare", compare);
    else
      message(
        e.message + " Your changes are still on this device.",
        "Retry save",
        () => save(),
      );
  }
  async function compare() {
    try {
      const latest = await api("posts");
      const remote = latest.posts.find((p) => p.folder === post.folder);
      if (!remote) {
        message(
          "The folder moved. Copy your source into the current post from the posts list.",
        );
        return;
      }
      const box = document.createElement("details");
      box.open = true;
      box.innerHTML = "<summary>Current GitHub version</summary><pre></pre>";
      box.querySelector("pre").textContent = remote.source;
      message(
        "Compare below, merge edits into your copy, then",
        "Use latest revision as base",
        () =>
          decision(
            "Use the latest revision?",
            "Your next save will replace this GitHub version with your local text. Merge any changes you want to keep first.",
            "Use latest revision",
            () => {
              post.revision = remote.revision;
              backup();
              box.remove();
              message("Review your changes and save.");
            },
          ),
      );
      $("#notice").after(box);
    } catch (e) {
      message(e.message);
    }
  }
  async function save(publish = false) {
    if (busy || uploading || (!dirty && !publish)) return;
    busy = true;
    update();
    $("#notice").hidden = true;
    const snapshot = source();
    try {
      if (!/\n---[ \t]*\n$/.test(raw.value))
        throw Error("End the frontmatter with --- and a newline.");
      const { data } = split(snapshot);
      if (!data.title?.trim()) throw Error("Enter a title.");
      if (!post.folder && !data.slug && !slugify(data.title))
        throw Error("Enter a slug in Details.");
      const form = new FormData();
      form.set(
        "post",
        JSON.stringify({
          source: snapshot,
          folder: post.folder,
          revision: post.revision,
          publish,
          date: $("#date").value,
        }),
      );
      const attached = photos.filter((name) => snapshot.includes("./" + name));
      for (const name of attached) {
        const blob = await readPhoto(name);
        if (!blob)
          throw Error("A photo is missing. Reinsert it before saving.");
        form.set(name, blob);
      }
      const result = await api("save", { method: "POST", body: form });
      refreshActive = false;
      blog.posts = blog.posts.filter((p) => p.folder !== post.folder);
      post = result.post;
      blog.head = result.head;
      blog.posts.push(post);
      await set("library", blog).catch(() => {});
      photos = photos.filter((n) => !attached.includes(n));
      $("#commit").href =
        "https://github.com/msdrigg/scottdriggers-web/commit/" + blog.head;
      $("#commit").textContent = blog.head.slice(0, 7) + " ↗";
      if (source() === snapshot) {
        raw.value = split(post.source).prefix;
        localStorage.removeItem(prefix + key);
        dirty = false;
        if (post.folder !== key) {
          busy = false;
          location.replace(link(post.folder));
        }
      } else backup();
      for (const name of attached) del(name).catch(() => {});
    } catch (e) {
      failure(e);
    } finally {
      busy = false;
      update();
    }
  }
}
// The cache controls first paint only. A save always resolves main again.
let refreshActive = true;
async function start() {
  const latest = api("posts").then(
    (data) => ({ data }),
    (error) => ({ error }),
  );
  const cached = await get("library").catch(() => null);
  const usable =
    cached &&
    (!key ||
      cached.posts.some((p) => p.folder === key) ||
      key.startsWith("new-") ||
      localStorage.getItem(prefix + key));
  if (usable) blog = cached;
  else {
    const { data, error } = await latest;
    if (error) {
      if (error.status !== 401) throw error;
      root.innerHTML =
        '<section><h1>Blog editor</h1><button class="primary">Sign in again</button></section>';
      $("button").onclick = login;
      return;
    }
    if (data.setup || data.install) {
      root.className = "";
      return setup(root, data.install, api);
    }
    blog = data;
    set("library", blog).catch(() => {});
  }
  async function refresh() {
    if (!usable) return;
    const { data, error } = await latest;
    if (!refreshActive) return;
    if (error) {
      if (error.status === 401) message(error.message, "Sign in", login);
      else message("Offline · Changes are stored on this device.");
      return;
    }
    if (!data.posts) {
      message("Reconnect GitHub to save.", "Connect", login);
      return;
    }
    if (data.head === blog.head) return;
    await set("library", data).catch(() => {});
    if (!refreshActive) return;
    if (!key) {
      blog = data;
      library();
      return;
    }
    const previous = blog.posts.find((p) => p.folder === key);
    if (
      previous &&
      previous.revision !== data.posts.find((p) => p.folder === key)?.revision
    )
      message(
        "GitHub has a newer version. Local changes will be kept.",
        "Reload",
        login,
      );
  }
  if (!key) {
    library();
    await refresh();
  } else if (navigator.locks) {
    await navigator.locks.request(
      prefix + key,
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          library();
          message(
            "This post is open in another tab. Close it before editing here.",
          );
          return;
        }
        await edit();
        await refresh();
        await new Promise((resolve) =>
          addEventListener("pagehide", resolve, { once: true }),
        );
      },
    );
  } else {
    await edit();
    await refresh();
  }
}
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
start().catch((e) => {
  root.className = "";
  root.innerHTML =
    "<section><h1>Couldn’t open editor</h1><p></p><a href='/'>Back to posts</a></section>";
  $("p").textContent = e.message;
});
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/offline.js").catch(() => {});
