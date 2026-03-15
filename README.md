# Capital One Eno — Browser Extension

Chrome extension that extends Capital One's Eno AI assistant with 
custom UI enhancements injected directly into the banking interface.

## What it does

- Hooks into the Capital One web app via Chrome's content script API
- Injects custom UI features on top of the existing Eno assistant
- Runs automatically on matching pages — no user interaction needed to activate
- Lightweight — just a content script and manifest, no build step required

## Tech

- **Language:** JavaScript
- **APIs:** Chrome Extension Manifest V3, Content Scripts, DOM API
- **Architecture:** content.js handles all injection logic,
  manifest.json defines permissions and page matching

## Structure
```
content.js      — core logic, DOM injection, event handling
manifest.json   — extension config, permissions, content script rules
```

## How to install locally
```
1. Clone or download this repo
2. Open Chrome → go to chrome://extensions
3. Enable "Developer mode" (top right toggle)
4. Click "Load unpacked"
5. Select this folder
6. Open Capital One — the extension activates automatically
```

## Notes

Built as a real-world browser engineering project — demonstrates 
working with Chrome Extension APIs, DOM manipulation at the 
application layer, and integrating with a live FinTech product.
