// App Clip Code encoder: a JavaScript port of swift-appclipcode
// (https://github.com/msdrigg/swift-appclipcode). URL in, SVG out, byte-identical
// to Apple's `AppClipCodeGenerator generate`.
//
// The three frequency tries (h.data, spq.data, cpq.data) are large, so the caller
// supplies them through `loadData(name)`, which resolves to a Uint8Array. Only the
// tries a URL actually needs are loaded.

import {
    gapsBitsOrder,
    knownWords as knownWordList,
    svgTemplates,
    textIsWhiteBase64,
    tldFixed as tldFixedList,
    tldHuffman as tldHuffmanList,
} from "./tables.js";

export class AppClipCodeError extends Error {
    constructor(message) {
        super(message);
        this.name = "AppClipCodeError";
    }
}

const byte = (c) => c.charCodeAt(0);
const SLASH = byte("/"),
    QUESTION = byte("?"),
    HASH = byte("#"),
    AMP = byte("&"),
    EQUALS = byte("="),
    PIPE = byte("|"),
    PERCENT = byte("%");

const utf8 = (s) => Array.from(new TextEncoder().encode(s));
const text = (bytes) => new TextDecoder().decode(new Uint8Array(bytes));
const startsWith = (a, prefix) => prefix.every((c, i) => a[i] === c);
const indexOfAny = (a, set) => {
    const i = a.findIndex((c) => set.includes(c));
    return i < 0 ? a.length : i;
};
/** Swift's `split(separator:)`, which drops empty pieces unless told otherwise. */
function split(a, sep, omitEmpty = true) {
    const parts = [];
    let cur = [];
    for (const c of a) {
        if (c === sep) {
            parts.push(cur);
            cur = [];
        } else cur.push(c);
    }
    parts.push(cur);
    return omitEmpty ? parts.filter((p) => p.length) : parts;
}
/** `value` as `width` bits, most significant first. */
function bitsOf(value, width) {
    const out = [];
    for (let i = width - 1; i >= 0; i--) out.push((value >>> i) & 1);
    return out;
}

// MARK: - Tables

/**
 * Huffman codes matching URLCompression's builder: repeatedly merge the two smallest
 * subtrees ordered by (frequency, symbol index of the subtree's leftmost leaf); the
 * first one taken becomes the `0` branch.
 */
function huffmanCodes(frequencies) {
    const n = frequencies.length;
    if (n === 1) return [[0]];
    const children = [];
    const active = frequencies.map((freq, i) => ({ freq, key: i, node: i }));
    const popMin = () => {
        let best = 0;
        for (let i = 1; i < active.length; i++) {
            const a = active[i],
                b = active[best];
            if (a.freq < b.freq || (a.freq === b.freq && a.key < b.key))
                best = i;
        }
        return active.splice(best, 1)[0];
    };
    while (active.length > 1) {
        const a = popMin(),
            b = popMin();
        children.push([a.node, b.node]);
        active.push({
            freq: a.freq + b.freq,
            key: a.key,
            node: n + children.length - 1,
        });
    }
    const codes = new Array(n);
    const stack = [[active[0].node, []]];
    while (stack.length) {
        const [node, prefix] = stack.pop();
        if (node < n) codes[node] = prefix;
        else {
            const [zero, one] = children[node - n];
            stack.push([zero, [...prefix, 0]]);
            stack.push([one, [...prefix, 1]]);
        }
    }
    return codes;
}

/**
 * Order-2 context Huffman coder over one of URLCompression's frequency tries. The trie
 * has `1 + k + k²` nodes of `k` big-endian u16 frequencies; node 0 is the empty context.
 */
class ContextCoder {
    constructor(data, alphabet) {
        const symbols = utf8(alphabet);
        this.k = symbols.length;
        this.index = new Array(256).fill(-1);
        symbols.forEach((c, i) => (this.index[c] = i));
        const k = this.k;
        if (data.length !== (1 + k + k * k) * k * 2)
            throw new Error("Corrupt frequency table for alphabet " + alphabet);
        this.data = data;
        this.cache = new Map();
    }

    codes(node) {
        let codes = this.cache.get(node);
        if (!codes) {
            const freqs = [];
            for (let i = 0; i < this.k; i++) {
                const p = 2 * (node * this.k + i);
                freqs.push((this.data[p] << 8) | this.data[p + 1]);
            }
            codes = huffmanCodes(freqs);
            this.cache.set(node, codes);
        }
        return codes;
    }

    /** Encodes `bytes`, seeding the context with `start`. Null if a symbol is outside the alphabet. */
    encode(bytes, start = []) {
        const context = start.map((c) => this.index[c]);
        if (context.includes(-1)) return null;
        const out = [];
        for (const ch of bytes) {
            const symbol = this.index[ch];
            if (symbol < 0) return null;
            let node = 0;
            for (const c of context.slice(-2)) node = this.k * node + 1 + c;
            out.push(...this.codes(node)[symbol]);
            context.push(symbol);
        }
        return out;
    }
}

const sorted = (s) => [...s].sort().join("");
const ALPHABETS = {
    h: "-.0123456789abcdefghijklmnopqrstuvwxyz|",
    spq: sorted(
        "&+-./0123456789=?ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz|",
    ),
    cpq: sorted(
        "#%&+,-./0123456789:;=?ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz",
    ),
};

const tldHuffman = (() => {
    const codes = huffmanCodes(tldHuffmanList.map(([, freq]) => freq));
    return new Map(tldHuffmanList.map(([name], i) => [name, codes[i]]));
})();
const firstIndexMap = (list) => {
    const map = new Map();
    list.forEach((v, i) => map.has(v) || map.set(v, i));
    return map;
};
const tldFixed = firstIndexMap(tldFixedList);
const knownWords = firstIndexMap(knownWordList);
const textIsWhite = (() => {
    const raw = atob(textIsWhiteBase64);
    return (rgb444) => (raw.charCodeAt(rgb444 >> 3) >> (7 - (rgb444 & 7))) & 1;
})();

// MARK: - Normalization (what NSURL URLWithString + absoluteString does in Apple's generator)

const ALWAYS_ESCAPED = utf8(' "<>[\\]^`{|}');
const HOST_SYMBOLS = utf8("-.0123456789abcdefghijklmnopqrstuvwxyz");
const isHex = (c) =>
    (c >= 0x30 && c <= 0x39) ||
    (c >= 0x41 && c <= 0x46) ||
    (c >= 0x61 && c <= 0x66);

function escape(part, extra = -1) {
    const hex = "0123456789ABCDEF";
    const out = [];
    part.forEach((c, i) => {
        const validPercent =
            c === PERCENT &&
            i + 2 < part.length &&
            isHex(part[i + 1]) &&
            isHex(part[i + 2]);
        if (
            c >= 0x80 ||
            c < 0x20 ||
            c === 0x7f ||
            ALWAYS_ESCAPED.includes(c) ||
            c === extra ||
            (c === PERCENT && !validPercent)
        )
            out.push(PERCENT, byte(hex[c >> 4]), byte(hex[c & 15]));
        else out.push(c);
    });
    return out;
}

/** Normalizes `url` the way Apple's generator does, or throws if Apple's would refuse it. */
export function normalizeURL(url) {
    const bytes = utf8(url);
    const scheme = utf8("https://");
    if (!startsWith(bytes, scheme))
        throw new AppClipCodeError("URL scheme is incorrect: must be https");
    const rest = bytes.slice(8);
    const at = indexOfAny(rest, [SLASH, QUESTION, HASH]);
    const authority = rest.slice(0, at);
    let tail = rest.slice(at);

    if (!authority.length) throw new AppClipCodeError("missing host");
    if (authority.includes(byte("@")))
        throw new AppClipCodeError("user info is not supported");
    if (authority.includes(byte(":")))
        throw new AppClipCodeError("a port is not supported");
    if (
        text(authority)
            .toLowerCase()
            .split(".")
            .some((l) => l.startsWith("xn--"))
    )
        throw new AppClipCodeError("punycode hosts are not supported");
    if (!authority.every((c) => HOST_SYMBOLS.includes(c)))
        throw new AppClipCodeError("host must be lowercase [a-z0-9.-]");

    let fragment = null,
        query = null;
    let i = tail.indexOf(HASH);
    if (i >= 0) {
        fragment = tail.slice(i + 1);
        tail = tail.slice(0, i);
    }
    i = tail.indexOf(QUESTION);
    if (i >= 0) {
        query = tail.slice(i + 1);
        tail = tail.slice(0, i);
    }
    const out = [...scheme, ...authority, ...escape(tail)];
    if (query) out.push(QUESTION, ...escape(query));
    if (fragment) out.push(HASH, ...escape(fragment, HASH));
    return text(out);
}

// MARK: - Compression (URLCompression.framework, UCAppClipCodeURLEncoder)

const DIGITS = utf8("0123456789");
const FIXED6 = (() => {
    const t = new Array(256).fill(-1);
    utf8(
        ".0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz|",
    ).forEach((c, i) => (t[c] = i));
    return t;
})();

function leb128(s) {
    if (!s.length || !s.every((c) => DIGITS.includes(c))) return null;
    if (s.length > 1 && s[0] === byte("0")) return null;
    let n = BigInt(text(s));
    if (n > 0xffffffffffffffffn) return null; // UInt64 overflow
    const out = [];
    do {
        let b = Number(n & 0x7fn);
        n >>= 7n;
        if (n !== 0n) b |= 0x80;
        out.push(...bitsOf(b, 8));
    } while (n !== 0n);
    return out;
}

function fixed6(s) {
    const out = [];
    for (const c of s) {
        const i = FIXED6[c];
        if (i < 0) return null;
        out.push(...bitsOf(i, 6));
    }
    return out;
}

/** First shortest candidate wins. */
function shortest(candidates) {
    let best = null;
    for (const c of candidates)
        if (c && (!best || c.length < best.length)) best = c;
    return best;
}

const word = (s) => knownWords.get(text(s)) ?? null;

function splitURL(url) {
    const rest = utf8(url).slice(8);
    const at = indexOfAny(rest, [SLASH, QUESTION, HASH]);
    const host = rest.slice(0, at);
    let remainder = rest.slice(at);
    let fragment = [],
        query = [];
    let i = remainder.indexOf(HASH);
    if (i >= 0) {
        fragment = remainder.slice(i + 1);
        remainder = remainder.slice(0, i);
    }
    i = remainder.indexOf(QUESTION);
    if (i >= 0) {
        query = remainder.slice(i + 1);
        remainder = remainder.slice(0, i);
    }
    return { host, path: remainder, query, fragment };
}

class URLCompressor {
    constructor(coders) {
        this.coders = coders;
    }

    encodeHost(host, more) {
        const h = this.coders.h;
        const suffix = more ? [PIPE] : [];
        // [bits, prefix length]. Selection compares lengths without the format prefix; ties keep the first.
        const candidates = [];
        const whole = h.encode([...host, ...suffix]);
        if (whole) candidates.push([[1, 1, ...whole], 2]);
        const dot = host.lastIndexOf(byte("."));
        if (dot >= 0) {
            const domain = h.encode([...host.slice(0, dot), ...suffix]);
            if (domain) {
                const tld = text(host.slice(dot));
                const code = tldHuffman.get(tld);
                if (code) candidates.push([[0, ...code, ...domain], 1]);
                const i = tldFixed.get(tld);
                if (i !== undefined)
                    candidates.push([[1, 0, ...bitsOf(i, 8), ...domain], 2]);
            }
        }
        let best = null;
        for (const c of candidates)
            if (!best || c[0].length - c[1] < best[0].length - best[1])
                best = c;
        return best ? best[0] : null;
    }

    templateBits(path, query, fragment) {
        const spq = this.coders.spq;
        if (fragment.length) return null;
        const components = split(path, SLASH);
        if (components.length > 1) return null;
        if (path.length >= 2 && path[path.length - 1] === SLASH) return null;
        if (query[query.length - 1] === AMP) return null;
        const params = split(query, AMP);
        const out = [];
        if (components.length) {
            const w = word(components[0]);
            if (w === null) return null;
            out.push(0, ...bitsOf(w, 8));
        }
        if (params.length) {
            out.push(1);
            for (let n = 0; n < params.length; n++) {
                const param = params[n];
                const eq = param.indexOf(EQUALS);
                if (eq < 0) return null;
                if (text(param.slice(0, eq)) !== (n === 0 ? "p" : `p${n}`))
                    return null;
                const value = param.slice(eq + 1);
                const terminator = n === params.length - 1 ? [] : [PIPE];
                const l = leb128(value),
                    s = spq.encode([...value, ...terminator], [EQUALS]),
                    f = fixed6([...value, ...terminator]);
                const candidate = shortest([
                    l && [0, 1, ...l],
                    s && [0, 0, ...s],
                    f && [1, 0, ...f],
                ]);
                if (!candidate) return null;
                out.push(...candidate);
            }
        }
        if (!components.length && !params.length) return null;
        return out;
    }

    combinedBits(path, query, fragment) {
        let s = [...path];
        if (query.length) s.push(QUESTION, ...query);
        if (fragment.length) s.push(HASH, ...fragment);
        if (s[0] === SLASH && (s.length === 1 || s[1] !== HASH)) s.shift();
        if (!s.length) return null;
        return this.coders.cpq.encode(s);
    }

    segmentedBits(path, query, fragment) {
        const spq = this.coders.spq;
        if (fragment.length) return null;
        // null marks a literal slash item.
        let items = [];
        if (path.length) {
            const trimmed = path[0] === SLASH ? path.slice(1) : path;
            const components = split(trimmed, SLASH);
            items = components;
            if (
                (!components.length || path[path.length - 1] === SLASH) &&
                !(!components.length && query.length)
            )
                items.push(null);
        }
        const params = query.length ? split(query, AMP, false) : [];

        const out = [];
        let i = 0;
        while (i < items.length) {
            const item = items[i];
            if (item === null) {
                out.push(1, 0);
                i += 1;
                continue;
            }
            const nextIsSlash = i + 1 < items.length && items[i + 1] === null;
            const more = i < items.length - 1 || params.length > 0;
            const terminator = more ? [PIPE] : [];
            const candidates = [];
            const l = leb128(item);
            if (l) candidates.push({ bits: [0, 1, ...l], folded: false });
            const s = spq.encode([...item, ...terminator]);
            if (s) candidates.push({ bits: [0, 0, ...s], folded: false });
            if (nextIsSlash && i + 2 === items.length && !params.length) {
                const sf = spq.encode([...item, SLASH]);
                if (sf)
                    candidates.unshift({ bits: [0, 0, ...sf], folded: true });
            }
            const f = fixed6([...item, ...terminator]);
            if (f) candidates.push({ bits: [1, 0, ...f], folded: false });
            const w = word(item);
            if (w !== null)
                candidates.push({
                    bits: [1, 1, ...bitsOf(w, 8)],
                    folded: false,
                });
            const cost = (c) =>
                c.bits.length + (c.folded || !nextIsSlash ? 0 : 2);
            if (!candidates.length) return null;
            let best = candidates[0];
            for (const c of candidates.slice(1))
                if (cost(c) < cost(best)) best = c;
            out.push(0, ...best.bits);
            i += best.folded ? 2 : 1;
        }

        if (params.length) {
            out.push(1, 1);
            for (let n = 0; n < params.length; n++) {
                const param = params[n];
                const eq = param.indexOf(EQUALS);
                if (eq < 0) return null;
                const key = param.slice(0, eq),
                    value = param.slice(eq + 1);
                const terminator = n === params.length - 1 ? [] : [PIPE];
                const keyBits = spq.encode([...key, PIPE], [QUESTION]);
                if (!keyBits) return null;
                const candidates = [];
                const l = leb128(value);
                if (l) {
                    const k = spq.encode([...key, ...terminator], [QUESTION]);
                    candidates.push(k && [0, 1, ...l, ...k]);
                }
                const s = spq.encode([...value, ...terminator], [EQUALS]);
                candidates.push(s && [0, 0, ...keyBits, ...s]);
                const f = fixed6([...value, ...terminator]);
                candidates.push(f && [1, 0, ...keyBits, ...f]);
                const best = shortest(candidates);
                if (!best) return null;
                out.push(...best);
            }
        }
        return out;
    }

    /** Compresses a normalized URL to URLCompression's raw bit string. */
    compress(url) {
        let { host, path, query, fragment } = splitURL(url);
        let subdomain = 0;
        if (startsWith(host, utf8("appclip."))) {
            host = host.slice(8);
            subdomain = 1;
        }
        const more = !!(path.length || query.length || fragment.length);
        const hostBits = this.encodeHost(host, more);
        if (!hostBits)
            throw new AppClipCodeError(
                "URL cannot be encoded: host cannot be encoded",
            );
        if (!more) return [1, 0, subdomain, ...hostBits];

        const template = this.templateBits(path, query, fragment);
        const combined = this.combinedBits(path, query, fragment);
        const segmented = this.segmentedBits(path, query, fragment);
        let nonTemplate = null;
        if (combined && (!segmented || combined.length <= segmented.length))
            nonTemplate = [0, ...combined];
        else if (segmented) nonTemplate = [1, ...segmented];
        if (template && (!nonTemplate || template.length < nonTemplate.length))
            return [1, 1, subdomain, ...hostBits, ...template];
        if (!nonTemplate)
            throw new AppClipCodeError(
                "URL cannot be encoded: path, query or fragment cannot be encoded",
            );
        return [1, 0, subdomain, ...hostBits, ...nonTemplate];
    }
}

/** Which frequency tries compressing this normalized URL needs. */
function triesFor(url) {
    const { path, query, fragment } = splitURL(url);
    return path.length || query.length || fragment.length
        ? ["h", "spq", "cpq"]
        : ["h"];
}

// MARK: - Codec (cv3d::appcode::codec::Codec::Impl::Encode)

class GaloisField {
    constructor(primitive, size, base) {
        this.size = size;
        this.base = base;
        this.exp = new Array(size).fill(0);
        this.log = new Array(size).fill(0);
        let x = 1;
        for (let i = 0; i < size; i++) {
            this.exp[i] = x;
            x <<= 1;
            if (x >= size) x = (x ^ primitive) & (size - 1);
        }
        for (let i = 0; i < size - 1; i++) this.log[this.exp[i]] = i;
    }
    mul(a, b) {
        return a === 0 || b === 0
            ? 0
            : this.exp[(this.log[a] + this.log[b]) % (this.size - 1)];
    }
    /** Systematic Reed-Solomon: `data` followed by `ecCount` parity symbols. */
    rsEncode(data, ecCount) {
        let g = [1];
        for (let i = 0; i < ecCount; i++) {
            const root = this.exp[(i + this.base) % (this.size - 1)];
            const next = new Array(g.length + 1).fill(0);
            g.forEach((c, j) => {
                next[j] ^= c;
                next[j + 1] ^= this.mul(c, root);
            });
            g = next;
        }
        const rem = [...data, ...new Array(ecCount).fill(0)];
        for (let i = 0; i < data.length; i++) {
            const c = rem[i];
            if (c === 0) continue;
            for (let j = 1; j < g.length; j++) rem[i + j] ^= this.mul(g[j], c);
        }
        return [...data, ...rem.slice(data.length)];
    }
}

const gf16 = new GaloisField(0x13, 16, 0);
const gf256 = new GaloisField(0x11d, 256, 1);
const symbolsToBits = (symbols, width) =>
    symbols.flatMap((s) => bitsOf(s, width));

/** 16-byte compressed payload -> the bit vector drawn on the rings. */
function codecEncode(payload) {
    const first = payload.findIndex((b) => b !== 0);
    const trimmed = first < 0 ? [] : payload.slice(first);
    const [version, gapsData, gapsEC] =
        trimmed.length <= 14 ? [0, 9, 4] : [1, 11, 2];
    const length = gapsData + 5;
    const message = [...new Array(length - trimmed.length).fill(0), ...trimmed];
    const scrambled = message.reverse().map((b) => b ^ 0xa5);

    let gaps = symbolsToBits(
        gf256.rsEncode(scrambled.slice(0, gapsData), gapsEC),
        8,
    );
    let inverted = 0;
    if (gaps.filter((b) => b === 0).length <= 51) {
        gaps = gaps.map((b) => 1 - b);
        inverted = 1;
    }
    const meta = symbolsToBits(
        gf16.rsEncode([version >> 3, ((version & 7) << 1) | inverted], 2),
        4,
    );
    const arcs = symbolsToBits(
        gf256.rsEncode(scrambled.slice(scrambled.length - 5), 2),
        8,
    );

    const pre = [...meta, ...gaps, 0, 1, 0, 1, 0, 1, 0, 0];
    const out = new Array(128).fill(0);
    pre.forEach((b, i) => (out[gapsBitsOrder[i]] = b));
    const zeros = pre.filter((b) => b === 0).length;
    return [...out, 0, ...arcs, ...gaps.slice(0, Math.max(0, zeros - 56))];
}

// MARK: - Code and SVG

/** Apple's 18 template colour sets: [foreground, background, third]. */
export const PRESETS = [
    ["#ffffff", "#000000", "#888888"],
    ["#000000", "#ffffff", "#888888"],
    ["#ffffff", "#777777", "#aaaaaa"],
    ["#777777", "#ffffff", "#aaaaaa"],
    ["#ffffff", "#ff3b30", "#ff9999"],
    ["#ff3b30", "#ffffff", "#ff9999"],
    ["#ffffff", "#ee7733", "#eebb88"],
    ["#ee7733", "#ffffff", "#eebb88"],
    ["#ffffff", "#33aa22", "#99dd99"],
    ["#33aa22", "#ffffff", "#99dd99"],
    ["#ffffff", "#00a6a1", "#88ddcc"],
    ["#00a6a1", "#ffffff", "#88ddcc"],
    ["#ffffff", "#007aff", "#77bbff"],
    ["#007aff", "#ffffff", "#77bbff"],
    ["#ffffff", "#5856d6", "#bbbbee"],
    ["#5856d6", "#ffffff", "#bbbbee"],
    ["#ffffff", "#cc73e1", "#eebbee"],
    ["#cc73e1", "#ffffff", "#eebbee"],
];

/** Badge text colour Apple picks for this background (`kIsTextColorWhite`). */
function badgeText(background) {
    const v = parseInt(background.slice(1), 16);
    const q = (c) => Math.floor((c + 8) / 17);
    const rgb444 =
        (q((v >> 16) & 255) << 8) | (q((v >> 8) & 255) << 4) | q(v & 255);
    return textIsWhite(rgb444) ? "#ffffff" : "#000000";
}

const RINGS = [
    { slots: 17, rotation: -78, radius: 177.2016, halfGap: 7.5 },
    { slots: 23, rotation: -85, radius: 224.1012, halfGap: 5.6 },
    { slots: 26, rotation: -70, radius: 271.0008, halfGap: 5.0 },
    { slots: 29, rotation: -63, radius: 317.9004, halfGap: 4.2 },
    { slots: 33, rotation: -70, radius: 364.8, halfGap: 3.5 },
];

function markers(codeBits, [foreground, , third]) {
    const rad = Math.PI / 180;
    const f = (x) => x.toFixed(6);
    const lines = [];
    let offset = 0,
        colorIndex = 128;
    RINGS.forEach((ring, ringIndex) => {
        const { slots: n, radius: r, halfGap: h } = ring;
        const bits = codeBits.slice(offset, offset + n);
        offset += n;
        lines.push(
            `        <g name="ring-${ringIndex + 1}" transform="rotate(${ring.rotation} 400 400)">`,
        );
        for (let i = 0; i < n; i++) {
            if (bits[i] !== 0) continue;
            let k = 1;
            while (bits[(i + k) % n] === 1 && k < n) k++;
            const a0 = ((i * 360) / n + h) * rad;
            const a1 = (((i + k) * 360) / n - h) * rad;
            const span = (k * 360) / n - 2 * h;
            const c = colorIndex < codeBits.length ? codeBits[colorIndex] : 0;
            colorIndex++;
            const color = c === 1 ? third : foreground;
            lines.push(
                `            <path d="M ${f(400 + r * Math.cos(a1))} ${f(400 + r * Math.sin(a1))} A ${f(r)} ${f(r)} 0 ${span > 180 ? 1 : 0} 0 ${f(400 + r * Math.cos(a0))} ${f(400 + r * Math.sin(a0))}" data-color="${c}" style="fill:none;stroke:${color};stroke-linecap:round;stroke-miterlimit:10;stroke-width:23.500000px"/>`,
            );
        }
        lines.push("        </g>");
    });
    return lines.join("\n");
}

/**
 * Creates an encoder. `loadData(name)` resolves "h", "spq" or "cpq" to the matching
 * `.data` file's bytes; each is loaded once, on first use.
 */
export function createEncoder(loadData) {
    const coders = {};
    const pending = {};
    const coder = (name) =>
        (pending[name] ??= Promise.resolve(loadData(name)).then(
            (data) =>
                (coders[name] = new ContextCoder(
                    new Uint8Array(data),
                    ALPHABETS[name],
                )),
            (error) => {
                delete pending[name];
                throw error;
            },
        ));
    const compressor = new URLCompressor(coders);

    /** Normalizes and compresses `url`: { url, bits, payload, codeBits }. */
    async function encode(url) {
        const normalized = normalizeURL(url);
        await Promise.all(triesFor(normalized).map(coder));
        const bits = compressor.compress(normalized);
        if (bits.length > 128)
            throw new AppClipCodeError(
                `Compressed URL too large: ${bits.length} bits > 128`,
            );
        const payload = new Array(16).fill(0);
        bits.forEach((b, i) => {
            if (!b) return;
            const position = 128 - bits.length + i;
            payload[position >> 3] |= 0x80 >> (position & 7);
        });
        return {
            url: normalized,
            bits,
            payload,
            codeBits: codecEncode(payload),
        };
    }

    /**
     * The SVG, byte-identical to `AppClipCodeGenerator generate`.
     * `preset` is 0-17, `logo` is "cam" or "nfc", `badge` is "badge" or "none".
     */
    async function svg(
        url,
        { preset = 0, logo = "cam", badge = "badge" } = {},
    ) {
        const colors = PRESETS[preset];
        if (!colors) throw new RangeError("preset must be 0-17");
        const template = svgTemplates[`${logo}_${badge}`];
        if (!template) throw new RangeError("unknown logo or badge");
        const code = await encode(url);
        const payload = code.url
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;");
        const [fg, bg, third] = colors;
        // Function replacements, so a `$` in the URL is never read as a pattern.
        return [
            ["{MARKERS}", markers(code.codeBits, colors)],
            ["{FG}", fg],
            ["{BG}", bg],
            ["{THIRD}", third],
            ["{TEXT}", badgeText(bg)],
            ["{PAYLOAD}", payload],
        ].reduce(
            (out, [key, value]) => out.replaceAll(key, () => value),
            template,
        );
    }

    return { encode, svg };
}
