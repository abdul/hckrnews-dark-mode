const previewCache = new Map();
const MAX_CACHE = 50;
const MAX_HTML_BYTES = 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;

// Errors whose message is safe and useful to show in the preview card.
class PreviewError extends Error {}

// Block previews of private/loopback addresses to prevent SSRF.
// Known limits: DNS rebinding cannot be detected from an extension, and browsers
// hide redirect targets, so a redirect is checked only after it is followed.
// Its response is then discarded without being read.
function isPrivateIPv4(host) {
    const [a, b] = host.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224
        || (a === 100 && b >= 64 && b <= 127)
        || (a === 169 && b === 254)
        || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168);
}

// Expects a hostname normalized by the URL parser.
function isPrivateHost(hostname) {
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (host.includes(':')) {
        const mapped = host.match(/^::ffff:([0-9a-f]+):([0-9a-f]+)$/);
        if (mapped) {
            const [high, low] = [parseInt(mapped[1], 16), parseInt(mapped[2], 16)];
            return isPrivateIPv4([high >> 8, high & 255, low >> 8, low & 255].join('.'));
        }
        return host === '::' || host === '::1' || /^(f[cd]|fe[89ab]|ff)[0-9a-f]*:/.test(host);
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return isPrivateIPv4(host);
    // Names without a dot only resolve on the local network.
    return !host.includes('.') || /\.(localhost|local|internal|home\.arpa)$/.test(host);
}

// Returns an error message, or null when the URL may be previewed.
function checkUrl(rawUrl) {
    let url;
    try { url = new URL(rawUrl); } catch (_) { return 'Invalid URL'; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Unsupported protocol';
    if (isPrivateHost(url.hostname)) return 'Private/local addresses not allowed';
    return null;
}

async function readHtml(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = '';
    let bytes = 0;
    while (bytes < MAX_HTML_BYTES) {
        const { done, value } = await reader.read();
        if (done) return html + decoder.decode();
        bytes += value.byteLength;
        html += decoder.decode(value, { stream: true });
    }
    // Metadata and opening paragraphs come early; the rest is not needed.
    await reader.cancel();
    return html;
}

async function fetchPreview(url) {
    if (previewCache.has(url)) return previewCache.get(url);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(url, {
            signal: controller.signal,
            credentials: 'omit',
            headers: {
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-US,en;q=0.9',
            }
        });
        const finalUrl = response.url || url;
        const urlError = checkUrl(finalUrl);
        if (urlError) throw new PreviewError(urlError);
        if (!response.ok) throw new PreviewError(`The site refused the preview (HTTP ${response.status})`);
        const contentType = response.headers.get('content-type');
        if (contentType && !/html/i.test(contentType)) throw new PreviewError('This link is not a web page');

        const preview = parsePreview(await readHtml(response), finalUrl);
        if (previewCache.size >= MAX_CACHE) previewCache.delete(previewCache.keys().next().value);
        previewCache.set(url, preview);
        return preview;
    } catch (e) {
        if (e instanceof PreviewError) return { error: e.message };
        return { error: controller.signal.aborted ? 'The site took too long to respond' : 'Could not load preview' };
    } finally {
        // Also stops the download when the response was rejected before being read.
        controller.abort();
        clearTimeout(timeoutId);
    }
}

function parsePreview(html, url) {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    const meta = collectMeta(html);
    // article:author is often a profile URL rather than a name.
    const byline = [meta.get('author'), meta.get('article:author')].find((author) => author && !/^https?:/i.test(author));

    return {
        title: meta.get('og:title') || meta.get('twitter:title') || extractTitle(html) || hostname,
        description: meta.get('og:description') || meta.get('twitter:description') || meta.get('description') || null,
        siteName: meta.get('og:site_name') || hostname,
        byline: byline || null,
        content: extractArticleText(html),
        url,
    };
}

// Maps each meta name/property to its first non-empty content.
function collectMeta(html) {
    const meta = new Map();
    for (const [tag] of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
        const attributes = {};
        for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/g)) {
            attributes[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
        }
        const key = (attributes.property || attributes.name || '').toLowerCase();
        const content = decodeEntities(attributes.content || '').trim().slice(0, 500);
        if (key && content && !meta.has(key)) meta.set(key, content);
    }
    return meta;
}

function extractTitle(html) {
    const match = html.match(/<title[^>]*>([^<]{1,300})<\/title>/i);
    return match ? decodeEntities(match[1].trim()) : null;
}

function extractArticleText(html) {
    // Strip scripts, styles, and nav/header/footer noise
    let cleaned = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        .replace(/<header[\s\S]*?<\/header>/gi, '')
        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
        .replace(/<aside[\s\S]*?<\/aside>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '');

    // Try to extract from semantic containers (ordered by specificity)
    const containers = [
        /<article[^>]*>([\s\S]*?)<\/article>/i,
        /<main[^>]*>([\s\S]*?)<\/main>/i,
        /<div[^>]+class=["'][^"']*(?:post-content|article-body|article-content|entry-content|story-body|prose|content-body)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    ];

    let source = cleaned;
    for (const pattern of containers) {
        const m = cleaned.match(pattern);
        if (m) { source = m[1]; break; }
    }

    // Extract paragraphs with meaningful content
    const paragraphs = [];
    const pRe = /<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi;
    let m;
    while ((m = pRe.exec(source)) !== null) {
        const text = stripTags(m[1]).trim();
        if (text.length > 40 && paragraphs.length < 12) {
            paragraphs.push(text);
        }
    }

    return paragraphs.join('\n\n').slice(0, 4000);
}

function stripTags(html) {
    return decodeEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ').trim());
}

const NAMED_ENTITIES = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…',
    eacute: 'é', egrave: 'è', agrave: 'à', auml: 'ä', ouml: 'ö', uuml: 'ü',
};

// Decodes in one pass so that escaped text such as "&amp;lt;" is not decoded twice.
function decodeEntities(str) {
    return str.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (entity, hex, decimal, name) => {
        if (name) return Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : entity;
        const codePoint = hex ? parseInt(hex, 16) : Number(decimal);
        return codePoint > 0 && codePoint <= 0x10FFFF ? String.fromCodePoint(codePoint) : '';
    });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action !== 'fetchPreview' || !request.url) return;
    const error = checkUrl(request.url);
    if (error) sendResponse({ error });
    else fetchPreview(request.url).then(sendResponse);
    return true; // Keep the channel open for the async response
});
