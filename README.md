# Packing list

A packing list site. Anyone can sign in with Google and gets their own private lists. GitHub hosts it, and Firebase handles Google sign-in and syncing.

## Publishing a change

1. Ask Claude for the change, in your own words.
2. Claude prepares it as a **pull request**, which is a proposed change, and sends you a link.
3. Open the link and choose **Merge pull request**, then **Confirm merge**. Nothing goes live until you do.
4. Wait up to 10 minutes, then reload the site. **Settings > General** shows the version, so you can check the new one is live.

**To undo a change:** open its pull request, choose **Revert**, then merge the new pull request GitHub makes. Or ask Claude to.

**To see the site with sample data:** add `?preview` to the end of its address. Nothing you do there touches your real lists.

**If Claude can't reach GitHub:** Claude gives you a zip instead. Unzip it, choose **Add file > Upload files** on this page, drag in everything from the unzipped folder, then choose **Commit changes**.

## Things you can change yourself

Open the file here, choose the pencil icon, edit, then **Commit changes**.

| To change | Edit |
| --- | --- |
| The site's name | `siteName` in `config.js` (and `short_name` in `manifest.webmanifest` for the phone icon) |
| The colours | `css/theme.css` |

Categories and quantities are changed on the site itself, under **Settings**.

If Claude says `firestore.rules` has changed, copy all of it into the [Firebase console](https://console.firebase.google.com/) under **Firestore > Rules** and choose **Publish**. Uploading it here isn't enough.

## Keep private things out

This page is public. The lists people make are not stored here, so don't add any lists or email addresses.

The key in `config.js` is meant to be public. If GitHub emails you about it, you can close the alert.

## Staying free

Keep Firebase on the free **Spark** plan. If the site gets too busy, syncing pauses until the allowance resets, and you are never charged.
