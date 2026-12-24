# Zen Context Menu Organizer

[English](https://github.com/ffainy/zen-context-menu-organizer/blob/main/README.md) | **简体中文**

![Zen Context Menu Organizer 预览图：改之前扩展项堆满右键菜单，改之后全部收进 Extensions 二级菜单](assets/preview.png)

一个给 [Zen Browser](https://zen-browser.app/)（配合 [Sine](https://github.com/CosmoCreeper/Sine) mod 管理器）用的小 mod，用来整理右键菜单：

- **把右键菜单里所有浏览器扩展添加的选项收进菜单最底部的一个 `Extensions` 二级菜单**（默认开启）。鼠标悬停 `Extensions` 才会展开看到扩展加的项——Tampermonkey、1Password、Video Download Helper、Raindrop.io、Beyond Translate、下载管理器等等。
- 也可以改成**直接隐藏所有扩展项**。
- 支持按元素 id、显示文字、文字前缀或扩展来**隐藏任意其他菜单项**。
- 支持顺便隐藏右键菜单里当前不可用（灰色）的项。

它专门配合 [Calmer Zen / Zen Calmer Context Menu](https://github.com/sinazadeh/calmer-zen) 使用：原生菜单项交给 Calmer 管，这个 mod 负责处理 Calmer 设置页不一定能抓到的浏览器扩展项。

## 安装

Sine 默认不允许运行非官方来源的 JavaScript，需要先打开开关：

1. 在 Zen 打开 **设置 → Sine Mods**。
2. 点自定义仓库输入框旁边的齿轮，勾选 **Enable installing JS from unofficial sources**。
3. 在 `username/repo (folder if needed)` 输入框填仓库名，点 **Install**：

   ```text
   ffainy/zen-context-menu-organizer
   ```

4. 重启 Zen。

然后在页面上右键：扩展项（如 `Tampermonkey`、`1Password`、`Video Download Helper`、`Save page`）就都收进菜单最底部的 **Extensions >** 里了。

### 手动安装（不用 Sine 的仓库安装器）

1. 完全退出 Zen。
2. 把本文件夹复制到 `<profile>\chrome\sine-mods\zen-context-menu-organizer`。
3. 在 `<profile>\chrome\sine-mods\mods.json`（顶层是一个对象，key 是 mod id）里加入下面这一条：

```json
"zen-context-menu-organizer": {
  "id": "zen-context-menu-organizer",
  "name": "Zen Context Menu Organizer",
  "description": "Move browser-extension items into an Extensions submenu at the bottom of right-click menus.",
  "author": "farfaraway",
  "version": "1.0",
  "updatedAt": "2026-12-24T09:32:46Z",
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

4. 重新打开 Zen。

## 设置

打开 **设置 → Sine Mods → Zen Context Menu Organizer**：

| 设置项 | 默认 | 作用 |
| --- | --- | --- |
| 把扩展项收进 Extensions 二级菜单 | 开 | 把顶层扩展项（`.webextension-menuitem`）搬进右键菜单最底部的分隔线 + `Extensions` 子菜单。没有扩展项的菜单不会多出 `Extensions`。 |
| 改为直接隐藏所有扩展项 | 关 | 把所有扩展项直接隐藏，不做归组（相当于之前的行为）。 |
| 额外要隐藏的菜单项 | 空 | 逗号 / 分号 / 换行分隔的规则，见下表。 |
| 顺便隐藏灰色项 | 关 | 只对右键菜单生效，隐藏当前禁用（灰色）的项。 |

### 隐藏规则语法

| 规则 | 匹配对象 | 例子 |
| --- | --- | --- |
| `元素id` | 菜单项的精确 `id`（开头带 `#` 也可以） | `context-sendimage` |
| `label:文字` | 显示的 label 文字完全相等，不区分大小写 | `label:Raindrop.io` |
| `label:开头*` | label 以该文字开头，不区分大小写 | `label:翻译图片*` |
| `ext:扩展ID` | 该浏览器扩展添加的所有项 | `ext:firefox@tampermonkey.net` |

多条规则用 `,`、`;` 或换行分隔，例如：

```text
# 隐藏 Firefox 原生图片菜单的两项，以及整个 Tampermonkey 子菜单
context-sendimage, context-setDesktopBackground, ext:firefox@tampermonkey.net
```

Firefox 给扩展菜单项生成的 id 规则是 `<widgetId>-menuitem-<itemId>`：`widgetId` 是扩展 id 转小写、并把 `a-z0-9_-` 以外的字符全换成 `_`；扩展给的字符串 `itemId` 前面会再加一个 `_`（例如 `firefox_tampermonkey_net-menuitem-_root`）。扩展没给 id 的项，以及多项扩展最外层的那个子菜单，用的是运行时自增数字，每次启动会变，所以要用 `ext:扩展ID` 才靠得住。

## 工作原理

- 右键菜单是 XUL `menupopup`（`#contentAreaContextMenu`、`#tabContextMenu`、`#toolbar-context-menu`、`#placesContext` 等）。Firefox 在 `popupshowing` 时通过 `ext-menus.js` 动态创建扩展项，并给每个元素加上 `webextension-menuitem` class。
- 脚本在 `document` 的冒泡阶段监听 `popupshowing`，所以排在 Firefox/Zen 和扩展菜单构建之后。它先按规则隐藏匹配项，再把剩下的顶层 `.webextension-menuitem` 元素搬进懒创建的 `menu#zen-context-menu-organizer-extensions-menu`（内部 `menupopup#zen-context-menu-organizer-extensions-popup`），并把 `[分隔线, menu]` 重新 append 到 popup 末尾。
- `isContextMenu()` 会显式跳过 `Extensions` 内部 popup（它的 id 带 `context`）以及它里面的扩展子菜单，所以悬停 `Extensions` 不会无限套娃地再生成一层 `Extensions`。
- 多余分隔线交给 Firefox 自带的 `popup.showHideSeparators()`（`nsContextMenu.initItems()` 挂上去的）处理，它也会递归整理子菜单里的分隔线。
- 有些扩展（如 Beyond Translate）会在菜单弹出后用 `menus.onShown` + `menus.refresh()` 重建菜单项。每个打开中的右键菜单都挂了 `MutationObserver`，发现新增或重新显示的项会再归组/再隐藏一次；`popuphidden`（捕获阶段）时断开。
- 不会永久删除 DOM：只在菜单打开期间隐藏或移动节点，菜单关闭时扩展项由 Firefox 自己清理。停用/移除 mod 后下次重启或重载即可完全恢复；脚本注册了 Sine 的 unload 回调，负责移除监听和注入的菜单节点。

## 兼容性

- 在 **Zen 1.27b**（Firefox 158 内核）+ **Sine 2.3.4.1c**、Windows 上测试通过。
- 可与 **Calmer Zen / Zen Calmer Context Menu**（`zen-context-menu`）同时使用。
- 只依赖稳定的 Firefox/WebExtension DOM 钩子（`menupopup`、`webextension-menuitem`、`showHideSeparators`）；没有在其他 Firefox 分支上测试过，暂视为不支持。

## 文件

| 文件 | 作用 |
| --- | --- |
| `theme.json` | Sine mod 清单（id、版本、脚本/样式/设置入口） |
| `zen-context-menu-organizer.uc.js` | 注入到 `browser.xhtml` 的用户脚本 |
| `preferences.json` | Sine 设置页控件 |
| `chrome.css` | 可选的纯 CSS 隐藏示例（默认全部注释掉） |
| `assets/preview.png` | 本 README 顶部和 Sine 商店卡片用的预览图（真实 Zen 截图 Before / After） |
| `README.md` | 英文 README |
| `README.zh-CN.md` | 中文 README（本文件） |
