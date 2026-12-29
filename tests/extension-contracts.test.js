const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const themesScript = readFileSync(join(root, 'themes.js'), 'utf8');
const popupHtml = readFileSync(join(root, 'popup.html'), 'utf8');
const popupScript = readFileSync(join(root, 'popup.js'), 'utf8');
const contentScript = readFileSync(join(root, 'content.js'), 'utf8');
const backgroundScript = readFileSync(join(root, 'background.js'), 'utf8');

function parseAttributes(tag) {
  const attributes = {};
  for (const match of tag.matchAll(/([\w-]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g)) {
    const [, name, rawValue] = match;
    if (!rawValue) {
      attributes[name] = '';
      continue;
    }
    attributes[name] = rawValue.replace(/^['"]|['"]$/g, '');
  }
  return attributes;
}

function parsePopupDocument(html) {
  const elements = new Map();
  const selectOptions = new Map();

  for (const selectMatch of html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const selectAttributes = parseAttributes(selectMatch[1]);
    if (!selectAttributes.id) continue;

    const options = [];
    for (const optionMatch of selectMatch[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi)) {
      const optionAttributes = parseAttributes(optionMatch[1]);
      options.push({ value: optionAttributes.value ?? optionMatch[2].trim(), text: optionMatch[2].trim() });
    }
    elements.set(selectAttributes.id, { tagName: 'SELECT', attributes: selectAttributes });
    selectOptions.set(selectAttributes.id, options);
  }

  for (const tagMatch of html.matchAll(/<(input|div|p|span|select|button)\b([^>]*)>/gi)) {
    const [, tagName, rawAttributes] = tagMatch;
    const attributes = parseAttributes(rawAttributes);
    if (attributes.id && !elements.has(attributes.id)) {
      elements.set(attributes.id, { tagName: tagName.toUpperCase(), attributes });
    }
  }

  return { elements, selectOptions };
}

class FakeClassList {
  constructor(owner) {
    this.owner = owner;
    this.classes = new Set();
  }

  add(...classes) {
    for (const className of classes) this.classes.add(className);
    this.sync();
  }

  remove(...classes) {
    for (const className of classes) this.classes.delete(className);
    this.sync();
  }

  contains(className) {
    return this.classes.has(className);
  }

  toggle(className, force) {
    const shouldHave = force === undefined ? !this.classes.has(className) : Boolean(force);
    if (shouldHave) this.classes.add(className);
    else this.classes.delete(className);
    this.sync();
    return shouldHave;
  }

  sync() {
    this.owner.className = [...this.classes].join(' ');
  }
}

class FakeElement {
  constructor(tagName, document, attributes = {}, options = []) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = document;
    this.attributes = { ...attributes };
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.dataset = {};
    this.style = {
      setProperty: (name, value) => {
        this.style[name] = value;
      },
    };
    this.textContent = '';
    this.innerHTML = '';
    this.checked = false;
    this.removed = false;
    this.options = options.map((option) => ({ ...option }));
    this.selectedIndex = this.options.length ? 0 : -1;
    this.classList = new FakeClassList(this);
    this.className = '';

    if (attributes.class) this.className = attributes.class;
    if (attributes.id) this.id = attributes.id;
    if (attributes.value !== undefined) this.value = attributes.value;
    else if (this.options.length) this.value = this.options[0].value;
    else this.value = '';
  }

  set id(value) {
    this._id = value;
    this.attributes.id = value;
    if (this.ownerDocument) this.ownerDocument.register(this);
  }

  get id() {
    return this._id;
  }

  set className(value) {
    this._className = value;
    if (this.classList) {
      this.classList.classes = new Set(String(value).split(/\s+/).filter(Boolean));
    }
  }

  get className() {
    return this._className || '';
  }

  set value(nextValue) {
    this._value = String(nextValue);
    if (this.options.length) {
      const optionIndex = this.options.findIndex((option) => option.value === this._value);
      if (optionIndex !== -1) this.selectedIndex = optionIndex;
    }
  }

  get value() {
    return this._value;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  dispatchEvent(type, event = {}) {
    for (const listener of this.listeners.get(type) || []) {
      listener.call(this, { target: this, ...event });
    }
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    if (child.id) this.ownerDocument.register(child);
    return child;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  scrollIntoView() {}

  remove() {
    this.removed = true;
    if (this.parentNode) {
      this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
    }
    if (this.ownerDocument && this.id) this.ownerDocument.elementsById.delete(this.id);
  }

  querySelector(selector) {
    return this.ownerDocument.querySelectorWithin(selector, this);
  }
}

class FakeDocument {
  constructor(definition = { elements: new Map(), selectOptions: new Map() }) {
    this.elementsById = new Map();
    this.documentElement = new FakeElement('html', this);
    this.body = new FakeElement('body', this);
    this.documentElement.appendChild(this.body);
    this.listeners = new Map();

    for (const [id, { tagName, attributes }] of definition.elements) {
      const element = new FakeElement(tagName, this, attributes, definition.selectOptions.get(id) || []);
      this.body.appendChild(element);
    }
  }

  register(element) {
    this.elementsById.set(element.id, element);
  }

  getElementById(id) {
    return this.elementsById.get(id) || null;
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    this.listeners.set(type, listeners.filter((candidate) => candidate !== listener));
  }

  dispatch(type) {
    for (const listener of this.listeners.get(type) || []) listener.call(this);
  }

  querySelector(selector) {
    return this.querySelectorWithin(selector, this.documentElement);
  }

  querySelectorWithin(selector, root) {
    const matcher = selector.startsWith('.')
      ? (element) => element.classList.contains(selector.slice(1))
      : selector.startsWith('#')
        ? (element) => element.id === selector.slice(1)
        : (element) => element.tagName.toLowerCase() === selector.toLowerCase();

    const stack = [...root.children];
    while (stack.length) {
      const element = stack.shift();
      if (matcher(element)) return element;
      stack.unshift(...element.children);
    }
    return null;
  }
}

function createChromeStub(storageValues = {}, tabUrl) {
  const storageGets = [];
  const localValues = {};
  const changeListeners = [];
  const storageSets = [];
  const sentMessages = [];
  const runtimeListeners = [];

  const chrome = {
    runtime: {
      lastError: null,
      getManifest: () => manifest,
      onMessage: {
        addListener(listener) {
          runtimeListeners.push(listener);
        },
      },
      sendMessage(message, callback) {
        sentMessages.push(message);
        if (callback) callback({});
      },
    },
    storage: {
      sync: createStorageArea(storageValues, storageGets, storageSets),
      local: createStorageArea(localValues, [], []),
      onChanged: {
        addListener(listener) {
          changeListeners.push(listener);
        },
      },
    },
    tabs: {
      query(query, callback) {
        callback([{ id: 42, url: tabUrl }]);
      },
    },
  };

  // Mimics Chrome, which reports { key: { newValue } } to every open page.
  function changeSettings(values) {
    const changes = Object.fromEntries(Object.entries(values).map(([key, newValue]) => [key, { newValue }]));
    for (const listener of changeListeners) listener(changes, 'sync');
  }

  return { chrome, storageGets, storageSets, sentMessages, runtimeListeners, storageValues, changeSettings };
}

function createStorageArea(values, gets, sets) {
  return {
    get(defaults, callback) {
      gets.push(defaults);
      callback({ ...defaults, ...values });
    },
    set(nextValues, callback) {
      sets.push(nextValues);
      Object.assign(values, nextValues);
      if (callback) callback();
    },
  };
}

function runPopup(storageValues = {}, tabUrl = 'https://hckrnews.com/') {
  const document = new FakeDocument(parsePopupDocument(popupHtml));
  const chromeStub = createChromeStub(storageValues, tabUrl);
  const context = vm.createContext({
    document,
    chrome: chromeStub.chrome,
    console: { error() {}, log() {} },
  });

  vm.runInContext(themesScript, context, { filename: 'themes.js' });
  vm.runInContext(popupScript, context, { filename: 'popup.js' });
  document.dispatch('DOMContentLoaded');

  return { document, ...chromeStub };
}

function runContent(storageValues = {}, { bodyReady = true } = {}) {
  const document = new FakeDocument();
  const { body } = document;
  if (!bodyReady) document.body = null;
  const chromeStub = createChromeStub(storageValues);
  const timers = [];
  const page = { reloads: 0 };
  const context = vm.createContext({
    document,
    chrome: chromeStub.chrome,
    console: { error() {}, log() {} },
    location: {
      reload() {
        page.reloads += 1;
      },
    },
    setTimeout(callback, delay) {
      const timer = { callback, delay, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimeout(timer) {
      if (timer) timer.cleared = true;
    },
  });

  vm.runInContext(themesScript, context, { filename: 'themes.js' });
  vm.runInContext(contentScript, context, { filename: 'content.js' });

  function parseBody() {
    document.body = body;
    document.dispatch('DOMContentLoaded');
  }

  return { document, timers, page, parseBody, ...chromeStub };
}

function runBackground(fetchImplementation = async () => {
  throw new Error('unexpected fetch');
}) {
  const runtimeListeners = [];
  let timeoutId = 0;
  const sandbox = {
    chrome: {
      runtime: {
        onMessage: {
          addListener(listener) {
            runtimeListeners.push(listener);
          },
        },
      },
    },
    fetch: fetchImplementation,
    URL,
    Map,
    Set,
    RegExp,
    String,
    Number,
    parseInt,
    setTimeout(callback) {
      return ++timeoutId;
    },
    clearTimeout() {},
    AbortController,
    TextDecoder,
  };

  vm.runInNewContext(backgroundScript, sandbox, { filename: 'background.js' });
  assert.equal(runtimeListeners.length, 1, 'background must register one message listener');

  return runtimeListeners[0];
}

async function sendBackgroundMessage(listener, request) {
  return await new Promise((resolve) => {
    const keepChannelOpen = listener(request, {}, resolve);
    if (!keepChannelOpen) resolve(undefined);
  });
}

function toPlain(value) {
  return JSON.parse(JSON.stringify(value));
}


test('manifest requests only the permissions and entry points the extension uses', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.ok(manifest.action.default_icon, 'Chrome ignores the misspelled key "default_icons"');
  assert.equal(manifest.background.service_worker, 'background.js');

  assert.equal(manifest.content_scripts.length, 1);
  assert.deepEqual(manifest.content_scripts[0], {
    matches: ['*://hckrnews.com/*'],
    js: ['themes.js', 'content.js'],
    run_at: 'document_start',
    all_frames: false,
  });
  assert.ok(
    manifest.host_permissions.includes('*://*/*'),
    'background preview fetcher needs broad host access; background tests enforce private-host blocking',
  );
});

test('popup shows saved settings', () => {
  const { document } = runPopup({
    theme: 'dracula',
    darkModeEnabled: false,
    autoRefreshEnabled: true,
    refreshInterval: 300,
    linkPreviewEnabled: true,
  });

  const selected = document.getElementById('themeGrid').children
    .map((option) => option.children[0])
    .filter((input) => input.checked);
  assert.deepEqual(selected.map((input) => input.value), ['dracula']);
  assert.equal(document.documentElement.style['--bg-primary'], '#282a36');
  assert.equal(document.getElementById('darkModeToggle').checked, false);
  assert.equal(document.getElementById('autoRefreshToggle').checked, true);
  assert.equal(document.getElementById('refreshInterval').value, '300');
  assert.equal(document.getElementById('linkPreviewToggle').checked, true);
  assert.equal(document.getElementById('siteNotice').hidden, true);
});

test('popup points to hckrnews.com when another site is open', () => {
  const { document } = runPopup({}, 'https://example.com/?next=https://hckrnews.com/');
  assert.equal(document.getElementById('siteNotice').hidden, false);
});

test('popup reports a failed save', () => {
  const { document, chrome } = runPopup();
  chrome.storage.sync.set = (values, callback) => {
    chrome.runtime.lastError = { message: 'quota' };
    callback();
  };
  const toggle = document.getElementById('linkPreviewToggle');
  toggle.checked = true;
  toggle.dispatchEvent('change');
  assert.match(document.getElementById('status').textContent, /Could not save/);
});

test('picking a theme saves it and turns dark mode on', () => {
  const { document, storageSets } = runPopup({ darkModeEnabled: false });
  document.getElementById('themeGrid').dispatchEvent('change', { target: { value: 'nord' } });

  assert.deepEqual(toPlain(storageSets), [{ theme: 'nord', darkModeEnabled: true }]);
  assert.equal(document.getElementById('darkModeToggle').checked, true);
});

test('popup clamps auto-refresh intervals before saving', () => {
  const { document, storageSets } = runPopup();
  const intervalInput = document.getElementById('refreshInterval');

  for (const value of ['1', '9999', 'abc']) {
    intervalInput.value = value;
    intervalInput.dispatchEvent('change');
  }
  assert.deepEqual(storageSets.map((entry) => entry.refreshInterval), [5, 3600, 60]);
});

test('content script applies setting changes made in the popup or another tab', () => {
  const { document, changeSettings } = runContent();
  const css = () => document.getElementById('hckr-dark-mode-style').textContent;
  assert.match(css(), /--bg-primary: #1a1b1e;/);

  changeSettings({ theme: 'nord' });
  assert.match(css(), /--bg-primary: #2e3440;/);

  changeSettings({ darkModeEnabled: false });
  assert.equal(document.getElementById('hckr-dark-mode-style'), null);
  assert.equal(document.documentElement.classList.contains('hckr-dark'), false);
});

test('content script falls back to the default theme for unknown names', () => {
  for (const theme of ['default;body{display:none}', 'constructor', 7]) {
    const { document } = runContent({ theme });
    assert.match(document.getElementById('hckr-dark-mode-style').textContent, /^:root \{ --bg-primary: #1a1b1e;/);
  }
});

test('dark mode applies before the page body is parsed', () => {
  const { document, parseBody } = runContent({}, { bodyReady: false });
  assert.ok(document.documentElement.classList.contains('hckr-dark'));
  assert.ok(document.getElementById('hckr-dark-mode-style'));

  parseBody();
  assert.ok(document.querySelector('.hckr-dark-toggle'), 'toggle must appear once the body exists');
});

test('auto-refresh waits while a preview is open', () => {
  const { document, timers, page } = runContent({ autoRefreshEnabled: true, refreshInterval: 30 });
  assert.equal(timers.at(-1).delay, 30000);

  const card = document.createElement('div');
  card.id = 'hckr-preview-card';
  document.body.appendChild(card);
  card.classList.add('hckr-visible');
  timers.at(-1).callback();
  assert.equal(page.reloads, 0);

  card.classList.remove('hckr-visible');
  timers.at(-1).callback();
  assert.equal(page.reloads, 1);
});

test('changing the interval replaces the pending refresh', () => {
  const { timers, changeSettings } = runContent({ autoRefreshEnabled: true, refreshInterval: 30 });
  changeSettings({ refreshInterval: 90 });
  assert.deepEqual(timers.filter((timer) => !timer.cleared).map((timer) => timer.delay), [90000]);
});

test('background fetchPreview message rejects invalid, non-http, and private/local URLs without fetching', async () => {
  const fetchedUrls = [];
  const listener = runBackground(async (url) => {
    fetchedUrls.push(url);
    throw new Error('network should not be reached for blocked URLs');
  });

  assert.deepEqual(toPlain(await sendBackgroundMessage(listener, { action: 'fetchPreview', url: 'not a url' })), {
    error: 'Invalid URL',
  });
  assert.deepEqual(toPlain(await sendBackgroundMessage(listener, { action: 'fetchPreview', url: 'file:///etc/passwd' })), {
    error: 'Unsupported protocol',
  });

  for (const url of [
    'http://localhost/article',
    'http://127.0.0.1/article',
    'http://10.0.0.1/article',
    'http://172.16.0.1/article',
    'http://192.168.1.20/article',
    'http://[::1]/article',
    'http://[::]/article',
    'http://[::ffff:127.0.0.1]/article',
    'http://[fe80::1]/article',
    'http://[fd12:3456::1]/article',
    'http://100.64.0.1/article',
    'http://localhost./article',
    'http://app.localhost/article',
    'http://router.local/article',
    'http://intranet/article',
  ]) {
    assert.deepEqual(
      toPlain(await sendBackgroundMessage(listener, { action: 'fetchPreview', url })),
      { error: 'Private/local addresses not allowed' },
      `${url} must be blocked before fetch`,
    );
  }

  assert.deepEqual(fetchedUrls, []);
});

test('background fetchPreview parses stable article metadata and readable body text', async () => {
  const fetchedUrls = [];
  const listener = runBackground(async (url) => {
    fetchedUrls.push(url);
    return new Response(`
          <!doctype html>
          <meta property="og:title" content="A &amp; B Launch">
          <meta name="description" content="Readable summary &amp; context">
          <meta property="og:site_name" content="Example News">
          <meta name="author" content="Ada Lovelace">
          <nav><p>This navigation paragraph is intentionally long enough to be ignored by extraction.</p></nav>
          <article>
            <p>This first article paragraph is long enough to be included in the preview body and decoded &amp; cleaned.</p>
            <p>This second paragraph keeps the readable article content flowing for users who hover links.</p>
          </article>
        `, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  });

  const preview = await sendBackgroundMessage(listener, {
    action: 'fetchPreview',
    url: 'https://example.com/articles/launch',
  });

  assert.equal(preview.title, 'A & B Launch');
  assert.equal(preview.description, 'Readable summary & context');
  assert.equal(preview.siteName, 'Example News');
  assert.equal(preview.byline, 'Ada Lovelace');
  assert.match(preview.content, /first article paragraph is long enough/);
  assert.match(preview.content, /second paragraph keeps the readable article content/);
  assert.doesNotMatch(preview.content, /navigation paragraph/);
  assert.equal(preview.url, 'https://example.com/articles/launch');
  assert.deepEqual(fetchedUrls, ['https://example.com/articles/launch']);
});

function respondWith(html, { url = '', ...init } = {}) {
  const response = new Response(html, { headers: { 'content-type': 'text/html' }, ...init });
  Object.defineProperty(response, 'url', { value: url });
  return runBackground(async () => response);
}

function preview(listener, url = 'https://example.com/a') {
  return sendBackgroundMessage(listener, { action: 'fetchPreview', url });
}

test('previews follow redirects but never expose a private destination', async () => {
  const html = '<title>Moved here</title>';
  const moved = await preview(respondWith(html, { url: 'https://www.example.org/new' }));
  assert.equal(moved.title, 'Moved here');
  assert.equal(moved.siteName, 'example.org');

  assert.deepEqual(toPlain(await preview(respondWith(html, { url: 'http://192.168.1.1/admin' }))), {
    error: 'Private/local addresses not allowed',
  });
});

test('preview fetches send no cookies', async () => {
  let options;
  await preview(runBackground(async (url, init) => {
    options = init;
    return new Response('');
  }));
  assert.equal(options.credentials, 'omit');
});

test('preview errors say what went wrong', async () => {
  assert.match((await preview(respondWith('', { status: 403 }))).error, /HTTP 403/);
  assert.match((await preview(respondWith('%PDF', { headers: { 'content-type': 'application/pdf' } }))).error, /not a web page/);
  assert.equal((await preview(runBackground())).error, 'Could not load preview');
});

test('previews keep apostrophes, decode entities once, and survive invalid ones', async () => {
  const { title, description, byline } = await preview(respondWith(`
    <meta content="Why Rust doesn't suck" property="og:title">
    <meta property="article:author" content="https://example.com/authors/ada">
    <meta name=description content='Use &amp;lt;b&amp;gt; &#99999999;&#x2019;'>
  `));
  assert.equal(title, "Why Rust doesn't suck");
  assert.equal(description, 'Use &lt;b&gt; ’');
  assert.equal(byline, null, 'a profile URL is not a byline');
});

test('previews read only the start of very large pages', async () => {
  let chunks = 0;
  const body = new ReadableStream({
    pull(controller) {
      chunks += 1;
      controller.enqueue(new TextEncoder().encode(chunks === 1 ? '<title>Huge</title>' : 'x'.repeat(256 * 1024)));
    },
  });
  assert.equal((await preview(respondWith(body))).title, 'Huge');
  assert.ok(chunks < 10, `read ${chunks} chunks`);
});
