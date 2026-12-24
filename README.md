# Zen Context Menu Organizer

A small [Sine](https://github.com/CosmoCreeper/Sine) mod for [Zen Browser](https://zen-browser.app/) that cleans up right-click menus:

- **Groups every browser-extension item into one `Extensions` submenu at the very bottom of the menu** (enabled by default). Hover `Extensions` to see the items the extensions added — Tampermonkey, 1Password, Video Download Helper, Raindrop.io, Beyond Translate, download managers, and so on.
- Optionally **hides all extension items** instead.
- Lets you **hide any other menu item** by element id, label, label prefix, or extension.
- Optionally hides grayed-out (unavailable) items in context menus.

It is designed to work alongside [Calmer Zen / Zen Calmer Context Menu](https://github.com/sinazadeh/calmer-zen): Calmer handles native items, this mod takes care of the browser-extension items that Calmer's settings page does not always catch.

## Install

Sine only runs JavaScript from unofficial sources if you allow it:

1. Open **Settings → Sine Mods** in Zen.
2. Click the gear next to the custom repository input and enable **Enable installing JS from unofficial sources**.
3. Enter the repository in the `username/repo (folder if needed)` field and click **Install**:

   ```text
   ffainy/zen-context-menu-organizer
   ```

4. Restart Zen.

Then right-click a page: the extension items (e.g. `Tampermonkey`, `1Password`, `Video Download Helper`, `Save page`) are now inside **Extensions >** at the bottom of the menu.

### Manual install (without Sine's repo installer)

1. Quit Zen completely.
2. Copy this folder to `<profile>\chrome\sine-mods\zen-context-menu-organizer`.
3. Add the entry below to `<profile>\chrome\sine-mods\mods.json` (top-level object, key = mod id):

```json
"zen-context-menu-organizer": {
  "id": "zen-context-menu-organizer",
  "name": "Zen Context Menu Organizer",
  "description": "Move browser-extension items into an Extensions submenu at the bottom of right-click menus.",
  "author": "farfaraway",
  "version": "1.0",
  "updatedAt": "2026-12-24T09:20:00Z",
  "homepage": "https://github.com/ffainy/zen-context-menu-organizer",
  "supportsUnload": true,
  "preferences": "preferences.json",
  "style": { "chrome": "chrome.css" },
  "scripts": {
    "zen-context-menu-organizer.uc.js": {
      "name": "Zen Context Menu Organizer",
      "include": ["chrome://browser/content/browser.xhtml"]
    }
  },
  "no-updates": true,
  "enabled": true
}
```

4. Start Zen.

## Settings

Open **Settings → Sine Mods → Zen Context Menu Organizer**:

| Setting | Default | What it does |
| --- | --- | --- |
| Group extension items into an Extensions submenu | On | Moves top-level extension items (`.webextension-menuitem`) into a separator + `Extensions` submenu at the bottom of the context menu. Menus without extension items do not get an `Extensions` entry. |
| Hide all extension items instead | Off | Hides every extension item outright instead of grouping (previous behavior). |
| Extra items to hide | empty | Comma / semicolon / newline separated rules, see below. |
| Also hide grayed-out items | Off | Hides disabled (gray) items in context menus only. |

### Hide rule syntax

| Rule | Matches | Example |
| --- | --- | --- |
| `element-id` | Exact menu item `id` (a leading `#` is ignored) | `context-sendimage` |
| `label:Text` | Exact visible label, case-insensitive | `label:Raindrop.io` |
| `label:Prefix*` | Visible label starting with `Prefix`, case-insensitive | `label:翻译图片*` |
| `ext:ExtensionID` | Every item added by that browser extension | `ext:firefox@tampermonkey.net` |

Multiple rules are separated by `,`, `;`, or newlines. Examples:

```text
# hide two native Firefox image-menu items and the whole Tampermonkey submenu
context-sendimage, context-setDesktopBackground, ext:firefox@tampermonkey.net
```

Firefox generates extension item ids as `<widgetId>-menuitem-<itemId>`, where `widgetId` is the extension id lowercased with every character outside `a-z0-9_-` replaced by `_`, and string item ids get a leading `_` (e.g. `firefox_tampermonkey_net-menuitem-_root`). Extension items that were not given an id, and the outer submenu Firefox builds for a multi-item extension, use a runtime counter that changes between sessions — use `ext:ExtensionID` to target those reliably.

## How it works

- Right-click menus are XUL `menupopup` elements (`#contentAreaContextMenu`, `#tabContextMenu`, `#toolbar-context-menu`, `#placesContext`, …). Firefox builds extension items at `popupshowing` time via `ext-menus.js`, tagging every element with the `webextension-menuitem` class.
- The script listens on `document` in the bubble phase for `popupshowing`, so it runs after Firefox/Zen and the extension menus have been built. It hides anything matching the rules, then moves the remaining top-level `.webextension-menuitem` elements into a lazily created `menu#zen-context-menu-organizer-extensions-menu` whose `menupopup` is `#zen-context-menu-organizer-extensions-popup`, re-appending `[separator, menu]` to the end of the popup.
- Redundant separators are removed by Firefox's own `popup.showHideSeparators()` (installed by `nsContextMenu.initItems()`), which also tidies separators inside submenus.
- Some extensions (for example Beyond Translate) rebuild their menu items after the menu is already open using `menus.onShown` + `menus.refresh()`. A `MutationObserver` on each open context menu re-groups or re-hides newly inserted/shown items; it is disconnected on `popuphidden` (capture phase).
- Nothing is permanently removed from the DOM: items are only hidden or moved while a menu is open, and Firefox cleans extension items up when it closes. Disabling or removing the mod reverts everything on the next restart/reload; the script registers Sine's unload callback to disconnect listeners and remove the injected menu nodes.

## Compatibility

- Tested on **Zen 1.27b** (Firefox 158 base) with **Sine 2.3.4.1c**, on Windows.
- Works alongside **Calmer Zen / Zen Calmer Context Menu** (`zen-context-menu`).
- Uses only stable Firefox/WebExtension DOM hooks (`menupopup`, `webextension-menuitem`, `showHideSeparators`); it has not been tested on other Firefox forks, so treat those as unsupported.

## Files

| File | Purpose |
| --- | --- |
| `theme.json` | Sine mod manifest (id, version, script/style/preferences entries) |
| `zen-context-menu-organizer.uc.js` | The userscript injected into `browser.xhtml` |
| `preferences.json` | Sine settings controls |
| `chrome.css` | Optional pure-CSS hiding examples (commented out by default) |
| `assets/preview.svg` | Preview image used by the Sine store card (`theme.json` → `image`) |
| `README.md` | This file |

---

## 中文说明

**Zen Context Menu Organizer** 是一个给 Zen Browser（配合 Sine mod 管理器）用的小 mod：把右键菜单里所有**浏览器扩展添加的选项**收进菜单最底部的一条分隔线 +「Extensions」二级菜单里，鼠标悬停才展开；也可以按规则隐藏任意菜单项。

**安装**：设置 → Sine Mods → 打开「Enable installing JS from unofficial sources」→ 在自定义仓库输入框填 `ffainy/zen-context-menu-organizer` → Install → 重启 Zen。

**设置项**（设置 → Sine Mods → Zen Context Menu Organizer）：

- 收进底部的 `Extensions` 二级菜单（默认开）
- 直接隐藏所有扩展项（默认关）
- 额外隐藏规则：`元素id`、`label:文字`、`label:开头*`、`ext:扩展ID`，逗号 / 分号 / 换行分隔
- 顺便隐藏当前不可用的灰色项（默认关）

**原理**：在 `popupshowing` 冒泡阶段处理右键菜单（排在 Firefox/扩展构建完菜单之后），把 `.webextension-menuitem` 搬进 `Extensions` 子菜单；用 `MutationObserver` 处理 Beyond Translate 这类弹出后还会 `menus.refresh()` 重建菜单项的扩展；多余分隔线交给 Firefox 自带的 `showHideSeparators()` 收掉。与 Calmer Zen 兼容。

**版本**：1.0（2026-12-24），测试环境 Zen 1.27b / Sine 2.3.4.1c。
