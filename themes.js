// Single source of truth for themes. Loaded by the content script and the popup.
// To add a theme, add one entry here; see CUSTOM_THEMES.md.
globalThis.HCKR_THEMES = Object.freeze({
    default:       { name: 'Default',         bg: '#1a1b1e', surface: '#23272f', text: '#e8e6e3', accent: '#ff8c42', link: '#64a9ff', visited: '#b392f0', hover: '#5392d6' },
    ayuMirage:     { name: 'Ayu Mirage',      bg: '#1f2430', surface: '#242936', text: '#cccac2', accent: '#ffcc66', link: '#73d0ff', visited: '#dfbfff', hover: '#5ccfe6' },
    catppuccin:    { name: 'Catppuccin',      bg: '#1e1e2e', surface: '#181825', text: '#cdd6f4', accent: '#cba6f7', link: '#89dceb', visited: '#f5c2e7', hover: '#6bc2d0' },
    cobalt2:       { name: 'Cobalt2',         bg: '#193549', surface: '#122738', text: '#ffffff', accent: '#ffc600', link: '#80cbc4', visited: '#ff658e', hover: '#5fb3a8' },
    cyberpunk2077: { name: 'Cyberpunk 2077',  bg: '#0f111a', surface: '#181e27', text: '#00e8d4', accent: '#ffed4e', link: '#00e8d4', visited: '#ec17dc', hover: '#00c4b3' },
    dracula:       { name: 'Dracula',         bg: '#282a36', surface: '#21222c', text: '#f8f8f2', accent: '#bd93f9', link: '#8be9fd', visited: '#ff79c6', hover: '#6fc9dc' },
    everforest:    { name: 'Everforest',      bg: '#2d353b', surface: '#343f44', text: '#d3c6aa', accent: '#e69875', link: '#7fbbb3', visited: '#d699b6', hover: '#a7c080' },
    githubDark:    { name: 'GitHub Dark',     bg: '#0d1117', surface: '#161b22', text: '#e6edf3', accent: '#f0883e', link: '#4493f8', visited: '#bc8cff', hover: '#79c0ff' },
    gruvboxDark:   { name: 'Gruvbox Dark',    bg: '#282828', surface: '#32302f', text: '#ebdbb2', accent: '#fe8019', link: '#83a598', visited: '#d3869b', hover: '#8ec07c' },
    kanagawa:      { name: 'Kanagawa',        bg: '#1f1f28', surface: '#2a2a37', text: '#dcd7ba', accent: '#ffa066', link: '#7e9cd8', visited: '#9f8bbe', hover: '#7fb4ca' },
    monokaiPro:    { name: 'Monokai Pro',     bg: '#2d2a2e', surface: '#221f22', text: '#fcfcfa', accent: '#fc9867', link: '#78dce8', visited: '#ab9df2', hover: '#5bb9c8' },
    moonlight:     { name: 'Moonlight',       bg: '#222436', surface: '#1e2030', text: '#c8d3f5', accent: '#82aaff', link: '#86e1fc', visited: '#c099ff', hover: '#65c4e0' },
    nightOwl:      { name: 'Night Owl',       bg: '#011627', surface: '#001a2b', text: '#d6deeb', accent: '#82aaff', link: '#80cbc4', visited: '#c792ea', hover: '#5fb3a8' },
    noctis:        { name: 'Noctis',          bg: '#1b2932', surface: '#222e38', text: '#e6b673', accent: '#ff9800', link: '#49ace9', visited: '#df769b', hover: '#529cc9' },
    nord:          { name: 'Nord',            bg: '#2e3440', surface: '#3b4252', text: '#d8dee9', accent: '#ebcb8b', link: '#88c0d0', visited: '#c4a6be', hover: '#8fbcbb' },
    oledBlack:     { name: 'OLED Black',      bg: '#000000', surface: '#121212', text: '#e6e6e6', accent: '#ffb454', link: '#6cb6ff', visited: '#c9a0ff', hover: '#9fd0ff' },
    oneDarkPro:    { name: 'One Dark Pro',    bg: '#282c34', surface: '#21252b', text: '#abb2bf', accent: '#e1727b', link: '#61afef', visited: '#c678dd', hover: '#6397d1' },
    rosePine:      { name: 'Rosé Pine',       bg: '#191724', surface: '#1f1d2e', text: '#e0def4', accent: '#f6c177', link: '#9ccfd8', visited: '#c4a7e7', hover: '#ebbcba' },
    solarizedDark: { name: 'Solarized Dark',  bg: '#002b36', surface: '#073642', text: '#93a1a1', accent: '#db835e', link: '#3ba9a0', visited: '#9195d3', hover: '#4da0da' },
    tokyoNight:    { name: 'Tokyo Night',     bg: '#1a1b26', surface: '#16161e', text: '#c0caf5', accent: '#7aa2f7', link: '#7dcfff', visited: '#bb9af7', hover: '#5fb5e0' },
    tomorrowNight: { name: 'Tomorrow Night',  bg: '#1d1f21', surface: '#282a2e', text: '#c5c8c6', accent: '#81a2be', link: '#8abeb7', visited: '#b294bb', hover: '#70a8a0' },
});

// Returns a known theme id, falling back to the default for anything else.
globalThis.resolveHckrTheme = (id) => (
    typeof id === 'string' && Object.hasOwn(HCKR_THEMES, id) ? id : 'default'
);

// Maps a theme to the CSS custom properties used by the page and the popup.
globalThis.hckrThemeVars = (id) => {
    const theme = HCKR_THEMES[resolveHckrTheme(id)];
    return {
        '--bg-primary': theme.bg,
        '--bg-secondary': theme.surface,
        '--text-primary': theme.text,
        '--accent': theme.accent,
        '--link': theme.link,
        '--visited': theme.visited,
        '--hover': theme.hover,
    };
};
