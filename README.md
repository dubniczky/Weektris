# Weektris

Week + Tetris. A fast, desktop-first weekly planner: register the things you need to fit into your week, then drag them into 30-minute slots. No server, no account. Everything lives in your browser's `localStorage`.

## Features

- **Items as templates:** name, colour, default length, optional "× per week" target, notes. Drag one onto the grid as often as you like.
- **30-minute grid:** move, resize from either edge, Alt-drag to copy, drag back to the sidebar to remove. Overlaps sit side by side.
- **Draw to create:** drag on empty grid space and type a name (or pick an existing item).
- **Quick add:** `Gym 1.5h x3 #green` (length, weekly target, colour, `@1` for one week only). Paste a multi-line list to add many items.
- **Mon–Fri or full 7-day week**, configurable visible hours, 24h/12h clock.
- **A/B weeks:** blocks can appear in both weeks or only one. The current calendar week (by ISO week parity) is marked.
- **Auto-pack:** fills free slots with items that are still below their weekly target, spreading them across days.
- **Hours summary:** totals per day, item and colour, plus what's still left to place.
- **Undo/redo** and keyboard shortcuts (press `?`), light/dark/system theme.
- **Multiple plans**, JSON export/import, PNG export, print layout.

## Develop

```bash
npm install
npm run dev     # local dev server
npm run build   # → dist/index.html (single self-contained file)
```

## Deploy

Push to `main`. `.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages. In the repo, set **Settings → Pages → Source** to **GitHub Actions**. You can also upload `dist/index.html` anywhere; it's fully self-contained.
