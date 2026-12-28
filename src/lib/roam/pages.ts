import { existsSync, globSync, readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import matter from "gray-matter";
import { docsDir } from "./docs-dir.mjs";

export const roamTitle = "Roam for Roku and Apple TV";
export const defaultLocale = "en";

const docs = docsDir();
const pagesDir = join(docs, "pages");
export const imageDir = join(docs, "img");

const translations = readdirSync(pagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== defaultLocale)
    .map((entry) => entry.name)
    .sort();
export const locales = [defaultLocale, ...translations];

// English pages define the site. Keys are paths such as "" or "changes/iOS".
const files = new Map(
    globSync("**/*.{md,mdx}", { cwd: join(pagesDir, defaultLocale) })
        .map((file) => file.split(sep).join("/"))
        .sort()
        .map((file) => [file.replace(/(^|\/)index\.mdx?$|\.mdx?$/, ""), file]),
);
export const paths = [...files.keys()];

export function roamUrl(locale: string, path: string) {
    const parts = [locale === defaultLocale ? "" : locale, path];
    return ["/roam", ...parts.filter(Boolean), ""].join("/");
}

export function parseSlug(slug: string[] = []) {
    const translated = translations.includes(slug[0]);
    return {
        locale: translated ? slug[0] : defaultLocale,
        path: slug.slice(translated ? 1 : 0).join("/"),
    };
}

/** The translated file, or the English one where no translation exists. */
export function pageFile(locale: string, file: string) {
    const translated = join(pagesDir, locale, file);
    return existsSync(translated)
        ? translated
        : join(pagesDir, defaultLocale, file);
}

export function readPage(locale: string, path: string) {
    const file = files.get(path);
    if (file === undefined) return;
    const { data, content } = matter(
        readFileSync(pageFile(locale, file), "utf8"),
    );
    const heading = content.match(/^# +(.+?)(?: *\{#[\w-]+\})?$/m)?.[1];
    const title: string | undefined = data.title ?? heading;
    return { file, title, description: data.description ?? summary(content) };
}

/** The first paragraph or list item, as plain text. */
function summary(content: string): string | undefined {
    return content
        .replace(/^(?:#|<|\|).*$/gm, "")
        .replace(/<[^>]+>/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[`*]/g, "")
        .trim()
        .split(/\r?\n\s*\r?\n|\r?\n(?=- )/)[0]
        .replace(/^- +/, "")
        .replace(/\s+/g, " ");
}

type Labels = { back: string; languages: string; skip: string };
const allLabels: Record<string, Labels> = JSON.parse(
    readFileSync(join(docs, "labels.json"), "utf8"),
);
export function labels(locale: string): Labels {
    return { ...allLabels[defaultLocale], ...allLabels[locale] };
}

export function languageName(locale: string) {
    const name = new Intl.DisplayNames(locale, { type: "language" }).of(
        locale,
    )!;
    return name[0].toLocaleUpperCase(locale) + name.slice(1);
}

export function direction(locale: string) {
    return locale === "ar" ? "rtl" : "ltr";
}
