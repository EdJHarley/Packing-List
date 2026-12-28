# Notes for Claude

Static site with no build step, no packages and no framework. The owner isn't technical: explain in plain words, and do the file work for them.

## Keep it cheap
Read this file, then only the one or two files the change needs. Use `grep` for a button's wording or `data-action` name. Don't read `js/xlsx.js`, `js/sample.js`, `icons/` or `tests/` unless the task is about them.

| Task | File |
| --- | --- |
| Trip page: packing, ticks, adding, switching and deleting trips | `js/trip.js` |
| Trip templates: saving a trip's setup, starting a trip from one | `js/triptemplates.js` |
| Trip-only items: their pop-up, moving one to the master list | `js/extras.js` |
| Left to pack page, and the Check pop-up on the trip page | `js/left.js` |
| Master list page, item editor | `js/master.js` |
| Bulk edit table on the Master list page | `js/bulk.js` |
| Asking before adding an item that looks like one already there | `js/duplicates.js` |
| Excel, CSV and text import, download | `js/import.js` (file format itself: `js/xlsx.js`) |
| Backup file and restoring it | `js/backup.js` |
| Settings tabs, General tab, reset, sharing, deleting an account | `js/settings.js` |
| Copying the owner's master list (the template, not a trip template) | `js/template.js`, and the sharing side in `js/sync.js` |
| Categories | `js/categories.js` |
| Quantity rules | `js/quantities.js` |
| Sign-in and full-page messages | `js/account.js` |
| Saving, syncing, stored data format | `js/sync.js` |
| Shared state, helpers, navigation, icons | `js/core.js` (its opening comment explains `S`, `ui` and the handlers) |
| Who can read and write what, size limits | `firestore.rules` |
| Pop-ups and toasts | `js/dialogs.js` |
| Colours / shared parts / pages | `css/theme.css` / `css/layout.css` / `css/pages.css` |
| Sizes and spacing on phones (loaded last, so it wins over the three above) | `css/phone.css` |
| The font (stored on the site, not fetched from Google) | `fonts/`, loaded by `css/theme.css` |

## Rules
- Files are plain scripts sharing one global scope, loaded in the order in `index.html`. Not modules, so `index.html` also opens from a folder. A new file needs a `<script>` line before `js/start.js`, nothing else.
- An item with no category is Uncategorised and on every trip, like an essential, so it can't be missed. Trips have no dates and no finished state: the owner deletes them.
- Two kinds of template: a "trip template" is someone's own saved trip setup; "the template" is the owner's master list that others can copy. Always say "trip template" on the site for the first.
- Put text into HTML with `esc()`. After changing `S`, call `save()` then `render()`.
- When rows leave a list, call `leave()` or `leaveRows()` (`js/core.js`) in place of `render()`, so they fade out. Position things at the top of the screen from `var(--top)`, not the safe area: iPhone apps blur the first few pixels (`.topband` in `css/layout.css`).
- There can be several trips: `S.trip` is the open one, `S.others` the rest, `trips()` all of them. Deleting an item or category must clear it from all of them. Trip templates can go on naming it: `tidySetup` skips what's gone.
- A new field on items, categories, rules or a trip must be added to both `toDoc` and `fromDoc` in `js/sync.js`, with a default, because people already have saved lists. Add it to `SHAPE` in `js/backup.js` too, or backups stop working; `npm run ui` checks that.
- Updating the site must never change lists people have already saved. Never rename, remove or reuse a stored field, never add code that rewrites records when the site opens, and never edit `tests/saved/` to make a check pass.
- Strangers use this site. Never loosen `firestore.rules`: one record per person, readable only by them. The one exception, which the owner asked for, is `shared/template`: their items, categories and rules, never trips. Their address is in the database at `site/owner`, not in this repository. A new top-level field in the stored record must be added there too, before the site that writes it goes live.
- `firestore.rules` changes only take effect when the owner pastes them into the Firebase console. Say so clearly, and avoid needing it.
- This repository is public: no email addresses, no lists.
- The Firebase version is in `index.html` only. That page also limits which sites scripts can load from.
- If stored personal data changes, update `privacy.html`.

## Releasing
1. Raise the date in `<meta name="version">` in `index.html` (add `.2` for a second release that day).
2. Run `npm run stored` in `tests/` every time, then the tests that cover the change (`tests/README.md`).
3. Open a pull request from a new branch, with a title and description in plain words. The owner merges it, which publishes it. Never push to `main`.
4. Without GitHub access, give the owner a zip of only the changed files, in their folders. Never include `config.js` in it.
