Automated checks, for Claude. The site doesn't use this folder.

Run `npm install` here once, then `npm test` (needs Java 21 and Chromium; set `CHROMIUM` to its path if Playwright can't find one). It uses Firebase's local emulators, never the real project.

- `stored.js`: lists that people have already saved still open complete, and an edit touches nothing else. Takes a second: `npm run stored`. Run it for every release
- `ui.js`: the preview, Excel import and export, Settings, screen sizes, opening offline. No emulator: `npm run ui`. `ONLY='search|item pop-up on' npm run ui` runs just the checks whose names match
- `sync.js`: several people, each on several devices
- `rules.js`: who can read and write what

`saved/` holds records exactly as each version of the site stored them. Never change or delete one to make a check pass: a failure means real people's lists would be damaged. When a field is added to the stored format, add a new file there.
