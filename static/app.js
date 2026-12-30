"use strict";

  const API = "/api";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const THEMES = ["light", "dark"];
  // Themes that no longer exist map to the closest remaining one.
  const LEGACY_THEMES = { ocean: "dark", midnight: "dark" };
  const THEME_STORAGE_KEY = "power-ranking-theme";
  // Per browser tab, so a reload (F5) returns to the same tab, section and scroll.
  const VIEW_STORAGE_KEY = "power-ranking-view";
  const SCROLL_STORAGE_KEY = "power-ranking-scroll";

  let state = null;
  let activeTab = "ranking";
  let activeTheme = "light";
  let noticeTimer = null;
  let approvalPollTimer = null;
  let randomTeamSelection = null;
  let randomTeamOption = null;
  let previousRandomTeamSignature = "";
  let drinkMenuDraft = null;
  let drinkMenuFilter = { q: "", cat: "all" };
  const drinkMenuCollapsed = new Set();
  let openMenuItemMenuId = null;
  let drinkShopSearch = "";
  let activeDrinkShopId = null;
  let activeDrinkTab = null;
  let confirmDeleteShopId = null;
  let openDrinkShopMenuId = null;
  let renameDrinkShopId = null;
  let addingDrinkShop = false;
  let drinkOrderToppingsOpen = false;
  let drinkOrderFilter = { q: "", person: "", type: "", note: false, toppings: false };
  const drinkSettlementDrafts = new Map();
  const drinkSettlementResults = new Map();
  let settlementChipMenu = null;
  // Admin only: show the app as another role would see it ("" = own role).
  // Display only; requests still go out with the Admin's own account.
  let viewAsRole = "";

  const css = `
    :root {
      color-scheme: dark;
      --bg: #0d2b3e;
      --bg-glow: #1d5373;
      --panel: #143a52;
      --panel-a: #174058f5;
      --panel-b: #0f3047f5;
      --line: #2f6485;
      --text: #fbebd2;
      --muted: #8fb0a9;
      --page-muted: #8fb0a9;
      --accent: #fbd266;
      --on-accent: #0a2433;
      --accent-2: #55d4db;
      --sea: #266587;
      --sea-light: #4f90be;
      --danger: #d76735;
      --danger-bg: #3d2418;
      --field: #0a2433;
      --card: #0f3047;
      --menu: #1d5373;
      --th: #0f3550;
      --hover: #ffffff12;
      --hover-weak: #ffffff0c;
      --scrim: #050914cc;
      --shadow: #0008;
      --notice: #174a66;
      --notice-error: #4a2a1c;
      --notice-success: #12474d;
      --first-place: #4a4a2a;
      --surface-shadow-light: #24536c;
      --surface-shadow-dark: #081f2d;
      --inset-shadow-dark: #081f2d;
      --inset-shadow-light: #24536c;
      --modal-surface: #19435d;
      --modal-border: #3d7697;
      --modal-shadow: #000a;
    }

    :root[data-theme="dark"] {
      /* Neutral near-black surfaces; the accent matches the Light theme's. */
      color-scheme: dark;
      --bg: #0e0e10;
      --bg-glow: #1a1a1e;
      --panel: #17171a;
      --panel-a: #1b1b1ff5;
      --panel-b: #141417f5;
      --line: #2c2c31;
      --text: #ececf1;
      --muted: #9a9aa3;
      --page-muted: #9a9aa3;
      --accent: #8b83f5;
      --on-accent: #0e0e10;
      --accent-2: #6fd3c6;
      --sea: #26262b;
      --sea-light: #3a3a42;
      --danger: #f0707f;
      --danger-bg: #3a1c22;
      --field: #0f0f12;
      --card: #141417;
      --menu: #1f1f23;
      --th: #1c1c20;
      --hover: #ffffff10;
      --hover-weak: #ffffff08;
      --scrim: #000000b3;
      --shadow: #000a;
      --notice: #1f1f23;
      --notice-error: #3a1c22;
      --notice-success: #16302b;
      --first-place: #3a3320;
      --surface-shadow-light: #232328;
      --surface-shadow-dark: #050506;
      --inset-shadow-dark: #050506;
      --inset-shadow-light: #232328;
      --modal-surface: #1c1c20;
      --modal-border: #34343b;
      --modal-shadow: #000c;
    }

    :root[data-theme="light"] {
      color-scheme: light;
      --bg: #e7e8f0;
      --bg-glow: #e7e8f0;
      --panel: #e7e8f0;
      --panel-a: #eaebf3;
      --panel-b: #e4e5ed;
      --line: #d3d5e0;
      --text: #34364a;
      --muted: #62667a;
      --page-muted: #62667a;
      --accent: #5549c9;
      --on-accent: #ffffff;
      --accent-2: #8d86d7;
      --sea: #e7e8f0;
      --sea-light: #d3d5e0;
      --danger: #bd5064;
      --danger-bg: #eee5e9;
      --field: #e7e8f0;
      --card: #e7e8f0;
      --menu: #e7e8f0;
      --th: #e2e3eb;
      --hover: #5549c914;
      --hover-weak: #5549c90a;
      --scrim: #172b4d66;
      --shadow: #b8bac8;
      --surface-shadow-light: #ffffff;
      --surface-shadow-dark: #c4c6d2;
      --inset-shadow-dark: #c4c6d2;
      --inset-shadow-light: #ffffff;
      --modal-surface: #eff0f7;
      --modal-border: #c1c4d2;
      --modal-shadow: #777b9170;
      --notice: #e7e8f0;
      --notice-error: #eee5e9;
      --notice-success: #e4e9e8;
      --first-place: #e4e1f4;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      background: radial-gradient(ellipse at top, var(--bg-glow), var(--bg) 65%);
      background-attachment: fixed;
      color: var(--text);
      font: 15px/1.5 system-ui, sans-serif;
    }

    button, input, select { font: inherit; }

    button {
      cursor: pointer;
      border: 1px solid var(--sea-light);
      background: var(--sea);
      color: var(--text);
      padding: 9px 13px;
      border-radius: 9px;
      font-weight: 650;
    }

    button:hover { filter: brightness(1.12); }
    button:disabled { opacity: .45; cursor: not-allowed; }
    button.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
    button.danger { background: var(--danger-bg); border-color: var(--danger); }
    button.ghost { background: transparent; }

    input, select {
      width: 100%;
      padding: 10px 11px;
      border-radius: 8px;
      border: 1px solid var(--line);
      background: var(--field);
      color: var(--text);
      outline: none;
    }

    input:focus, select:focus { border-color: var(--accent); }

    /* Password visibility toggle */
    .password-field {
      position: relative;
      width: 100%;
    }

    .password-field input {
      padding-right: 46px;
    }

    .password-field input[type="password"]::-ms-reveal,
    .password-field input[type="password"]::-ms-clear {
      display: none;
    }

    .password-toggle {
      position: absolute;
      right: 5px;
      top: 50%;
      transform: translateY(-50%);
      display: grid;
      place-items: center;
      width: 36px;
      height: 34px;
      padding: 0;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--muted);
      transition: color .18s ease, background .18s ease;
    }

    .password-toggle svg {
      display: block;
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .password-toggle:hover {
      color: var(--text);
      background: #ffffff14;
      filter: none;
    }

    .password-toggle:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }

    /* Player edit modal */
    .edit-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: grid;
      place-items: center;
      padding: 16px;
      background: var(--scrim);
      backdrop-filter: blur(5px);
    }

    .edit-modal {
      width: 100%;
      max-width: 480px;
      max-height: 90vh;
      overflow-y: auto;
      padding: 24px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel);
      box-shadow: 0 24px 70px #0008;
    }

    .edit-modal .form-grid {
      margin-top: 14px;
    }

    .drink-bill-preview-dialog {
      width: min(720px, calc(100vw - 32px));
      max-width: none;
      max-height: min(85vh, 760px);
      padding: 0;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel);
      color: var(--text);
      box-shadow: 0 24px 70px #0008;
    }

    .drink-bill-preview-dialog::backdrop {
      background: var(--scrim);
      backdrop-filter: blur(5px);
    }

    /* Fixed header / tools / footer; only the bill body scrolls (one scrollbar). */
    .drink-bill-preview-dialog[open] { display: flex; flex-direction: column; overflow: hidden; }
    .drink-bill-preview-content {
      --bill-pad: 22px;
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-height: 0;
      overflow: hidden;
    }
    .drink-bill-preview-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px var(--bill-pad) 10px;
    }
    .drink-bill-preview-content h2 { margin: 0; font-size: 18px; min-width: 0; }
    :root .drink-bill-preview-dialog button.drink-bill-preview-close {
      flex: none;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      min-height: 0;
      padding: 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--field);
      color: var(--text);
      box-shadow: none;
      transform: none;
      font-size: 14px;
      line-height: 1;
    }
    :root .drink-bill-preview-dialog button.drink-bill-preview-close:hover {
      border-color: var(--accent);
      color: var(--accent);
      background: var(--field);
      transform: none;
    }
    .drink-bill-preview-tools {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 var(--bill-pad) 12px;
    }
    .drink-bill-preview-tools label { flex: none; color: var(--muted); font-size: 13px; }
    .drink-bill-preview-tools input { flex: 0 1 200px; min-width: 0; }
    .drink-bill-preview-summary {
      margin-left: auto;
      color: var(--muted);
      font-size: 13px;
      white-space: nowrap;
    }
    .drink-bill-preview-summary strong { color: var(--text); }
    .drink-bill-preview-content .export-preview.drink-bill-preview-body {
      flex: 1 1 auto;
      min-height: 0;
      max-height: none;
      overflow-y: auto;
      margin: 0 var(--bill-pad);
    }
    .drink-bill-group + .drink-bill-group { margin-top: 14px; }
    .drink-bill-breakdown { color: var(--muted); font-size: 12.5px; }
    .drink-bill-items {
      margin: 2px 0 4px;
      padding-left: 18px;
      list-style: circle;
      color: var(--muted);
      font-size: 12.5px;
    }
    .drink-bill-items li { margin: 0; }
    .drink-bill-items-note { margin: 10px 0 0; color: var(--muted); font-size: 12px; font-style: italic; }
    .drink-order-summary { margin-top: 16px; }
    .drink-order-summary > summary {
      display: flex;
      align-items: baseline;
      gap: 10px;
      cursor: pointer;
      padding: 6px 2px;
      list-style: none;
    }
    .drink-order-summary > summary::-webkit-details-marker { display: none; }
    .drink-order-summary > summary::before {
      content: "▸";
      color: var(--muted);
      transition: transform .15s ease;
    }
    .drink-order-summary[open] > summary::before { transform: rotate(90deg); }
    .drink-order-summary-title { font-weight: 700; }
    .drink-order-summary-sub { color: var(--muted); font-size: 13px; }
    .drink-order-summary-table { margin-top: 6px; }
    .drink-order-summary-tools { display: flex; justify-content: flex-end; margin: 2px 0 4px; }
    .drink-order-summary-tools button { min-height: 32px; padding: 5px 12px; font-size: 13px; }
    .drink-order-summary-qty { font-weight: 700; font-variant-numeric: tabular-nums; }
    .drink-order-summary-people { color: var(--muted); font-size: 13px; }
    /* Group headings are renamed in place: click the title (✎ on hover). */
    :root .drink-bill-preview-dialog .drink-bill-group button.drink-bill-heading-btn {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      min-height: 0;
      max-width: 100%;
      padding: 1px 4px;
      margin-left: -4px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      box-shadow: none;
      transform: none;
      cursor: text;
    }
    :root .drink-bill-preview-dialog .drink-bill-group button.drink-bill-heading-btn:hover,
    :root .drink-bill-preview-dialog .drink-bill-group button.drink-bill-heading-btn:focus-visible {
      border-color: var(--line);
      background: var(--hover);
      transform: none;
    }
    .drink-bill-heading-pencil { color: var(--muted); font-size: 13px; opacity: 0; transition: opacity .12s; }
    .drink-bill-heading-btn:hover .drink-bill-heading-pencil,
    .drink-bill-heading-btn:focus-visible .drink-bill-heading-pencil { opacity: 1; }
    :root .drink-bill-preview-dialog .drink-bill-group input.drink-bill-heading-edit,
    :root[data-theme] .drink-bill-preview-dialog .drink-bill-group input.drink-bill-heading-edit {
      width: min(260px, 100%);
      min-height: 0;
      height: 28px;
      padding: 2px 8px;
      margin-left: -4px;
      border: 1px solid var(--accent);
      border-radius: 6px;
      background: var(--field);
      color: var(--text);
      box-shadow: none;
      font: inherit;
    }
    .export-preview .drink-bill-group h3 {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin: 0 0 4px;
      padding-bottom: 4px;
      border-bottom: 1px solid var(--line);
    }
    .drink-bill-group h3 small { color: var(--muted); font-size: 12px; font-weight: 500; }
    .drink-bill-group h3 small strong { color: var(--text); }
    .drink-bill-group ul { margin: 6px 0 0; }
    .drink-bill-preview-foot {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      padding: 12px var(--bill-pad) 16px;
    }
    .drink-bill-preview-copy-status { margin: 0 auto 0 0; color: var(--muted); font-size: 13px; }

    .streak-control {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 12px;
      padding: 13px 0;
      border-bottom: 1px solid var(--line);
    }

    .streak-control:last-of-type {
      border-bottom: 0;
    }

    .streak-buttons {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .streak-buttons button {
      flex: 0 0 38px;
      width: 38px;
      height: 38px;
      padding: 0;
      font-size: 20px;
      line-height: 1;
      border-radius: 9px;
    }

    .streak-value {
      width: 68px;
      min-width: 0;
      padding: 8px 4px;
      text-align: center;
      font-size: 16px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    /* Edit player: compact, fits without scrolling. */
    #edit-player-backdrop .edit-modal { max-width: 560px; padding: 18px 20px; }
    #edit-player-backdrop .edit-modal h2 { margin: 0 0 10px; font-size: 18px; }
    #edit-player-backdrop .player-name-line { display: none; }

    /* Edit player: own icon (emoji) shown next to the name. */
    .picon-field { margin-top: 12px; }
    .picon-label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 700; }
    .picon-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .picon-preview {
      display: grid; place-items: center; width: 40px; height: 40px;
      border: 1px solid var(--line); border-radius: 10px; background: var(--field);
      font-size: 24px; line-height: 1;
    }
    .picon-preview.is-empty { color: var(--muted); font-size: 16px; }
    :root #edit-player-backdrop .picon-row button { min-height: 0; padding: 7px 12px; font-size: 13px; }
    .picon-hint { margin: 6px 0 0; }

    /* Emoji picker: groups as tabs, a scrolling grid, and search. */
    .emoji-picker-backdrop {
      position: fixed; inset: 0; z-index: 120;
      display: grid; place-items: center; padding: 16px;
      background: color-mix(in srgb, var(--scrim) 60%, transparent);
    }
    .emoji-picker {
      display: grid; grid-template-rows: auto auto minmax(0, 1fr);
      width: min(440px, 100%); height: min(520px, 86vh);
      border: 1px solid var(--line); border-radius: 16px;
      background: var(--panel); box-shadow: 0 24px 70px #0008;
      overflow: hidden;
    }
    .emoji-picker-head { display: flex; gap: 8px; padding: 12px 12px 8px; }
    :root .emoji-picker-head input.emoji-picker-search { flex: 1; min-width: 0; height: 36px; padding: 6px 10px; font-size: 13px; }
    :root .emoji-picker-head button.emoji-picker-close { flex: none; width: 36px; height: 36px; min-height: 0; padding: 0; }
    .emoji-picker-tabs { display: flex; gap: 2px; padding: 0 8px 6px; border-bottom: 1px solid var(--line); overflow-x: auto; }
    :root .emoji-picker-tabs button {
      flex: 1 0 auto; min-height: 0; height: 34px; padding: 0 6px;
      border: 0; border-radius: 8px; background: transparent; box-shadow: none;
      font-size: 18px; opacity: .55; transform: none;
    }
    :root .emoji-picker-tabs button:hover { background: var(--hover); opacity: 1; }
    :root .emoji-picker-tabs button.active { background: color-mix(in srgb, var(--accent) 16%, transparent); opacity: 1; }
    .emoji-picker-body { position: relative; overflow-y: auto; padding: 4px 10px 12px; overscroll-behavior: contain; }
    .emoji-picker-group[hidden], .emoji-picker-results[hidden] { display: none; }
    .emoji-picker-group h3 {
      position: sticky; top: -4px; z-index: 1; margin: 0; padding: 8px 2px 6px;
      background: var(--panel); color: var(--muted); font-size: 12px; font-weight: 700;
    }
    .emoji-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 2px; }
    :root .emoji-grid button.emoji-option {
      height: 38px; min-height: 0; padding: 0;
      border: 0; border-radius: 8px; background: transparent; box-shadow: none;
      font-size: 24px; line-height: 1; transform: none;
      font-family: "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif;
    }
    :root .emoji-grid button.emoji-option:hover { background: var(--hover); transform: scale(1.12); }
    :root .emoji-grid button.emoji-option.is-current { background: color-mix(in srgb, var(--accent) 22%, transparent); }
    .emoji-picker-empty { margin: 16px 0; text-align: center; }
    @media (prefers-reduced-motion: reduce) {
      :root .emoji-grid button.emoji-option:hover { transform: none; }
    }
    #edit-player-backdrop label { margin-bottom: 3px; font-size: 12px; }
    #edit-player-backdrop .field p.small { margin: 3px 0 0; font-size: 11px; }
    :root #edit-player-backdrop .edit-modal input:not([type="checkbox"]):not([type="radio"]),
    :root #edit-player-backdrop .edit-modal select { min-height: 0; height: 34px; padding-top: 0; padding-bottom: 0; font-size: 14px; }
    #edit-player-backdrop .edit-modal .form-grid { margin-top: 10px; gap: 10px; }
    #edit-player-backdrop .pstyle-pick { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
    #edit-player-backdrop .pstyle-pick legend { margin-bottom: 4px; font-size: 13px; }
    #edit-player-backdrop .pstyle-option { position: relative; min-width: 0; padding: 5px 4px; gap: 3px; }
    #edit-player-backdrop .pstyle-sample { max-width: 100%; padding: 2px 8px; font-size: 11px; }
    #edit-player-backdrop .pstyle-option small { font-size: 10.5px; white-space: nowrap; }
    #edit-player-backdrop .streak-title { margin: 14px 0 6px; font-size: 14px; }
    #edit-player-backdrop .streak-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; }
    #edit-player-backdrop .streak-control {
      gap: 6px; padding: 6px 8px;
      border: 1px solid var(--line); border-radius: 10px;
    }
    #edit-player-backdrop .streak-control:last-of-type { border-bottom: 1px solid var(--line); }
    #edit-player-backdrop .streak-control strong { font-size: 13px; }
    #edit-player-backdrop .streak-control .muted.small { font-size: 10.5px; line-height: 1.25; }
    #edit-player-backdrop .streak-buttons { gap: 4px; }
    :root #edit-player-backdrop .streak-buttons button { flex-basis: 28px; width: 28px; height: 28px; min-height: 0; font-size: 16px; }
    :root #edit-player-backdrop .edit-modal input.streak-value { width: 42px; height: 30px; padding: 0 2px; font-size: 14px; }
    #edit-player-backdrop .edit-modal-actions { margin-top: 14px; }
    /* Tier picker: the open list hangs from the field as one piece. */
    /* Same look as the other fields (Stars, Name): sunken field, same border and radius. */
    .tier-select { position: relative; --ts-bg: var(--field); }
    :root[data-theme] .tier-select { --ts-bg: var(--panel); }
    :root:root .tier-select-btn {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      width: 100%; height: 34px; min-height: 0; padding: 0 11px;
      border: 1px solid var(--modal-border, var(--line)); border-radius: 8px;
      background: var(--ts-bg); color: var(--text);
      box-shadow:
        inset 4px 4px 8px var(--inset-shadow-dark, transparent),
        inset -4px -4px 8px var(--inset-shadow-light, transparent);
      transform: none;
      font-size: 14px; font-weight: 400; text-align: left;
    }
    :root:root .tier-select-btn:hover { transform: none; }
    :root:root .tier-select-btn:focus-visible { border-color: var(--accent); outline: none; }
    .tier-select-chevron {
      width: 7px; height: 7px; margin-top: -3px;
      border-right: 2px solid currentColor; border-bottom: 2px solid currentColor;
      transform: rotate(45deg); transition: transform .15s ease, margin .15s ease; opacity: .7;
    }
    :root:root .tier-select.is-open .tier-select-btn {
      border-color: var(--accent);
      border-bottom-color: color-mix(in srgb, var(--accent) 25%, var(--line));
      border-radius: 8px 8px 0 0;
    }
    .tier-select.is-open .tier-select-chevron { transform: rotate(-135deg); margin-top: 3px; }
    .tier-select-list {
      position: absolute; top: calc(100% - 1px); left: 0; right: 0; z-index: 20;
      margin: 0; padding: 4px; list-style: none;
      border: 1px solid var(--accent); border-top: 0; border-radius: 0 0 8px 8px;
      background: var(--modal-surface, var(--ts-bg));
      box-shadow: 0 10px 22px var(--modal-shadow, #0003);
      transform-origin: top center;
      animation: tier-select-open .14s ease-out;
    }
    .tier-select-list[hidden] { display: none; }
    @keyframes tier-select-open { from { opacity: 0; transform: scaleY(.9); } }
    .tier-select-option {
      display: flex; align-items: center; justify-content: space-between;
      padding: 6px 10px; border-radius: 6px; cursor: pointer;
      color: var(--text); font-size: 14px; outline: none;
    }
    .tier-select-option:hover,
    .tier-select-option:focus { background: color-mix(in srgb, var(--accent) 12%, var(--ts-bg)); }
    .tier-select-option[aria-selected="true"] { color: var(--accent); font-weight: 700; }
    .tier-select-check { visibility: hidden; }
    .tier-select-option[aria-selected="true"] .tier-select-check { visibility: visible; }
    @media (prefers-reduced-motion: reduce) { .tier-select-list { animation: none; } }

    .edit-modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 20px;
    }

    label {
      display: block;
      color: var(--muted);
      font-size: 13px;
      margin-bottom: 5px;
    }

    h1, h2, h3, p { margin-top: 0; }
    h1 { font-size: clamp(24px, 4vw, 34px); margin-bottom: 4px; }
    h2 { font-size: 19px; margin-bottom: 14px; }
    h3 { font-size: 15px; margin-bottom: 10px; }

    .muted { color: var(--muted); }
    .small { font-size: 12px; }
    .hidden { display: none !important; }

    /* The page has one fixed layout at every window size and zoom level: it is
       never rearranged for a narrow screen. What does not fit the window is
       cut off and can be scrolled to. */
    .shell {
      display: flex;
      flex-direction: column;
      width: 1200px;
      max-width: none;
      min-height: 100vh;
      margin: auto;
      padding: 28px 20px 20px;
    }

    .shell.has-sidebar {
      display: grid;
      grid-template-columns: 250px minmax(0, 1fr);
      grid-template-rows: 1fr auto;
      gap: 24px;
      align-items: start;
      width: 1480px;
      padding-bottom: 20px;
    }

    .shell.has-sidebar > .sidebar { grid-column: 1; grid-row: 1 / span 2; }
    .shell.has-sidebar > #main-content { grid-column: 2; grid-row: 1; min-width: 0; }
    .shell.has-sidebar > .app-footer {
      grid-column: 2;
      grid-row: 2;
      align-self: end;
      margin-top: 18px;
    }

    .sidebar {
      position: sticky;
      top: 28px;
      display: flex;
      flex-direction: column;
      gap: 22px;
      height: calc(100vh - 56px);
      overflow-y: auto;
      padding: 20px 14px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: linear-gradient(180deg, var(--panel-a), var(--panel-b));
      box-shadow: 0 12px 35px #0002;
    }

    .sidebar .brand { padding: 0 6px; }
    .sidebar h1 { font-size: 19px; margin: 0; }
    .sidebar .subtitle { font-size: 12px; }

    .sidebar .tabs {
      display: flex;
      flex-direction: column;
      flex-wrap: nowrap;
      gap: 4px;
      margin: 0;
    }

    .sidebar .tabs button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      border-color: transparent;
      background: transparent;
      text-align: left;
    }

    .sidebar .tabs button:hover { background: var(--hover); filter: none; }
    .sidebar .tabs button.active { background: var(--accent); }

    .sidebar-account {
      display: grid;
      gap: 8px;
      margin-top: auto;
      padding: 14px 6px 0;
      border-top: 1px solid var(--line);
    }

    /* Admin: preview the app as another role. */
    .view-as { display: grid; gap: 4px; }
    .view-as-seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    :root:root .view-as-seg button {
      min-height: 0; padding: 6px 4px; border: 0; border-radius: 0; background: transparent; box-shadow: none;
      color: var(--muted); font-size: 12px; font-weight: 700;
    }
    :root:root .view-as-seg button + button { border-left: 1px solid var(--line); }
    :root:root .view-as-seg button:hover { color: var(--text); }
    :root:root .view-as-seg button.active { background: var(--accent); color: #fff; }
    .view-as-banner {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 16px; padding: 10px 14px;
      border: 1px dashed var(--accent); border-radius: 12px;
      background: color-mix(in srgb, var(--accent) 10%, transparent); font-size: 13px;
    }
    .view-as-banner span { flex: 1 1 260px; }
    :root .view-as-banner button { min-height: 0; padding: 6px 12px; font-size: 12px; }

    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      margin-bottom: 24px;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      flex-wrap: wrap;
    }

    .theme-control {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--muted);
      font-size: 12px;
    }

    .theme-control select {
      width: auto;
      min-width: 140px;
      padding: 8px 10px;
    }

    .sidebar .theme-control {
      justify-content: space-between;
      padding: 0 6px;
    }

    .brand { display: flex; align-items: center; gap: 12px; }

    .logo {
      width: 44px;
      height: 44px;
      border-radius: 14px;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
      display: grid;
      place-items: center;
      color: var(--on-accent);
      font-weight: 900;
      font-size: 22px;
    }

    .subtitle { color: var(--muted); font-size: 13px; }

    .panel {
      background: linear-gradient(145deg, var(--panel-a), var(--panel-b));
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 20px;
      margin-bottom: 18px;
      box-shadow: 0 12px 35px #0002;
    }

    .login-wrap { max-width: 440px; margin: 8vh auto; }
    .login-wrap .panel { padding: 28px; }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 13px;
    }

    .field { min-width: 0; }

    .form-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 14px;
    }

    .tabs { display: flex; gap: 7px; flex-wrap: wrap; margin-bottom: 18px; }
    .tabs button { background: var(--card); border-color: var(--line); color: var(--muted); }
    .tabs button.active { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
    .tab-notification {
      display: inline-grid;
      min-width: 19px;
      height: 19px;
      place-items: center;
      margin-left: 6px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--danger);
      color: #fff;
      font-size: 11px;
      font-weight: 800;
      line-height: 1;
      vertical-align: middle;
    }

    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }

    .toolbar h2 { margin: 0; }

    .drink-tabs-header { padding-bottom: 14px; }

    /* Ranking sub-tabs and the streak rules cards. */
    .rk-tabs { position: relative; margin-bottom: 14px; }
    /* Content of the tab the gooey pill moves to: slides in from the side the
       pill flows toward, overshoots a little and settles, in time with the
       pill. --gooey-dir is 1 (moving right) or -1 (moving left). */
    @keyframes gooey-view-in {
      0% { opacity: 0; transform: translateX(calc(var(--gooey-dir, 1) * 32px)) scaleX(.98); }
      55% { opacity: 1; transform: translateX(calc(var(--gooey-dir, 1) * -4px)) scaleX(1.004); }
      100% { opacity: 1; transform: none; }
    }
    .gooey-view-in, .rm-pane.gooey-view-in {
      animation: gooey-view-in .62s cubic-bezier(.3, 1.2, .5, 1) .08s both;
      transform-origin: calc(50% - var(--gooey-dir, 1) * 50%) 50%;
    }
    @media (prefers-reduced-motion: reduce) {
      .gooey-view-in, .rm-pane.gooey-view-in { animation: none; }
    }
    /* Gooey sliding indicator: a filled accent pill drawn behind the tab labels. */
    .rk-tabs-pill { position: absolute; z-index: 0; top: 0; left: 0; width: 0; height: 0; pointer-events: none; }
    .rk-tabs-pill svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .rk-tabs-pill path { fill: var(--accent); stroke: var(--accent); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .rk-tabs:not(.has-pill) .rk-tabs-pill { display: none; }
    :root .rk-tabs button.drink-tab { position: relative; z-index: 1; }
    :root .rk-tabs.has-pill button.drink-tab.active { background: transparent; border-color: transparent; color: var(--text); }
    /* Light label only while the pill is under it, old tab or new. */
    :root .rk-tabs.has-pill button.drink-tab.pill-here,
    :root .rk-tabs.has-pill button.drink-tab.pill-here:hover { background: transparent; color: var(--on-accent); }
    .sr-note { margin: 0 0 14px; }
    .sr-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    /* Each card's four rows (switch, how it counts, fields, summary) are rows
       of the shared grid (subgrid), so the same row lines up across cards
       even when one card's text wraps to more lines. */
    .sr-card {
      display: grid; grid-row: span 4; grid-template-rows: subgrid; row-gap: 8px;
      align-items: start; min-width: 0;
      margin: 0; padding: 12px 14px;
      border: 1px solid var(--line); border-radius: 12px;
      background: var(--card);
      transition: opacity .15s;
    }
    .sr-card.is-off .sr-fields, .sr-card.is-off .sr-summary { opacity: .45; }
    .sr-head { display: inline-flex; align-items: center; gap: 8px; padding: 0 4px; font-size: 15px; }
    .sr-icon { font-size: 18px; }
    .sr-switch-row { display: inline-flex; align-items: center; gap: 8px; font-weight: 650; cursor: pointer; }
    .sr-switch-row input { width: auto; margin: 0; }
    .sr-how, .sr-summary { margin: 0; }
    .sr-summary { color: var(--muted); }
    .sr-fields { display: grid; gap: 8px; }
    .sr-field { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; }
    :root .sr-field input[type="number"] { width: 64px; min-height: 0; height: 32px; padding: 0 6px; text-align: center; }
    .sr-sign { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--line); border-radius: 9px; background: var(--field); }
    /* The hidden radio must stay inside its label: the global input rule sets
       width: 100%, which on an absolute input measures against a far-off
       ancestor and pushed the page wider than the window. */
    .sr-sign label { position: relative; cursor: pointer; }
    .sr-sign input {
      position: absolute; inset: 0; width: 100%; height: 100%;
      margin: 0; padding: 0; border: 0; opacity: 0; pointer-events: none;
    }
    .sr-sign span { display: inline-block; padding: 5px 10px; border-radius: 7px; font-weight: 700; font-size: 12.5px; color: var(--muted); }
    .sr-sign input:checked + span { background: var(--accent); color: var(--on-accent); }
    .sr-sign input[value="-1"]:checked + span { background: var(--danger); color: #fff; }
    .sr-sign input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 1px; }
    .sr-sign input:disabled + span { cursor: default; }
    .sr-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 8px; }
    .drink-tabs-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .drink-tabs-title h2 { margin: 0; }
    .drink-tabs-title p { margin: 4px 0 0; }
    .drink-tabs {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      scrollbar-width: thin;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--card);
    }
    :root .drink-tabs button.drink-tab {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      flex: 1 0 auto;
      justify-content: center;
      white-space: nowrap;
      background: transparent;
      border-color: transparent;
      color: var(--muted);
      border-radius: 9px;
      box-shadow: none;
    }
    :root .drink-tabs button.drink-tab:hover { background: var(--hover); filter: none; transform: none; }
    :root .drink-tabs button.drink-tab.active {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--on-accent);
    }
    .drink-tab-badge {
      display: inline-grid;
      min-width: 20px;
      height: 20px;
      place-items: center;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--line);
      color: inherit;
      font-size: 11px;
      font-weight: 800;
      line-height: 1;
    }
    .drink-tab.active .drink-tab-badge { background: #0003; }
    .drink-tab-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--danger);
    }
    .drink-orders-layout {
      display: grid;
      grid-template-columns: minmax(320px, 2fr) minmax(0, 3fr);
      gap: 18px;
      align-items: start;
    }
    .drink-orders-layout > .panel { margin-bottom: 0; min-width: 0; }
    .drink-order-entry { position: sticky; top: 12px; }
    /* Add an order: compact POS form */
    .drink-order-entry.panel {
      padding: 14px 12px 0;
      max-height: calc(100vh - 24px);
      overflow: auto;
      overscroll-behavior: contain;
    }
    .drink-order-entry .pos-title { margin: 0 0 10px; font-size: 16px; }
    .drink-order-entry .pos-title .muted { font-weight: 500; }
    .drink-order-entry > p.muted { padding-bottom: 14px; }
    #drink-order-form { --pos-label: 64px; --pos-h: 38px; display: grid; gap: 8px; }
    #drink-order-form .pos-row {
      display: grid;
      grid-template-columns: var(--pos-label) minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    #drink-order-form .pos-row[hidden] { display: none; }
    #drink-order-form .pos-row-top { align-items: start; }
    #drink-order-form .pos-row-top > .pos-label { padding-top: 10px; }
    #drink-order-form label { margin: 0; }
    #drink-order-form .pos-label {
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: .02em;
      white-space: nowrap;
    }
    #drink-order-form input:not([type="checkbox"]):not([type="radio"]),
    #drink-order-form select,
    #drink-order-form textarea {
      width: 100%;
      min-height: var(--pos-h);
      padding: 7px 10px;
      border-radius: 9px;
      font: inherit;
      font-size: 14px;
    }
    #drink-order-form textarea {
      display: block;
      height: var(--pos-h);
      max-height: 120px;
      line-height: 1.5;
      resize: none;
      overflow-y: auto;
      outline: none;
    }
    /* Low specificity so the active theme's field styling still applies. */
    :where(#drink-order-form) textarea {
      border: 1px solid var(--line);
      background: var(--field);
      color: var(--text);
    }
    :where(#drink-order-form) textarea:focus { border-color: var(--accent); }

    /* Segmented controls (type and size) */
    #drink-order-form .pos-segmented {
      display: grid;
      grid-template-columns: repeat(var(--segments, 3), minmax(0, 1fr));
      gap: 3px;
      padding: 3px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--field);
    }
    #drink-order-form .pos-segment {
      position: relative;
      display: grid;
      place-items: center;
      min-height: calc(var(--pos-h) - 8px);
      padding: 4px 8px;
      border-radius: 7px;
      color: var(--muted);
      font-size: 13px;
      font-weight: 650;
      text-align: center;
      cursor: pointer;
      transition: background .15s ease, color .15s ease;
    }
    #drink-order-form .pos-segment:hover { background: var(--hover); color: var(--text); }
    #drink-order-form .pos-segment input,
    #drink-order-form .pos-topping input { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none; }
    #drink-order-form .pos-segment.is-checked {
      background: var(--accent);
      color: var(--on-accent);
      box-shadow: 0 1px 4px #0003;
    }
    #drink-order-form .pos-segment.is-focus-visible,
    #drink-order-form .pos-topping.is-focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    #drink-order-form .pos-size span { display: grid; line-height: 1.15; }
    #drink-order-form .pos-size small { font-size: 11px; font-weight: 500; opacity: .85; }

    /* Quantity */
    #drink-order-form .pos-qty {
      display: grid;
      grid-template-columns: var(--pos-h) 64px var(--pos-h);
      gap: 4px;
      justify-content: start;
    }
    #drink-order-form .pos-qty button {
      width: var(--pos-h);
      height: var(--pos-h);
      min-height: 0;
      padding: 0;
      border-radius: 9px;
      font-size: 18px;
      line-height: 1;
    }
    #drink-order-form .pos-qty input {
      padding: 0 4px;
      text-align: center;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      -moz-appearance: textfield;
    }
    #drink-order-form .pos-qty input::-webkit-inner-spin-button,
    #drink-order-form .pos-qty input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }

    /* Toppings */
    #drink-order-form .pos-toppings { display: grid; gap: 6px; min-width: 0; }
    #drink-order-form .pos-toppings-head {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: var(--pos-h);
    }
    #drink-order-form .pos-topping-chips {
      display: flex;
      flex: 1;
      flex-wrap: wrap;
      gap: 4px;
      min-width: 0;
    }
    #drink-order-form .pos-chip {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      max-width: 100%;
      padding: 2px 2px 2px 9px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--accent) 18%, transparent);
      color: var(--text);
      font-size: 12px;
      font-weight: 600;
    }
    #drink-order-form .pos-chip button {
      display: grid;
      place-items: center;
      width: 22px;
      height: 22px;
      min-height: 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      font-size: 10px;
      box-shadow: none;
    }
    #drink-order-form .pos-chip button:hover { background: #0002; transform: none; }
    #drink-order-form .pos-toppings-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      min-height: 32px;
      padding: 4px 10px;
      border-radius: 9px;
      font-size: 13px;
    }
    #drink-order-form .pos-toppings-count {
      display: inline-grid;
      place-items: center;
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--line);
      font-size: 11px;
      font-weight: 800;
    }
    #drink-order-form .pos-toppings-count.has-value { background: var(--accent); color: var(--on-accent); }
    #drink-order-form .pos-chevron { transition: transform .15s ease; }
    #drink-order-form .pos-toppings-toggle[aria-expanded="true"] .pos-chevron { transform: rotate(180deg); }
    #drink-order-form .pos-topping-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 4px;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--field);
    }
    #drink-order-form .pos-topping-list[hidden] { display: none; }
    #drink-order-form .pos-topping {
      position: relative;
      display: grid;
      grid-template-columns: 16px minmax(0, 1fr) auto;
      align-items: center;
      gap: 7px;
      min-height: 36px;
      padding: 4px 9px;
      border: 1px solid transparent;
      border-radius: 8px;
      color: var(--text);
      font-size: 13px;
      cursor: pointer;
    }
    #drink-order-form .pos-topping::before {
      content: "";
      width: 14px;
      height: 14px;
      border: 1.5px solid var(--muted);
      border-radius: 4px;
    }
    #drink-order-form .pos-topping:hover { background: var(--hover); }
    #drink-order-form .pos-topping.is-checked {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 14%, transparent);
      font-weight: 650;
    }
    #drink-order-form .pos-topping.is-checked::before {
      border-color: var(--accent);
      background: var(--accent);
      box-shadow: inset 0 0 0 2px var(--field);
    }
    #drink-order-form .pos-topping-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #drink-order-form .pos-topping-price { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }

    /* Total and submit: sticks to the bottom of the scrolling entry panel */
    #drink-order-form .pos-footer {
      position: sticky;
      bottom: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 4px -12px 0;
      padding: 10px 12px 12px;
      border-top: 1px solid var(--line);
      background: var(--panel);
    }
    #drink-order-form .pos-summary {
      display: grid;
      flex: 1;
      min-width: 0;
      line-height: 1.25;
    }
    #drink-order-form .pos-summary-detail {
      overflow: hidden;
      color: var(--muted);
      font-size: 12px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #drink-order-form .pos-summary-total {
      color: var(--accent);
      font-size: 18px;
      font-variant-numeric: tabular-nums;
    }
    #drink-order-form .pos-submit { flex: none; min-height: 40px; padding: 8px 18px; }

    @media (prefers-reduced-motion: reduce) {
      #drink-order-form .pos-segment,
      #drink-order-form .pos-chevron { transition: none; }
    }
    .drink-order-note {
      max-width: 220px;
      margin-top: 2px;
      overflow: hidden;
      color: var(--muted);
      font-size: 12px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .drink-order-filters {
      display: grid;
      gap: 6px;
      margin-bottom: 10px;
      --filter-h: 34px;
    }
    .drink-filter-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .drink-filter-primary input[type="search"] {
      flex: 1;
      min-width: 0;
      height: var(--filter-h);
      padding: 6px 10px;
      font-size: 13px;
    }
    .drink-filter-secondary { justify-content: space-between; }
    .drink-filter-group { display: flex; gap: 6px; min-width: 0; }
    .drink-filter-group:first-child { flex: 1 1 auto; }
    .drink-filter-group select {
      flex: 1 1 0;
      width: auto;
      min-width: 0;
      max-width: 180px;
      height: var(--filter-h);
      padding: 4px 8px;
      font-size: 13px;
    }
    .drink-filter-check {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      padding: 0 10px;
      height: var(--filter-h);
      border: 1px solid var(--line);
      border-radius: 8px;
      color: var(--text);
      font-size: 13px;
      white-space: nowrap;
      cursor: pointer;
      user-select: none;
    }
    .drink-filter-check.is-checked {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 14%, transparent);
      font-weight: 650;
    }
    :root .drink-filter-check input[type="checkbox"] {
      width: 14px;
      height: 14px;
      margin: 0;
      accent-color: var(--accent);
      box-shadow: none;
    }
    /* Hide the browser's built-in clear (×) in the search box; Reset covers it. */
    .drink-filter-primary input[type="search"]::-webkit-search-cancel-button,
    .drink-filter-primary input[type="search"]::-webkit-search-decoration { -webkit-appearance: none; appearance: none; display: none; }
    /* Flat square icon buttons that sit right next to inputs: no neumorphic
       halo, so their edges stay crisp against the neighbouring field. */
    :root .drink-order-filters button.drink-order-filter-clear,
    :root #drink-order-form .pos-qty button {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--field);
      color: var(--text);
      box-shadow: none;
      transform: none;
    }
    :root .drink-order-filters button.drink-order-filter-clear:hover:not(:disabled),
    :root #drink-order-form .pos-qty button:hover {
      border-color: var(--accent);
      color: var(--accent);
      background: var(--field);
      transform: none;
    }
    :root .drink-order-filters button.drink-order-filter-clear:active:not(:disabled),
    :root #drink-order-form .pos-qty button:active {
      background: var(--hover);
      box-shadow: none;
    }
    :root .drink-order-filters button.drink-order-filter-clear {
      flex: none;
      display: grid;
      place-items: center;
      width: var(--filter-h);
      height: var(--filter-h);
      min-height: 0;
      padding: 0;
      font-size: 17px;
      line-height: 1;
    }
    /* Narrow: two even columns so no control is left alone on a row. */
    /* Filtered results strip: appears only while a filter is active. */
    .drink-filter-summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 14px;
      margin-bottom: 8px;
      padding: 7px 12px;
      border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
      border-left: 4px solid var(--accent);
      border-radius: 8px;
      background: color-mix(in srgb, var(--accent) 9%, transparent);
      font-size: 13px;
      animation: drink-filter-summary-in .18s ease-out;
    }
    .drink-filter-summary[hidden],
    .drink-filter-summary [hidden] { display: none; }
    .drink-filter-summary-label {
      color: var(--accent);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: .06em;
      text-transform: uppercase;
    }
    .drink-filter-summary-item { color: var(--muted); white-space: nowrap; }
    .drink-filter-summary-item strong {
      color: var(--text);
      font-size: 15px;
      font-variant-numeric: tabular-nums;
    }
    .drink-filter-summary-total {
      display: inline-flex;
      align-items: baseline;
      gap: 8px;
      margin-left: auto;
      white-space: nowrap;
    }
    .drink-filter-summary-total small { color: var(--muted); font-size: 11px; }
    .drink-filter-summary-total strong {
      color: var(--accent);
      font-size: 16px;
      font-variant-numeric: tabular-nums;
    }
    @keyframes drink-filter-summary-in {
      from { opacity: 0; transform: translateY(-3px); }
      to { opacity: 1; transform: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .drink-filter-summary { animation: none; }
    }
    .drink-order-table tr[hidden] { display: none; }
    .drink-order-empty td { padding: 18px 12px; text-align: center; }
    /* ---- Bill settlement: setup (left) + live result (right) ---- */
    .settle-layout {
      display: grid;
      grid-template-columns: minmax(340px, 5fr) minmax(0, 6fr);
      gap: 18px;
      align-items: start;
    }
    .settle-layout > .panel { margin-bottom: 0; min-width: 0; }
    .settle-title { margin: 0; font-size: 17px; }
    .settle-title .muted { font-weight: 500; }
    .settle-setup { display: grid; gap: 12px; }
    .settle-block { display: grid; gap: 8px; min-width: 0; }
    .settle-block + .settle-block { padding-top: 12px; border-top: 1px solid var(--line); }
    .settle-block-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
    }
    .settle-block-head h3 {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      font-size: 13px;
      font-weight: 750;
      letter-spacing: .02em;
    }
    .settle-count {
      display: inline-grid;
      place-items: center;
      min-width: 20px;
      height: 20px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--line);
      font-size: 11px;
      font-weight: 800;
    }
    .settle-hint { margin: 0; }

    /* Bill row */
    .settle-bill {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }
    .settle-bill-item {
      display: grid;
      gap: 3px;
      margin: 0;
      padding: 7px 9px;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: var(--card);
      min-width: 0;
    }
    .settle-bill-item > span { color: var(--muted); font-size: 11px; font-weight: 650; white-space: nowrap; }
    .settle-bill-item strong { font-size: 15px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .settle-bill-input { cursor: text; }
    .settle-bill-input:focus-within { border-color: var(--accent); }
    :root .settle-bill-input input {
      width: 100%;
      min-height: 0;
      padding: 0;
      border: 0;
      background: transparent;
      box-shadow: none;
      color: var(--text);
      font: inherit;
      font-size: 15px;
      font-weight: 700;
      outline: none;
    }
    /* Fee / discount boxes: square corners and inner left padding
       (specific enough to beat the theme's rounded field style). */
    :root[data-theme] .settle-layout .settle-bill-input input:not([type="checkbox"]),
    :root .settle-layout .settle-bill-input input {
      border-radius: 6px;
      padding: 3px 8px;
    }
    .settle-bill-final {
      border-color: color-mix(in srgb, var(--accent) 55%, transparent);
      background: color-mix(in srgb, var(--accent) 10%, var(--card));
    }
    .settle-bill-final strong { color: var(--accent); }

    /* Chips */
    .settle-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
    .settle-chip-wrap { position: relative; display: inline-flex; }
    .settle-chip-wrap.is-open { z-index: 15; }
    .settle-chip-wrap[draggable="true"] .settle-chip { cursor: grab; }
    .settle-chip-wrap.is-dragging { opacity: .4; }
    /* Not assigned: at most ~4 rows of chips, the rest scrolls inside. */
    .settle-pool .settle-chips {
      max-height: 150px;
      overflow-y: auto;
      padding: 2px 4px 2px 2px;
      align-content: flex-start;
    }
    .settle-chip-menu.is-fixed { position: fixed; z-index: 60; }
    /* Drop bar shown at the bottom of the screen while an order is dragged. */
    .settle-drop-bar {
      position: fixed;
      left: 50%;
      bottom: 18px;
      z-index: 70;
      display: flex;
      align-items: stretch;
      gap: 8px;
      max-width: calc(100vw - 24px);
      padding: 8px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--panel);
      box-shadow: 0 12px 32px #0006;
      transform: translateX(-50%);
      animation: shop-menu-in .14s ease;
    }
    .settle-drop-bar-label {
      align-self: center;
      padding: 0 4px;
      color: var(--muted);
      font-size: 12px;
      white-space: nowrap;
    }
    .settle-drop-bar-zone {
      display: grid;
      place-items: center;
      min-width: 84px;
      padding: 12px 14px;
      border: 2px dashed var(--line);
      border-radius: 10px;
      color: var(--text);
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
    }
    .settle-drop-bar-zone[data-team-color] {
      border-color: color-mix(in srgb, var(--team-color) 60%, var(--line));
      background: color-mix(in srgb, var(--team-color) 10%, var(--panel));
      color: var(--team-color);
    }
    .settle-drop-bar-zone[data-settle-drop="pool"] { color: var(--danger); }
    .settle-drop-bar-zone.is-drop-target {
      border-style: solid;
      border-color: var(--team-color, var(--danger));
      background: color-mix(in srgb, var(--team-color, var(--danger)) 22%, var(--panel));
    }
    .settle-setup [data-settle-drop].is-drop-target {
      outline: 2px dashed var(--accent);
      outline-offset: 2px;
      border-radius: 10px;
    }
    :root .settle-layout button.settle-chip,
    .settle-chip {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      min-height: 0;
      padding: 5px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--card);
      color: var(--text);
      font-size: 13px;
      font-weight: 650;
      box-shadow: none;
    }
    .settle-chip small { color: var(--muted); font-size: 11px; font-weight: 500; }
    .settle-chip small.settle-chip-item {
      max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    :root .settle-layout button.settle-chip:hover,
    :root .settle-layout .settle-chip-wrap.is-open button.settle-chip {
      border-color: var(--accent);
      transform: none;
      filter: none;
    }
    :root .settle-layout button.settle-chip.is-pool {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--danger) 55%, var(--line));
    }
    .settle-chip.is-guest {
      align-items: center;
      padding: 2px 3px 2px 10px;
      border-style: dashed;
      color: var(--muted);
    }
    :root .settle-layout button.settle-chip-x {
      display: grid;
      place-items: center;
      width: 22px;
      height: 22px;
      min-height: 0;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font-size: 10px;
      box-shadow: none;
    }
    :root .settle-layout button.settle-chip-x:hover { background: var(--hover); transform: none; }
    .settle-chip-menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      display: grid;
      min-width: 140px;
      gap: 2px;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
      box-shadow: 0 10px 24px #0005;
      animation: shop-menu-in .14s ease;
    }
    .settle-chip-menu-title {
      padding: 4px 8px 2px;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
    }
    :root .settle-layout .settle-chip-menu button {
      width: 100%;
      min-height: 0;
      padding: 6px 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      text-align: left;
      box-shadow: none;
    }
    :root .settle-layout .settle-chip-menu button:hover { background: var(--hover); transform: none; }
    :root .settle-layout .settle-chip-menu button.danger { color: var(--danger); }
    .settle-done { color: #2fa36b; font-size: 13px; font-weight: 650; }
    .settle-pool.has-people .settle-block-head h3 { color: var(--danger); }

    /* Small flat buttons: quick assign, team count, even split */
    .settle-quick { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; }
    :root .settle-layout .settle-quick button,
    :root .settle-layout .settle-team-count button,
    :root .settle-layout button.settle-even {
      min-height: 0;
      height: 28px;
      padding: 0 9px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--card);
      color: var(--text);
      font-size: 12px;
      font-weight: 700;
      box-shadow: none;
    }
    :root .settle-layout .settle-quick button:hover,
    :root .settle-layout .settle-team-count button:hover,
    :root .settle-layout button.settle-even:hover {
      border-color: var(--accent);
      transform: none;
    }
    .settle-team-count {
      display: inline-flex;
      gap: 2px;
      padding: 2px;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: var(--field);
    }
    :root .settle-layout .settle-team-count button { width: 30px; height: 26px; padding: 0; border: 0; background: transparent; }
    :root .settle-layout .settle-team-count button.active { background: var(--accent); color: var(--on-accent); }
    .settle-sum { margin-left: auto; font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums; }
    .settle-sum.ok { color: #2fa36b; }
    .settle-sum.bad { color: var(--danger); }

    /* Teams */
    .settle-teams { display: grid; gap: 8px; }
    .settle-team {
      display: grid;
      gap: 7px;
      padding: 9px 10px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--card);
    }
    .settle-team-head { display: flex; align-items: center; gap: 10px; }
    /* Team colours: the team box and the chips assigned to it share one hue. */
    .settle-layout, .settle-drop-bar {
      --team-c0: #3b82f6; --team-c1: #10b981; --team-c2: #f59e0b; --team-c3: #ec4899;
      --team-csep: #64748b;
    }
    :is(.settle-layout, .settle-drop-bar) [data-team-color="0"] { --team-color: var(--team-c0); }
    :is(.settle-layout, .settle-drop-bar) [data-team-color="1"] { --team-color: var(--team-c1); }
    :is(.settle-layout, .settle-drop-bar) [data-team-color="2"] { --team-color: var(--team-c2); }
    :is(.settle-layout, .settle-drop-bar) [data-team-color="3"] { --team-color: var(--team-c3); }
    :is(.settle-layout, .settle-drop-bar) [data-team-color="sep"] { --team-color: var(--team-csep); }
    .settle-team[data-team-color] {
      border-left: 4px solid var(--team-color);
      background: color-mix(in srgb, var(--team-color) 5%, var(--card));
    }
    .settle-team[data-team-color] .settle-team-head strong { color: var(--team-color); }
    :root .settle-layout button.settle-chip[data-team-color] {
      padding-left: 12px;
      border-color: color-mix(in srgb, var(--team-color) 45%, var(--line));
      background: color-mix(in srgb, var(--team-color) 13%, var(--card));
      box-shadow: inset 3px 0 0 var(--team-color);
    }
    :root .settle-layout button.settle-chip[data-team-color]:hover,
    :root .settle-layout .settle-chip-wrap.is-open button.settle-chip[data-team-color] {
      border-color: var(--team-color);
    }
    .settle-team-head strong { font-size: 13px; }
    .settle-team-meta { margin-left: auto; }
    .settle-pct {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      margin: 0;
      padding: 0 8px;
      height: 28px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--field);
      color: var(--muted);
      font-size: 12px;
    }
    .settle-pct:focus-within { border-color: var(--accent); }
    :root .settle-pct input {
      width: 52px;
      min-height: 0;
      padding: 0;
      border: 0;
      background: transparent;
      box-shadow: none;
      color: var(--text);
      font: inherit;
      font-size: 13px;
      font-weight: 750;
      text-align: right;
      outline: none;
    }
    :root .settle-layout input.settle-guest-input {
      flex: 1 1 140px;
      width: auto;
      min-width: 120px;
      min-height: 0;
      height: 30px;
      padding: 4px 8px;
      border: 1px dashed var(--line);
      border-radius: 8px;
      background: transparent;
      box-shadow: none;
      font-size: 12px;
    }
    :root .settle-layout input.settle-guest-input:focus { border-style: solid; border-color: var(--accent); }

    /* Result column */
    .settle-result {
      position: sticky;
      top: 12px;
      display: grid;
      gap: 12px;
      max-height: calc(100vh - 24px);
      overflow: auto;
    }
    .settle-result-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .settle-status {
      display: grid;
      gap: 4px;
      padding: 12px 14px;
      border: 1px solid color-mix(in srgb, var(--danger) 45%, transparent);
      border-left: 4px solid var(--danger);
      border-radius: 9px;
      background: color-mix(in srgb, var(--danger) 8%, transparent);
      font-size: 13px;
    }
    .settle-hero {
      display: grid;
      gap: 6px;
      padding: 12px 14px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--accent) 12%, var(--card));
      border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
    }
    .settle-hero-math { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
    .settle-hero-row { display: flex; flex-wrap: wrap; gap: 8px 28px; }
    .settle-hero-row div { display: grid; gap: 1px; }
    .settle-hero-row span { color: var(--muted); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
    .settle-hero-row strong { font-size: 22px; font-variant-numeric: tabular-nums; }
    .settle-hero-row strong.accent { color: var(--accent); }
    .settle-groups { display: grid; gap: 10px; }
    .settle-group { display: grid; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    .settle-group h3 {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      margin: 0;
      padding: 7px 12px;
      background: color-mix(in srgb, var(--accent) 10%, var(--panel));
      font-size: 13px;
    }
    .settle-group h3 small { color: var(--muted); font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .settle-line + .settle-line { border-top: 1px solid var(--line); }
    .settle-line summary {
      display: grid;
      grid-template-columns: minmax(70px, auto) minmax(0, 1fr) auto 14px;
      align-items: center;
      gap: 10px;
      padding: 7px 12px;
      cursor: pointer;
      list-style: none;
      font-size: 13px;
    }
    .settle-line summary::-webkit-details-marker { display: none; }
    .settle-line summary::after {
      content: "▸";
      color: var(--muted);
      font-size: 11px;
      transition: transform .15s ease;
    }
    .settle-line[open] summary::after { transform: rotate(90deg); }
    .settle-line summary:hover { background: var(--hover); }
    .settle-line-name { font-weight: 700; white-space: nowrap; }
    .settle-line-name em { font-size: 11px; font-style: normal; font-weight: 500; }
    .settle-line-items { overflow: hidden; color: var(--muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
    .settle-line-pay { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .settle-line-calc {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      padding: 4px 12px 10px;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .settle-line-calc span { display: grid; }
    .settle-line-calc i { color: var(--muted); font-size: 11px; font-style: normal; }
    .settle-explain {
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--card);
      font-size: 12px;
      color: var(--muted);
    }
    .settle-explain summary {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 9px 12px;
      border-radius: 10px;
      list-style: none;
      cursor: pointer;
      color: var(--text);
      font-size: 12.5px;
      font-weight: 650;
    }
    .settle-explain summary::-webkit-details-marker { display: none; }
    .settle-explain summary::after {
      content: "▸";
      margin-left: auto;
      color: var(--muted);
      font-size: 11px;
      transition: transform .15s ease;
    }
    .settle-explain[open] summary::after { transform: rotate(90deg); }
    .settle-explain summary:hover { background: var(--hover); }
    .settle-explain[open] summary { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
    .settle-explain-icon { flex: none; color: var(--accent); }
    .settle-explain-sub { color: var(--muted); font-weight: 500; }
    .settle-explain-body {
      display: grid;
      gap: 10px;
      padding: 10px 12px 12px;
      border-top: 1px solid var(--line);
    }
    .settle-explain p { margin: 0; line-height: 1.55; }
    .settle-explain-stats {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 6px;
      margin: 0;
    }
    .settle-explain-stats div {
      padding: 6px 8px;
      border-radius: 8px;
      background: var(--field);
    }
    .settle-explain-stats dt { font-size: 11px; }
    .settle-explain-stats dd {
      margin: 2px 0 0;
      color: var(--text);
      font-weight: 650;
      font-variant-numeric: tabular-nums;
    }
    .settle-explain-table-wrap { overflow-x: auto; }
    .settle-explain-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    .settle-explain-table th,
    .settle-explain-table td {
      padding: 5px 8px;
      border-bottom: 1px solid var(--line);
      text-align: right;
      white-space: nowrap;
    }
    :root .settle-explain-table th,
    :root[data-theme] .settle-explain-table th {
      background: transparent;
      color: var(--muted);
      text-transform: none;
      letter-spacing: normal;
      font-size: 11px;
      font-weight: 600;
    }
    :root .settle-explain-table tbody th,
    :root[data-theme] .settle-explain-table tbody th { text-align: left; color: var(--text); font-size: 12px; }
    .settle-explain-table td { color: var(--text); }
    .settle-explain-table tbody tr:last-child > * { border-bottom: 0; }
    .settle-mobile-bar { display: none; }

    @media (prefers-reduced-motion: reduce) {
      .settle-chip-menu, .settle-line summary::after { animation: none; transition: none; }
    }

    /* ---- Menu tab ---- */
    .panel.drink-menu-panel { padding-top: 0; }
    .menu-toolbar {
      position: sticky;
      top: 0;
      z-index: 6;
      display: grid;
      gap: 8px;
      margin: 0 -20px 10px;
      padding: 16px 20px 10px;
      border-bottom: 1px solid var(--line);
      border-radius: 16px 16px 0 0;
      background: var(--panel);
    }
    .menu-toolbar-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
    .menu-title { margin: 0; font-size: 17px; }
    .menu-title .muted { font-weight: 500; }
    .menu-actions { display: flex; gap: 6px; margin-left: auto; }
    :root .menu-actions button { min-height: 0; height: 34px; padding: 0 12px; font-size: 13px; }
    .menu-search {
      flex: 1 1 200px;
      min-width: 0;
      height: 34px;
      padding: 6px 10px;
      font-size: 13px;
    }
    .menu-search::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; display: none; }
    .menu-cats {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 2px;
      padding: 2px;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: var(--field);
    }
    :root .menu-cats button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 0;
      height: 28px;
      padding: 0 10px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--muted);
      font-size: 13px;
      font-weight: 650;
      box-shadow: none;
    }
    :root .menu-cats button:hover { color: var(--text); background: var(--hover); transform: none; }
    :root .menu-cats button.active { background: var(--accent); color: var(--on-accent); }
    .menu-cat-count {
      display: inline-grid;
      place-items: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: #0002;
      font-size: 11px;
      font-weight: 800;
    }
    .menu-hint { margin: 0; }

    .menu-table-wrap { overflow: visible; }
    .menu-table { width: 100%; min-width: 0; border-collapse: collapse; }
    .menu-col-price { width: 92px; }
    .menu-col-act { width: 64px; }
    .menu-group[hidden], .menu-empty[hidden], .menu-row[hidden] { display: none; }
    .menu-group-head th {
      position: static;
      padding: 12px 8px 6px;
      border-bottom: 1px solid var(--line);
      background: transparent;
      color: var(--muted);
      font-size: 11px;
      text-align: right;
    }
    .menu-group-head th:first-child { text-align: left; padding-left: 0; }
    :root .menu-table button.menu-group-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 0;
      padding: 2px 4px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font-size: 12px;
      font-weight: 800;
      letter-spacing: .06em;
      text-transform: uppercase;
      box-shadow: none;
    }
    :root .menu-table button.menu-group-toggle:hover { background: var(--hover); transform: none; }
    .menu-chevron { transition: transform .15s ease; }
    .menu-group.is-collapsed .menu-chevron { transform: rotate(-90deg); }
    .menu-group-count { color: var(--muted); font-weight: 700; }

    .menu-row td { padding: 3px 8px; border-bottom: 1px solid var(--line); }
    .menu-row:last-child td { border-bottom: 0; }
    .menu-name { position: relative; padding-left: 14px !important; }
    .menu-mark {
      position: absolute;
      left: 2px;
      top: 50%;
      width: 6px;
      height: 6px;
      margin-top: -3px;
      border-radius: 50%;
      background: transparent;
    }
    .menu-row.is-modified .menu-mark { background: var(--accent); }
    .menu-row.is-new .menu-mark { background: #2fa36b; }
    .menu-row.is-dup .menu-mark { background: var(--danger); }
    :root .menu-table .menu-name input,
    :root[data-theme] .menu-table .menu-name input:not([type="checkbox"]) {
      width: 100%;
      min-height: 0;
      height: 32px;
      padding: 4px 8px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      box-shadow: none;
      font-size: 13px;
      font-weight: 600;
    }
    :root .menu-table .menu-price input,
    :root[data-theme] .menu-table .menu-price input:not([type="checkbox"]) {
      width: 100%;
      min-height: 0;
      height: 32px;
      padding: 4px 8px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--field);
      box-shadow: none;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    :root .menu-table .menu-name input:hover:not(:disabled) { border-color: var(--line); }
    :root .menu-table .menu-name input:focus,
    :root .menu-table .menu-price input:focus { border-color: var(--accent); background: var(--field); }
    .menu-price input::placeholder { color: var(--muted); opacity: .6; }
    .menu-row.is-dup .menu-name input { color: var(--danger); }
    .menu-row.is-removed td { opacity: .5; }
    .menu-row.is-removed .menu-name input { text-decoration: line-through; }
    .menu-row.is-removed .menu-act { opacity: 1; }
    .menu-act { text-align: right; white-space: nowrap; }
    .menu-row-actions { position: relative; display: inline-flex; }
    .menu-row-actions.is-open { z-index: 12; }
    :root .menu-table button.menu-row-toggle,
    :root .menu-table button.menu-undo {
      min-height: 0;
      height: 28px;
      padding: 0 9px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--muted);
      font-size: 13px;
      box-shadow: none;
    }
    :root .menu-table button.menu-row-toggle { width: 30px; padding: 0; font-size: 16px; }
    :root .menu-table button.menu-row-toggle:hover,
    :root .menu-table .menu-row-actions.is-open button.menu-row-toggle { border-color: var(--line); color: var(--text); transform: none; }
    :root .menu-table button.menu-undo { border-color: var(--line); color: var(--accent); font-weight: 700; }
    :root .menu-table button.menu-undo:hover { border-color: var(--accent); transform: none; }
    .menu-row-menu {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      display: grid;
      min-width: 150px;
      gap: 2px;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
      box-shadow: 0 10px 24px #0005;
      animation: shop-menu-in .14s ease;
    }
    :root .menu-table .menu-row-menu button {
      width: 100%;
      min-height: 0;
      padding: 6px 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      text-align: left;
      box-shadow: none;
    }
    :root .menu-table .menu-row-menu button:hover { background: var(--hover); transform: none; }
    :root .menu-table .menu-row-menu button.danger { color: var(--danger); }
    .menu-empty td { padding: 20px 8px; text-align: center; }

    .menu-save-bar {
      position: sticky;
      bottom: 0;
      z-index: 6;
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px -20px -20px;
      padding: 10px 20px;
      border-top: 1px solid var(--line);
      border-radius: 0 0 16px 16px;
      background: var(--panel);
    }
    .menu-save-bar[hidden] { display: none; }
    .menu-save-status { display: inline-flex; align-items: center; gap: 8px; margin-right: auto; font-size: 13px; font-weight: 650; }
    .menu-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
    .menu-dup-warning { color: var(--danger); }
    :root .menu-save-bar button { min-height: 0; height: 34px; padding: 0 14px; font-size: 13px; }

    /* Phones: each item becomes a small card (name on top, prices below). */
    @media (prefers-reduced-motion: reduce) {
      .menu-chevron, .menu-row-menu { transition: none; animation: none; }
    }

    /* ---- Shops & Menu: shop list (left) + menu editor (right) ---- */
    .shops-menu-layout {
      display: grid;
      grid-template-columns: minmax(230px, 280px) minmax(0, 1fr);
      gap: 18px;
      align-items: start;
    }
    .shops-menu-layout > .panel { margin-bottom: 0; min-width: 0; }
    .panel.shop-rail {
      position: sticky;
      top: 12px;
      display: grid;
      align-content: start;
      gap: 10px;
      padding: 0 12px 14px;
      /* Never taller than the screen: long lists scroll inside the rail, so
         the last shops are always reachable while the rail is pinned. */
      max-height: calc(100vh - 24px);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .shop-rail-head {
      position: sticky;
      top: 0;
      z-index: 25;
      display: grid;
      gap: 8px;
      margin: 0 -12px;
      padding: 14px 12px 8px;
      background: var(--panel);
    }
    .shop-rail-head h2 { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 15px; }
    .shop-rail-search { height: 32px; padding: 5px 10px; font-size: 13px; }
    .shop-rail-search::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; display: none; }
    .drink-shop-grid.is-rail .drink-shop-card[hidden] { display: none; }

    /* Many shops: the selected one keeps its large image; the others become
       compact rows (small thumbnail + name) so ~10 fit on one screen. */
    :root .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) button.drink-shop-card-select {
      flex-direction: row;
      align-items: center;
      gap: 10px;
      padding: 6px;
    }
    .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) .drink-shop-card-media {
      flex: none;
      width: 44px;
      aspect-ratio: 1;
      border-radius: 8px;
    }
    .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) .drink-shop-card-initial { font-size: 18px; }
    .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) .drink-shop-card-body { padding: 0 62px 0 0; }
    :root .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) button.drink-shop-card-icon {
      top: 50%;
      margin-top: -13px;
      background: var(--hover);
      color: var(--text);
    }
    :root .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) button.drink-shop-card-icon:hover {
      background: var(--line);
    }
    .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) .drink-shop-menu { top: calc(50% + 16px); }
    .drink-shop-grid.is-rail.is-compact .drink-shop-card:not(.active) .drink-shop-card-overlay {
      top: calc(100% + 4px);
      bottom: auto;
      left: 0;
      right: 0;
    }
    .menu-empty-title { margin: 16px 0 6px; }

    .drink-shop-grid.is-rail { grid-template-columns: 1fr; gap: 8px; }
    .drink-shop-grid.is-rail .drink-shop-card { min-height: 0; }
    .drink-shop-grid.is-rail .drink-shop-card:hover { transform: none; }
    .drink-shop-grid.is-rail .drink-shop-card[draggable="true"] .drink-shop-card-select { cursor: grab; }
    .drink-shop-grid.is-rail .drink-shop-card.is-dragging { opacity: .4; }
    /* Image as a full-width banner on top so the photo is clearly visible;
       name and counts below. Photo / ⋯ buttons sit over the image. */
    .drink-shop-grid.is-rail .drink-shop-card-media { aspect-ratio: 16 / 8; }
    .drink-shop-grid.is-rail .drink-shop-card-initial { font-size: 34px; }
    .drink-shop-grid.is-rail .drink-shop-card-body { padding: 8px 10px 9px; }
    .drink-shop-grid.is-rail .drink-shop-card-name { font-size: 14px; }
    /* Each part stays on one line; if both don't fit they stack cleanly
       instead of breaking in the middle of "order(s)". */
    .drink-shop-grid.is-rail .drink-shop-card-meta {
      display: flex;
      flex-wrap: wrap;
      font-size: 11px;
      line-height: 1.35;
    }
    .drink-shop-grid.is-rail .drink-shop-card-meta > span { white-space: pre; }
    .drink-shop-grid.is-rail .drink-shop-card-badge { display: none; }
    :root .drink-shop-grid.is-rail button.drink-shop-card-add,
    .drink-shop-grid.is-rail .drink-shop-card-add {
      flex-direction: row;
      min-height: 52px;
      gap: 8px;
    }
    .drink-shop-grid.is-rail .drink-shop-card-plus { width: 28px; height: 28px; font-size: 18px; }
    .drink-shop-grid.is-rail .drink-shop-card-add.is-editing { flex-direction: column; min-height: 0; padding: 12px; }

    /* Narrow screens: shops above the menu, wrapping (no horizontal scroll, so
       card menus are never clipped). */

    .drink-order-counts {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 12px;
    }
    .drink-order-count {
      display: grid;
      gap: 2px;
      padding: 9px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--card);
    }
    .drink-order-count span { color: var(--muted); font-size: 12px; }
    .drink-order-count strong { font-size: 20px; font-variant-numeric: tabular-nums; }
    .drink-order-table { max-height: 62vh; }
    .drink-order-table thead th {
      position: sticky;
      top: 0;
      z-index: 1;
    }
    .drink-order-table table { min-width: 0; font-size: 13px; }
    .drink-order-table th,
    .drink-order-table td { padding: 6px 9px; line-height: 1.3; }
    .drink-order-table th { font-size: 11px; letter-spacing: .04em; }
    .drink-order-table td:nth-child(5) { white-space: normal; min-width: 90px; }
    .drink-order-table td:nth-child(4),
    .drink-order-table th:nth-child(4),
    .drink-order-table td:nth-child(6),
    .drink-order-table th:nth-child(6) { text-align: right; font-variant-numeric: tabular-nums; }
    .drink-order-remove {
      min-height: 0;
      width: 26px;
      height: 26px;
      padding: 0;
      font-size: 12px;
      line-height: 1;
    }
    .drink-order-no { color: var(--muted); font-variant-numeric: tabular-nums; width: 1%; }
    .drink-tab-pane[hidden] { display: none; }
    .drink-tab-pane.drink-tab-enter { animation: drink-tab-in .18s ease-out; }
    @keyframes drink-tab-in {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .drink-tab-pane.drink-tab-enter { animation: none; }
    }

    .drink-shop-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: 14px;
    }
    .drink-shop-card {
      position: relative;
      display: flex;
      flex-direction: column;
      min-height: 190px;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--card);
      overflow: visible;
      transition: border-color .2s ease, box-shadow .2s ease, transform .2s ease;
    }
    .drink-shop-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px #0003; }
    .drink-shop-card.active {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px var(--accent), 0 10px 24px #0003;
    }
    .drink-shop-card.menu-open,
    .drink-shop-card.has-overlay { z-index: 20; }
    .drink-shop-card.is-uploading { opacity: .6; pointer-events: none; }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-select {
      display: flex;
      flex: 1;
      flex-direction: column;
      width: 100%;
      padding: 0;
      border: 0;
      border-radius: 14px;
      background: transparent;
      color: var(--text);
      text-align: left;
      box-shadow: none;
      overflow: hidden;
    }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-select:hover,
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-select:active {
      filter: none;
      transform: none;
      box-shadow: none;
    }
    .drink-shop-card-select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .drink-shop-card-media {
      display: grid;
      place-items: center;
      width: 100%;
      aspect-ratio: 16 / 10;
      background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 35%, var(--panel)), var(--panel));
      overflow: hidden;
    }
    .drink-shop-card-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .drink-shop-card-initial {
      font-size: 46px;
      font-weight: 800;
      color: var(--accent);
      opacity: .85;
    }
    .drink-shop-card-body {
      display: grid;
      gap: 2px;
      padding: 10px 12px 12px;
      min-width: 0;
    }
    .drink-shop-card-name {
      font-weight: 750;
      font-size: 15px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .drink-shop-card.active .drink-shop-card-name { color: var(--accent); }
    .drink-shop-card-meta { color: var(--muted); font-size: 12px; }
    .drink-shop-card-badge {
      position: absolute;
      top: 10px;
      left: 10px;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--accent);
      color: var(--on-accent);
      font-size: 11px;
      font-weight: 800;
    }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-icon {
      position: absolute;
      top: 8px;
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      min-height: 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: #0008;
      color: #fff;
      font-size: 15px;
      line-height: 1;
      box-shadow: none;
      opacity: .35;
      transition: opacity .15s ease, background .15s ease;
    }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-icon svg { width: 14px; height: 14px; }
    /* Faded until the card is hovered or focused, or its menu is open. */
    :root .drink-shop-grid .drink-shop-card:hover button.drink-shop-card-icon,
    :root .drink-shop-grid .drink-shop-card:focus-within button.drink-shop-card-icon,
    :root .drink-shop-grid .drink-shop-card.menu-open button.drink-shop-card-icon { opacity: 1; }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-icon:hover {
      background: #000c;
      transform: none;
    }
    @media (hover: none) {
      :root .drink-shop-grid .drink-shop-card button.drink-shop-card-icon { opacity: .85; }
    }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-card-photo { right: 38px; }
    :root .drink-shop-grid .drink-shop-card button.drink-shop-menu-toggle { right: 8px; }

    /* Options menu: compact, square-ish items like the rest of the app's menus. */
    .drink-shop-card .drink-shop-menu {
      top: 38px;
      right: 8px;
      min-width: 132px;
      gap: 2px;
      padding: 4px;
      border-radius: 8px;
    }
    :root .drink-shop-grid .drink-shop-card .drink-shop-menu button {
      width: 100%;
      min-height: 0;
      padding: 6px 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      text-align: left;
      box-shadow: none;
    }
    :root .drink-shop-grid .drink-shop-card .drink-shop-menu button:hover {
      background: var(--hover);
      filter: none;
      transform: none;
    }
    :root .drink-shop-grid .drink-shop-card .drink-shop-menu button.danger { color: var(--danger); }
    :root .drink-shop-grid .drink-shop-card .drink-shop-menu button.danger:hover { background: var(--danger-bg); }
    .drink-shop-card .drink-shop-card-overlay {
      position: absolute;
      left: 8px;
      right: 8px;
      bottom: 8px;
      z-index: 3;
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 10px;
      border-radius: 10px;
      background: var(--panel);
      box-shadow: 0 10px 24px #0005;
    }
    .drink-shop-card .drink-shop-delete-confirm.drink-shop-card-overlay {
      border: 1px solid var(--danger);
      background: color-mix(in srgb, var(--danger) 12%, var(--panel));
    }
    .drink-shop-card .drink-shop-rename-form.drink-shop-card-overlay { flex-direction: column; }
    .drink-shop-card-overlay p { margin: 0; }
    .drink-shop-card-overlay input { width: 100%; }
    .drink-shop-card-form-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .drink-shop-card-form-actions button,
    .drink-shop-card-overlay .drink-shop-actions button { width: auto; flex: 1; }
    :root .drink-shop-grid button.drink-shop-card-add,
    .drink-shop-card-add {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 190px;
      border: 2px dashed var(--line);
      border-radius: 14px;
      background: transparent;
      color: var(--muted);
      font-weight: 700;
      box-shadow: none;
    }
    :root .drink-shop-grid button.drink-shop-card-add:hover {
      border-color: var(--accent);
      color: var(--accent);
      background: color-mix(in srgb, var(--accent) 6%, transparent);
      filter: none;
      transform: translateY(-2px);
    }
    .drink-shop-card-plus {
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      border: 2px dashed currentColor;
      border-radius: 50%;
      font-size: 30px;
      font-weight: 400;
      line-height: 1;
    }
    .drink-shop-card-add.is-editing {
      align-items: stretch;
      gap: 10px;
      padding: 16px;
      border-color: var(--accent);
      color: var(--text);
    }
    .drink-shop-card-add.is-editing label { color: var(--muted); font-size: 12px; }
    @media (prefers-reduced-motion: reduce) {
      .drink-shop-card,
      .drink-shop-card:hover,
      :root .drink-shop-grid button.drink-shop-card-add:hover { transition: none; transform: none; }
    }

    .drink-shop-controls {
      display: grid;
      gap: 12px;
      margin-bottom: 14px;
    }

    .drink-shop-list {
      display: grid;
      gap: 8px;
      padding: 0;
      margin: 0;
      list-style: none;
    }

    .drink-shop-list-item {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 8px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--card);
    }

    .drink-shop-list-item.active {
      border-color: var(--accent);
    }

    .drink-shop-select {
      flex: 1;
      width: auto;
      min-width: 0;
      text-align: left;
      background: transparent;
    }

    .drink-shop-select.active {
      color: var(--accent);
      font-weight: 700;
    }

    .drink-shop-menu-toggle {
      width: 40px;
      min-height: 38px;
      padding: 0;
      font-size: 22px;
      line-height: 1;
    }

    .drink-shop-menu {
      position: absolute;
      z-index: 2;
      top: calc(100% - 2px);
      right: 8px;
      display: grid;
      min-width: 140px;
      gap: 4px;
      padding: 6px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      box-shadow: 0 10px 24px #0008;
    }

    .drink-shop-menu button {
      width: 100%;
      text-align: left;
    }

    .drink-shop-rename-form {
      display: flex;
      flex: 1 0 100%;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .drink-shop-rename-form input {
      flex: 1 1 180px;
      width: auto;
    }

    .drink-shop-rename-form button { width: auto; }

    .drink-settlement-teams {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      margin: 14px 0;
    }


    .drink-settlement-team {
      min-width: 0;
      padding: 16px 18px 18px;
      border: 1px solid var(--line);
      border-radius: 14px;
    }

    .drink-settlement-team legend {
      float: left;
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 0 14px;
      padding: 0 0 12px;
      border-bottom: 1px solid var(--line);
      color: var(--text);
      font-size: 18px;
      font-weight: 700;
    }

    .drink-settlement-team legend + * { clear: both; }

    .team-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 12px;
      color: var(--accent);
      background: var(--panel);
      box-shadow:
        inset 3px 3px 6px var(--inset-shadow-dark, #0003),
        inset -3px -3px 6px var(--inset-shadow-light, #fff1);
    }

    .team-icon svg, .team-label svg {
      width: 20px;
      height: 20px;
      fill: currentColor;
    }

    .team-label {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .team-label svg { color: var(--accent); flex: none; }

    .team-main {
      display: grid;
      grid-template-columns: minmax(0, 120px) minmax(0, 1fr);
      gap: 0 18px;
      align-items: start;
    }

    .team-main > .field + .field {
      padding-left: 18px;
      border-left: 1px solid var(--line);
    }

    .team-percentage {
      display: flex;
      align-items: stretch;
    }

    .team-percentage input {
      min-width: 0;
      border-top-right-radius: 0;
      border-bottom-right-radius: 0;
    }

    .team-percentage span {
      display: grid;
      place-items: center;
      padding: 0 12px;
      color: var(--muted);
      font-weight: 600;
      border-radius: 0 8px 8px 0;
      background: var(--panel);
    }

    .team-extra { margin-top: 14px; }


    .drink-settlement-assigned-list {
      display: grid;
      gap: 6px;
      max-height: 180px;
      overflow-y: auto;
      margin: 8px 0 12px;
      padding-right: 4px;
    }

    .drink-settlement-assigned-person {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 9px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--field);
    }

    .drink-settlement-assigned-person button {
      width: auto;
      padding: 2px 8px;
    }

    .drink-settlement-picker {
      position: relative;
    }

    .drink-settlement-picker-toggle {
      width: 100%;
      background: var(--sea);
      border-color: var(--sea-light);
      text-align: left;
    }

    .drink-settlement-picker-options {
      position: absolute;
      z-index: 4;
      top: calc(100% + 4px);
      right: 0;
      left: 0;
      display: none;
      max-height: 180px;
      overflow-y: auto;
      padding: 5px;
      border: 1px solid var(--sea-light);
      border-radius: 8px;
      background: var(--menu);
      box-shadow: 0 10px 24px #0008;
      color-scheme: dark;
    }

    .drink-settlement-picker.is-open .drink-settlement-picker-options {
      display: grid;
    }

    .drink-settlement-picker-options button {
      width: 100%;
      border: 0;
      border-radius: 5px;
      background: transparent;
      text-align: left;
    }

    .drink-settlement-picker-options button:hover {
      background: var(--sea-light);
      color: #fff;
    }

    .drink-settlement-picker-options .muted {
      padding: 8px;
    }

    .drink-settlement-team textarea,
    #drink-settlement-form textarea {
      width: 100%;
      padding: 10px 11px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--field);
      color: var(--text);
      font: inherit;
      resize: vertical;
    }

    .drink-settlement-result {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 14px;
      margin-top: 18px;
    }

    .drink-settlement-result > div,
    .drink-settlement-result .table-wrap {
      min-width: 0;
      max-width: 100%;
    }

    .drink-settlement-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 8px;
    }

    .drink-settlement-summary > div,
    .drink-settlement-people > div {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding: 9px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
    }

    .drink-settlement-summary > div {
      flex-direction: column;
      color: var(--muted);
      font-size: 12px;
    }

    .drink-settlement-summary strong { color: var(--text); font-size: 15px; }
    .drink-settlement-people { display: grid; gap: 6px; }
    .drink-settlement-people strong { white-space: nowrap; }
    .drink-settlement-breakdown { min-width: 720px; }

    .drink-shop-add-form,
    .drink-shop-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
    }

    .drink-shop-add-form { align-items: flex-end; }
    .drink-shop-add-form .field { min-width: 220px; }
    .drink-shop-actions { width: 100%; align-items: flex-end; }
    .drink-shop-actions .field { flex: 1 1 220px; }
    .drink-shop-actions button,
    .drink-shop-add-form button { width: auto; }

    .drink-shop-delete-confirm {
      display: grid;
      gap: 12px;
      margin: 12px 0;
      padding: 14px;
      border: 1px solid var(--danger);
      border-radius: 10px;
      background: var(--danger-bg);
    }

    .checkbox-label {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      cursor: pointer;
    }

    .checkbox-label input {
      width: auto;
      margin-top: 5px;
    }

    .table-wrap {
      overflow: auto;
      border: 1px solid var(--line);
      border-radius: 11px;
    }

    table { width: 100%; border-collapse: collapse; min-width: 580px; }

    th, td {
      text-align: left;
      padding: 11px 13px;
      border-bottom: 1px solid var(--line);
      white-space: nowrap;
    }

    th {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: .06em;
      color: var(--muted);
      background: var(--th);
    }

    tr:last-child td { border-bottom: 0; }
    tbody tr:hover {     background: var(--hover-weak); }

    .tier {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 60px;
      padding: 4px 9px;
      border-radius: 20px;
      background: var(--sea);
      font-weight: 750;
    }

    .stars { color: var(--accent); letter-spacing: 1px; }
    .row-actions { display: flex; gap: 6px; }
    .row-actions button { padding: 6px 9px; font-size: 12px; }
    .user-actions {
      display: flex;
      gap: 6px;
      min-width: 0;
      flex-wrap: wrap;
      margin-top: 14px;
    }
    .user-actions button {
      min-width: 0;
      min-height: 36px;
      padding: 6px 8px;
      white-space: normal;
    }

    .users-grid {
      grid-template-columns: minmax(0, .8fr) minmax(0, 1.6fr);
      align-items: start;
    }

    .user-account-list {
      display: grid;
      gap: 12px;
    }

    .user-account-card {
      min-width: 0;
      padding: 14px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: linear-gradient(145deg, var(--panel-a), var(--panel-b));
    }

    .user-account-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .user-account-heading-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .user-account-heading h3 {
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }

    .user-account-status {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      gap: 7px;
      padding: 4px 9px;
      border-radius: 999px;
      background: var(--sea);
      color: var(--text);
      font-size: 12px;
      font-weight: 700;
    }

    .user-account-status::before {
      width: 8px;
      height: 8px;
      border: 1px solid currentColor;
      border-radius: 50%;
      background: #64748b;
      content: "";
    }

    .user-account-status.active::before {
      border-color: #16a34a;
      background: #22c55e;
      box-shadow: 0 0 0 2px rgb(34 197 94 / 16%), 0 0 9px rgb(34 197 94 / 55%);
    }

    .user-account-status.pending::before {
      border-color: #d97706;
      background: #f59e0b;
      box-shadow: 0 0 0 2px rgb(245 158 11 / 16%), 0 0 8px rgb(245 158 11 / 40%);
    }

    .user-account-details {
      display: grid;
      grid-template-columns: minmax(120px, .45fr) minmax(0, 1fr);
      align-items: end;
      gap: 12px;
      margin-top: 12px;
    }

    .user-account-flags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding-bottom: 2px;
    }

    .user-account-flag {
      padding: 4px 8px;
      border-radius: 7px;
      background: var(--card);
      color: var(--muted);
      font-size: 12px;
      overflow-wrap: anywhere;
    }

    .user-action-menu {
      position: relative;
    }

    .user-action-menu-trigger {
      display: grid;
      width: 36px;
      height: 36px;
      place-items: center;
      border: 1px solid var(--line);
      border-radius: 9px;
      background: var(--card);
      color: var(--text);
      cursor: pointer;
      font-size: 22px;
      font-weight: 700;
      line-height: 1;
      list-style: none;
    }

    .user-action-menu-trigger::-webkit-details-marker {
      display: none;
    }

    .user-action-menu-trigger:hover,
    .user-action-menu[open] .user-action-menu-trigger {
      border-color: var(--sea-light);
      background: var(--hover);
    }

    .user-action-menu .user-actions {
      position: absolute;
      z-index: 20;
      top: calc(100% + 6px);
      right: 0;
      display: grid;
      min-width: 180px;
      gap: 4px;
      margin: 0;
      padding: 6px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      box-shadow: 0 12px 30px var(--shadow);
    }

    .user-action-menu .user-actions button {
      width: 100%;
      text-align: left;
    }

    .user-action-menu .user-actions button.danger {
      color: var(--danger);
    }

    .empty { padding: 28px; text-align: center; color: var(--muted); }

    .notice {
      position: fixed;
      right: 20px;
      top: 18px;
      z-index: 120;
      max-width: min(420px, calc(100vw - 40px));
      padding: 13px 16px;
      border-radius: 11px;
      border: 1px solid var(--sea-light);
      background: var(--notice);
      box-shadow: 0 15px 40px #0007;
    }

    .notice.error { border-color: var(--danger); background: var(--notice-error); }
    .notice.success { border-color: var(--accent-2); background: var(--notice-success); }

    .section-grid, .team-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
    }

    .section-grid > *, .team-grid > * { min-width: 0; }

    .rank-cards {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }

    .rank-card, .team-box, .summary-rank {
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 13px;
      background: var(--card);
    }

    .rank-card b { display: block; font-size: 21px; }
    .rank-card span { color: var(--muted); font-size: 12px; }

    /* ---- Ranking: tick players, then edit them together ---- */
    .rk-bulk-bar {
      position: sticky; top: 8px; z-index: 5;
      display: grid; gap: 10px;
      margin: 0 0 12px; padding: 12px 14px;
      border: 1.5px dashed color-mix(in srgb, var(--accent) 60%, var(--line));
      border-radius: 12px;
      background: color-mix(in srgb, var(--accent) 7%, var(--panel));
      backdrop-filter: blur(6px);
    }
    .rk-bulk-top, .rk-bulk-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .rk-bulk-selected { margin-right: 4px; color: var(--accent); }
    :root[data-theme] .rk-bulk-bar button.rk-link {
      min-height: 0; padding: 3px 9px; font-size: 12px; font-weight: 700;
      border: 1px solid var(--line); background: var(--field); box-shadow: none;
    }
    :root[data-theme] .rk-bulk-bar button.rk-link:disabled { opacity: .45; }
    .rk-bulk-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
    .rk-bulk-form label { display: grid; gap: 4px; margin: 0; color: var(--muted); font-size: 12px; font-weight: 600; }
    .rk-bulk-pair { display: flex; gap: 4px; }
    :root[data-theme] .rk-bulk-form input:not([type="checkbox"]):not([type="radio"]),
    :root[data-theme] .rk-bulk-form select {
      width: 88px; min-height: 0; height: 34px; padding: 0 8px; border-radius: 8px; font-size: 13px;
    }
    :root[data-theme] .rk-bulk-form select[name="stars_op"] { width: 98px; }
    :root[data-theme] .rk-bulk-form button[type="submit"] {
      display: inline-flex; align-items: center; justify-content: center;
      height: 34px; min-height: 0; padding: 0 16px;
      line-height: 1; white-space: nowrap;
    }
    .rk-bulk-hint { flex: 1 1 260px; color: var(--muted); font-size: 12px; }
    .rk-bulk-count { font-size: 13px; font-weight: 700; color: var(--accent); }
    .rk-check { width: 34px; text-align: center; }
    .rk-check input { width: 16px; height: 16px; accent-color: var(--accent); cursor: pointer; }
    .rk-edit-row { cursor: pointer; }
    .rk-edit-row.is-selected td { background: color-mix(in srgb, var(--accent) 8%, transparent); }
    .rk-edit-row.is-changed td:first-child { box-shadow: inset 3px 0 0 var(--accent); }
    .rk-val { white-space: nowrap; font-size: 13px; }
    .rk-val.is-changed s { color: var(--muted); }
    .rk-val.is-changed b { color: var(--accent); }
    :root[data-theme] .rk-bulk button.rk-revert {
      min-height: 0; padding: 4px 10px; font-size: 12px; box-shadow: none;
      border: 1px solid var(--line); background: var(--field);
    }

    /* ---- Record match: card + saved matches on the right ---- */
    .rm-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 300px;
      gap: 18px;
      align-items: start;
    }
    .rm-layout > .panel { margin-bottom: 0; min-width: 0; }
    .rm-side {
      position: sticky; top: 12px;
      display: flex; flex-direction: column;
      max-height: calc(100vh - 24px);
      padding: 14px 12px 12px;
    }
    .rm-side-head { display: flex; align-items: center; gap: 8px; padding: 0 4px 10px; }
    .rm-side-head h2 { margin: 0; font-size: 16px; }
    .rm-side-count {
      padding: 1px 8px; border-radius: 99px;
      background: color-mix(in srgb, var(--accent) 14%, var(--card));
      color: var(--accent); font-size: 12px; font-weight: 700;
    }
    .rm-draft {
      display: grid; gap: 5px;
      margin: 0 4px 10px; padding: 10px 12px;
      border: 1.5px dashed color-mix(in srgb, var(--accent) 60%, var(--line));
      border-radius: 12px;
      background: color-mix(in srgb, var(--accent) 6%, var(--card));
      font-size: 12.5px;
    }
    .rm-draft:empty { display: none; }
    .rm-draft-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; }
    .rm-draft-badge {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 1px 8px; border-radius: 99px;
      background: var(--accent); color: var(--on-accent, #fff);
      font-size: 11px; font-weight: 700;
    }
    .rm-draft-badge i {
      width: 6px; height: 6px; border-radius: 50%; background: currentColor;
      animation: rm-draft-pulse 1.2s ease-in-out infinite;
    }
    @keyframes rm-draft-pulse { 50% { opacity: .25; } }
    .rm-draft-line { color: var(--muted); }
    .rm-draft-winners { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rm-draft-skip { color: #b91c1c; }
    .rm-draft-ranks { display: flex; align-items: center; gap: 4px; }
    .rm-draft-ranks span {
      display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px;
      border: 1px dashed var(--line); color: var(--muted); font-size: 11px; font-weight: 700;
    }
    .rm-draft-ranks span.is-filled { border: 1px solid var(--accent); background: var(--accent); color: var(--on-accent, #fff); }
    .rm-draft-ranks em { margin-left: 4px; color: var(--muted); font-style: normal; font-size: 11.5px; }
    @media (prefers-reduced-motion: reduce) { .rm-draft-badge i { animation: none; } }
    .rm-view[hidden], .rm-layout > .panel.rm[hidden] { display: none; }
    .rm-view { animation: rm-pane-in .25s ease; }
    .rm-view .rm-detail-head { padding: 0 0 8px; }
    .rm-view .rm-detail-pills { padding: 0 0 12px; }
    .rm-view .rm-detail-body { overflow: visible; padding: 14px 0 0; }
    .rm-view .rm-detail-foot { margin-top: 14px; padding: 12px 0 0; }
    :root[data-theme] .rm-view button.rm-view-back {
      min-height: 0; padding: 6px 14px; font-size: 13px; font-weight: 700;
    }
    .rm-view-empty { display: grid; justify-items: center; gap: 6px; padding: 48px 12px; text-align: center; }
    .rm-view-empty > span:first-child { font-size: 34px; }
    .rm-draft[data-action] { cursor: pointer; transition: border-color .15s, box-shadow .15s; }
    .rm-draft[data-action]:hover { border-color: var(--accent); }
    .rm-draft.is-active { border-style: solid; border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent); }
    /* Saved matches as tabs: the two panels keep a small gap; only the
       picked card bridges it and joins the left panel. */
      .rm-layout { --rm-gap: 18px; gap: var(--rm-gap); }
      :root .rm-layout > .panel.rm-side { z-index: 1; }
      /* The list reaches into the gap so the picked card can cross it
         (its scroll box would clip anything outside). */
      .rm-layout > .rm-side .rm-side-list {
        margin-left: calc(-12px - var(--rm-gap));
        padding-left: 0;
      }
      .rm-layout > .rm-side .rm-side-list > li { padding-left: calc(16px + var(--rm-gap)); }
      /* The picked card stays in place (its text does not move); a bridge on
         its left, in the same colour, reaches over to the left panel. */
      :root[data-theme] .rm-layout > .rm-side button.rm-side-card.active,
      :root[data-theme] .rm-layout > .rm-side button.rm-side-card.active:hover,
      .rm-layout > .rm-side .rm-draft.is-active {
        --rm-bridge: calc(16px + var(--rm-gap));
        position: relative;
        border: 1px solid var(--line);
        border-left-color: transparent;
        border-radius: 0 12px 12px 0;
        background: var(--panel);
        box-shadow: none;
      }
      /* The bridge is a curved neck across the gap: it flares with concave
         curves into the left panel and into the edge of the Saved matches
         panel. The curves on the Saved matches side carry its border line,
         which fades out towards the left panel. Inside the Saved matches
         panel the bridge runs straight to the picked card. */
      .rm-layout > .rm-side .rm-side-card.active::after,
      .rm-layout > .rm-side .rm-draft.is-active::after {
        --rm-n: 8px;
        --rm-faint: color-mix(in srgb, var(--line) 25%, transparent);
        content: ""; position: absolute;
        top: -1px; bottom: -1px;
        left: calc(-1px - var(--rm-bridge)); width: calc(var(--rm-bridge) + 2px);
        pointer-events: none;
        background:
          /* lines inside the Saved matches panel, joining the card's top/bottom */
          linear-gradient(var(--line), var(--line)) right top / calc(100% - var(--rm-gap)) 1px no-repeat,
          linear-gradient(var(--line), var(--line)) right bottom / calc(100% - var(--rm-gap)) 1px no-repeat,
          /* neck lines, fading towards the left panel */
          linear-gradient(to right, transparent, var(--rm-faint) 30%, var(--line)) left var(--rm-n) top var(--rm-n) / calc(var(--rm-gap) - 2 * var(--rm-n)) 1px no-repeat,
          linear-gradient(to right, transparent, var(--rm-faint) 30%, var(--line)) left var(--rm-n) bottom var(--rm-n) / calc(var(--rm-gap) - 2 * var(--rm-n)) 1px no-repeat,
          /* curves into the Saved matches panel edge, with its line */
          radial-gradient(circle at 0 0, transparent calc(var(--rm-n) - 1px), var(--line) calc(var(--rm-n) - .5px), var(--line) var(--rm-n), var(--panel) calc(var(--rm-n) + .5px)) left calc(var(--rm-gap) - var(--rm-n)) top 0 / var(--rm-n) var(--rm-n) no-repeat,
          radial-gradient(circle at 0 100%, transparent calc(var(--rm-n) - 1px), var(--line) calc(var(--rm-n) - .5px), var(--line) var(--rm-n), var(--panel) calc(var(--rm-n) + .5px)) left calc(var(--rm-gap) - var(--rm-n)) bottom 0 / var(--rm-n) var(--rm-n) no-repeat,
          /* curves into the left panel, no line */
          radial-gradient(circle at 100% 0, transparent calc(var(--rm-n) - .5px), var(--panel) calc(var(--rm-n) + .5px)) left top / var(--rm-n) var(--rm-n) no-repeat,
          radial-gradient(circle at 100% 100%, transparent calc(var(--rm-n) - .5px), var(--panel) calc(var(--rm-n) + .5px)) left bottom / var(--rm-n) var(--rm-n) no-repeat,
          /* fills: the neck, then the part inside the Saved matches panel */
          linear-gradient(var(--panel), var(--panel)) left center / var(--rm-gap) calc(100% - 2 * var(--rm-n)) no-repeat,
          linear-gradient(var(--panel), var(--panel)) right center / calc(100% - var(--rm-gap)) 100% no-repeat;
        transform-origin: right center;
        animation: rm-bridge-liquid .65s cubic-bezier(.3, 1.4, .5, 1) both;
      }
      /* Room above and below the list so the curves of the first/last card are not cut off. */
      .rm-layout > .rm-side .rm-side-list { padding-top: 14px; padding-bottom: 14px; margin-top: -12px; margin-bottom: -12px; overflow-x: hidden; }
      /* Liquid: the bridge stretches over the gap, overshoots a little,
         then settles at full height. */
      @keyframes rm-bridge-liquid {
        0%   { transform: scaleX(0) scaleY(.8); }
        55%  { transform: scaleX(1.06) scaleY(.85); }
        80%  { transform: scaleX(.98) scaleY(1); }
        100% { transform: none; }
      }
      @keyframes rm-marker-liquid {
        0%, 45% { transform: scaleY(0); opacity: 0; }
        70%     { transform: scaleY(1.25); opacity: 1; }
        85%     { transform: scaleY(.92); }
        100%    { transform: none; }
      }

      /* Accent marker where the bridge meets the left panel. */
      .rm-layout > .rm-side .rm-side-card.active::before,
      .rm-layout > .rm-side .rm-draft.is-active::before {
        content: ""; position: absolute; z-index: 1;
        left: calc(-1px - var(--rm-bridge)); top: 10px; bottom: 10px;
        width: 3px; border-radius: 0 3px 3px 0; background: var(--accent);
        animation: rm-marker-liquid .65s ease-out both;
      }
      @media (prefers-reduced-motion: reduce) {
        .rm-layout > .rm-side .rm-side-card.active::after,
        .rm-layout > .rm-side .rm-draft.is-active::after,
        .rm-layout > .rm-side .rm-side-card.active::before,
        .rm-layout > .rm-side .rm-draft.is-active::before { animation: none; }
      }
      .rm-layout > .rm-side .rm-side-card.active .rm-side-top strong { color: var(--accent); }
    
    .rm-side-tools { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 4px 10px; }
    :root[data-theme] .rm-side-tools button {
      min-height: 0; padding: 3px 9px; font-size: 11.5px; font-weight: 700;
      border: 1px solid var(--line); background: var(--field); box-shadow: none;
    }
    :root[data-theme] .rm-side-tools button.danger { color: var(--danger); background: var(--danger-bg); }
    .rm-layout-viewer { grid-template-columns: minmax(0, 1fr) minmax(300px, 420px); }
    .rm-detail-log {
      margin-top: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--card);
    }
    .rm-detail-log summary {
      display: flex; align-items: center; gap: 8px;
      padding: 9px 12px; cursor: pointer; font-size: 13px; font-weight: 700;
    }
    .rm-detail-log summary span {
      padding: 0 7px; border-radius: 99px; font-size: 11px;
      background: color-mix(in srgb, var(--accent) 14%, var(--card)); color: var(--accent);
    }
    .rm-detail-log ul { display: grid; gap: 2px; margin: 0; padding: 0 12px 10px; list-style: none; }
    .rm-detail-log li { padding: 4px 0; border-top: 1px dashed var(--line); font-size: 12.5px; }
    .rm-detail-log li span { margin-left: 6px; color: var(--muted); }
    .rm-detail-foot {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 20px; border-top: 1px solid var(--line);
    }
    .rm-detail-foot span { color: var(--muted); font-size: 12px; }
    .rm-side-list {
      display: grid; gap: 8px; margin: 0; padding: 2px 4px 4px; list-style: none;
      overflow-y: auto; min-height: 0;
    }
    :root .rm-side button.rm-side-card {
      display: grid; gap: 4px; width: 100%;
      min-height: 0; padding: 10px 12px;
      border: 1px solid var(--line); border-radius: 12px;
      background: var(--card); color: var(--text);
      box-shadow: none; transform: none;
      text-align: left; font-weight: 400;
      transition: border-color .15s, background .15s;
    }
    :root .rm-side button.rm-side-card:hover,
    :root .rm-side button.rm-side-card.active {
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 7%, var(--card));
      transform: none;
    }
    .rm-side-top { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
    .rm-side-top span { color: var(--muted); font-size: 12px; }
    .rm-side-winners {
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      font-size: 13px; font-weight: 600;
    }
    .rm-side-meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: var(--muted); font-size: 11.5px; }
    .rm-side-skip { padding: 0 6px; border: 1px solid var(--line); border-radius: 99px; }
    .rm-side-empty { margin: 4px; color: var(--muted); font-size: 13px; }

    .rm-detail {
      width: min(640px, calc(100vw - 32px)); max-width: none;
      max-height: min(85vh, 720px);
      padding: 0;
      border: 1px solid var(--line); border-radius: 16px;
      background: var(--panel); color: var(--text);
      box-shadow: 0 24px 70px #0008;
    }
    .rm-detail::backdrop { background: var(--scrim); backdrop-filter: blur(5px); }
    .rm-detail[open] { display: flex; flex-direction: column; overflow: hidden; }
    .rm-detail-head {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      padding: 16px 20px 8px;
    }
    .rm-detail-head h2 { margin: 0; font-size: 18px; }
    .rm-detail-sub { color: var(--muted); font-size: 13px; }
    :root .rm-detail button.rm-detail-close {
      flex: none; display: grid; place-items: center;
      width: 32px; height: 32px; min-height: 0; padding: 0;
      border: 1px solid var(--line); border-radius: 8px;
      background: var(--field); color: var(--text);
      box-shadow: none; transform: none; font-size: 14px; line-height: 1;
    }
    :root .rm-detail button.rm-detail-close:hover { border-color: var(--accent); color: var(--accent); transform: none; }
    .rm-detail-pills { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 20px 12px; border-bottom: 1px solid var(--line); }
    .rm-detail-pills { align-items: center; }
    .rm-detail-pills-label { color: var(--muted); font-size: 12px; font-weight: 600; margin-right: 2px; }
    .rm-detail-streak {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 3px 4px 3px 9px; border: 1px solid var(--line); border-radius: 99px;
      background: var(--field); font-size: 12px; font-weight: 600;
    }
    .rm-detail-streak b { padding: 1px 7px; border-radius: 99px; font-size: 11px; }
    .rm-detail-streak.is-on { border-color: color-mix(in srgb, #16a34a 45%, var(--line)); }
    .rm-detail-streak.is-on b { background: color-mix(in srgb, #16a34a 16%, var(--card)); color: #15803d; }
    .rm-detail-streak.is-off { color: var(--muted); border-style: dashed; }
    .rm-detail-streak.is-off b { background: color-mix(in srgb, #dc2626 13%, var(--card)); color: #b91c1c; }
    .rm-detail-body { overflow-y: auto; min-height: 0; padding: 14px 20px 18px; }
    .rm-detail-ranks { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
    .rm-detail-rank, .rm-detail-absent {
      padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--card);
    }
    .rm-detail-rank-1 { border-color: color-mix(in srgb, #f59e0b 60%, var(--line)); }
    .rm-detail-absent { margin-top: 10px; opacity: .85; }
    .rm-detail-rank h3, .rm-detail-absent h3 { margin: 0 0 6px; font-size: 14px; }
    .rm-detail-rank ul, .rm-detail-absent ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
    .rm-detail-rank li, .rm-detail-absent li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 13px; }
    .rm-detail-name { font-weight: 600; }
    .rm-detail-stars { color: var(--muted); font-size: 12px; }
    .rm-detail-up { color: #16a34a; font-size: 12px; font-weight: 700; }
    .rm-detail-down { color: #dc2626; font-size: 12px; font-weight: 700; }
    .rm-detail-note { margin: 12px 0 0; color: var(--muted); font-size: 12px; }

    /* ---- Record match card: step 1 settings, step 2 players ---- */
    .rm-card {
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--card);
      padding: 14px 16px 16px;
    }
    .rm-card-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      padding-bottom: 12px; margin-bottom: 14px; border-bottom: 1px solid var(--line);
    }
    .rm-card-head h2 { margin: 0; }
    .rm-steps { position: relative; display: flex; gap: 6px; margin: 0; padding: 0; list-style: none; }
    .rm-steps-pill {
      position: absolute; z-index: 1; top: 0; left: 0; width: 0; height: 0;
      pointer-events: none;
    }
    .rm-steps-pill svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .rm-steps-pill path { fill: none; stroke: var(--accent); stroke-width: 1; vector-effect: non-scaling-stroke; }
    .rm-steps:not(.has-pill) .rm-steps-pill { display: none; }
    /* With the moving pill, the buttons themselves keep the plain outline. */
    :root .rm .rm-steps.has-pill .rm-step.active button { border-color: var(--line); }
    :root .rm .rm-step button {
      display: inline-flex; align-items: center; gap: 7px;
      min-height: 0; padding: 5px 12px 5px 6px;
      border: 1px solid var(--line); border-radius: 99px;
      background: var(--field); color: var(--muted);
      box-shadow: none; transform: none; font-size: 12.5px; font-weight: 700;
    }
    .rm-step button span {
      display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%;
      background: var(--line); color: var(--text); font-size: 11px;
    }
    :root .rm .rm-step.active button { border-color: var(--accent); color: var(--text); }
    .rm-step.active button span { background: var(--accent); color: var(--on-accent); }
    .rm-step.done button span { background: color-mix(in srgb, var(--accent) 30%, var(--card)); }
    .rm-pane[hidden] { display: none; }
    .rm-pane { animation: rm-pane-in .25s ease; }
    @keyframes rm-pane-in { from { opacity: 0; transform: translateY(6px); } }

    .rm-settings {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
      margin: 6px 0 0; padding: 0; border: 0;
    }
    .rm-settings legend { margin-bottom: 8px; padding: 0; color: var(--muted); font-size: 13px; font-weight: 600; }
    .rm-setting {
      position: relative;
      display: flex; align-items: center; gap: 12px;
      margin: 0; padding: 12px 14px;
      border: 1px solid var(--line); border-radius: 12px;
      background: var(--field);
      cursor: pointer; user-select: none;
      transition: border-color .15s, background .15s, opacity .15s;
    }
    .rm-setting input { position: absolute; opacity: 0; pointer-events: none; }
    .rm-setting-icon { font-size: 22px; line-height: 1; }
    .rm-setting-text { display: grid; gap: 2px; min-width: 0; }
    .rm-setting-text strong { font-size: 14px; }
    .rm-setting-text small { color: var(--muted); font-size: 12px; line-height: 1.35; }
    .rm-switch {
      position: relative; flex: none; margin-left: auto;
      width: 38px; height: 22px; border-radius: 99px; background: var(--line);
      transition: background .2s;
    }
    .rm-switch::after {
      content: ""; position: absolute; top: 3px; left: 3px;
      width: 16px; height: 16px; border-radius: 50%; background: #fff;
      box-shadow: 0 1px 3px #0004; transition: transform .2s;
    }
    .rm-setting.is-checked {
      border-color: color-mix(in srgb, var(--accent) 55%, var(--line));
      background: color-mix(in srgb, var(--accent) 8%, var(--card));
    }
    .rm-setting.is-checked .rm-switch { background: var(--accent); }
    .rm-setting.is-checked .rm-switch::after { transform: translateX(16px); }
    .rm-setting:not(.is-checked) .rm-setting-icon { filter: grayscale(1); opacity: .5; }
    .rm-setting.is-focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .rm-settings-note { grid-column: 1 / -1; margin: 2px 0 0; }

    .rm-summary { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
    #match-settings-summary { display: inline-flex; flex-wrap: wrap; gap: 6px; }
    .rm-pill {
      padding: 3px 9px; border: 1px solid var(--line); border-radius: 99px;
      background: var(--field); font-size: 12px; font-weight: 600;
    }
    .rm-pill.is-off { opacity: .5; text-decoration: line-through; }
    :root .rm button.rm-link {
      min-height: 0; padding: 3px 6px; border: 0; background: transparent;
      color: var(--accent); box-shadow: none; transform: none; font-size: 12.5px; font-weight: 700;
    }
    .rm-summary .rm-import { margin-left: auto; }

    /* ---- Record match: pool of players + rank columns (podium) ---- */
    .rm {
      --rm-gold: #f59e0b;
      --tier-1: var(--rm-gold);
      --tier-2: var(--accent);
      --tier-3: color-mix(in srgb, var(--accent) 68%, var(--card));
      --tier-4: color-mix(in srgb, var(--accent) 44%, var(--card));
      --tier-5: color-mix(in srgb, var(--accent) 24%, var(--card));
    }
    .rm [data-tier="1"] { --tier-color: var(--tier-1); }
    .rm [data-tier="2"] { --tier-color: var(--tier-2); }
    .rm [data-tier="3"] { --tier-color: var(--tier-3); }
    .rm [data-tier="4"] { --tier-color: var(--tier-4); }
    .rm [data-tier="5"] { --tier-color: var(--tier-5); }
    .rm-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .rm-head h2 { margin: 0; }
    :root .rm button.rm-import {
      min-height: 0; padding: 6px 12px;
      border: 1px dashed var(--accent); border-radius: 8px;
      background: color-mix(in srgb, var(--accent) 8%, var(--field)); color: var(--accent);
      box-shadow: none; transform: none; font-size: 13px; font-weight: 700;
    }
    :root .rm button.rm-import:hover { background: color-mix(in srgb, var(--accent) 16%, var(--field)); }
    .rm-top { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px; margin-bottom: 10px; }
    .rm-field { display: grid; gap: 4px; margin: 0; }
    .rm-field > span { color: var(--muted); font-size: 12.5px; }
    .rm-field input[type="date"] { width: 190px; }
    .rm-count { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--line); border-radius: 9px; background: var(--field); }
    :root .rm .rm-count button {
      width: 38px; height: 32px; min-height: 0; padding: 0;
      border: 0; border-radius: 7px; background: transparent; color: var(--text);
      box-shadow: none; transform: none; font-weight: 700;
    }
    :root .rm .rm-count button.active { background: var(--accent); color: var(--on-accent); }

    .rm-board { display: grid; gap: 14px; }
    .rm-pool {
      display: grid; gap: 8px;
      padding: 12px;
      border: 1px solid var(--line); border-radius: 12px;
      background: var(--card);
      transition: border-color .15s, background .15s;
    }
    .rm-pool-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
    .rm-pool-head input[type="search"] { flex: 0 1 220px; min-width: 0; }
    .rm-count-badge {
      display: inline-grid; place-items: center; min-width: 22px; height: 20px; padding: 0 6px;
      border-radius: 99px; background: var(--field); color: var(--muted); font-size: 11.5px;
    }
    .rm-hint { margin-left: auto; color: var(--muted); font-size: 12px; }
    .rm-tier { display: flex; align-items: flex-start; gap: 10px; }
    .rm-tier-label {
      flex: none; display: inline-flex; align-items: center; gap: 5px; width: 34px; padding-top: 6px;
      color: var(--muted); font-size: 12px; font-weight: 700;
    }
    .rm-tier-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tier-color); }
    .rm-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .rm-chip {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 5px 11px;
      border: 1px solid color-mix(in srgb, var(--tier-color) 50%, var(--line));
      border-radius: 999px;
      background: color-mix(in srgb, var(--tier-color) 14%, var(--card));
      font-size: 13px; font-weight: 650;
      cursor: grab; user-select: none;
      transition: transform .12s, box-shadow .15s, border-color .15s;
    }
    .rm-chip:hover { transform: translateY(-1px); border-color: var(--tier-color); }
    .rm-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .rm-chip.is-selected {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 30%, transparent);
      animation: rm-pulse 1.1s ease-in-out infinite;
    }
    @keyframes rm-pulse { 50% { transform: translateY(-2px); } }
    .rm-badge { font-size: 11px; font-weight: 700; color: var(--muted); }
    .rm-badge.rm-fire { color: #ea580c; }
    .rm-badge.rm-warn { color: var(--danger); }
    .is-dragging { opacity: .4; }
    .rm-all-done { margin: 0; color: var(--muted); font-size: 13px; }

    .rm-podium { display: grid; gap: 10px; }
    .rm-podium-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .rm-podium-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    /* Four ranks sit as 2 × 2, so each one stays wide enough for its rows. */
    .rm-podium-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .rm-rank {
      display: flex; flex-direction: column; min-height: 150px;
      border: 1px solid var(--line); border-radius: 12px;
      background: var(--card);
      transition: border-color .15s, background .15s, transform .15s;
    }
    .rm-rank-1 { border-color: color-mix(in srgb, var(--rm-gold) 55%, var(--line)); }
    .rm-rank.is-target { cursor: pointer; border-style: dashed; border-color: var(--accent); }
    .rm-rank.is-target:hover { background: color-mix(in srgb, var(--accent) 8%, var(--card)); }
    .rm-drop-over {
      border-color: var(--accent) !important;
      background: color-mix(in srgb, var(--accent) 12%, var(--card)) !important;
      transform: scale(1.01);
    }
    .rm-rank-head {
      display: flex; align-items: center; gap: 6px;
      padding: 8px 8px 7px 10px;
      border-bottom: 1px solid var(--line);
    }
    .rm-rank-1 .rm-rank-head { background: color-mix(in srgb, var(--rm-gold) 14%, var(--card)); border-radius: 11px 11px 0 0; }
    .rm-medal { font-size: 17px; line-height: 1; min-width: 18px; text-align: center; color: var(--muted); font-weight: 800; }
    .rm-rank-head strong { font-size: 13.5px; }
    .rm-delta { padding: 1px 7px; border-radius: 99px; background: var(--field); color: var(--muted); font-size: 11.5px; font-weight: 700; }
    .rm-delta.up { background: color-mix(in srgb, var(--accent) 16%, var(--card)); color: var(--accent); }
    .rm-delta.down { background: color-mix(in srgb, var(--danger) 14%, var(--card)); color: var(--danger); }
    .rm-rank-move { margin-left: auto; display: inline-flex; gap: 2px; }
    :root .rm .rm-rank-move button {
      width: 22px; height: 22px; min-height: 0; padding: 0;
      border: 1px solid var(--line); border-radius: 6px;
      background: var(--field); color: var(--muted);
      box-shadow: none; transform: none; font-size: 9px;
    }
    :root .rm .rm-rank-move button:hover:not(:disabled) { color: var(--accent); border-color: var(--accent); }
    .rm-rank-list { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 4px; flex: 1; margin: 0; padding: 8px; list-style: none; }
    .rm-empty {
      display: grid; place-items: center; min-height: 80px;
      border: 2px dashed var(--line); border-radius: 9px;
      color: var(--muted); font-size: 12px;
    }
    .rm-row {
      display: flex; align-items: center; gap: 6px;
      padding: 4px 4px 4px 8px;
      border: 1px solid var(--line);
      border-left: 3px solid var(--tier-color);
      border-radius: 7px;
      background: var(--card);
      font-size: 12.5px;
      cursor: grab;
    }
    .rm-row:not([data-tier="1"]) { border-left-color: var(--accent); }
    /* Only the name shrinks (with an ellipsis), so a long row stays inside its rank. */
    .rm-row { min-width: 0; }
    .rm-row > :not(.rm-row-name) { flex: none; }
    .rm-row.is-new { animation: rm-in .35s cubic-bezier(.2, .9, .3, 1.3); }
    @keyframes rm-in { from { opacity: 0; transform: translateY(-10px) scale(.92); } }
    .rm-row-name { font-weight: 700; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rm-row-stars { margin-left: auto; color: var(--muted); font-size: 11.5px; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .rm-row-stars b { color: var(--text); }
    .rm-tier-change { padding: 0 5px; border-radius: 99px; font-size: 10.5px; font-weight: 800; white-space: nowrap; }
    .rm-tier-change.up {
      background: color-mix(in srgb, var(--rm-gold) 22%, var(--card)); color: #b45309;
      animation: rm-glow 1.6s ease-in-out infinite;
    }
    .rm-tier-change.down { background: color-mix(in srgb, var(--danger) 14%, var(--card)); color: var(--danger); }
    .rm-tier-change.bonus { background: color-mix(in srgb, var(--accent) 14%, var(--card)); color: var(--accent); }
    @keyframes rm-glow { 50% { box-shadow: 0 0 8px color-mix(in srgb, var(--rm-gold) 70%, transparent); } }
    :root .rm button.rm-row-x {
      flex: none; width: 20px; height: 20px; min-height: 0; padding: 0;
      border: 0; border-radius: 5px; background: transparent; color: var(--muted);
      box-shadow: none; transform: none; font-size: 10px;
    }
    :root .rm button.rm-row-x:hover { background: var(--hover); color: var(--danger); }

    .rm-bar {
      position: sticky; bottom: 12px; z-index: 4;
      display: flex; align-items: center; gap: 10px;
      margin-top: 14px; padding: 10px 12px;
      border: 1px solid var(--line); border-radius: 12px;
      background: var(--panel); box-shadow: 0 8px 22px #0002;
    }
    .rm-status { margin-right: auto; color: var(--muted); font-size: 13px; }
    .rm-status b { color: var(--text); }
    .rm-missing { color: var(--danger); }
    .rm-ready { color: var(--accent); font-weight: 700; }

    .rm-celebrate {
      position: fixed; inset: 0; z-index: 200;
      display: grid; place-items: center;
      background: color-mix(in srgb, #000 45%, transparent);
      animation: rm-fade .2s ease;
      cursor: pointer;
    }
    .rm-celebrate.is-leaving { opacity: 0; transition: opacity .25s; }
    @keyframes rm-fade { from { opacity: 0; } }
    .rm-celebrate-card {
      display: grid; justify-items: center; gap: 6px;
      min-width: min(360px, 90vw); padding: 26px 30px;
      border-radius: 18px; background: var(--panel); color: var(--text);
      box-shadow: 0 24px 60px #0007; text-align: center;
      animation: rm-pop .45s cubic-bezier(.2, .9, .3, 1.4);
    }
    @keyframes rm-pop { from { opacity: 0; transform: translateY(20px) scale(.85); } }
    .rm-celebrate-trophy { font-size: 54px; line-height: 1; animation: rm-bounce 1s ease-in-out infinite; }
    @keyframes rm-bounce { 50% { transform: translateY(-8px) rotate(-6deg); } }
    .rm-celebrate-card h2 { margin: 0; color: var(--rm-gold, #f59e0b); }
    .rm-celebrate-names { margin: 0; font-size: 20px; font-weight: 800; }
    .rm-celebrate-promo { margin: 4px 0 0; font-size: 13px; }
    .rm-celebrate-confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
    .rm-celebrate-confetti i {
      position: absolute; top: -14px; width: 8px; height: 12px; border-radius: 2px; opacity: 0;
      animation: rm-confetti 1.6s ease-in forwards;
    }
    @keyframes rm-confetti {
      0% { opacity: 1; transform: translate(0, 0) rotate(0); }
      100% { opacity: 0; transform: translate(var(--rm-x), 100vh) rotate(var(--rm-r)); }
    }

    @media (prefers-reduced-motion: reduce) {
      .rm-chip.is-selected, .rm-row.is-new, .rm-tier-change.up,
      .rm-celebrate-card, .rm-celebrate-trophy { animation: none; }
    }

    /* Record match: which streaks this match counts toward. */
    .match-streaks {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 10px;
      margin: 4px 0 14px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
    }
    .match-streaks legend { padding: 0 6px; color: var(--muted); font-size: 12.5px; }
    .match-streak-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      padding: 5px 11px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--field);
      font-size: 13px;
      cursor: pointer;
      user-select: none;
    }
    .match-streak-toggle input { width: auto; margin: 0; }
    .match-streak-toggle:not(.is-checked) { opacity: .55; text-decoration: line-through; }
    .match-streak-skipped { margin-left: 6px; }

    /* ---- Random teams: players (left) + teams (right) ---- */
    .rt-layout {
      /* One hue (the theme accent) in darker/lighter shades; only Tier 1 is gold. */
      --rt-gold: #f59e0b;
      /* Every team uses the same accent colour: no lighter/darker shades
         telling the teams apart (their names do that). */
      --team-c0: var(--accent);
      --team-c1: var(--accent);
      --team-c2: var(--accent);
      --team-c3: var(--accent);
      /* Tier 1 is gold; every other tier uses the same accent colour. */
      --tier-1: var(--rt-gold);
      --tier-2: var(--accent);
      --tier-3: var(--accent);
      --tier-4: var(--accent);
      --tier-5: var(--accent);
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
      gap: 18px;
      align-items: start;
    }
    .rt-layout [data-team-color="0"] { --team-color: var(--team-c0); }
    .rt-layout [data-team-color="1"] { --team-color: var(--team-c1); }
    .rt-layout [data-team-color="2"] { --team-color: var(--team-c2); }
    .rt-layout [data-team-color="3"] { --team-color: var(--team-c3); }
    .rt-layout [data-tier="1"] { --tier-color: var(--tier-1); }
    .rt-layout [data-tier="2"] { --tier-color: var(--tier-2); }
    .rt-layout [data-tier="3"] { --tier-color: var(--tier-3); }
    .rt-layout [data-tier="4"] { --tier-color: var(--tier-4); }
    .rt-layout [data-tier="5"] { --tier-color: var(--tier-5); }
    .rt-layout .panel { margin: 0; }
    .rt-setup { display: flex; flex-direction: column; gap: 12px; }
    .rt-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .rt-head h2 { margin: 0; }
    .rt-selected { color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
    .rt-tools { display: flex; align-items: center; gap: 10px; }
    .rt-tools input[type="search"] { flex: 1 1 auto; min-width: 0; }
    .rt-check {
      display: inline-flex; align-items: center; gap: 6px;
      margin: 0; color: var(--muted); font-size: 13px; cursor: pointer; white-space: nowrap;
    }
    .rt-check input { width: auto; margin: 0; }
    .rt-tiers { display: grid; gap: 12px; }
    .rt-tier-head { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; }
    .rt-tier-head strong { font-size: 13px; }
    .rt-tier-all { margin-left: auto; font-size: 12px; }
    .rt-tier-dot {
      flex: none; width: 9px; height: 9px; border-radius: 50%;
      background: var(--tier-color, var(--muted));
    }
    .rt-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .rt-chip {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin: 0;
      padding: 5px 11px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--field);
      color: var(--muted);
      font-size: 13px;
      cursor: pointer;
      user-select: none;
      transition: background .15s, border-color .15s, color .15s, transform .12s;
    }
    .rt-chip:hover { border-color: var(--tier-color, var(--accent)); }
    .rt-chip:active { transform: scale(.96); }
    .rt-chip input { position: absolute; opacity: 0; pointer-events: none; width: 1px; height: 1px; }
    .rt-chip-name { font-weight: 650; text-decoration: line-through; text-decoration-color: transparent; }
    .rt-tier[data-tier] .rt-chip.is-selected {
      border-color: color-mix(in srgb, var(--tier-color) 75%, var(--line));
      background: color-mix(in srgb, var(--tier-color) 30%, var(--card));
      color: var(--text);
    }
    .rt-chip:not(.is-selected) { opacity: .6; }
    .rt-chip:not(.is-selected) .rt-chip-name { text-decoration-color: currentColor; }
    .rt-chip.is-focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .rt-fire {
      display: inline-flex; align-items: center; gap: 1px;
      color: #ea580c; font-size: 11px; font-weight: 700; line-height: 1;
    }
    .rt-fire small { font-size: 10px; font-weight: 700; }
    .rt-flame {
      display: inline-block;
      font-size: 12px;
      transform-origin: 50% 90%;
      animation: rt-flame 1.1s ease-in-out infinite alternate;
    }
    .rt-bottom {
      display: inline-flex; align-items: center; gap: 1px;
      color: var(--muted); font-size: 11px; font-weight: 700; line-height: 1;
    }
    .rt-bottom small { font-size: 10px; font-weight: 700; }
    .rt-sink {
      display: inline-block;
      font-size: 12px;
      transform-origin: 50% 90%;
      animation: rt-wilt 3s ease-in-out infinite;
    }
    /* The rose head slowly droops, then lifts a little, as if wilting. */
    @keyframes rt-wilt {
      0%, 100% { transform: rotate(-4deg); filter: saturate(.85); }
      55% { transform: rotate(14deg) translateY(1px); filter: saturate(.55) brightness(.95); }
    }
    /* Losing streak: faded, dusty-rose tint and a slow sad droop. */
    .rt-chip.is-losing,
    .rt-tier[data-tier] .rt-chip.is-losing.is-selected,
    .rt-member.is-losing {
      position: relative;
      border-color: color-mix(in srgb, #9c5b6a 60%, var(--line));
    }
    .rt-member.is-losing { border-left-color: var(--tier-color, var(--line)); }
    .rt-chip.is-losing { animation: rt-droop 3.6s ease-in-out infinite; }
    /* A petal drops from the 🥀 and drifts down (above Tier 1's shine). */
    .rt-bottom { position: relative; }
    .rt-bottom::before {
      content: "";
      position: absolute;
      top: 6px;
      left: 7px;
      z-index: 1;
      width: 4px;
      height: 5px;
      border-radius: 70% 0 70% 0;
      background: #a8475c;
      opacity: 0;
      pointer-events: none;
      animation: rt-petal 3s ease-in infinite;
    }
    @keyframes rt-droop {
      0%, 70%, 100% { transform: none; }
      80% { transform: translateY(1px) rotate(-1.5deg); }
      90% { transform: translateY(1px) rotate(1.5deg); }
    }
    @keyframes rt-petal {
      0%, 45% { opacity: 0; transform: translate(0, 0) rotate(0deg); }
      55% { opacity: .9; }
      100% { opacity: 0; transform: translate(5px, 9px) rotate(140deg); }
    }
    @keyframes rt-flame {
      0% { transform: scale(1) rotate(-4deg); filter: drop-shadow(0 0 1px #f97316aa); }
      35% { transform: scale(1.12, 1.2) rotate(3deg); filter: drop-shadow(0 0 3px #f97316cc); }
      70% { transform: scale(.95, 1.05) rotate(-2deg); filter: drop-shadow(0 0 2px #fb923caa); }
      100% { transform: scale(1.08, 1.14) rotate(4deg); filter: drop-shadow(0 0 4px #f97316); }
    }

    .rt-bar {
      position: sticky;
      bottom: 12px;
      z-index: 4;
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 4px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: var(--panel);
      box-shadow: 0 8px 22px #0002;
    }
    .rt-count { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--line); border-radius: 9px; background: var(--field); }
    :root .rt-layout .rt-count button {
      width: 34px; height: 28px; min-height: 0; padding: 0;
      border: 0; border-radius: 7px; background: transparent; color: var(--text);
      box-shadow: none; transform: none; font-weight: 700;
    }
    :root .rt-layout .rt-count button.active { background: var(--accent); color: var(--on-accent); }
    .rt-roll { margin-left: auto; display: inline-flex; align-items: center; gap: 8px; }
    .rt-dice { display: inline-block; font-size: 18px; line-height: 1; transition: transform .2s; }
    .rt-roll:hover .rt-dice { transform: rotate(-18deg) scale(1.1); }
    .rt-roll.is-rolling .rt-dice { animation: rt-shake .55s ease-in-out; }
    @keyframes rt-shake {
      0% { transform: rotate(0) scale(1); }
      20% { transform: rotate(-35deg) scale(1.25); }
      40% { transform: rotate(40deg) scale(1.1); }
      60% { transform: rotate(-25deg) scale(1.2); }
      80% { transform: rotate(15deg) scale(1.05); }
      100% { transform: rotate(0) scale(1); }
    }

    .rt-result { position: sticky; top: 12px; }
    .rt-actions { display: inline-flex; gap: 6px; }
    :root .rt-layout .rt-actions button {
      min-height: 0; padding: 5px 10px;
      border: 1px solid var(--line); border-radius: 8px;
      background: var(--field); color: var(--text);
      box-shadow: none; transform: none; font-size: 12.5px;
    }
    :root .rt-layout .rt-actions button:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
    .rt-results { position: relative; margin-top: 12px; }

    .rt-empty {
      display: grid; justify-items: center; gap: 6px;
      padding: 38px 12px; text-align: center;
      border: 2px dashed var(--line); border-radius: 14px;
    }
    .rt-empty-dice { font-size: 46px; animation: rt-float 2.6s ease-in-out infinite; }
    @keyframes rt-float {
      0%, 100% { transform: translateY(0) rotate(-8deg); }
      50% { transform: translateY(-8px) rotate(8deg); }
    }

    .rt-balance {
      display: grid; gap: 8px;
      padding: 12px 14px; margin-bottom: 14px;
      border: 1px solid var(--line); border-radius: 12px; background: var(--card);
    }
    .rt-balance-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
    .rt-tone-great .rt-balance-head strong { color: var(--accent); }
    .rt-tone-ok .rt-balance-head strong { color: var(--text); }
    .rt-tone-warn .rt-balance-head strong { color: var(--danger); }
    .rt-balance-bars { display: grid; gap: 5px; }
    .rt-balance-row {
      display: grid; grid-template-columns: minmax(70px, 120px) 1fr auto;
      align-items: center; gap: 10px; font-size: 12.5px;
    }
    .rt-balance-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rt-balance-track { height: 8px; border-radius: 99px; background: var(--field); overflow: hidden; }
    .rt-balance-fill {
      /* Same colour for every team: the bar length shows the points, not a shade. */
      display: block; height: 100%; border-radius: inherit; background: var(--accent);
      animation: rt-grow .7s cubic-bezier(.2, .8, .2, 1);
      transform-origin: left;
    }
    @keyframes rt-grow { from { transform: scaleX(0); } }
    .rt-balance-points { font-weight: 700; font-variant-numeric: tabular-nums; }
    .rt-balance-note { margin: 0; }

    /* Compact team cards: all teams side by side so one screenshot holds them. */
    /* At most two team cards per row: 3-4 teams wrap to a second row, so names have room. */
    .rt-teams { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .rt-team {
      overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--team-color) 35%, var(--line));
      border-radius: 12px;
      background: color-mix(in srgb, var(--team-color) 6%, var(--card));
    }
    .rt-team-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 6px;
      padding: 5px 7px 4px 9px;
      border-top: 3px solid var(--team-color);
      background: color-mix(in srgb, var(--team-color) 14%, var(--card));
    }
    :root .rt-layout button.rt-team-name {
      display: inline-flex; align-items: baseline; gap: 5px; min-width: 0;
      min-height: 0; padding: 1px 4px; margin-left: -4px;
      border: 1px solid transparent; border-radius: 6px;
      background: transparent; color: var(--text);
      box-shadow: none; transform: none; cursor: text;
      font-size: 13px; font-weight: 800;
    }
    :root .rt-layout button.rt-team-name:hover { border-color: var(--line); background: var(--hover); }
    .rt-team-name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rt-pencil { color: var(--muted); font-size: 12px; opacity: 0; transition: opacity .12s; }
    .rt-team-name:hover .rt-pencil { opacity: 1; }
    :root .rt-layout input.rt-team-name-edit,
    :root[data-theme] .rt-layout .rt-team input.rt-team-name-edit {
      width: min(180px, 100%); height: 28px; min-height: 0; padding: 2px 8px;
      border: 1px solid var(--team-color); border-radius: 6px;
      background: var(--field); color: var(--text); box-shadow: none;
      font-size: 14px; font-weight: 700;
    }
    .rt-team-meta { flex: none; color: var(--muted); font-size: 11px; }
    .rt-team-meta strong { color: var(--team-color); font-size: 13px; }
    /* Room between chips so their glows and borders don't run together. */
    .rt-members { display: grid; gap: 5px; margin: 0; padding: 7px; list-style: none; }
    .rt-member {
      display: flex; align-items: center; gap: 5px;
      padding: 4px 8px;
      border: 1px solid var(--line);
      border-left: 3px solid var(--tier-color, var(--line));
      border-radius: 6px;
      background: color-mix(in srgb, var(--tier-color, transparent) 18%, var(--card));
      font-size: 12px;
      line-height: 1.35;
    }
    .rt-member[draggable="true"] { cursor: grab; }
    .rt-member.rt-dragging { opacity: .35; }
    .rt-is-dragging .rt-team { transition: box-shadow .15s, border-color .15s; }
    .rt-team.rt-drop-over {
      border-color: var(--team-color);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--team-color) 45%, transparent);
    }
    .rt-member.rt-swap-over { outline: 2px dashed var(--team-color, var(--accent)); outline-offset: 1px; }
    .rt-member.rt-moved { animation: rt-moved 1s ease; }
    @keyframes rt-moved {
      0% { background: color-mix(in srgb, var(--accent) 30%, var(--card)); transform: scale(1.04); }
      100% { background: var(--card); transform: none; }
    }
    .rt-manual { color: var(--accent); font-weight: 700; }
    @media (prefers-reduced-motion: reduce) { .rt-member.rt-moved { animation: none; } }
    .rt-member-name { font-weight: 650; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rt-captain { margin-right: 3px; font-size: 11px; }
    .rt-member-tier { margin-left: auto; color: var(--muted); font-size: 11px; font-weight: 600; }
    /* Streak icons sit in their own column just before the tier, so they line
       up in every row whatever the name length. */
    .rt-member .rt-member-name { flex: 1 1 auto; }
    .rt-member-streak {
      flex: none; display: inline-flex; align-items: center; justify-content: flex-end;
      width: 30px;
    }
    .rt-member .rt-member-tier { flex: none; width: 16px; margin-left: 4px; text-align: right; }
    /* Tier 1: gold, with a light streak sweeping across now and then. */
    .rt-member[data-tier="1"],
    .rt-tier[data-tier="1"] .rt-chip.is-selected {
      position: relative;
      overflow: hidden;
      border-color: color-mix(in srgb, var(--rt-gold) 60%, var(--line));
      background: color-mix(in srgb, var(--rt-gold) 16%, var(--card));
    }
    .rt-member[data-tier="1"] .rt-member-name,
    .rt-member[data-tier="1"] .rt-member-tier { color: color-mix(in srgb, var(--rt-gold) 70%, var(--text)); }
    .rt-member[data-tier="1"]::after,
    .rt-tier[data-tier="1"] .rt-chip.is-selected::after {
      content: "";
      position: absolute;
      inset: -2px auto -2px 0;
      width: 45%;
      background: linear-gradient(105deg, transparent 0%, #fff0 20%, #ffffffb3 50%, #fff0 80%, transparent 100%);
      transform: translateX(-120%) skewX(-18deg);
      animation: rt-shine 3.2s ease-in-out infinite;
      pointer-events: none;
    }
    .rt-member[data-tier="1"]:nth-child(2)::after { animation-delay: .35s; }
    .rt-member[data-tier="1"]:nth-child(3)::after { animation-delay: .7s; }
    @keyframes rt-shine {
      0%, 55% { transform: translateX(-120%) skewX(-18deg); }
      85%, 100% { transform: translateX(330%) skewX(-18deg); }
    }
    /* No resting opacity: 0 here, so if another animation replaces this one
       (e.g. a special player look) the player still shows. "both" keeps the
       hidden start state during the staggered delay. */
    .rt-deal { animation: rt-deal .45s cubic-bezier(.2, .9, .3, 1.25) both; }
    @keyframes rt-deal {
      from { opacity: 0; transform: translateY(-26px) rotate(-7deg) scale(.7); }
      to { opacity: 1; transform: none; }
    }

    .rt-confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 5; }
    .rt-confetti i {
      position: absolute; top: -12px; width: 7px; height: 11px; border-radius: 2px; opacity: 0;
      animation: rt-confetti 1.2s ease-in forwards;
    }
    @keyframes rt-confetti {
      0% { opacity: 1; transform: translate(0, 0) rotate(0); }
      100% { opacity: 0; transform: translate(var(--rt-x), 420px) rotate(var(--rt-r)); }
    }

    @media (prefers-reduced-motion: reduce) {
      .rt-deal { opacity: 1; animation: none; }
      .rt-empty-dice, .rt-roll.is-rolling .rt-dice, .rt-balance-fill, .rt-flame, .rt-sink, .rt-chip.is-losing { animation: none; }
      .rt-bottom::before { display: none; }
      .rt-member[data-tier="1"]::after,
      .rt-tier[data-tier="1"] .rt-chip.is-selected::after { display: none; }
    }

    /* ---- Special player looks (Admin: Edit player → Special look) ---- */
    [data-pstyle="diamond"] {
      --ps-bg: linear-gradient(135deg, #f3fcff 0%, #d4f0ff 40%, #eef6ff 60%, #e9e2ff 100%);
      --ps-border: #6cc4ea;
      --ps-text: #17587a;
      --ps-glow: 0 0 0 1px #bfe9ff, 0 0 8px #7fd3f766;
    }
    [data-pstyle="mythic"] {
      --ps-bg: linear-gradient(120deg, #ffd6e4, #ffeaa8, #ccf5c4, #bfe7ff, #e3cdff, #ffd6e4);
      --ps-border: #a97cf5;
      --ps-text: #47207a;
      --ps-glow: 0 0 0 1px #e3cdff, 0 0 10px #b48cff77;
    }
    [data-pstyle="rusty"] {
      /* Straw nest: cream eggshell with a few speckles, straw-gold edge. */
      --ps-bg:
        radial-gradient(circle at 18% 32%, #c9a46a40 0 1.5px, transparent 2px),
        radial-gradient(circle at 72% 62%, #b8935a38 0 1.5px, transparent 2px),
        radial-gradient(circle at 46% 82%, #c9a46a30 0 1px, transparent 1.5px),
        linear-gradient(135deg, #fffcf2, #fff8e7 55%, #f7ecd0);
      --ps-border: #d4a017;
      --ps-text: #6b4a1f;
      --ps-glow: none;
    }
    [data-pstyle="cursed"] {
      --ps-bg: linear-gradient(135deg, #2a2233, #3b2d47 60%, #251d2c);
      --ps-border: #6e5a88;
      --ps-text: #eadff7;
      --ps-glow: 0 0 6px #7b4bb066;
    }
    :root:root .rt-tier[data-tier] .rt-chip[data-pstyle].is-selected,
    :root:root .rt-member[data-pstyle],
    :root:root .rm-chip[data-pstyle],
    :root:root .rm-row[data-pstyle],
    .pstyle-sample[data-pstyle] {
      border-color: var(--ps-border);
      background: var(--ps-bg);
      background-size: 100% 100%;
      color: var(--ps-text);
      box-shadow: var(--ps-glow);
    }
    :root:root [data-pstyle] .rt-member-name,
    :root:root [data-pstyle] .rt-chip-name,
    :root:root [data-pstyle] .rm-chip-name,
    :root:root [data-pstyle] .rm-row-name,
    :root:root [data-pstyle] .rt-member-tier { color: var(--ps-text); }
    /* GOAT (key "mythic"): the holographic colours keep drifting. */
    :root:root .rt-tier[data-tier] .rt-chip[data-pstyle="mythic"].is-selected,
    :root:root .rt-member[data-pstyle="mythic"],
    :root:root .rm-chip[data-pstyle="mythic"],
    :root:root .rm-row[data-pstyle="mythic"],
    .pstyle-sample[data-pstyle="mythic"],
    :root:root .rt-tier[data-tier] .rt-chip[data-peffect="holo"].is-selected,
    :root:root .rt-member[data-peffect="holo"],
    :root:root .rm-chip[data-peffect="holo"],
    :root:root .rm-row[data-peffect="holo"],
    .pstyle-sample[data-peffect="holo"] {
      background-size: 300% 300%;
      animation: pstyle-holo 6s linear infinite;
    }
    :root:root .rt-member.rt-deal[data-pstyle="mythic"],
    :root:root .rt-member.rt-deal[data-peffect="holo"] {
      animation: rt-deal .45s cubic-bezier(.2, .9, .3, 1.25) both, pstyle-holo 6s linear infinite;
    }
    @keyframes pstyle-holo {
      0% { background-position: 0% 50%; }
      100% { background-position: 300% 50%; }
    }
    /* Diamond: small sparkles twinkle on the edge. */
    :root:root .rt-member[data-pstyle="diamond"],
    :root:root .rt-tier[data-tier] .rt-chip[data-pstyle="diamond"].is-selected,
    :root:root .rm-chip[data-pstyle="diamond"],
    :root:root .rm-row[data-pstyle="diamond"],
    .pstyle-sample[data-pstyle="diamond"],
    :root:root .rt-member[data-peffect="twinkle"],
    :root:root .rt-tier[data-tier] .rt-chip[data-peffect="twinkle"].is-selected,
    :root:root .rm-chip[data-peffect="twinkle"],
    :root:root .rm-row[data-peffect="twinkle"],
    .pstyle-sample[data-peffect="twinkle"] { position: relative; overflow: hidden; }
    /* The sparkle uses ::before: ::after is the Tier 1 shine sweep, and
       sharing it made a Tier 1 diamond player lose the shine. */
    :root:root .rt-member[data-pstyle="diamond"]::before,
    :root:root .rt-tier[data-tier] .rt-chip[data-pstyle="diamond"].is-selected::before,
    :root:root .rm-chip[data-pstyle="diamond"]::before,
    :root:root .rm-row[data-pstyle="diamond"]::before,
    .pstyle-sample[data-pstyle="diamond"]::before,
    :root:root .rt-member[data-peffect="twinkle"]::before,
    :root:root .rt-tier[data-tier] .rt-chip[data-peffect="twinkle"].is-selected::before,
    :root:root .rm-chip[data-peffect="twinkle"]::before,
    :root:root .rm-row[data-peffect="twinkle"]::before,
    .pstyle-sample[data-peffect="twinkle"]::before {
      content: "✦";
      position: absolute; top: 0; right: 4px; inset-inline-start: auto;
      width: auto; transform: none; background: none;
      color: #ffffff; font-size: 9px; line-height: 1;
      text-shadow: 0 0 4px #7fd3f7, 0 0 2px #ffffff;
      pointer-events: none;
      animation: pstyle-twinkle 2.2s ease-in-out infinite;
    }
    @keyframes pstyle-twinkle {
      0%, 100% { opacity: .2; transform: scale(.7) rotate(0deg); }
      50% { opacity: 1; transform: scale(1.15) rotate(45deg); }
    }
    /* Cursed: a faint red/blue glitch on the name now and then. */
    :root:root [data-pstyle="cursed"] .rt-member-name,
    :root:root [data-pstyle="cursed"] .rt-chip-name,
    :root:root [data-pstyle="cursed"] .rm-chip-name,
    :root:root [data-pstyle="cursed"] .rm-row-name,
    .pstyle-sample[data-pstyle="cursed"],
    .pstyle-name[data-pstyle="cursed"],
    :root:root [data-peffect="glitch"] .rt-member-name,
    :root:root [data-peffect="glitch"] .rt-chip-name,
    :root:root [data-peffect="glitch"] .rm-chip-name,
    :root:root [data-peffect="glitch"] .rm-row-name,
    .pstyle-sample[data-peffect="glitch"],
    .pstyle-name[data-peffect="glitch"] { animation: pstyle-glitch 3.4s steps(1, end) infinite; }
    @keyframes pstyle-glitch {
      0%, 88%, 100% { text-shadow: none; }
      90% { text-shadow: 1.5px 0 #ff3b6b99, -1.5px 0 #3bd5ff99; }
      93% { text-shadow: -1px 0 #ff3b6b99, 1px 0 #3bd5ff99; }
      96% { text-shadow: none; }
    }
    /* Ranking table: the name itself carries the look. */
    .pstyle-name[data-pstyle="diamond"] {
      background: linear-gradient(90deg, #1a6f96, #5cc6ef, #1a6f96);
      -webkit-background-clip: text; background-clip: text; color: transparent;
    }
    .pstyle-name[data-pstyle="mythic"] {
      background: linear-gradient(90deg, #e0457b, #e8a317, #3aa655, #2c8fd6, #8a4fd8, #e0457b);
      background-size: 300% 100%;
      -webkit-background-clip: text; background-clip: text; color: transparent;
      animation: pstyle-holo 6s linear infinite;
    }
    .pstyle-name[data-pstyle="rusty"] { color: #8a6420; }
    .pstyle-name[data-pstyle="cursed"] { color: #5b4373; }
    .pstyle-name[data-pstyle] .tier-1-crown { -webkit-text-fill-color: initial; }
    .pstyle-badge { margin-left: 4px; font-size: 11px; }

    /* Edit player: pick a look, each option previews it. */
    .pstyle-pick { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 0; padding: 0; border: 0; }
    .pstyle-pick legend { margin-bottom: 6px; padding: 0; font-weight: 700; }
    .pstyle-option {
      display: grid; justify-items: center; gap: 4px; margin: 0;
      padding: 6px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer;
    }
    .pstyle-option input { position: absolute; opacity: 0; pointer-events: none; }
    .pstyle-option.is-checked { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent); }
    .pstyle-option.is-focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pstyle-option small { color: var(--muted); font-size: 11px; }
    .pstyle-option small { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    :root:root .pstyle-option .pstyle-edit {
      position: absolute; box-shadow: none; top: 2px; right: 2px; width: 20px; height: 20px; min-height: 0; padding: 0;
      border: 0; border-radius: 6px; background: transparent; color: var(--muted); font-size: 11px; line-height: 1;
    }
    :root:root .pstyle-option .pstyle-edit:hover { background: var(--line); color: var(--text); }
    :root:root .pstyle-option.pstyle-new {
      align-content: center; border: 1px dashed var(--line); border-radius: 10px; background: transparent; box-shadow: none;
      color: var(--muted); font: inherit; font-size: 12px; font-weight: 700; min-height: 0;
    }
    :root:root .pstyle-option.pstyle-new:hover { border-color: var(--accent); color: var(--accent); }

    /* Look editor (Admin: Edit player → Special look → New look / ✎). */
    /* Opened after the Edit player modal, so it sits above it; confirm
       dialogs and the emoji picker open above it in turn. */
    :root .edit-modal.look-editor { width: min(480px, 100%); max-width: 480px; max-height: calc(100vh - 32px); overflow-y: auto; padding: 16px 18px; }
    .look-editor h2 { margin: 0 0 10px; font-size: 17px; }
    .look-editor-preview {
      display: grid; place-items: center; margin-bottom: 12px; padding: 14px;
      border: 1px dashed var(--line); border-radius: 12px;
    }
    .look-editor-preview .pstyle-sample { max-width: 220px; padding: 5px 16px; font-size: 14px; }
    .look-editor-row { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: 8px; margin-top: 8px; }
    .look-editor-row > span { font-size: 12px; font-weight: 700; color: var(--muted); }
    .look-editor-row .look-inline { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    :root .look-editor input[type="text"] { height: 32px; min-height: 0; padding: 0 10px; font-size: 14px; }
    :root .look-editor input[type="color"] {
      width: 38px; height: 30px; min-height: 0; padding: 2px; border: 1px solid var(--line); border-radius: 8px; cursor: pointer;
    }
    :root .look-editor .look-inline button { min-height: 0; padding: 5px 9px; font-size: 12px; }
    .look-editor-row .look-inline.look-presets { gap: 4px; }
    .look-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
    .look-seg label { position: relative; margin: 0; padding: 5px 10px; font-size: 12px; cursor: pointer; }
    .look-seg label + label { border-left: 1px solid var(--line); }
    .look-seg input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
    .look-seg label.is-checked { background: var(--accent); color: #fff; }
    .look-seg label.is-focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .look-icon-preview { display: inline-grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--line); border-radius: 8px; font-size: 18px; }
    .look-editor-actions { display: flex; align-items: center; gap: 8px; margin-top: 16px; }
    .look-editor-actions .look-delete { margin-right: auto; }
    .pstyle-sample {
      display: inline-block; max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      padding: 3px 10px; border: 1px solid var(--line); border-radius: 999px;
      background: var(--card); font-size: 12px; font-weight: 700;
    }
    @media (prefers-reduced-motion: reduce) {
      [data-pstyle], [data-pstyle] *, [data-pstyle]::before, [data-pstyle]::after { animation: none !important; }
    }

    /* Masked key field (encrypted ranking files) without password-manager prompts. */
    .app-dialog-secret {
      -webkit-text-security: disc;
      text-security: disc;
      font-family: inherit;
    }

    /* Ranking toolbar: buttons joined into segmented groups (edit | data). */
    .rk-actions { gap: 12px; align-items: center; }
    :root:root .rk-seg {
      display: inline-flex; align-items: center; gap: 0;
      padding: 3px; border-radius: 999px;
      background: var(--panel);
      box-shadow:
        2px 2px 5px var(--surface-shadow-dark, rgba(0, 0, 0, .12)),
        -2px -2px 5px var(--surface-shadow-light, rgba(255, 255, 255, .7));
    }
    :root:root .rk-seg > button {
      position: relative;
      height: 30px; padding: 0 12px;
      border: 0; border-radius: 999px;
      background: transparent; box-shadow: none;
      font-size: 12px; font-weight: 700; line-height: 1;
      transform: none;
      transition: background .15s ease, color .15s ease;
    }
    :root:root .rk-seg > button.rk-seg-icon {
      width: 34px; padding: 0; font-size: 14px;
    }
    /* Hairline between neighbours. */
    :root:root .rk-seg > button + button::before {
      content: ""; position: absolute; left: 0; top: 8px; bottom: 8px;
      width: 1px; background: color-mix(in srgb, var(--text) 16%, transparent);
      pointer-events: none;
    }
    :root:root .rk-seg > button:hover:not(:disabled) {
      transform: none;
      background: color-mix(in srgb, var(--accent) 12%, transparent);
      color: var(--accent);
    }
    :root:root .rk-seg > button:hover:not(:disabled)::before,
    :root:root .rk-seg > button:hover:not(:disabled) + button::before { opacity: 0; }
    :root:root .rk-seg > button:active:not(:disabled) {
      box-shadow:
        inset 2px 2px 4px var(--inset-shadow-dark, rgba(0, 0, 0, .15)),
        inset -2px -2px 4px var(--inset-shadow-light, rgba(255, 255, 255, .6));
    }
    :root:root .rk-seg > button.primary,
    :root:root .rk-seg > button.primary:hover {
      background: var(--accent); color: var(--on-accent);
    }
    :root:root .rk-seg > button:disabled { opacity: .4; cursor: not-allowed; }

    /* Export / import popover, anchored under the toolbar buttons. */
    .rk-actions { position: relative; }
    :root:root .rk-pop {
      position: absolute; top: calc(100% + 8px); right: 0; z-index: 40;
      width: 240px; display: grid; gap: 8px;
      padding: 12px; border-radius: 14px;
      background: var(--panel);
      border: 1px solid var(--modal-border, var(--line));
      box-shadow: 0 12px 28px rgba(0, 0, 0, .18);
      animation: rk-pop-in .14s ease-out;
    }
    @keyframes rk-pop-in {
      from { opacity: 0; transform: translateY(-4px); }
    }
    .rk-pop-title { font-size: 13px; font-weight: 800; }
    .rk-pop-file {
      font-size: 12px; color: var(--muted);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    /* Text fields only: the checkbox keeps the app's own 22px checkbox style. */
    :root:root .rk-pop input:not([type="checkbox"]) { height: 34px; font-size: 13px; }
    .rk-pop-check { display: flex; align-items: center; gap: 8px; font-size: 12.5px; cursor: pointer; }
    .rk-pop-note { margin: 0; color: var(--muted); font-size: 11.5px; }
    .rk-pop-keys:not([hidden]) { display: grid; gap: 8px; }
    .rk-pop-error { margin: 0; font-size: 12px; color: var(--danger); }
    .rk-pop-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: 2px; }
    :root:root .rk-pop-actions button { padding: 6px 12px; font-size: 12px; }
    @media (prefers-reduced-motion: reduce) { :root:root .rk-pop { animation: none; } }

    .random-player-list, .random-team-options {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 10px;
      margin-top: 14px;
    }

    .random-player, .random-team {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 11px;
      background: var(--card);
    }

    .random-player {
      display: flex;
      align-items: center;
      gap: 9px;
    }

    .random-player input { width: auto; }
    .random-team h3 { margin: 0 0 8px; }
    .random-team ul { margin: 0; padding-left: 20px; }
    .random-team-total { margin-bottom: 8px; }

    .badge {
      display: inline-block;
      border-radius: 20px;
      padding: 3px 8px;
      background: var(--sea);
      color: var(--text);
      font-size: 12px;
    }

    .footer-note { color: var(--page-muted); font-size: 12px; margin-top: 18px; }

    .app-footer {
      margin-top: auto;
      padding: 8px 0;
      text-align: center;
    }

    .topbar h1 { color: var(--text); }
    .topbar .subtitle { color: var(--muted); }

    .player-rank-row {
      display: grid;
      grid-template-columns: minmax(130px, 1fr) minmax(150px, 1fr);
      gap: 12px;
      align-items: center;
      padding: 8px 0;
      border-bottom: 1px solid var(--line);
    }

    .player-rank-row:last-child { border-bottom: 0; }
    .player-rank-name {
      color: var(--text);
      font-size: 16px;
      font-weight: 750;
      letter-spacing: .01em;
    }

    .summary-rank { margin-top: 10px; }
    .summary-rank h3 { margin-bottom: 6px; }
    .summary-rank.first-place {
      border-color: var(--accent);
      background: linear-gradient(135deg, var(--first-place), var(--card) 70%);
    }

    .summary-rank.first-place h3 { color: var(--accent); }
    .rank-trophy { margin-right: 6px; }

    .summary-player {
      display: inline-block;
      margin: 3px 4px 3px 0;
      padding: 4px 9px;
      border-radius: 20px;
      background: var(--sea);
      color: var(--text);
      font-size: 12px;
    }

    .search-input { margin: 10px 0 14px; }

    .export-settings {
      display: grid;
      grid-template-columns: minmax(160px, .8fr) minmax(220px, 1.2fr);
      gap: 12px;
      align-items: end;
      margin-top: 8px;
    }

    .export-filename-control {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .export-filename-control input {
      min-width: 0;
      flex: 1;
    }

    .export-filename-control button {
      flex: 0 0 44px;
      display: grid;
      place-items: center;
      width: 44px;
      min-width: 44px;
      height: 44px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--text);
    }

    .export-filename-control button:hover {
      background: var(--hover);
      filter: none;
    }

    .export-filename-control button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .export-preview {
      overflow-wrap: anywhere;
      max-height: 360px;
      overflow: auto;
      background: var(--field);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 14px;
      margin-top: 14px;
    }

    .export-preview h1, .export-preview h2, .export-preview h3 {
      line-height: 1.3;
    }

    .export-preview h1 { font-size: 21px; }
    .export-preview h2 { font-size: 17px; }
    .export-preview h3 { font-size: 15px; }
    .export-preview ul { padding-left: 22px; }
    .export-preview li { margin: 4px 0; }
    .export-preview table {
      width: 100%;
      min-width: 620px;
      border-collapse: collapse;
      margin: 8px 0 20px;
      text-align: left;
    }
    .export-preview th, .export-preview td {
      border: 1px solid var(--line);
      padding: 8px 10px;
      white-space: nowrap;
    }
    .export-preview th { background: rgba(255, 255, 255, .06); }


    :root[data-theme="light"] body {
      background: var(--bg);
    }

    :root[data-theme] .panel,
    :root[data-theme] .sidebar,
    :root[data-theme] .user-account-card,
    :root[data-theme] .edit-modal,
    :root[data-theme] .drink-bill-preview-dialog,
    :root[data-theme] .rank-card,
    :root[data-theme] .team-box,
    :root[data-theme] .summary-rank,
    :root[data-theme] .random-player,
    :root[data-theme] .random-team,
    :root[data-theme] .drink-shop-list-item,
    :root[data-theme] .drink-settlement-team {
      border-color: transparent;
      background: var(--panel);
      box-shadow:
        7px 7px 16px var(--surface-shadow-dark),
        -7px -7px 16px var(--surface-shadow-light);
    }

    :root[data-theme] button {
      border-color: transparent;
      border-radius: 999px;
      background: var(--panel);
      color: var(--text);
      /* Kept tight (was 4px/8px blur): a wide halo bled over neighbouring
         inputs and buttons placed a few pixels away. */
      box-shadow:
        2px 2px 4px var(--surface-shadow-dark),
        -2px -2px 4px var(--surface-shadow-light);
      transition: box-shadow .18s ease, transform .18s ease, background .18s ease;
    }

    :root[data-theme] button:hover {
      filter: none;
      transform: translateY(-1px);
    }

    :root[data-theme] button:active {
      transform: translateY(0);
      box-shadow:
        inset 2px 2px 4px var(--inset-shadow-dark),
        inset -2px -2px 4px var(--inset-shadow-light);
    }

    :root[data-theme] button.primary,
    :root[data-theme] .tabs button.active,
    :root[data-theme] .sidebar .tabs button.active {
      border-color: transparent;
      background: var(--accent);
      color: var(--on-accent);
      box-shadow:
        2px 2px 5px var(--surface-shadow-dark),
        -2px -2px 5px var(--surface-shadow-light);
    }

    :root[data-theme] button.danger {
      border-color: transparent;
      background: var(--danger-bg);
      color: var(--danger);
    }

    :root[data-theme] input:not([type="checkbox"]):not([type="radio"]),
    :root[data-theme] select,
    :root[data-theme] textarea,
    :root[data-theme] .drink-settlement-team textarea,
    :root[data-theme] #drink-settlement-form textarea {
      border-color: transparent;
      background: var(--panel);
      color: var(--text);
      box-shadow:
        inset 4px 4px 8px var(--inset-shadow-dark),
        inset -4px -4px 8px var(--inset-shadow-light);
    }

    :root[data-theme] input:focus,
    :root[data-theme] select:focus,
    :root[data-theme] textarea:focus {
      border-color: var(--accent);
      box-shadow:
        inset 3px 3px 6px var(--inset-shadow-dark),
        inset -3px -3px 6px var(--inset-shadow-light),
        0 0 0 2px var(--hover);
    }

    :root[data-theme] .tabs button,
    :root[data-theme] .sidebar .tabs button {
      border-color: transparent;
      background: var(--panel);
      color: var(--muted);
      box-shadow:
        2px 2px 5px var(--surface-shadow-dark),
        -2px -2px 5px var(--surface-shadow-light);
    }

    :root[data-theme] .sidebar .tabs button:hover {
      background: var(--panel);
      box-shadow:
        inset 2px 2px 4px var(--inset-shadow-dark),
        inset -2px -2px 4px var(--inset-shadow-light);
    }

    :root[data-theme] .sidebar .tabs button.active {
      color: var(--on-accent);
      box-shadow:
        2px 2px 5px var(--surface-shadow-dark),
        -2px -2px 5px var(--surface-shadow-light);
    }

    :root[data-theme] .table-wrap {
      border-color: transparent;
      background: var(--panel);
      box-shadow:
        inset 3px 3px 7px var(--inset-shadow-dark),
        inset -3px -3px 7px var(--inset-shadow-light);
    }

    :root[data-theme] th {
      background: var(--th);
      color: var(--muted);
    }

    :root[data-theme] th,
    :root[data-theme] td,
    :root[data-theme] .player-rank-row,
    :root[data-theme] .sidebar-account {
      border-color: var(--line);
    }

    :root[data-theme] .user-account-flag,
    :root[data-theme] .user-account-status,
    :root[data-theme] .badge,
    :root[data-theme] .tier,
    :root[data-theme] .summary-player {
      background: var(--card);
      color: var(--text);
      box-shadow:
        2px 2px 5px var(--surface-shadow-dark),
        -2px -2px 5px var(--surface-shadow-light);
    }

    :root[data-theme] .user-account-status.active::before {
      box-shadow: 0 0 0 2px #22c55e24, 0 0 8px #22c55e70;
    }

    :root[data-theme] .user-action-menu .user-actions {
      border-color: transparent;
      background: var(--panel);
      box-shadow:
        7px 7px 16px var(--surface-shadow-dark),
        -7px -7px 16px var(--surface-shadow-light);
    }

    :root[data-theme] .drink-settlement-picker-options {
      border-color: transparent;
      background: var(--panel);
      box-shadow:
        7px 7px 16px var(--surface-shadow-dark),
        -7px -7px 16px var(--surface-shadow-light);
    }

    :root[data-theme] .drink-settlement-picker-options button:hover {
      background: var(--hover);
      color: var(--text);
    }

    :root[data-theme] .notice {
      border-color: transparent;
      background: var(--panel);
      box-shadow:
        7px 7px 16px var(--surface-shadow-dark),
        -7px -7px 16px var(--surface-shadow-light);
    }

    :root[data-theme] .notice.error { background: var(--notice-error); }
    :root[data-theme] .notice.success { background: var(--notice-success); }

    :root[data-theme] .summary-rank.first-place {
      background: linear-gradient(145deg, var(--first-place), var(--panel));
    }

    :root[data-theme] .password-toggle {
      border-radius: 7px;
      background: transparent;
      box-shadow: none;
    }

    :root[data-theme] .password-toggle:hover {
      background: var(--hover);
      transform: translateY(-50%);
    }

    :root[data-theme] button:disabled {
      box-shadow: none;
      transform: none;
    }

    :root[data-theme] .edit-modal {
      border: 1px solid var(--modal-border);
      background: var(--modal-surface);
      box-shadow:
        0 25px 65px var(--modal-shadow),
        inset 0 1px 0 var(--surface-shadow-light);
    }

    :root[data-theme] .edit-modal input:not([type="checkbox"]):not([type="radio"]),
    :root[data-theme] .edit-modal select {
      border-color: var(--modal-border);
    }

    :root[data-theme] .export-filename-control button {
      background: var(--panel);
      box-shadow:
        2px 2px 4px var(--surface-shadow-dark),
        -2px -2px 4px var(--surface-shadow-light);
    }

    :root[data-theme] .export-filename-control button:hover {
      background: var(--panel);
      box-shadow:
        inset 2px 2px 4px var(--inset-shadow-dark),
        inset -2px -2px 4px var(--inset-shadow-light);
    }

    .drink-order-list-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .drink-order-list-actions .drink-order-clear {
      min-height: 32px;
      padding: 5px 12px;
      font-size: 13px;
    }

    /* ========================================================
       Liquid Glass
       Translucent, blurred surfaces over a soft colour field,
       lit by a bright rim on top. Comes last so it wins over
       the surface rules above at equal specificity.
       ======================================================== */

    :root[data-theme="light"] {
      --bg: #eef0f8;
      --glass-blob-1: #8b7bff66;
      --glass-blob-2: #5ac8fa59;
      --glass-blob-3: #ff9fd04d;
      --glass-blob-4: #ffd08a40;
      --glass-bg: linear-gradient(145deg, #ffffff8c, #ffffff4d);
      --glass-bg-strong: linear-gradient(145deg, #ffffffd9, #f6f6fdbf);
      --glass-flat: #ffffffa6;
      --glass-border: #ffffffb3;
      --glass-rim: #ffffffe6;
      --glass-rim-low: #ffffff4d;
      --glass-shadow: 0 10px 34px #2a2e6a1f, 0 2px 6px #2a2e6a0f;
      --glass-shadow-lg: 0 30px 80px #1d214f40, 0 6px 18px #1d214f1f;
      --control-bg: linear-gradient(180deg, #ffffffc7, #ffffff75);
      --control-bg-hover: linear-gradient(180deg, #ffffffeb, #ffffffa6);
      --control-border: #ffffffcc;
      --control-shadow: 0 2px 8px #2a2e6a14;
      --field-bg: #ffffff8c;
      --field-border: #ffffffd9;
      --field-inset: inset 0 1px 3px #2a2e6a14;
      --accent-glow: #5549c959;
      --accent-ring: #5549c933;
      --panel: #f4f5fbf2;
      --card: #ffffff8c;
      --th: #ffffff8c;
      --line: #2a2e6a1a;
      --surface-shadow-dark: #2a2e6a1a;
      --surface-shadow-light: transparent;
      --inset-shadow-dark: #2a2e6a14;
      --inset-shadow-light: #ffffffb3;
      --modal-surface: #f7f7fdd9;
      --modal-border: #ffffffcc;
      --modal-shadow: #1d214f40;
    }

    :root[data-theme="dark"] {
      --bg: #07070b;
      --glass-blob-1: #5b4dff59;
      --glass-blob-2: #0fb5a83d;
      --glass-blob-3: #d43dff33;
      --glass-blob-4: #2f6bff2e;
      --glass-bg: linear-gradient(145deg, #ffffff17, #ffffff08);
      --glass-bg-strong: linear-gradient(145deg, #23232bdb, #16161cd1);
      --glass-flat: #ffffff12;
      --glass-border: #ffffff1f;
      --glass-rim: #ffffff2e;
      --glass-rim-low: #ffffff0a;
      --glass-shadow: 0 12px 40px #00000066, 0 2px 8px #00000040;
      --glass-shadow-lg: 0 30px 90px #000000a6, 0 8px 24px #00000066;
      --control-bg: linear-gradient(180deg, #ffffff1f, #ffffff0d);
      --control-bg-hover: linear-gradient(180deg, #ffffff2e, #ffffff14);
      --control-border: #ffffff24;
      --control-shadow: 0 2px 10px #00000052;
      --field-bg: #00000040;
      --field-border: #ffffff1a;
      --field-inset: inset 0 1px 3px #00000059;
      --accent-glow: #8b83f566;
      --accent-ring: #8b83f540;
      --panel: #16161cf2;
      --card: #ffffff12;
      --th: #ffffff0d;
      --line: #ffffff17;
      --surface-shadow-dark: #00000059;
      --surface-shadow-light: transparent;
      --inset-shadow-dark: #00000059;
      --inset-shadow-light: #ffffff0a;
      --modal-surface: #1d1d24d9;
      --modal-border: #ffffff24;
      --modal-shadow: #000000b3;
    }

    /* The colour field the glass refracts. Drawn on a fixed layer so it
       stays put while the page scrolls. */
    :root[data-theme],
    :root[data-theme] body {
      background: var(--bg);
    }
    /* Transparent body so the fixed layer below (z-index -1) is not
       painted over by the body's own background. */
    :root[data-theme] body { background: transparent; }
    :root[data-theme] body::before {
      content: "";
      position: fixed;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      background:
        radial-gradient(42% 52% at 8% 12%, var(--glass-blob-1), transparent 70%),
        radial-gradient(38% 46% at 92% 6%, var(--glass-blob-2), transparent 70%),
        radial-gradient(46% 50% at 78% 92%, var(--glass-blob-3), transparent 70%),
        radial-gradient(40% 44% at 22% 88%, var(--glass-blob-4), transparent 70%),
        var(--bg);
    }

    /* Large surfaces: real glass, blurred and saturated. The settlement
       setup panel opens fixed menus inside itself, and a backdrop filter
       would make those menus position against the panel instead of the
       screen, so it gets the frosted tint without the blur. */
    :root[data-theme] .panel,
    :root[data-theme] .sidebar,
    :root[data-theme] .user-account-card,
    :root[data-theme] .drink-bill-preview-dialog,
    :root[data-theme] .drink-settlement-team {
      border: 1px solid var(--glass-border);
      background: var(--glass-bg);
      box-shadow:
        var(--glass-shadow),
        inset 0 1px 0 var(--glass-rim),
        inset 0 -1px 0 var(--glass-rim-low);
    }
    :root[data-theme] .panel:not(.settle-setup),
    :root[data-theme] .sidebar,
    :root[data-theme] .drink-bill-preview-dialog {
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      backdrop-filter: blur(24px) saturate(180%);
    }
    :root[data-theme] .panel,
    :root[data-theme] .sidebar { border-radius: 22px; }

    /* Floating layers: denser glass so text under them stays out of the way. */
    :root[data-theme] .edit-modal,
    :root[data-theme] .notice,
    :root[data-theme] .user-action-menu .user-actions,
    :root[data-theme] .drink-settlement-picker-options,
    :root[data-theme] .emoji-picker,
    :root[data-theme] .settle-chip-menu {
      border: 1px solid var(--modal-border);
      background: var(--glass-bg-strong);
      -webkit-backdrop-filter: blur(30px) saturate(190%);
      backdrop-filter: blur(30px) saturate(190%);
      box-shadow:
        var(--glass-shadow-lg),
        inset 0 1px 0 var(--glass-rim);
    }
    :root[data-theme] .edit-modal { border-radius: 24px; }
    :root[data-theme] .notice.error {
      background: linear-gradient(145deg, color-mix(in srgb, var(--danger) 22%, transparent), transparent), var(--glass-bg-strong);
    }
    :root[data-theme] .notice.success {
      background: linear-gradient(145deg, color-mix(in srgb, var(--accent-2) 24%, transparent), transparent), var(--glass-bg-strong);
    }
    :root[data-theme] .edit-modal-backdrop,
    :root[data-theme] .emoji-picker-backdrop {
      -webkit-backdrop-filter: blur(6px);
      backdrop-filter: blur(6px);
    }

    /* Sticky bars inside a panel sit over scrolling content. */
    :root[data-theme] .menu-toolbar {
      background: var(--glass-bg-strong);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      backdrop-filter: blur(20px) saturate(180%);
    }

    /* Smaller cards: tinted glass with a rim, no blur of their own (they
       already sit on a blurred panel). */
    :root[data-theme] .rank-card,
    :root[data-theme] .team-box,
    :root[data-theme] .summary-rank,
    :root[data-theme] .random-team,
    :root[data-theme] .drink-shop-list-item {
      border: 1px solid var(--glass-border);
      background: var(--glass-bg);
      box-shadow:
        0 4px 16px var(--surface-shadow-dark),
        inset 0 1px 0 var(--glass-rim);
    }
    :root[data-theme] .summary-rank.first-place {
      background: linear-gradient(145deg, var(--first-place), transparent 70%), var(--glass-bg);
    }

    /* Controls: glossy pills. */
    :root[data-theme] button {
      border: 1px solid var(--control-border);
      background: var(--control-bg);
      color: var(--text);
      box-shadow:
        var(--control-shadow),
        inset 0 1px 0 var(--glass-rim);
      transition: background .2s ease, box-shadow .2s ease, transform .2s cubic-bezier(.2, .8, .3, 1.2);
    }
    :root[data-theme] button:hover {
      background: var(--control-bg-hover);
      transform: translateY(-1px);
    }
    :root[data-theme] button:active {
      transform: scale(.97);
      box-shadow:
        var(--field-inset),
        inset 0 1px 0 var(--glass-rim-low);
    }
    :root[data-theme] button:disabled {
      box-shadow: none;
      transform: none;
    }

    :root[data-theme] button.primary,
    :root[data-theme] .tabs button.active,
    :root[data-theme] .sidebar .tabs button.active {
      border-color: color-mix(in srgb, var(--accent) 60%, #fff);
      background:
        linear-gradient(180deg, #ffffff47, #ffffff00 55%),
        var(--accent);
      color: var(--on-accent);
      box-shadow:
        0 6px 20px var(--accent-glow),
        inset 0 1px 0 #ffffff80,
        inset 0 -1px 0 #0000001f;
    }
    :root[data-theme] button.danger {
      border-color: color-mix(in srgb, var(--danger) 30%, transparent);
      background:
        linear-gradient(180deg, #ffffff26, #ffffff00),
        color-mix(in srgb, var(--danger) 16%, transparent);
      color: var(--danger);
    }

    :root[data-theme] .tabs button,
    :root[data-theme] .sidebar .tabs button {
      border-color: transparent;
      background: transparent;
      color: var(--muted);
      box-shadow: none;
    }
    :root[data-theme] .tabs button:not(.active):hover,
    :root[data-theme] .sidebar .tabs button:not(.active):hover {
      border-color: var(--glass-border);
      background: var(--glass-flat);
      color: var(--text);
      box-shadow: inset 0 1px 0 var(--glass-rim);
    }

    :root[data-theme] .password-toggle,
    :root[data-theme] .password-toggle:hover {
      border-color: transparent;
      box-shadow: none;
    }
    :root[data-theme] .password-toggle { background: transparent; }
    :root[data-theme] .password-toggle:hover { background: var(--hover); }

    :root[data-theme] input:not([type="checkbox"]):not([type="radio"]),
    :root[data-theme] select,
    :root[data-theme] textarea,
    :root[data-theme] .drink-settlement-team textarea,
    :root[data-theme] #drink-settlement-form textarea {
      border: 1px solid var(--field-border);
      background: var(--field-bg);
      color: var(--text);
      box-shadow: var(--field-inset);
    }
    :root[data-theme] input:focus,
    :root[data-theme] select:focus,
    :root[data-theme] textarea:focus {
      border-color: var(--accent);
      box-shadow: var(--field-inset), 0 0 0 3px var(--accent-ring);
    }
    :root[data-theme] select option { background: var(--panel); color: var(--text); }

    :root[data-theme] .table-wrap {
      border: 1px solid var(--glass-border);
      background: var(--glass-flat);
      box-shadow: inset 0 1px 0 var(--glass-rim);
    }
    :root[data-theme] th { background: var(--th); }

    :root[data-theme] .user-account-flag,
    :root[data-theme] .user-account-status,
    :root[data-theme] .badge,
    :root[data-theme] .tier,
    :root[data-theme] .summary-player,
    :root[data-theme] .random-player {
      border-color: var(--glass-border);
      background: var(--control-bg);
      box-shadow:
        0 1px 4px var(--surface-shadow-dark),
        inset 0 1px 0 var(--glass-rim);
    }

    :root[data-theme] .export-filename-control button,
    :root[data-theme] .export-filename-control button:hover {
      background: var(--control-bg);
      box-shadow: inset 0 1px 0 var(--glass-rim);
    }

    /* No glass where it can't be drawn, or where the user asked for less
       transparency: the same layout on near-solid surfaces. */
    @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
      :root[data-theme] .panel,
      :root[data-theme] .sidebar,
      :root[data-theme] .edit-modal,
      :root[data-theme] .notice,
      :root[data-theme] .menu-toolbar,
      :root[data-theme] .user-action-menu .user-actions,
      :root[data-theme] .drink-settlement-picker-options,
      :root[data-theme] .emoji-picker,
      :root[data-theme] .settle-chip-menu { background: var(--panel); }
    }
    @media (prefers-reduced-transparency: reduce) {
      :root[data-theme] .panel,
      :root[data-theme] .sidebar,
      :root[data-theme] .edit-modal,
      :root[data-theme] .notice,
      :root[data-theme] .menu-toolbar,
      :root[data-theme] .user-action-menu .user-actions,
      :root[data-theme] .drink-settlement-picker-options,
      :root[data-theme] .emoji-picker,
      :root[data-theme] .settle-chip-menu {
        background: var(--panel);
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :root[data-theme] button { transition: none; }
      :root[data-theme] button:hover,
      :root[data-theme] button:active { transform: none; }
    }
  `;

  function loadViewState() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(VIEW_STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return;
      if (typeof saved.tab === "string") activeTab = saved.tab;
      if (typeof saved.drinkTab === "string") activeDrinkTab = saved.drinkTab;
      if (typeof saved.drinkShopId === "string") activeDrinkShopId = saved.drinkShopId;
      if (PREVIEW_ROLES.includes(saved.viewAs)) viewAsRole = saved.viewAs;
    } catch (error) {
      console.warn("Unable to restore the previous view.", error);
    }
  }

  function saveViewState() {
    try {
      sessionStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify({
        tab: activeTab,
        drinkTab: activeDrinkTab,
        drinkShopId: activeDrinkShopId,
        viewAs: viewAsRole
      }));
    } catch {
      // Storage can be unavailable (private mode, quota); the view just won't persist.
    }
  }

  function saveScrollPosition() {
    try {
      sessionStorage.setItem(SCROLL_STORAGE_KEY, String(Math.round(window.scrollY)));
    } catch {
      // Ignore: scroll restoration is best effort.
    }
  }

  function restoreScrollPosition() {
    try {
      const y = Number(sessionStorage.getItem(SCROLL_STORAGE_KEY));
      sessionStorage.removeItem(SCROLL_STORAGE_KEY);
      if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
    } catch {
      // Ignore: scroll restoration is best effort.
    }
  }

  function loadTheme() {
    try {
      let savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (LEGACY_THEMES[savedTheme]) {
        savedTheme = LEGACY_THEMES[savedTheme];
        localStorage.setItem(THEME_STORAGE_KEY, savedTheme);
      }
      if (THEMES.includes(savedTheme)) {
        activeTheme = savedTheme;
      } else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
        // No choice saved yet: follow the system setting.
        activeTheme = "dark";
      }
    } catch (error) {
      console.warn("Unable to load the saved theme preference.", error);
    }

    document.documentElement.dataset.theme = activeTheme;
  }

  function setTheme(theme) {
    if (!THEMES.includes(theme)) {
      throw new Error("Choose one of the available themes.");
    }

    activeTheme = theme;
    const root = document.documentElement;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("theme-transition");
      clearTimeout(window.__themeTransitionTimer);
      window.__themeTransitionTimer = setTimeout(() => root.classList.remove("theme-transition"), 650);
    }
    document.documentElement.dataset.theme = theme;

    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
      console.warn("Unable to save the theme preference.", error);
      showNotice("Theme changed, but your preference could not be saved.", "error");
    }
  }

  function injectStyles() {
    if ($("#power-ranking-style")) return;

    const style = document.createElement("style");
    style.id = "power-ranking-style";
    style.textContent = css;
    document.head.appendChild(style);
  }

  // Return a clean outline SVG icon for the password visibility button.
  function passwordIcon(showPassword) {
    if (showPassword) {
      return `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 3l18 18"></path>
          <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"></path>
          <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.5 4.5 9.5 6.5a1 1 0 0 1 0 1 15 15 0 0 1-3.1 3.8"></path>
          <path d="M6.6 6.6A15.5 15.5 0 0 0 2.5 11.5a1 1 0 0 0 0 1C3.5 14.5 6.8 19 12 19a10.5 10.5 0 0 0 3.2-.5"></path>
        </svg>
      `;
    }

    return `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      </svg>
    `;
  }

  // Add a Show/Hide button to every password input.
  function setupPasswordToggles() {
    $$('input[type="password"]').forEach(input => {
      if (input.dataset.passwordToggleInitialized) return;

      input.dataset.passwordToggleInitialized = "true";

      const wrapper = document.createElement("div");
      wrapper.className = "password-field";

      input.parentNode.insertBefore(wrapper, input);
      wrapper.appendChild(input);

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "password-toggle";
      toggle.innerHTML = passwordIcon(false);
      toggle.title = "Show password";
      toggle.setAttribute("aria-label", "Show password");
      toggle.setAttribute("aria-pressed", "false");

      toggle.addEventListener("click", () => {
        const showPassword = input.type === "password";

        input.type = showPassword ? "text" : "password";
        toggle.innerHTML = passwordIcon(showPassword);
        toggle.title = showPassword ? "Hide password" : "Show password";
        toggle.setAttribute(
          "aria-label",
          showPassword ? "Hide password" : "Show password"
        );
        toggle.setAttribute("aria-pressed", String(showPassword));
      });

      wrapper.appendChild(toggle);
    });
  }

  // Older browsers have no CSS :has(), so a label that wraps a checkbox or
  // radio gets .is-checked / .is-focus-visible from here and the CSS uses those.
  const CHECK_HOSTS = ".pos-segment, .pos-topping, .drink-filter-check, .rm-setting, " +
    ".match-streak-toggle, .rt-chip, .pstyle-option, .look-seg label, .topping-option";
  let lastInputWasKeyboard = false;

  function syncCheckedHosts() {
    document.querySelectorAll(CHECK_HOSTS).forEach(host => {
      const input = host.querySelector("input[type='checkbox'], input[type='radio']");
      if (input) host.classList.toggle("is-checked", input.checked);
    });
  }

  function isFocusVisible(element) {
    try {
      return element.matches(":focus-visible");
    } catch {
      return lastInputWasKeyboard;
    }
  }

  // Call after the app's own change/click handlers are added, so this runs
  // after them and sees the boxes they tick or clear.
  function watchCheckedHosts() {
    document.addEventListener("keydown", () => { lastInputWasKeyboard = true; }, true);
    document.addEventListener("pointerdown", () => { lastInputWasKeyboard = false; }, true);
    document.addEventListener("mousedown", () => { lastInputWasKeyboard = false; }, true);
    ["change", "input", "click"].forEach(type => document.addEventListener(type, syncCheckedHosts));
    document.addEventListener("reset", () => setTimeout(syncCheckedHosts));
    document.addEventListener("focusin", event => {
      const host = event.target.matches?.("input") && event.target.closest(CHECK_HOSTS);
      if (host) host.classList.toggle("is-focus-visible", isFocusVisible(event.target));
    });
    document.addEventListener("focusout", event => {
      if (event.target.matches?.("input")) event.target.closest(CHECK_HOSTS)?.classList.remove("is-focus-visible");
    });
    new MutationObserver(syncCheckedHosts).observe(document.body, { childList: true, subtree: true });
    syncCheckedHosts();
  }

  // Ctrl + mouse wheel (or a touchpad pinch) magnifies the app around the
  // pointer instead of zooming the whole browser page out and in. The page
  // cannot shrink below its normal size; while magnified, the wheel pans,
  // and Escape, Ctrl+0 or a window resize return to normal.
  const MAGNIFY_MAX = 4;
  let magnifyScale = 1;
  let magnifyX = 0;
  let magnifyY = 0;

  function magnifyTarget() {
    return document.querySelector("body > .shell");
  }

  // Keep the magnified app covering the window: no gap opens at any edge.
  function clampMagnify(shell) {
    const baseX = shell.offsetLeft - window.scrollX;
    const baseY = shell.offsetTop - window.scrollY;
    const clamp = (value, base, size, view) => {
      const lower = Math.min(0, view - base - magnifyScale * size);
      const upper = Math.max(lower, Math.max(0, -base));
      return Math.min(upper, Math.max(lower, value));
    };
    magnifyX = clamp(magnifyX, baseX, shell.offsetWidth, document.documentElement.clientWidth);
    magnifyY = clamp(magnifyY, baseY, shell.offsetHeight, document.documentElement.clientHeight);
  }

  function applyMagnify() {
    const shell = magnifyTarget();
    const active = magnifyScale > 1;
    document.documentElement.style.overflow = active ? "hidden" : "";
    if (!shell) return;
    if (!active) {
      shell.style.transform = "";
      shell.style.transformOrigin = "";
      return;
    }
    clampMagnify(shell);
    shell.style.transformOrigin = "0 0";
    shell.style.transform = `translate(${magnifyX}px, ${magnifyY}px) scale(${magnifyScale})`;
  }

  function resetMagnify() {
    if (magnifyScale === 1) return;
    magnifyScale = 1;
    magnifyX = 0;
    magnifyY = 0;
    applyMagnify();
  }

  function onMagnifyWheel(event) {
    const shell = magnifyTarget();
    if (!shell) return;
    if (event.ctrlKey) {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
      const next = Math.min(MAGNIFY_MAX, Math.max(1, magnifyScale * Math.exp(-delta * 0.002)));
      if (next === magnifyScale) return;
      if (next === 1) return resetMagnify();
      // Keep the point under the pointer where it is while the scale changes.
      const baseX = shell.offsetLeft - window.scrollX;
      const baseY = shell.offsetTop - window.scrollY;
      const localX = (event.clientX - baseX - magnifyX) / magnifyScale;
      const localY = (event.clientY - baseY - magnifyY) / magnifyScale;
      magnifyScale = next;
      magnifyX = event.clientX - baseX - next * localX;
      magnifyY = event.clientY - baseY - next * localY;
      applyMagnify();
    } else if (magnifyScale > 1) {
      // The page itself is locked while magnified, so the wheel moves the view.
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 33 : 1;
      magnifyX -= (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * unit;
      if (!event.shiftKey) magnifyY -= event.deltaY * unit;
      applyMagnify();
    }
  }

  function watchMagnify() {
    window.addEventListener("wheel", onMagnifyWheel, { passive: false });
    window.addEventListener("resize", resetMagnify);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" || (event.ctrlKey && event.key === "0")) resetMagnify();
    });
    // Each render replaces the app's markup, so carry the zoom over to it.
    new MutationObserver(() => { if (magnifyScale > 1) applyMagnify(); })
      .observe(document.body, { childList: true });
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);
  }

  function showNotice(message, type = "success") {
    let node = $("#app-notice");

    if (!node) {
      node = document.createElement("div");
      node.id = "app-notice";
      node.className = "notice";
      document.body.appendChild(node);
    }

    node.className = `notice ${type}`;
    node.textContent = message;
    node.classList.remove("hidden");

    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => node.classList.add("hidden"), 4200);
  }

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });

    let payload = {};
    try {
      payload = await response.json();
    } catch (_) {}

    if (!response.ok) {
      throw new Error(
        payload.error || payload.message || `Request failed (${response.status})`
      );
    }

    return payload;
  }

  const PREVIEW_ROLES = ["Operator", "Viewer"];

  // The role the page is drawn for: an Admin previewing another role gets
  // that role, everyone else their own.
  function effectiveRole() {
    const real = state?.current_user?.role || "";
    return real === "Admin" && PREVIEW_ROLES.includes(viewAsRole) ? viewAsRole : real;
  }

  function isPreviewingRole() {
    return !!state?.current_user && effectiveRole() !== state.current_user.role;
  }

  function roleIs(...roles) {
    return !!state?.current_user && roles.includes(effectiveRole());
  }

  function starsText(n) {
    const count = Math.max(0, Math.min(10, Number(n) || 0));

    return `<span class="stars" title="${count} stars">${
      "★".repeat(Math.min(count, 5))

    }${count === 0 ? "☆" : ""}</span>`;
  }

  // ---- Gooey pill: a sliding active indicator that flows like a liquid ----
  // Moving to another button, a drop flows out of the old button's shape,
  // joined to it by a thin neck that hugs the corners of both buttons, then
  // the old part drains into the new button. Used by the Matches steps and
  // the Ranking sub-tabs.

  // Outline from x=left to x=right, inset half a pixel so a 1px stroke stays
  // sharp; when the two lobes are apart they are joined by a neck whose
  // top/bottom dip by `depth`. `corner` is the buttons' corner radius
  // (height / 2 for round-ended buttons).
  function gooeyPillPath(lobeA, lobeB, height, depth, corner = height / 2) {
    const r = Math.min(corner, height / 2);
    const top = 0.5;
    const bottom = height - 0.5;
    const radius = Math.max(Math.min(r, (height - 1) / 2), 0.5);
    const left = lobeA[0];
    const right = lobeB[1];
    const L = left + 0.5;
    const R = right - 0.5;
    const rightEnd = [
      `A ${radius} ${radius} 0 0 1 ${R} ${top + radius}`,
      `L ${R} ${bottom - radius}`,
      `A ${radius} ${radius} 0 0 1 ${R - radius} ${bottom}`
    ];
    const leftEnd = [
      `A ${radius} ${radius} 0 0 1 ${L} ${bottom - radius}`,
      `L ${L} ${top + radius}`,
      `A ${radius} ${radius} 0 0 1 ${L + radius} ${top}`
    ];
    if (lobeA[1] >= lobeB[0] || depth <= 0) {
      return [
        `M ${L + radius} ${top}`, `L ${R - radius} ${top}`, ...rightEnd,
        `L ${L + radius} ${bottom}`, ...leftEnd, "Z"
      ].join(" ");
    }
    const x2 = lobeA[1];
    const x3 = lobeB[0];
    const mid = (x2 + x3) / 2;
    const dipTop = top + depth;
    const dipBottom = bottom - depth;
    return [
      `M ${L + radius} ${top}`,
      `L ${Math.max(left + r, x2 - r)} ${top}`,
      `C ${x2 - r * 0.45} ${top} ${x2 - r * 0.1} ${dipTop} ${mid} ${dipTop}`,
      `C ${x3 + r * 0.1} ${dipTop} ${x3 + r * 0.45} ${top} ${Math.min(right - r, x3 + r)} ${top}`,
      `L ${R - radius} ${top}`,
      ...rightEnd,
      `L ${Math.min(right - r, x3 + r)} ${bottom}`,
      `C ${x3 + r * 0.45} ${bottom} ${x3 + r * 0.1} ${dipBottom} ${mid} ${dipBottom}`,
      `C ${x2 - r * 0.1} ${dipBottom} ${x2 - r * 0.45} ${bottom} ${Math.max(left + r, x2 - r)} ${bottom}`,
      `L ${L + radius} ${bottom}`,
      ...leftEnd, "Z"
    ].join(" ");
  }

  function drawGooeyPill(pill, lobeA, lobeB, height, depth, corner) {
    const left = lobeA[0];
    const width = Math.max(lobeB[1] - left, height);
    pill.style.left = `${left}px`;
    pill.style.width = `${width}px`;
    pill.style.height = `${height}px`;
    const shift = value => value - left;
    const svg = pill.querySelector("svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.querySelector("path").setAttribute("d", gooeyPillPath(
      [shift(lobeA[0]), shift(lobeA[1])], [shift(lobeB[0]), shift(lobeB[1])], height, depth, corner
    ));
  }

  // Place `pill` (absolutely positioned in the buttons' container) on
  // `button`, flowing from where it was, or from `from` = [left, right] when
  // the pill was just rendered. Returns a handle whose cancel() stops it.
  // Play the entrance of the view a gooey pill moved to (dir 1 = right, -1 = left).
  function playGooeyViewIn(el, dir) {
    if (!el || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    el.style.setProperty("--gooey-dir", dir < 0 ? "-1" : "1");
    el.classList.remove("gooey-view-in");
    void el.offsetWidth; // restart the animation
    // The class stays after the animation: taking it off would hand the
    // element back to its own entrance animation (e.g. .rm-pane), replaying it.
    el.classList.add("gooey-view-in");
  }

  // onFrame(lobeA, lobeB) gets the two ends' [left, right] on every frame.
  function moveGooeyPill(pill, button, { animate = true, from = null, onDone = null, onFrame = null } = {}) {
    if (!pill.querySelector("svg")) pill.innerHTML = "<svg><path></path></svg>";
    const height = button.offsetHeight;
    const corner = parseFloat(getComputedStyle(button).borderTopLeftRadius) || height / 2;
    pill.style.top = `${button.offsetTop}px`;
    const to = [button.offsetLeft, button.offsetLeft + button.offsetWidth];
    const start = from || (pill.style.width ? [pill.offsetLeft, pill.offsetLeft + pill.offsetWidth] : null);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduce || !start || (start[0] === to[0] && start[1] === to[1])) {
      drawGooeyPill(pill, to, to, height, 0, corner);
      onFrame?.(to, to);
      onDone?.();
      return { cancel() {} };
    }
    const movingRight = to[0] > start[0];
    // The two buttons, left one first.
    const [leftButton, rightButton] = movingRight ? [start, to] : [to, start];
    const duration = 620;
    const maxDepth = height * 0.3;
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const startTime = performance.now();
    let frameId = null;
    onFrame?.(start, start);
    const frame = now => {
      const t = Math.min(1, (now - startTime) / duration);
      const lead = ease(Math.min(1, t / 0.6));
      const trail = ease(Math.max(0, (t - 0.35) / 0.65));
      const left = movingRight ? start[0] + (to[0] - start[0]) * trail : start[0] + (to[0] - start[0]) * lead;
      const right = movingRight ? start[1] + (to[1] - start[1]) * lead : start[1] + (to[1] - start[1]) * trail;
      // Each lobe keeps the shape of its button and is never thinner than its height.
      const lobeA = [left, Math.min(right, Math.max(leftButton[1], left + height))];
      const lobeB = [Math.max(left, Math.min(rightButton[0], right - height)), right];
      drawGooeyPill(pill, lobeA, lobeB, height, t < 1 ? maxDepth : 0, corner);
      onFrame?.(lobeA, lobeB);
      if (t < 1) frameId = requestAnimationFrame(frame);
      else onDone?.();
    };
    frameId = requestAnimationFrame(frame);
    return { cancel: () => cancelAnimationFrame(frameId) };
  }

