# Desearch for SiYuan

Search the web with Desearch from SiYuan and open titled source links. Search results are displayed in a dialog; the plugin does not change your notes.

## Requirements

SiYuan **3.8.12 or later**, a desktop kernel (macOS, Windows or Linux), and a Desearch API key with available balance from [Desearch Console](https://console.desearch.ai). Desktop, desktop-window and browser-desktop frontends are supported. Mobile and published pages are excluded. The tested host is SiYuan 3.8.12 on macOS arm64 with its browser-desktop frontend; other desktop operating systems have not yet been tested.

## Install from an archive

1. Obtain the reviewed `package.zip` and verify its SHA-256 against the accompanying review record.
2. Close SiYuan. Create `data/plugins/desearch-siyuan-plugin` inside your SiYuan workspace, then extract the archive contents into that directory. `plugin.json` and `index.js` must be directly inside it.
3. Start SiYuan. In Settings → Marketplace → Downloaded → Plugin, enable **Desearch**. If prompted, enable plugins first.
4. Open Desearch's native plugin settings. Enter your API key and confirm. The key is held in memory only; re-enter it after reloading, disabling or restarting the app. Leave the field empty and confirm to clear it.
5. Click **Desearch web search** in the top bar. Enter a query and click **Search**. Open a titled link to visit its source website.

This archive is for manual installation. Catalog availability and release downloads depend on a separate submission.

## Privacy and errors

The plugin calls the MCP tool `search-api` at `https://mcp.desearch.ai/mcp` with your trimmed `query` as its only argument. It sends your API key in the `x-api-key` header. Each entry in `results` supplies a `title` and `url` for the source link. When present, `highlights` appear below the link. Keys are never included in URLs, bundled files, plugin storage or logs. The plugin does not read document content, persist queries or publish settings. Closing a search cancels its in-flight request. Links open external sites and follow those sites' privacy policies. Desearch usage is billed to your Desearch account.

A missing key opens no network request. An invalid key, insufficient balance, timeout or network failure shows a generic error; check your key, balance and connection before retrying. Requests time out after 45 seconds. No sources means no results with usable titles and HTTP(S) URLs were returned.

## Build and verify

Use Node **24.16.0**, npm **11.13.0**, and the system `zip` command. The exact dependencies are locked; the SiYuan SDK is **1.2.9**.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run lint
npm test
npm run build
shasum -a 256 dist/package.zip
```

For a clean-host check, install only this archive in a fresh SiYuan 3.8.12 workspace, enable the plugin, test the missing-key message, apply a valid key through settings, search for `SiYuan plugin development documentation`, and verify titled clickable source links and any returned highlights. At a 1280×720 viewport, use a test fixture to verify that a 20-source result with long snippets stays within the window, the result list scrolls, and the query, Search and API key settings controls stay reachable. Clear the key after testing. Reload and verify that the key must be entered again. Repeat with a temporary invalid key and verify the generic error; clear it afterwards. Do not capture request headers or credential fields in evidence.

## Source and license

Original integration code is MIT licensed, copyright Desearch. API contracts were checked against the [official sample](https://github.com/siyuan-note/plugin-sample/tree/46a7e96180c3f7fbce44e277208fcddb1c924a7a) and [SiYuan 3.8.12](https://github.com/siyuan-note/siyuan/releases/tag/v3.8.12). No upstream sample implementation is included. The build uses the `siyuan` package only as an external host API and type dependency.
