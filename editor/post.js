import { parseDocument } from "yaml";

export function split(source) {
  const match = /^---\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(source);
  if (!match || match.index)
    throw Error("Start the source with YAML between two --- lines.");
  const doc = parseDocument(match[1], { uniqueKeys: true });
  if (doc.errors.length || doc.warnings.length)
    throw Error(
      "Check the frontmatter: " + (doc.errors[0] || doc.warnings[0]).message,
    );
  const data = doc.toJS({ maxAliasCount: 0 });
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error("Expected frontmatter fields.");
  return { doc, data, prefix: match[0], body: source.slice(match[0].length) };
}
export function changeFields(source, fields) {
  const { doc, body } = split(source);
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) doc.delete(key);
    else doc.set(key, value);
  }
  return "---\n" + doc.toString({ lineWidth: 0 }) + "---\n" + body;
}
export function slugify(s) {
  return s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}
export const template = '---\ntitle: ""\ntags: []\n---\n\n';
