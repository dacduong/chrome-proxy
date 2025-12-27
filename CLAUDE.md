# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Chrome extension (Manifest V3) for configuring and toggling HTTP/HTTPS proxy with optional authentication.

## Development

**Load extension in Chrome:**
1. Navigate to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" and select this directory

**Regenerate icons:**
```bash
node generate-icons.js
```

## Architecture

The extension follows the standard Chrome extension popup/background pattern:

- **popup.html/popup.js/popup.css** - User interface shown when clicking the extension icon. Handles form input/validation and persists settings to `chrome.storage.local`.

- **background.js** - Service worker that manages actual proxy configuration via `chrome.proxy.settings`. Receives messages from popup to apply settings. Handles proxy authentication via `webRequest.onAuthRequired`. Restores proxy state on browser startup.

**Communication flow:** Popup saves settings to storage, then sends `updateProxy` message to background. Background applies proxy config via Chrome APIs and responds with success/failure.

## Domain Filtering

Supports two domain filtering modes (comma-separated, supports `*.domain.com` wildcards):

- **Include Domains** - Only these domains use the proxy; all others go direct. Takes priority over Bypass Domains.
- **Bypass Domains** - These domains bypass the proxy; all others use it. Ignored if Include Domains is set.

When domain rules are specified, a PAC script is generated (`generatePacScript` in background.js). Otherwise uses Chrome's simpler `fixed_servers` mode.
