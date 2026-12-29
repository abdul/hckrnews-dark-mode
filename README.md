# 🌙 HckrNews Dark Mode Chrome Extension

A beautiful, accessible dark mode extension for [hckrnews.com](https://hckrnews.com) with **21 themes**, link previews, and auto-refresh.

---

## ✨ Features

- **21 Themes** - Color schemes based on popular code editor themes
- **Readable Colors** - Text and links in every theme meet the WCAG AA contrast ratio, checked by tests
- **Instant Toggle** - Switch dark mode on/off via popup or in-page button
- **Auto-Refresh** - Automatically refresh the page at customizable intervals (5-3600 seconds)
- **Persistent Settings** - Settings are saved across sessions and apply to every open hckrnews.com tab
- **Link Preview** - Preview article links on hover, then save them to a side panel
- **Clean Navigation** - Subtle, modern styling for navigation links (top 10, top 20, etc.)
- **Lightweight & Fast** - No tracking, no analytics, no nonsense
- **Open Source** - Fully customizable and transparent

---

## 🎨 Available Themes

1. **Default** - Blue links with an orange accent
2. **Ayu Mirage** - Slate background with soft blue and yellow
3. **Catppuccin** - Soothing pastels
4. **Cobalt2** - Deep blue with yellow accents
5. **Cyberpunk 2077** - Neon cyan, yellow and magenta
6. **Dracula** - Popular purple and cyan theme
7. **Everforest** - Muted, low-glare greens
8. **GitHub Dark** - GitHub's dark palette
9. **Gruvbox Dark** - Warm retro browns and oranges
10. **Kanagawa** - Ink blues inspired by Hokusai
11. **Monokai Pro** - Modern take on classic Monokai
12. **Moonlight** - Smooth blues and purples
13. **Night Owl** - Navy background for night reading
14. **Noctis** - Warm text on blue-gray
15. **Nord** - Cool arctic blues
16. **OLED Black** - Pure black background for OLED screens
17. **One Dark Pro** - Based on Atom's One Dark
18. **Rosé Pine** - Dusky purples with rose and gold
19. **Solarized Dark** - Classic precision color scheme
20. **Tokyo Night** - Colors inspired by Tokyo at night
21. **Tomorrow Night** - Soft, balanced grays

In every theme, text, link, visited, hover and accent colors have a contrast ratio of at least 4.5:1 (WCAG 2.1 AA). Some colors are lighter than in the original editor theme to reach it.

**Want to create your own theme?** See [CUSTOM_THEMES.md](CUSTOM_THEMES.md) for a complete guide!

---

## 📦 Installation

### From Source
1. Clone this repo:
   ```bash
   git clone https://github.com/abdul/hckrnews-dark-mode.git
   ```
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top right)
4. Click **Load unpacked**
5. Select the `hckrnews-dark-mode` folder
6. Visit [hckrnews.com](https://hckrnews.com) and enjoy!

---

## 🚀 Usage

### Switching Themes
1. Click the extension icon in your Chrome toolbar
2. Pick a theme from the grid; each option is shown in its own colors
3. The theme applies instantly and turns dark mode on if it was off

### Toggling Dark Mode
- **Extension Popup**: Use the **Dark mode** switch
- **In-Page Button**: Use the toggle button in the bottom-right corner of the site
  - 🌙 Dark Mode - Activate dark mode
  - ☀️ Light Mode - Return to original light theme

### Auto-Refresh Settings
1. Click the extension icon in your Chrome toolbar
2. Turn on **Refresh automatically**
3. Set the interval in seconds
   - Minimum: 5 seconds
   - Maximum: 3600 seconds (1 hour)
   - Default: 60 seconds
4. Settings apply immediately and save automatically

The page does not refresh while a preview or the side panel is open.

### Link Preview Settings
1. Click the extension icon in your Chrome toolbar
2. Turn on **Preview links on hover**
3. Hover article links on [hckrnews.com](https://hckrnews.com) to preview article metadata and readable text
4. Click **📌 Save** in a preview to add it to the side panel
5. Click **📌 Saved** in the bottom-right corner of the page to reopen the panel; press Escape to close it

Saved articles stay on your device until you remove them.

Your preferences persist across:
- ✅ Browser sessions
- ✅ Multiple tabs
- ✅ Browser restarts

---

## 🎯 Accessibility Features

- **Readable Contrast** - At least 4.5:1 for text and links in every theme
- **Distinct Links** - Visited links use a different color
- **Keyboard Support** - The popup, saved articles panel and page buttons work from the keyboard. Previews open on mouse hover only
- **Reduced Motion** - Popup and preview animations respect your system setting

---

## 🛠️ Technical Details

### Files Structure
```text
hckrnews-dark-mode/
├── manifest.json                  # Extension configuration
├── background.js                  # Link preview fetcher and article parser
├── themes.js                      # Theme colors, shared by the page and the popup
├── content.js                     # Dark mode, auto-refresh, and link previews
├── popup.html                     # Extension popup interface
├── popup.js                       # Popup functionality
├── popup.css                      # Popup styling
├── tests/
│   ├── extension-contracts.test.js # Manifest, popup, content, and preview contracts
│   ├── popup-layout.test.js        # Popup width regression coverage
│   └── themes.test.js              # Theme format and contrast checks
├── icon16.png                     # Extension icon (16px)
├── icon48.png                     # Extension icon (48px)
├── icon128.png                    # Extension icon (128px)
├── CUSTOM_THEMES.md               # Theme creation guide
└── README.md                      # This file
```

### How It Works
1. `themes.js` defines every theme; the content script turns the selected one into CSS variables
2. The popup and the in-page button save settings to `chrome.storage.sync`
3. Every open hckrnews.com tab listens for storage changes and applies them
4. Link preview asks the background service worker to fetch and parse the hovered article
5. Preview requests send no cookies and are limited to 8 seconds and 1 MB
6. Previews of invalid, non-HTTP, private and local URLs are blocked. Redirects can only be checked after the browser follows them; a response from a private address is discarded unread
7. Saved articles are kept in `chrome.storage.local`

### Permissions
- **Storage** - Save your settings and saved articles
- **Access to all sites** - Fetch the articles you preview. Page changes run on hckrnews.com only

---

## 📸 Screenshots

![hckrnews.com in the Tokyo Night theme with the extension popup open](hacker_news_mockup.png)

![A link preview card next to the saved articles panel](link_preview_screenshot.png)

---

## 🤝 Contributing

Contributions are welcome! Here's how:

1. **Fork the repository**
2. **Create a feature branch**
   ```bash
   git checkout -b feature/amazing-feature
   ```
3. **Make your changes**
   - Add new themes to `themes.js`
4. **Run checks**
   ```bash
   node --test
   node --check themes.js
   node --check content.js
   node --check popup.js
   node --check background.js
   ```
5. **Commit your changes**
   ```bash
   git commit -m 'Add amazing feature'
   ```
6. **Push to your fork**
   ```bash
   git push origin feature/amazing-feature
   ```
7. **Open a Pull Request**

### Adding a New Theme

Add one entry to `themes.js`, list it in this README, and run `node --test` to check its contrast. See **[CUSTOM_THEMES.md](CUSTOM_THEMES.md)** for the full guide.

---

## 👨‍💻 Author

**Abdul Qabiz**
- Website: [abdulqabiz.com](https://www.abdulqabiz.com)
- GitHub: [@abdul](https://github.com/abdul)
- Repository: [hckrnews-dark-mode](https://github.com/abdul/hckrnews-dark-mode)

---

## 📄 License

MIT License - feel free to use, modify, and distribute!

See [LICENSE](LICENSE) for full details.

---

## 🙏 Acknowledgments

- Inspired by the [Hacker News](https://news.ycombinator.com/) community
- Color schemes based on popular code editor themes
- Accessibility guidelines from [WCAG 2.1](https://www.w3.org/WAI/WCAG21/quickref/)
- Built for [hckrnews.com](https://hckrnews.com) - an unofficial HN interface

---

## 🐛 Issues & Feedback

Found a bug or have a feature request?
- Open an issue on [GitHub](https://github.com/abdul/hckrnews-dark-mode/issues)
- Ensure WCAG compliance when suggesting color changes
- Include screenshots if reporting visual issues

---

**Enjoy your dark mode experience! 🌙✨**
