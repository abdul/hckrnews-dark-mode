document.addEventListener('DOMContentLoaded', function() {
    const MIN_INTERVAL = 5;
    const MAX_INTERVAL = 3600;
    const DEFAULT_SETTINGS = {
        theme: 'default',
        darkModeEnabled: true,
        autoRefreshEnabled: false,
        refreshInterval: 60,
        linkPreviewEnabled: false,
    };

    const darkModeToggle = document.getElementById('darkModeToggle');
    const themeGrid = document.getElementById('themeGrid');
    const linkPreviewToggle = document.getElementById('linkPreviewToggle');
    const autoRefreshToggle = document.getElementById('autoRefreshToggle');
    const refreshInterval = document.getElementById('refreshInterval');
    const status = document.getElementById('status');

    function setThemeVars(element, themeId) {
        for (const [name, value] of Object.entries(hckrThemeVars(themeId))) {
            element.style.setProperty(name, value);
        }
    }

    // Open hckrnews.com tabs pick up changes through chrome.storage.onChanged.
    function save(values) {
        chrome.storage.sync.set(values, function() {
            if (chrome.runtime.lastError) {
                console.error('Error saving settings:', chrome.runtime.lastError.message);
                status.textContent = 'Could not save this change. Try again in a minute.';
            } else {
                status.textContent = '';
            }
        });
    }

    function createThemeOption(id, name, selected) {
        const option = document.createElement('label');
        option.className = 'theme-option';
        setThemeVars(option, id);

        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'theme';
        input.value = id;
        input.checked = selected;
        option.appendChild(input);

        const label = document.createElement('span');
        label.className = 'name';
        label.textContent = name;
        option.appendChild(label);

        for (const chip of ['chip-visited', 'chip-accent']) {
            const element = document.createElement('i');
            element.className = chip;
            option.appendChild(element);
        }
        themeGrid.appendChild(option);
        if (selected) option.scrollIntoView({ block: 'nearest' });
    }

    function render(settings) {
        const selected = resolveHckrTheme(settings.theme);
        setThemeVars(document.documentElement, selected);
        for (const [id, theme] of Object.entries(HCKR_THEMES)) {
            createThemeOption(id, theme.name, id === selected);
        }
        darkModeToggle.checked = settings.darkModeEnabled;
        linkPreviewToggle.checked = settings.linkPreviewEnabled;
        autoRefreshToggle.checked = settings.autoRefreshEnabled;
        refreshInterval.value = settings.refreshInterval;
    }

    chrome.storage.sync.get(DEFAULT_SETTINGS, function(result) {
        if (chrome.runtime.lastError) {
            console.error('Error loading settings:', chrome.runtime.lastError.message);
            status.textContent = 'Could not load your settings. Showing the defaults.';
            render(DEFAULT_SETTINGS);
            return;
        }
        render(result);
    });

    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        const url = (tabs && tabs[0] && tabs[0].url) || '';
        document.getElementById('siteNotice').hidden = /^https?:\/\/hckrnews\.com\//.test(url);
    });

    document.getElementById('version').textContent = `Version ${chrome.runtime.getManifest().version}`;

    themeGrid.addEventListener('change', function(event) {
        const theme = resolveHckrTheme(event.target.value);
        setThemeVars(document.documentElement, theme);
        // Picking a theme is a request to see it, so turn dark mode on as well.
        darkModeToggle.checked = true;
        save({ theme, darkModeEnabled: true });
    });

    darkModeToggle.addEventListener('change', () => save({ darkModeEnabled: darkModeToggle.checked }));
    linkPreviewToggle.addEventListener('change', () => save({ linkPreviewEnabled: linkPreviewToggle.checked }));
    autoRefreshToggle.addEventListener('change', () => save({ autoRefreshEnabled: autoRefreshToggle.checked }));

    refreshInterval.addEventListener('change', function() {
        const seconds = parseInt(refreshInterval.value, 10) || DEFAULT_SETTINGS.refreshInterval;
        const interval = Math.max(MIN_INTERVAL, Math.min(MAX_INTERVAL, seconds));
        refreshInterval.value = interval;
        save({ refreshInterval: interval });
    });
});
