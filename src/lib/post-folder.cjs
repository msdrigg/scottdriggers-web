// Shared by Next, the Markdown loader, the export check and Zed.
function postFolder(folder, data) {
    const match = /^(draft|\d{4}-\d{2}-\d{2})-(.+)$/.exec(folder);
    if (!match)
        throw new Error(
            `Expected a draft- or YYYY-MM-DD- prefix for ${folder}`,
        );
    const date = match[1] === "draft" ? null : match[1];
    if (
        date &&
        (!Number.isFinite(Date.parse(date)) ||
            new Date(date).toISOString().slice(0, 10) !== date)
    )
        throw new Error(`Invalid post date in ${folder}`);
    if (data.draft !== undefined && typeof data.draft !== "boolean")
        throw new Error(`Expected a boolean draft flag in ${folder}`);
    return {
        slug: data.slug ?? match[2],
        date,
        draft: date === null || data.draft === true,
    };
}

module.exports = { postFolder };
