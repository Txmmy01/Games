# TxmmyLabs Developer Cloud 2.0

This release slice upgrades the repository workspace with:

- Multiple editor tabs with per-tab unsaved buffers.
- A sandboxed browser preview for a repository `index.html`.
- Project overview metrics for repositories, files, commits and public projects.
- Commit restore. Restoring a commit writes a new snapshot commit rather than deleting history.

## Live Preview scope

The preview reads `index.html` (or `public/index.html`) plus an optional `style.css`, `styles.css`, `public/style.css`, `script.js`, `app.js` or `public/script.js`. CSS and JavaScript are inlined into the preview document.

The preview runs in an iframe with `sandbox="allow-scripts"` and a restrictive Content Security Policy. It has no network access, cookies, same-origin privileges, forms, plugins or external resources. Relative image assets and complex bundler-based applications are not included in this initial preview implementation.

## Commit restore

Only the repository owner can restore a commit. The endpoint validates the saved paths, duplicate names, file count and total snapshot size, then replaces project files and creates a new commit snapshot atomically. Previous commits remain in history.

## Verification

Run `npm run check` after pulling. Live browser behavior still needs to be tested on the VPS with an authenticated account.
