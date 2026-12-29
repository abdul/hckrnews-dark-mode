# Creating Custom Themes

All themes live in one file, `themes.js`. The web page and the popup both read it, so a new theme needs one new entry and no other code change.

## Add a theme

Open `themes.js` and add an entry to `HCKR_THEMES`:

```javascript
forest: { name: 'Forest', bg: '#1a2f1a', surface: '#243324', text: '#d4e8d4', accent: '#7cb342', link: '#81c784', visited: '#dce775', hover: '#a5d6a7' },
```

- The key (`forest`) is the saved identifier. Use camelCase, and do not rename it after release: people who picked the theme would fall back to Default.
- `name` is the label shown in the popup.
- Every color is a six-digit lowercase hex value. The tests reject other formats.
- Themes appear in the popup in file order. Keep Default first and the rest alphabetical by name.

## What each color does

| Key | CSS variable | Used for |
| --- | --- | --- |
| `bg` | `--bg-primary` | Page and popup background; text on accent-colored buttons |
| `surface` | `--bg-secondary` | Hovered stories, preview card, side panel, form fields |
| `text` | `--text-primary` | Body text |
| `accent` | `--accent` | Buttons, day tabs, homepage points, saved article titles |
| `link` | `--link` | Links, the selected filter, focus outlines |
| `visited` | `--visited` | Visited links |
| `hover` | `--hover` | Links under the pointer |

## Contrast

`text`, `accent`, `link`, `visited` and `hover` must each have a contrast ratio of at least 4.5:1 against both `bg` and `surface`. This is the WCAG 2.1 AA level for normal text. `link` and `visited` must also differ from each other.

The tests check this for every theme:

```bash
node --test
```

A failure names the color and its ratio, for example `visited on surface is 3.55:1, needs 4.5:1`. To fix it, lighten that color or darken the background. Several editor palettes needed small changes to pass, so do not expect an official palette to work unmodified.

## Try colors before you commit

1. Open [hckrnews.com](https://hckrnews.com) with dark mode on.
2. Open DevTools and select the Console.
3. Set any variable from the table:

```javascript
document.documentElement.style.setProperty('--link', '#81c784');
```

Reload the page to discard the change.

## Test your theme

1. Run `node --test`.
2. Open `chrome://extensions/` and reload HckrNews Dark Mode.
3. Reload any open hckrnews.com tab.
4. Open the popup and pick your theme.
5. Check normal, visited and hovered stories, the selected filter, and a link preview.

## Contribute your theme

1. Add the theme to the list in `README.md` and update the theme count. A test checks both.
2. Open a pull request with a screenshot and a line on what makes the theme useful.

## Troubleshooting

- **The theme is missing from the popup.** Reload the extension, then run `node --check themes.js` to find syntax errors.
- **The page shows Default instead.** The page falls back to Default when it does not know the saved identifier. Reload the page after you reload the extension.

Questions? [Open an issue](https://github.com/abdul/hckrnews-dark-mode/issues) with your theme entry.
