# Redline Development

Static download hub for Redline Development apps, hosted on GitHub Pages.

## Pages
- `index.html`: home page with featured apps
- `apps.html`: grid of every app, with search
- `app.html?id=<app id>`: one page per app (about, features, screenshots, downloads)

## Adding or editing an app
Everything comes from `data/apps.json` (apps) and `data/site.json` (site text and theme). Copy a block, give it a unique `id`, and fill in
`about`, `features` and `screenshots`. Put images in `assets/<app id>/`.
Downloads are read from the latest GitHub release of `repo`, which must be public.

## Cache busting
The pages load `styles.css` and `site.js` with a `?v=<timestamp>` suffix so browsers pick up changes right away
(GitHub Pages tells browsers to cache files for 10 minutes). Bump the number in all three HTML files whenever you change any of those files.

## Editor
`edit.html` (not linked from the site, `noindex`) edits `data/apps.json`, `data/site.json` and images in the browser,
with a live preview of the real pages, and publishes each change as one commit to `main` through the GitHub API.
It needs a GitHub fine-grained token with **Contents: Read and write** on this repository only; the token is kept
in that browser's localStorage and is removed by **Sign out**. Edits to JSON files don't need a `?v=` bump
(they're fetched with `cache: "no-cache"`); changes to `styles.css`, `site.js`, `edit.js` or `edit.css` still do.
