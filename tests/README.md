Automated checks, for Claude. The site doesn't use this folder.

Run `npm install` here once, then `npm test` (needs Java 21 and Chromium; set `CHROMIUM` to its path if Playwright can't find one). It uses Firebase's local emulators, never the real project.

- `ui.js`: the preview, Excel import and export, Settings, screen sizes, opening offline. Fast, no emulator: `npm run ui`
- `sync.js`: several people, each on several devices
- `rules.js`: who can read and write what
