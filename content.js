(function() {
    'use strict';

    // Themes come from themes.js, which the manifest loads before this file.

    function getBaseCss() {
        return `
            html.hckr-dark { color-scheme: dark; background: var(--bg-primary) !important; }
            html.hckr-dark body {
                background: var(--bg-primary) !important;
                color: var(--text-primary) !important;
            }
            html.hckr-dark a {
                color: var(--link) !important;
                transition: color 0.2s ease;
            }
            html.hckr-dark a:visited { color: var(--visited) !important; }
            html.hckr-dark a:hover,
            html.hckr-dark a:visited:hover {
                color: var(--hover) !important;
                text-decoration: underline;
            }
            html.hckr-dark a:active { color: var(--accent) !important; }

            /* The site paints hovered stories and pills in light colors. */
            html.hckr-dark .entries a:hover,
            html.hckr-dark .nav-pills > li > a:hover {
                background-color: var(--bg-secondary) !important;
                text-decoration: none;
            }
            html.hckr-dark .entries .homepage { color: var(--accent) !important; }
            html.hckr-dark .entries .source { color: inherit; }
            html.hckr-dark .entries .day { border-bottom-color: var(--accent); }
            html.hckr-dark .entries .tab,
            html.hckr-dark .filters span {
                background-color: var(--accent);
                color: var(--bg-primary);
            }
            html.hckr-dark .nav-pills > .active > a,
            html.hckr-dark .nav-pills > .active > a:hover {
                background: transparent !important;
                border-radius: 0;
                box-shadow: inset 0 -2px 0 var(--link);
            }
            html.hckr-dark .settings :is(.well, .form-actions) {
                background: var(--bg-secondary);
                border-color: var(--bg-secondary);
            }
            html.hckr-dark .settings :is(legend, label) { color: var(--text-primary); }
        `;
    }

    function getControlsCss() {
        return `
            .hckr-controls { position: fixed; bottom: 15px; right: 15px; z-index: 99999; display: flex; gap: 8px; }
            .hckr-controls button { background: #fb923c; color: #181a1b; border: none; padding: 10px 15px; border-radius: 4px; cursor: pointer; font-size: 14px; font-weight: bold; box-shadow: 0 2px 8px rgba(0,0,0,0.4); }
            .hckr-controls button[hidden] { display: none; }
            .hckr-controls button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
            html.hckr-dark .hckr-controls button { background: var(--accent); color: var(--bg-primary); }
        `;
    }

    function setStyle(id, css) {
        let styleTag = document.getElementById(id);
        if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = id;
            document.documentElement.appendChild(styleTag);
        }
        styleTag.textContent = css;
    }

    function removeElement(id) {
        const element = document.getElementById(id);
        if (element) element.remove();
    }

    // The script runs at document_start, so <body> may not exist yet.
    function whenBodyReady(callback) {
        if (document.body) callback();
        else document.addEventListener('DOMContentLoaded', callback, { once: true });
    }

    function logStorageError(action) {
        if (chrome.runtime.lastError) {
            console.error(`Error ${action}:`, chrome.runtime.lastError.message);
        }
    }

    // ---- DARK MODE ----

    let darkModeEnabled = true;
    let currentTheme = 'default';

    function applyDarkMode() {
        // The class goes on <html> so the page is dark before <body> is parsed.
        document.documentElement.classList.toggle('hckr-dark', darkModeEnabled);
        if (darkModeEnabled) {
            const vars = Object.entries(hckrThemeVars(currentTheme))
                .map(([name, value]) => `${name}: ${value};`)
                .join(' ');
            setStyle('hckr-dark-mode-style', `:root { ${vars} }${getBaseCss()}`);
        } else {
            removeElement('hckr-dark-mode-style');
        }
        whenBodyReady(updateControls);
    }

    function createControls() {
        setStyle('hckr-controls-style', getControlsCss());
        const controls = document.createElement('div');
        controls.className = 'hckr-controls';

        const savedButton = document.createElement('button');
        savedButton.className = 'hckr-saved-toggle';
        savedButton.type = 'button';
        savedButton.addEventListener('click', openPanel);

        const darkButton = document.createElement('button');
        darkButton.className = 'hckr-dark-toggle';
        darkButton.type = 'button';
        darkButton.addEventListener('click', function() {
            darkModeEnabled = !darkModeEnabled;
            applyDarkMode();
            chrome.storage.sync.set({ darkModeEnabled }, () => logStorageError('saving dark mode'));
        });

        controls.appendChild(savedButton);
        controls.appendChild(darkButton);
        document.body.appendChild(controls);
    }

    function updateControls() {
        if (!document.querySelector('.hckr-controls')) createControls();
        document.querySelector('.hckr-dark-toggle').textContent = darkModeEnabled ? '☀️ Light Mode' : '🌙 Dark Mode';
        const savedButton = document.querySelector('.hckr-saved-toggle');
        savedButton.hidden = !previewEnabled || savedArticles.size === 0;
        savedButton.textContent = `📌 Saved (${savedArticles.size})`;
    }

    // ---- AUTO REFRESH ----

    const BUSY_RETRY_MS = 5000;
    let autoRefreshEnabled = false;
    let refreshSeconds = 60;
    let autoRefreshTimer = null;

    function isReading() {
        const card = document.getElementById('hckr-preview-card');
        return Boolean(
            (card && card.classList.contains('hckr-visible'))
            || (panelEl && panelEl.classList.contains('hckr-panel-open'))
        );
    }

    function scheduleRefresh(delayMs) {
        autoRefreshTimer = setTimeout(function() {
            // Never reload under someone who is reading a preview.
            if (isReading()) scheduleRefresh(BUSY_RETRY_MS);
            else location.reload();
        }, delayMs);
    }

    function applyAutoRefresh() {
        clearTimeout(autoRefreshTimer);
        autoRefreshTimer = null;
        const seconds = Math.max(5, Math.min(3600, parseInt(refreshSeconds, 10) || 60));
        if (autoRefreshEnabled) scheduleRefresh(seconds * 1000);
    }

    // ---- LINK PREVIEW (hover card + accordion side panel) ----

    const HOVER_DELAY_MS = 380;
    const HIDE_DELAY_MS = 200; // Time to cross the gap between link and card
    let previewEnabled = false;
    let hoverTimer = null;
    let hideTimer = null;
    const savedArticles = new Map(); // Map<url, { data, expanded }>
    const previewRequests = new Map(); // Map<url, Promise<preview>>
    let panelEl = null;

    function getPreviewCSS() {
        return `
            #hckr-preview-card {
                position: fixed; z-index: 2147483640; width: 500px; max-height: 560px;
                background: var(--bg-secondary, #23272f); color: var(--text-primary, #e8e6e3);
                border: 1px solid rgba(255,255,255,0.1); border-radius: 10px;
                box-shadow: 0 8px 32px rgba(0,0,0,0.55);
                display: flex; flex-direction: column; overflow: hidden;
                font-family: Inter, Segoe UI, Arial, sans-serif; font-size: 14px; line-height: 1.6;
                opacity: 0; visibility: hidden; transform: translateY(6px);
                transition: opacity 0.18s ease, transform 0.18s ease, visibility 0.18s; pointer-events: none;
            }
            #hckr-preview-card.hckr-visible { opacity: 1; visibility: visible; transform: translateY(0); pointer-events: all; }
            #hckr-preview-card .hckr-card-header {
                padding: 12px 14px 8px 14px; border-bottom: 1px solid rgba(255,255,255,0.08); flex-shrink: 0;
            }
            #hckr-preview-card .hckr-card-title {
                font-size: 15px; font-weight: 600; margin: 0 0 4px 0; line-height: 1.35;
                color: var(--accent, #ff8c42); text-decoration: none; display: block;
            }
            #hckr-preview-card .hckr-card-title:hover {
                text-decoration: underline; color: var(--accent, #ff8c42);
            }
            #hckr-preview-card .hckr-card-meta { font-size: 12px; color: rgba(255,255,255,0.7); margin: 0; }
            #hckr-preview-card .hckr-card-body {
                padding: 12px 14px; overflow-y: auto; flex: 1;
                scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.2) transparent;
            }
            #hckr-preview-card .hckr-card-body p { margin: 0 0 10px 0; }
            #hckr-preview-card .hckr-desc {
                font-size: 13px; color: rgba(255,255,255,0.75); font-style: italic;
                margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.07);
            }
            #hckr-preview-card .hckr-card-loading { text-align:center;padding:32px 0;color:rgba(255,255,255,0.7);font-size:13px; }
            #hckr-preview-card .hckr-card-error { text-align:center;padding:24px 0;color:#e06c75;font-size:13px; }
            #hckr-preview-card .hckr-card-actions {
                padding: 8px 14px; border-bottom: 1px solid rgba(255,255,255,0.08);
                display: flex; gap: 8px; flex-shrink: 0;
            }
            #hckr-preview-card button {
                flex: 1; padding: 7px 0; border-radius: 6px;
                border: 1px solid rgba(255,255,255,0.15); background: rgba(255,255,255,0.07);
                color: var(--text-primary, #e8e6e3); font-size: 13px; cursor: pointer; transition: background 0.13s;
            }
            #hckr-preview-card button:hover { background: rgba(255,255,255,0.14); }
            #hckr-preview-card .hckr-btn-save.hckr-saved {
                background: var(--accent, #ff8c42); color: #181a1b; border-color: transparent;
            }
            #hckr-preview-card .hckr-btn-open { flex: 0 0 auto; padding: 7px 14px; }

            #hckr-side-panel {
                position: fixed; top: 0; right: -460px; width: min(440px, 100vw); height: 100vh; visibility: hidden;
                z-index: 2147483630; background: var(--bg-secondary, #23272f); color: var(--text-primary, #e8e6e3);
                border-left: 1px solid rgba(255,255,255,0.1); box-shadow: -4px 0 24px rgba(0,0,0,0.4);
                display: flex; flex-direction: column;
                font-family: Inter, Segoe UI, Arial, sans-serif; font-size: 14px; line-height: 1.6;
                transition: right 0.22s cubic-bezier(0.4,0,0.2,1), visibility 0.22s; overflow: hidden;
            }
            #hckr-side-panel.hckr-panel-open { right: 0; visibility: visible; }
            #hckr-side-panel .hckr-panel-topbar {
                padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.1);
                display: flex; align-items: center; justify-content: space-between; flex-shrink: 0;
                background: var(--bg-primary, #1a1b1e);
            }
            .hckr-panel-topbar-title { font-size: 13px; font-weight: 700; color: var(--accent, #ff8c42); }
            .hckr-panel-topbar-close { background:none;border:none;color:rgba(255,255,255,0.7);font-size:18px;cursor:pointer;padding:0 4px;line-height:1; }
            .hckr-panel-topbar-close:hover { color:#fff; }
            #hckr-side-panel .hckr-accordion { flex:1;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.2) transparent; }
            .hckr-accordion-empty { text-align:center;padding:48px 20px;color:rgba(255,255,255,0.7);font-size:13px;font-style:italic; }
            .hckr-accordion-item { border-bottom: 1px solid rgba(255,255,255,0.07); }
            .hckr-accordion-header {
                display:flex;align-items:center;padding:10px 14px;gap:8px;transition:background 0.13s;
            }
            .hckr-accordion-toggle {
                display:flex;align-items:center;gap:8px;flex:1;min-width:0;padding:0;
                background:none;border:none;color:inherit;font:inherit;text-align:left;cursor:pointer;
            }
            .hckr-accordion-header:hover { background: rgba(255,255,255,0.04); }
            .hckr-accordion-chevron {
                font-size:11px;color:rgba(255,255,255,0.7);flex-shrink:0;width:14px;text-align:center;
                transition:transform 0.15s; display:inline-block;
            }
            .hckr-accordion-item.hckr-expanded .hckr-accordion-chevron { transform:rotate(90deg); }
            .hckr-accordion-header-text { flex:1;overflow:hidden; }
            .hckr-accordion-title {
                display:block;font-size:13px;font-weight:600;color:var(--accent,#ff8c42);
                white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3;
            }
            .hckr-accordion-meta { display:block;font-size:11px;color:rgba(255,255,255,0.7);margin-top:1px; }
            .hckr-accordion-remove {
                background:none;border:none;color:rgba(255,255,255,0.7);font-size:16px;
                cursor:pointer;padding:0 2px;flex-shrink:0;line-height:1;transition:color 0.13s;
            }
            .hckr-accordion-remove:hover { color:#e06c75; }
            .hckr-accordion-body {
                display:none;padding:0 14px 14px 14px;font-size:13px;
                max-height:380px;overflow-y:auto;
                scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.15) transparent;
            }
            .hckr-accordion-item.hckr-expanded .hckr-accordion-body { display:block; }
            .hckr-accordion-body p { margin:0 0 9px 0; }
            .hckr-accordion-desc { font-style:italic;color:rgba(255,255,255,0.7);margin-bottom:10px;padding-bottom:9px;border-bottom:1px solid rgba(255,255,255,0.07); }
            .hckr-accordion-open-link {
                display:block;text-align:center;margin-top:10px;padding:7px 0;border-radius:6px;
                border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);
                color:var(--text-primary,#e8e6e3);font-size:12px;text-decoration:none;transition:background 0.13s;
            }
            .hckr-accordion-open-link:hover { background:rgba(255,255,255,0.12); }
            #hckr-preview-card :focus-visible, #hckr-side-panel :focus-visible { outline: 2px solid var(--link, #64a9ff); outline-offset: -2px; }
            @media (prefers-reduced-motion: reduce) {
                #hckr-preview-card, #hckr-side-panel, .hckr-accordion-chevron { transition: none; }
            }
        `;
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // --- Fetch ---

    // Resolves to preview data, or to { error } with a message for the reader.
    function fetchPreview(url) {
        if (previewRequests.has(url)) return previewRequests.get(url);
        const request = new Promise(resolve => {
            chrome.runtime.sendMessage({ action: 'fetchPreview', url }, data => {
                if (chrome.runtime.lastError || !data) resolve({ error: 'Could not load preview' });
                else resolve(data);
            });
        }).then(data => {
            // Let the next hover retry a failed request.
            if (data.error) previewRequests.delete(url);
            return data;
        });
        previewRequests.set(url, request);
        return request;
    }

    function buildBodyHtml(data, descClass) {
        let html = '';
        if (data.description) html += `<p class="${escapeHtml(descClass)}">${escapeHtml(data.description)}</p>`;
        if (data.content) {
            html += data.content.split('\n\n').filter(p => p.trim())
                .map(p => `<p>${escapeHtml(p.trim())}</p>`).join('');
        }
        return html || '<p class="hckr-card-loading">No readable text found. Open the article to read it.</p>';
    }

    // --- Saved articles ---

    // Kept in storage.local: article text exceeds the storage.sync item quota.
    function serializeSaved() {
        return [...savedArticles].map(([url, { data, expanded }]) => ({ url, data, expanded }));
    }

    function persistSaved() {
        chrome.storage.local.set({ savedArticles: serializeSaved() }, () => logStorageError('saving articles'));
    }

    function loadSaved(entries) {
        const list = Array.isArray(entries) ? entries : [];
        if (JSON.stringify(list) === JSON.stringify(serializeSaved())) return;
        savedArticles.clear();
        for (const { url, data, expanded } of list) savedArticles.set(url, { data, expanded });
        whenBodyReady(renderSaved);
    }

    function renderSaved() {
        updateControls();
        updateSaveButton();
        renderAccordion();
        if (savedArticles.size === 0) closePanel();
    }

    function removeSaved(url) {
        savedArticles.delete(url);
        persistSaved();
        renderSaved();
    }

    function updateSaveButton() {
        const card = document.getElementById('hckr-preview-card');
        if (!card) return;
        const isSaved = savedArticles.has(card.dataset.url);
        const btn = card.querySelector('.hckr-btn-save');
        btn.textContent = isSaved ? '✓ Saved' : '📌 Save';
        btn.classList.toggle('hckr-saved', isSaved);
    }

    // Fills in an article that was saved before its preview arrived.
    function loadArticle(url) {
        return fetchPreview(url).then(data => {
            const state = savedArticles.get(url);
            if (state && !state.data && !data.error) {
                state.data = data;
                persistSaved();
                renderAccordion();
            }
            return data;
        });
    }

    // --- Hover card ---

    function createCard() {
        if (document.getElementById('hckr-preview-card')) return;
        const card = document.createElement('div');
        card.id = 'hckr-preview-card';
        card.innerHTML = `
            <div class="hckr-card-header">
                <a class="hckr-card-title" target="_blank" rel="noopener noreferrer"></a>
                <p class="hckr-card-meta"></p>
            </div>
            <div class="hckr-card-actions">
                <button type="button" class="hckr-btn-save">📌 Save</button>
                <button type="button" class="hckr-btn-open">Open ↗</button>
            </div>
            <div class="hckr-card-body"></div>
        `;
        document.body.appendChild(card);

        card.querySelector('.hckr-btn-save').addEventListener('click', () => {
            const url = card.dataset.url;
            if (savedArticles.has(url)) {
                removeSaved(url);
                return;
            }
            savedArticles.set(url, { data: null, expanded: true });
            persistSaved();
            openPanel();
            renderSaved();
        });

        card.querySelector('.hckr-btn-open').addEventListener('click', () => {
            window.open(card.dataset.url, '_blank', 'noopener,noreferrer');
        });

        card.addEventListener('mouseenter', () => {
            clearTimeout(hoverTimer);
            clearTimeout(hideTimer);
        });
        card.addEventListener('mouseleave', scheduleHide);
    }

    function positionCard(card, rect) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const panelOpen = panelEl && panelEl.classList.contains('hckr-panel-open');
        const rightBoundary = vw - (panelOpen ? 440 : 0) - 10;
        const cardW = Math.max(280, Math.min(500, rightBoundary - 20));

        const spaceBelow = vh - rect.bottom - 14;
        const spaceAbove = rect.top - 14;
        const useBelow = spaceBelow >= spaceAbove || spaceBelow >= 300;

        card.style.maxHeight = Math.min(560, useBelow ? spaceBelow : spaceAbove) + 'px';
        card.style.width = cardW + 'px';
        card.style.left = Math.max(10, Math.min(rect.left, rightBoundary - cardW)) + 'px';
        // Anchor to the link's edge so a short card stays next to it.
        card.style.top = useBelow ? rect.bottom + 4 + 'px' : 'auto';
        card.style.bottom = useBelow ? 'auto' : vh - rect.top + 4 + 'px';
    }

    function showCard(url, rect) {
        createCard();
        clearTimeout(hideTimer);
        const card = document.getElementById('hckr-preview-card');
        const titleEl = card.querySelector('.hckr-card-title');
        const metaEl = card.querySelector('.hckr-card-meta');
        const bodyEl = card.querySelector('.hckr-card-body');

        card.dataset.url = url;
        positionCard(card, rect);
        titleEl.textContent = new URL(url).hostname;
        titleEl.href = url;
        metaEl.textContent = '';
        bodyEl.innerHTML = '<div class="hckr-card-loading">Loading…</div>';
        updateSaveButton();
        card.classList.add('hckr-visible');

        loadArticle(url).then(data => {
            if (card.dataset.url !== url) return;
            if (data.error) {
                bodyEl.innerHTML = `<div class="hckr-card-error">${escapeHtml(data.error)}. Open the article to read it.</div>`;
                return;
            }
            titleEl.textContent = data.title || url;
            metaEl.textContent = [data.siteName, data.byline].filter(Boolean).join(' · ');
            bodyEl.innerHTML = buildBodyHtml(data, 'hckr-desc');
        });
    }

    function hideCard() {
        const card = document.getElementById('hckr-preview-card');
        if (card) card.classList.remove('hckr-visible');
    }

    function scheduleHide() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(hideCard, HIDE_DELAY_MS);
    }

    // --- Accordion side panel ---

    function createPanel() {
        if (panelEl) return;
        panelEl = document.createElement('div');
        panelEl.id = 'hckr-side-panel';
        panelEl.innerHTML = `
            <div class="hckr-panel-topbar">
                <span class="hckr-panel-topbar-title">Saved articles</span>
                <button type="button" class="hckr-panel-topbar-close" aria-label="Close saved articles">✕</button>
            </div>
            <div class="hckr-accordion"></div>
        `;
        document.body.appendChild(panelEl);
        panelEl.querySelector('.hckr-panel-topbar-close').addEventListener('click', closePanel);
        renderAccordion();
    }

    function openPanel() {
        createPanel();
        panelEl.classList.add('hckr-panel-open');
    }

    function closePanel() {
        if (panelEl) panelEl.classList.remove('hckr-panel-open');
    }

    function renderAccordion() {
        if (!panelEl) return;
        const accordion = panelEl.querySelector('.hckr-accordion');
        accordion.innerHTML = savedArticles.size === 0
            ? '<div class="hckr-accordion-empty">Save articles with 📌 to read them here</div>'
            : '';
        for (const [url, state] of savedArticles) accordion.appendChild(createAccordionItem(url, state));
    }

    function createAccordionItem(url, state) {
        const { data } = state;
        const title = (data && data.title) || url;
        const meta = (data && data.siteName) || '';
        const item = document.createElement('div');
        item.className = 'hckr-accordion-item' + (state.expanded ? ' hckr-expanded' : '');
        item.innerHTML = `
            <div class="hckr-accordion-header">
                <button type="button" class="hckr-accordion-toggle" aria-expanded="${Boolean(state.expanded)}">
                    <span class="hckr-accordion-chevron" aria-hidden="true">▶</span>
                    <span class="hckr-accordion-header-text">
                        <span class="hckr-accordion-title">${escapeHtml(title)}</span>
                        ${meta ? `<span class="hckr-accordion-meta">${escapeHtml(meta)}</span>` : ''}
                    </span>
                </button>
                <button type="button" class="hckr-accordion-remove" aria-label="Remove ${escapeHtml(title)}">✕</button>
            </div>
            <div class="hckr-accordion-body">
                <div class="hckr-accordion-text">${data ? buildBodyHtml(data, 'hckr-accordion-desc') : 'Loading…'}</div>
                <a class="hckr-accordion-open-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open article ↗</a>
            </div>
        `;

        const toggle = item.querySelector('.hckr-accordion-toggle');
        toggle.addEventListener('click', () => {
            state.expanded = !state.expanded;
            item.classList.toggle('hckr-expanded', state.expanded);
            toggle.setAttribute('aria-expanded', String(state.expanded));
            persistSaved();
        });
        item.querySelector('.hckr-accordion-remove').addEventListener('click', () => removeSaved(url));

        if (!data) {
            loadArticle(url).then(result => {
                if (result.error) item.querySelector('.hckr-accordion-text').textContent = `${result.error}.`;
            });
        }
        return item;
    }

    // --- Link hover listeners ---

    function findPreviewLink(target) {
        const link = target && target.closest ? target.closest('a[href]') : null;
        if (!link || !/^https?:$/.test(link.protocol)) return null;
        if (/(^|\.)hckrnews\.com$/.test(link.hostname)) return null;
        if (link.closest('#hckr-preview-card, #hckr-side-panel')) return null;
        return link;
    }

    function onLinkMouseEnter(e) {
        const link = findPreviewLink(e.target);
        if (!link || link.contains(e.relatedTarget)) return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => showCard(link.href, link.getBoundingClientRect()), HOVER_DELAY_MS);
    }

    function onLinkMouseLeave(e) {
        const link = findPreviewLink(e.target);
        if (!link || link.contains(e.relatedTarget)) return;
        clearTimeout(hoverTimer);
        scheduleHide();
    }

    function onKeyDown(e) {
        if (e.key !== 'Escape') return;
        clearTimeout(hoverTimer);
        hideCard();
        closePanel();
    }

    function setPreviewEnabled(enabled) {
        if (enabled === previewEnabled) return;
        previewEnabled = enabled;
        const method = enabled ? 'addEventListener' : 'removeEventListener';
        document[method]('mouseover', onLinkMouseEnter, true);
        document[method]('mouseout', onLinkMouseLeave, true);
        document[method]('keydown', onKeyDown);
        if (enabled) {
            setStyle('hckr-preview-style', getPreviewCSS());
        } else {
            clearTimeout(hoverTimer);
            clearTimeout(hideTimer);
            removeElement('hckr-preview-card');
            removeElement('hckr-side-panel');
            removeElement('hckr-preview-style');
            panelEl = null;
        }
        whenBodyReady(updateControls);
    }

    // ---- SETTINGS ----

    // Applies only the keys that are present, so it serves both load and change events.
    function applySettings(settings) {
        if ('theme' in settings) currentTheme = resolveHckrTheme(settings.theme);
        if ('darkModeEnabled' in settings) darkModeEnabled = settings.darkModeEnabled !== false;
        if ('theme' in settings || 'darkModeEnabled' in settings) applyDarkMode();

        if ('autoRefreshEnabled' in settings) autoRefreshEnabled = Boolean(settings.autoRefreshEnabled);
        if ('refreshInterval' in settings) refreshSeconds = settings.refreshInterval;
        if ('autoRefreshEnabled' in settings || 'refreshInterval' in settings) applyAutoRefresh();

        if ('linkPreviewEnabled' in settings) setPreviewEnabled(Boolean(settings.linkPreviewEnabled));
    }

    const DEFAULT_SETTINGS = {
        theme: 'default',
        darkModeEnabled: true,
        autoRefreshEnabled: false,
        refreshInterval: 60,
        linkPreviewEnabled: false,
    };

    chrome.storage.sync.get(DEFAULT_SETTINGS, function(result) {
        logStorageError('loading settings');
        applySettings(chrome.runtime.lastError ? DEFAULT_SETTINGS : result);
    });

    chrome.storage.local.get({ savedArticles: [] }, function(result) {
        logStorageError('loading saved articles');
        if (!chrome.runtime.lastError) loadSaved(result.savedArticles);
    });

    // The popup and other tabs only write to storage; every open tab reacts here.
    chrome.storage.onChanged.addListener(function(changes, area) {
        if (area === 'local' && changes.savedArticles) loadSaved(changes.savedArticles.newValue);
        if (area !== 'sync') return;
        const changed = {};
        for (const key of Object.keys(DEFAULT_SETTINGS)) {
            if (changes[key]) changed[key] = changes[key].newValue ?? DEFAULT_SETTINGS[key];
        }
        applySettings(changed);
    });
})();
