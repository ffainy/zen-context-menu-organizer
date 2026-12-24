// ==UserScript==
// @name        Zen Context Menu Organizer
// @description Move browser-extension items in right-click menus into an "Extensions" submenu at the bottom, plus custom hide rules.
// @include     main
// ==/UserScript==

(() => {
  "use strict";

  // Sine 设置页里的偏好（preferences.json）
  const PREF_RULES = "mods.zen-context-menu-organizer.rules";
  const PREF_HIDE_DISABLED = "mods.zen-context-menu-organizer.hideDisabled";
  const PREF_GROUP_EXTENSIONS = "mods.zen-context-menu-organizer.groupExtensions";
  const PREF_HIDE_EXTENSIONS = "mods.zen-context-menu-organizer.hideExtensions";

  // 我们放进右键菜单的「Extensions」二级菜单节点
  const EXT_SEP_ID = "zen-context-menu-organizer-extensions-separator";
  const EXT_MENU_ID = "zen-context-menu-organizer-extensions-menu";
  const EXT_POPUP_ID = "zen-context-menu-organizer-extensions-popup";
  const EXT_MENU_LABEL = "Extensions";

  // 没有 "context" 字样、但同样属于右键菜单的 popup id
  const EXTRA_MENU_IDS = new Set([
    "tabContextMenu",
    "contentAreaContextMenu",
    "unified-extensions-context-menu",
  ]);

  // 防止同一窗口被重复注入
  const INSTALLED = Symbol.for("zen-context-menu-organizer.installed");
  if (window[INSTALLED]) return;

  // ---------------------------------------------------------------------------
  // 规则解析
  //   context-sendimage      -> 按元素 id 精确匹配
  //   label:Raindrop.io      -> 按 label 文字精确匹配（不区分大小写）
  //   label:翻译图片*        -> label 以「翻译图片」开头即匹配
  //   ext:firefox@tampermonkey.net
  //                          -> 匹配这个扩展加进右键菜单的所有项
  //                             Firefox 生成的扩展元素 id 是
  //                             <extId 小写并把非 a-z0-9_- 换成 _>-menuitem-<菜单项 id 前加 _>
  //                             多项扩展最外层的子菜单 id 末尾是运行时自增数字（每次启动会变），
  //                             所以整组匹配必须按前缀，ext: 规则就是干这个的。
  // 多条规则用逗号 / 分号 / 换行分隔。
  // ---------------------------------------------------------------------------
  const makeWidgetId = (id) => String(id).toLowerCase().replace(/[^a-z0-9_-]/g, "_");

  let cachedRaw = null;
  let cachedRules = { ids: new Set(), exactLabels: new Set(), prefixLabels: [], extPrefixes: [] };

  const getRules = () => {
    let raw = "";
    try {
      raw = Services.prefs.getStringPref(PREF_RULES, "");
    } catch {
      raw = "";
    }
    if (raw === cachedRaw) return cachedRules;

    const ids = new Set();
    const exactLabels = new Set();
    const prefixLabels = [];
    const extPrefixes = [];
    for (const part of raw.split(/[,;\n，；]+/)) {
      const rule = part.trim();
      if (!rule) continue;
      if (/^ext:/i.test(rule)) {
        const extId = rule.slice(4).trim();
        if (!extId) continue;
        extPrefixes.push(`${makeWidgetId(extId)}-menuitem-`);
      } else if (/^label:/i.test(rule)) {
        const text = rule.slice(6).trim().toLowerCase();
        if (!text) continue;
        if (text.endsWith("*")) {
          const prefix = text.slice(0, -1).trimEnd();
          if (prefix) prefixLabels.push(prefix);
        } else {
          exactLabels.add(text);
        }
      } else {
        ids.add(rule.replace(/^#/, ""));
      }
    }
    cachedRaw = raw;
    cachedRules = { ids, exactLabels, prefixLabels, extPrefixes };
    return cachedRules;
  };

  const isContextMenu = (popup) => {
    if (popup?.localName !== "menupopup") return false;
    // 我们自己塞进去的 Extensions 二级菜单（id 特意带 context，别把它的 popupshowing 当成新右键菜单，
    // 否则会把扩展项又收进一个嵌套的 Extensions 里无限套娃），以及它内部的扩展子菜单，都不处理。
    if (popup.id === EXT_POPUP_ID || popup.parentElement?.closest?.(`#${EXT_MENU_ID}`)) {
      return false;
    }
    return EXTRA_MENU_IDS.has(popup.id) || /context/i.test(popup.id);
  };

  const isHiddenByRule = (item, rules) => {
    if (item.id) {
      if (rules.ids.has(item.id)) return true;
      if (rules.extPrefixes.some((p) => item.id.startsWith(p))) return true;
    }
    const label = (item.getAttribute("label") || "").trim().toLowerCase();
    if (!label) return false;
    return rules.exactLabels.has(label) || rules.prefixLabels.some((p) => label.startsWith(p));
  };

  // Firefox 给每个 WebExtension 右键项（含扩展的顶层子菜单）都加了 webextension-menuitem 这个 class
  const isExtensionItem = (item) => item.classList?.contains("webextension-menuitem");

  // 只在右键菜单里顺便隐藏灰色项，避免误伤设置页里禁用的下拉选项等
  const isGrayedOut = (item) =>
    item.disabled === true || item.getAttribute("disabled") === "true";

  /**
   * 隐藏被规则点名 / 被 hideDisabled 点名的项，被 hideExtensions 点名时连所有扩展项一起隐藏。
   * @returns {boolean} 是否有可见项被隐藏
   */
  const tune = (popup) => {
    const rules = getRules();
    const hasRule = !!(
      rules.ids.size ||
      rules.exactLabels.size ||
      rules.prefixLabels.length ||
      rules.extPrefixes.length
    );
    const hideDisabled = Services.prefs.getBoolPref(PREF_HIDE_DISABLED, false);
    const hideExtensions = Services.prefs.getBoolPref(PREF_HIDE_EXTENSIONS, false);
    if (!hasRule && !hideDisabled && !hideExtensions) return false;

    let changed = false;

    // 递归处理菜单本身和已经存在的子菜单（子菜单内容若是在自己的 popupshowing 里才动态
    // 生成的，会在那个子菜单冒泡到 document 时再被处理一次）
    const visit = (container) => {
      for (const item of container.children) {
        const name = item.localName;
        if (name !== "menuitem" && name !== "menu") continue;

        if (
          (hideExtensions && isExtensionItem(item)) ||
          (hasRule && isHiddenByRule(item, rules)) ||
          (hideDisabled && isGrayedOut(item))
        ) {
          if (!item.hidden) {
            item.hidden = true;
            changed = true;
          }
          // 被隐藏的子菜单不用再进去看
          continue;
        }

        if (name === "menu" && item.menupopup) visit(item.menupopup);
      }
    };
    visit(popup);
    return changed;
  };

  // ---------------------------------------------------------------------------
  // 「Extensions」二级菜单
  // 每个右键菜单 popup 懒创建一对 [分隔线, Extensions 菜单]，初始 hidden。
  // 弹出时把所有顶层的 .webextension-menuitem（普通项或扩展的顶层子菜单）搬进它的
  // menupopup，并把这对节点挪到最底部；没有扩展项就不显示。
  // 节点用 WeakMap 按 popup 记着，重复同步不会重复创建。
  // ---------------------------------------------------------------------------
  const extMenuNodes = new WeakMap();
  const allExtMenuNodes = new Set();

  const getExtNodes = (popup) => {
    let nodes = extMenuNodes.get(popup);
    if (nodes && nodes.menu.parentElement === popup) return nodes;

    const doc = popup.ownerDocument || document;
    const sep = doc.createXULElement("menuseparator");
    const menu = doc.createXULElement("menu");
    const submenu = doc.createXULElement("menupopup");
    sep.id = EXT_SEP_ID;
    menu.id = EXT_MENU_ID;
    submenu.id = EXT_POPUP_ID;
    menu.setAttribute("label", EXT_MENU_LABEL);
    menu.appendChild(submenu);
    sep.hidden = true;
    menu.hidden = true;

    // active = 这次弹出里我们是否打算显示 [分隔线, Extensions]
    nodes = { sep, menu, submenu, active: false };
    extMenuNodes.set(popup, nodes);
    allExtMenuNodes.add(nodes);
    return nodes;
  };

  const hideExtMenu = (popup) => {
    const nodes = extMenuNodes.get(popup);
    if (!nodes || !nodes.active) return false;
    nodes.active = false;
    nodes.sep.hidden = true;
    nodes.menu.hidden = true;
    return true;
  };

  const groupExtensions = (popup) => {
    const nodes = getExtNodes(popup);

    // 当前直接挂在右键菜单上、可见的扩展项（不碰我们自己的节点）
    const extItems = [];
    for (const item of popup.children) {
      if (item === nodes.sep || item === nodes.menu) continue;
      if (isExtensionItem(item) && !item.hidden) extItems.push(item);
    }

    // 没有要搬的、二级菜单也是空的 → 不显示分隔线和「Extensions」
    if (!extItems.length && !nodes.submenu.children.length) {
      return hideExtMenu(popup);
    }

    let changed = false;

    // 永远排在菜单最下方：[...原有菜单项, 分隔线, Extensions]
    if (
      popup.lastElementChild !== nodes.menu ||
      nodes.menu.previousElementSibling !== nodes.sep
    ) {
      popup.append(nodes.sep, nodes.menu);
      changed = true;
    }

    for (const item of extItems) {
      nodes.submenu.append(item);
      changed = true;
    }

    // 只在从「不显示」切到「显示」时取消 hidden。
    // 显示之后分隔线的 hidden 交给 showHideSeparators() 管：它可能把我们的分隔线藏掉、
    // 保留 Firefox 自己插的那条（避免连续两条线）。如果这里每次都强行 hidden=false，
    // 会和它来回打架，MutationObserver 会被反复触发。
    if (!nodes.active) {
      nodes.active = true;
      nodes.sep.hidden = false;
      nodes.menu.hidden = false;
      changed = true;
    }
    return changed;
  };

  /**
   * 对一次弹出里的菜单做完整处理：规则隐藏 → 扩展项归组 → 整理分隔线。
   * popupshowing 时和菜单打开期间的 DOM 变动后都会调用。
   */
  const sync = (popup) => {
    const hid = tune(popup);
    const hideExtensions = Services.prefs.getBoolPref(PREF_HIDE_EXTENSIONS, false);
    const groupExtensionsEnabled =
      !hideExtensions && Services.prefs.getBoolPref(PREF_GROUP_EXTENSIONS, true);

    let changed = hid;
    if (groupExtensionsEnabled) {
      if (groupExtensions(popup)) changed = true;
    } else if (hideExtMenu(popup)) {
      changed = true;
    }

    // Firefox / Zen 自带的分隔线整理：连续分隔线、首尾分隔线都会被收掉；会递归处理可见子菜单。
    // 这个函数由 nsContextMenu.initItems() 在每次弹出时挂到 menu 上。
    if (changed && typeof popup.showHideSeparators === "function") {
      popup.showHideSeparators();
    }
    return changed;
  };

  // 有些扩展（例如 Beyond Translate）会在菜单弹出之后通过 menus.onShown + menus.refresh()
  // 重建自己的菜单项，这时 popupshowing 早就跑完了。给每个打开中的右键菜单挂 MutationObserver，
  // 发现新增或重新显示的项就再归组一次；菜单关闭时断开。
  const MAX_REAPPLIES = 20;
  const watchers = new Map();

  const watch = (popup) => {
    const existing = watchers.get(popup);
    if (existing) {
      existing.applies = 0;
      return;
    }
    const state = { applies: 0, observer: null };
    state.observer = new MutationObserver(() => {
      // 别跟执意要显示某项的脚本死磕
      if (state.applies++ >= MAX_REAPPLIES) return;
      sync(popup);
    });
    state.observer.observe(popup, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"],
    });
    watchers.set(popup, state);
  };

  const unwatch = (popup) => {
    const state = watchers.get(popup);
    if (!state) return;
    state.observer.disconnect();
    watchers.delete(popup);
  };

  // 监听 document 冒泡阶段：此时 Zen 自己的 popupshowing 处理（nsContextMenu、
  // TabContextMenu、扩展菜单构建）都跑完了，hidden / label / disabled 都是最终状态。
  const onPopupShowing = (event) => {
    const popup = event.target;
    if (!isContextMenu(popup)) return;
    sync(popup);
    watch(popup);
  };

  // 菜单关掉后把我们的分隔线和菜单藏起来，等下次弹出再按需显示。
  // popuphidden 不冒泡，用捕获阶段确保能收到。
  const onPopupHidden = (event) => {
    const popup = event.target;
    if (popup?.localName !== "menupopup") return;
    unwatch(popup);
    const nodes = extMenuNodes.get(popup);
    if (nodes) {
      nodes.active = false;
      nodes.sep.hidden = true;
      nodes.menu.hidden = true;
    }
  };

  window[INSTALLED] = true;
  document.addEventListener("popupshowing", onPopupShowing, false);
  document.addEventListener("popuphidden", onPopupHidden, true);

  // Sine 停用 / 重载 mod 时撤销监听
  if (typeof window.addUnloadListener === "function") {
    window.addUnloadListener(() => {
      document.removeEventListener("popupshowing", onPopupShowing, false);
      document.removeEventListener("popuphidden", onPopupHidden, true);
      for (const popup of [...watchers.keys()]) unwatch(popup);
      for (const nodes of allExtMenuNodes) {
        nodes.sep.remove?.();
        nodes.menu.remove?.();
      }
      allExtMenuNodes.clear();
      delete window[INSTALLED];
    });
  }
})();
