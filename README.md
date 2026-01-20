# RedirectPilot: OAuth

Chrome Extension (Manifest V3) for local development. It redirects OAuth
callback navigations from QA domains to local callback URLs.

## Install
### Chrome Web Store
- Install via: `https://chromewebstore.google.com/detail/redirectpilot-oauth/mfmnldjfnnjepbainfinklegkofnobhn`

### Local development
1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click "Load unpacked" and select this folder.

## Usage
- Open the extension popup and toggle "Enabled" to turn all redirects on/off.
- Toggle individual rules in the popup.
- Click "Settings" to add, edit, delete, import, or export rules.

## Rule fields
- `fromHost`: exact host (e.g. `xyzqa.de`) or wildcard (`*.xyzqa.de`).
  Wildcards match subdomains only, not the apex.
- `fromPathPrefix`: path prefix, must start with `/`.
- `toBase`: http/https origin, including port (e.g. `http://localhost:123`).
- `toPath`: optional path; if empty, the original path is kept.
- `requireOAuthParams`: default true; when true the query must include
  `code`, `state`, or `error`.

## Behavior notes
- Redirects are only applied to top-level navigations (`main_frame`).
- Query string and hash are preserved 1:1.
- There is no 404 check; if a rule matches, it redirects.
- Configuration is stored under the `cfg` key in `chrome.storage.sync`.
- Sync quota errors are shown in the UI with a hint to reduce rules or export.

## Example
From:
`https://xyzqa.de/callback?code=abc&state=xyz#done`

To:
`http://localhost:123/callback?code=abc&state=xyz#done`
