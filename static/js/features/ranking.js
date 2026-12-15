"use strict";

  function shell(content, layoutClass = "") {
    document.body.innerHTML =
      `<div class="shell${layoutClass ? ` ${layoutClass}` : ""}">
         ${content}
         <footer class="footer-note app-footer">
           For educational purposes only. Use responsibly and in accordance with applicable laws.
         </footer>
       </div>
       <div id="app-notice" class="notice hidden"></div>`;
  }

  function header() {
    return `
      <header class="topbar">
        <div class="brand">
          <div class="logo">PR</div>
          <div>
            <h1>Power Ranking</h1>
            <div class="subtitle">Player tiers, match results, and ranking history</div>
          </div>
        </div>

        <div class="topbar-actions">
          ${state?.current_user ? `
            <div class="muted small" style="text-align:right">
              ${escapeHtml(state.current_user.username)}
              · <span class="badge">${escapeHtml(state.current_user.role)}</span>
            </div>
          ` : ""}
          ${themePicker()}
          ${state?.current_user ? `
            <button class="ghost" data-action="password">Change password</button>
            <button data-action="logout">Log out</button>
          ` : ""}
        </div>
      </header>
    `;
  }

  function themePicker() {
    return `
      <label class="theme-control" for="theme-select">
        <span>Theme</span>
        <select id="theme-select" aria-label="Color theme">
          <option value="light" ${activeTheme === "light" ? "selected" : ""}>Light</option>
          <option value="dark" ${activeTheme === "dark" ? "selected" : ""}>Dark</option>
        </select>
      </label>
    `;
  }

  function sidebar() {
    const user = state.current_user;
    return `
      <aside class="sidebar">
        <div class="brand">
          <div class="logo">PR</div>
          <div>
            <h1>Power Ranking</h1>
            <div class="subtitle">Tiers, results and history</div>
          </div>
        </div>

        ${themePicker()}
        ${nav()}

        <div class="sidebar-account">
          <div class="muted small">
            ${escapeHtml(user.username)}
            · <span class="badge">${escapeHtml(user.role)}</span>
          </div>
          ${user.role === "Admin" ? `
            <div class="view-as" role="group" aria-label="View the app as">
              <span class="muted small">View as</span>
              <div class="view-as-seg">
                ${["Admin", ...PREVIEW_ROLES].map(role => `
                  <button type="button" data-action="view-as" data-role="${role}"
                    class="${effectiveRole() === role ? "active" : ""}"
                    aria-pressed="${effectiveRole() === role}">${role}</button>
                `).join("")}
              </div>
            </div>
          ` : ""}
          <button class="ghost" data-action="password">Change password</button>
          <button data-action="logout">Log out</button>
        </div>
      </aside>
    `;
  }

  function renderLogin() {
    if (state?.bootstrap_required) {
      shell(`
        ${header()}
        <div class="login-wrap">
          <section class="panel">
            <h2>Set up the first Admin</h2>
            <p class="muted">Create the first administrator account. Password must contain at least 10 characters.</p>

            <form id="bootstrap-form">
              <div class="field">
                <label>Username</label>
                <input name="username" minlength="3" maxlength="64" required autocomplete="username">
              </div>

              <div class="field" style="margin-top:12px">
                <label>Password</label>
                <input name="password" type="password" minlength="10" required autocomplete="new-password">
              </div>

              <div class="field" style="margin-top:12px">
                <label>Backup password (optional, minimum 10 characters)</label>
                <input name="backup_password" type="password" minlength="10" autocomplete="new-password">
              </div>

              <div class="field" style="margin-top:12px">
                <label>Confirm backup password</label>
                <input name="backup_confirm" type="password" minlength="10" autocomplete="new-password">
              </div>

              <div class="form-actions">
                <button class="primary" type="submit">Create Admin account</button>
              </div>
            </form>
          </section>
        </div>
      `);

      setupPasswordToggles();
      return;
    }

    shell(`
      ${header()}
      <div class="login-wrap">
        <section class="panel auth-view" id="login-view">
          <h2>Welcome back</h2>
          <p class="muted">Sign in to view your Power Ranking workspace.</p>

          <form id="login-form">
            <div class="field">
              <label>Username</label>
              <input name="username" required autocomplete="username">
            </div>

            <div class="field" style="margin-top:12px">
              <label>Main password</label>
              <input name="password" type="password" required autocomplete="current-password">
            </div>

            <div class="form-actions">
              <button class="primary" type="submit">Sign in</button>
              <button type="button" data-action="show-auth-view" data-view="recovery-view">Forgot password?</button>
              <button type="button" data-action="show-auth-view" data-view="register-view">Create account</button>
            </div>
          </form>
        </section>

        <section class="panel auth-view hidden" id="recovery-view">
          <h2>Reset main password</h2>
          <p class="muted small">Use your backup password to set a new main password. The old password cannot be retrieved.</p>

          <form id="recovery-form">
            <div class="field">
              <label>Username</label>
              <input name="username" required autocomplete="username">
            </div>
            <div class="field" style="margin-top:12px">
              <label>Backup password</label>
              <input name="backup_password" type="password" required autocomplete="current-password">
            </div>
            <div class="field" style="margin-top:12px">
              <label>New main password (minimum 10 characters)</label>
              <input name="new_password" type="password" minlength="10" required autocomplete="new-password">
            </div>
            <div class="field" style="margin-top:12px">
              <label>Confirm new main password</label>
              <input name="confirm_password" type="password" minlength="10" required autocomplete="new-password">
            </div>
            <div class="form-actions">
              <button class="primary" type="submit">Reset password</button>
              <button type="button" data-action="show-auth-view" data-view="login-view">Back to sign in</button>
            </div>
          </form>
        </section>

        <section class="panel auth-view hidden" id="register-view">
          <h2>Create account</h2>
          <p class="muted small">New accounts are inactive until an Admin approves them. The approval queue is limited to 100 accounts. A backup password is optional but recommended.</p>

          <form id="register-form">
            <div class="field">
              <label>Username</label>
              <input name="username" minlength="3" maxlength="64" required autocomplete="username">
            </div>
            <div class="field" style="margin-top:12px">
              <label>Main password (minimum 10 characters)</label>
              <input name="password" type="password" minlength="10" required autocomplete="new-password">
            </div>
            <div class="field" style="margin-top:12px">
              <label>Confirm main password</label>
              <input name="confirm_password" type="password" minlength="10" required autocomplete="new-password">
            </div>
            <div class="field" style="margin-top:12px">
              <label>Backup password (optional, minimum 10 characters)</label>
              <input name="backup_password" type="password" minlength="10" autocomplete="new-password">
            </div>
            <div class="field" style="margin-top:12px">
              <label>Confirm backup password</label>
              <input name="backup_confirm" type="password" minlength="10" autocomplete="new-password">
            </div>
            <div class="form-actions">
              <button class="primary" type="submit">Create account</button>
              <button type="button" data-action="show-auth-view" data-view="login-view">Back to sign in</button>
            </div>
          </form>
        </section>
      </div>
    `);

    setupPasswordToggles();
  }

  function nav() {
    const tabs = [
      ["ranking", "Ranking"],
      ["random-teams", "Random teams"],
      ["matches", "Matches"],
      ["drink-shop", "Drink orders"],
      ...(roleIs("Admin") ? [["players", "Manage players"], ["users", "Manage users"]] : [])
    ];

    return `
      <nav class="tabs">
        ${tabs.map(([id, label]) => `
          <button data-tab="${id}" class="${activeTab === id ? "active" : ""}">
            ${label}
            ${id === "users" && state.pending_user_approval_count > 0
              ? `<span class="tab-notification" aria-label="${state.pending_user_approval_count} pending registration requests">${state.pending_user_approval_count}</span>`
              : ""}
          </button>
        `).join("")}
      </nav>
    `;
  }

  function updateApprovalNotification(count) {
    const usersTab = $('[data-tab="users"]');
    if (!usersTab) return;

    let badge = $(".tab-notification", usersTab);
    if (count > 0) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "tab-notification";
        usersTab.appendChild(badge);
      }
      badge.textContent = String(count);
      badge.setAttribute(
        "aria-label",
        `${count} pending registration requests`
      );
    } else if (badge) {
      badge.remove();
    }
  }

  function startApprovalNotificationPolling() {
    if (approvalPollTimer !== null) return;

    approvalPollTimer = setInterval(async () => {
      if (!roleIs("Admin")) return;

      try {
        const latestState = await request("/state");
        if (latestState.current_user?.role !== "Admin") return;

        state.pending_user_approval_count =
          latestState.pending_user_approval_count || 0;
        state.users = latestState.users || [];
        updateApprovalNotification(state.pending_user_approval_count);
      } catch (error) {
        console.error("Unable to refresh pending registration count:", error);
      }
    }, 30000);
  }

  // Export the current ranking to a UTF-8 text file.
  function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatDateDDMM(dateValue) {
    const parts = String(dateValue || "").split("-");
    if (parts.length !== 3) return "";
    return `${parts[2]}/${parts[1]}`;
  }

  function normalizePlayerName(name) {
    return String(name ?? "").trim();
  }

  function getExportPlayers() {
    return (state?.players || []).slice();
  }

  function getRankingExportSections() {
    const players = getExportPlayers();
    const tierPoints = { 1: 5, 2: 4, 3: 3, 4: 2, 5: 1 };
    return Array.from({ length: 5 }, (_, index) => {
      const tier = index + 1;
      const members = players.filter(p => Number(p.tier) === tier);
      return {
        tier,
        points: tierPoints[tier],
        players: members.map(player => ({
          name: normalizePlayerName(player.name),
          stars: Math.max(0, Math.min(10, Number(player.stars) || 0)),
          winStreak: Math.max(0, Number(player.win_streak) || 0),
          loseStreak: Math.max(0, Number(player.lose_streak) || 0),
          playStreak: Math.max(0, Number(player.play_streak) || 0),
          offStreak: Math.max(0, Number(player.off_streak) || 0)
        }))
      };
    });
  }

  function buildRankingExportText(dateValue) {
    return buildRankingPreviewMarkdown(dateValue);
  }

  function buildRankingPreviewMarkdown(dateValue) {
    const lines = [
      "# Power Ranking",
      "",
      `## ${formatDateDDMM(dateValue)}`,
      ""
    ];
    const header = ["Tier", "Player", "Stars", "Win streak", "Lose streak", "Play streak", "Off streak"];
    const rows = [];

    for (const { tier, players } of getRankingExportSections()) {
      players.forEach(player => {
        rows.push([
          String(tier),
          player.name,
          String(player.stars),
          String(player.winStreak),
          String(player.loseStreak),
          String(player.playStreak),
          String(player.offStreak)
        ]);
      });
    }
    if (!getExportPlayers().length) {
      rows.push(["—", "No players", "—", "—", "—", "—", "—"]);
    }

    const displayWidth = value => Array.from(value).reduce((width, character) => {
      const codePoint = character.codePointAt(0);
      if (
        codePoint === 0x200d
        || (codePoint >= 0xfe00 && codePoint <= 0xfe0f)
        || (codePoint >= 0x0300 && codePoint <= 0x036f)
      ) return width;
      return width + (
        codePoint >= 0x1100
        && (
          codePoint <= 0x11ff
          || (codePoint >= 0x2e80 && codePoint <= 0xa4cf)
          || (codePoint >= 0xac00 && codePoint <= 0xd7ff)
          || (codePoint >= 0xf900 && codePoint <= 0xfaff)
          || (codePoint >= 0xfe10 && codePoint <= 0xfe6f)
          || (codePoint >= 0xff00 && codePoint <= 0xff60)
          || (codePoint >= 0x1f000 && codePoint <= 0x1faff)
        ) ? 2 : 1
      );
    }, 0);
    const widths = header.map((cell, index) =>
      Math.max(3, displayWidth(cell), ...rows.map(row => displayWidth(row[index])))
    );
    const formatRow = cells => `| ${cells.map((cell, index) => {
      const escapedCell = String(cell).replace(/\|/g, "\\|");
      return escapedCell + " ".repeat(widths[index] - displayWidth(cell));
    }).join(" | ")} |`;

    lines.push(
      formatRow(header),
      `| ${widths.map(width => "-".repeat(width)).join(" | ")} |`,
      ...rows.map(formatRow)
    );
    lines.push("");

    return lines.join("\n").trimEnd() + "\n";
  }

  function renderRankingMarkdown(markdown) {
    let inList = false;
    const html = [];
    const lines = markdown.split(/\r?\n/);
    const parseTableRow = line => {
      const content = line.trim().slice(1, -1);
      const cells = [];
      let cell = "";
      for (let index = 0; index < content.length; index++) {
        if (content[index] === "\\" && content[index + 1] === "|") {
          cell += "|";
          index++;
        } else if (content[index] === "|") {
          cells.push(cell.trim());
          cell = "";
        } else {
          cell += content[index];
        }
      }
      cells.push(cell.trim());
      return cells;
    };

    for (let index = 0; index < lines.length; index++) {
      const line = lines[index].trim();
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      const listItem = line.match(/^[-+]\s+(.+)$/);
      const isTable = line.startsWith("|") && line.endsWith("|")
        && index + 1 < lines.length
        && /^\|[\s:|-]+\|$/.test(lines[index + 1].trim());

      if (listItem) {
        if (!inList) {
          html.push("<ul>");
          inList = true;
        }
        html.push(`<li>${escapeHtml(listItem[1])}</li>`);
        continue;
      }

      if (inList) {
        html.push("</ul>");
        inList = false;
      }

      if (isTable) {
        const headerCells = parseTableRow(line);
        html.push("<table><thead><tr>");
        html.push(headerCells.map(cell => `<th>${escapeHtml(cell)}</th>`).join(""));
        html.push("</tr></thead><tbody>");
        index += 2;
        while (index < lines.length) {
          const row = lines[index].trim();
          if (!row.startsWith("|") || !row.endsWith("|")) break;
          html.push("<tr>");
          html.push(parseTableRow(row).map(cell => `<td>${escapeHtml(cell)}</td>`).join(""));
          html.push("</tr>");
          index++;
        }
        html.push("</tbody></table>");
        index--;
      } else if (heading) {
        const level = heading[1].length;
        html.push(`<h${level}>${escapeHtml(heading[2])}</h${level}>`);
      } else if (line) {
        html.push(`<p>${escapeHtml(line)}</p>`);
      }
    }

    if (inList) html.push("</ul>");
    return html.join("");
  }

  function formatRankingChange(event) {
    const before = event.before;
    const after = event.after;
    if (!before || !after) return String(event.description || "");

    const beforeText = `Tier ${before.tier}, ${before.stars} stars`;
    const afterText = `Tier ${after.tier}, ${after.stars} stars`;
    const descriptions = {
      promotion: `Promoted: ${beforeText} → ${afterText}`,
      demotion: `Demoted: ${beforeText} → ${afterText}`,
      star_up: `Stars increased: ${beforeText} → ${afterText}`,
      star_down: `Stars decreased: ${beforeText} → ${afterText}`,
      unchanged: `Unchanged: ${afterText}`
    };
    return descriptions[event.type] || String(event.description || "");
  }

  function formatRankingChangeReason(event) {
    // The server writes the reason with the rule the match used.
    if (event.reason) return String(event.reason);
    if (event.category === "attendance_penalty") {
      return "Absent for 2 consecutive matches: -1 star";
    }
    if (event.category === "attendance_reward") {
      return "Played 3 consecutive matches: +1 star";
    }
    if (event.category === "win_streak_reward") {
      return "Won 3 consecutive matches: +1 star";
    }
    return "";
  }

  function defaultExportFilename(dateValue) {
    const parts = String(dateValue || getLocalDateString()).split("-");
    if (parts.length !== 3) return "Power ranking.txt";
    return `Power ranking ${parts[2]}-${parts[1]}-${parts[0]}.txt`;
  }

  function getExportSettings() {
    const dateValue = $("#export-date")?.value || getLocalDateString();
    let filename = ($("#export-filename")?.value || "").trim();

    if (!filename) filename = defaultExportFilename(dateValue);
    if (!filename.toLowerCase().endsWith(".txt")) filename += ".txt";

    filename = filename.replace(/[\\/:*?"<>|]/g, "_");

    return { dateValue, filename };
  }

  function updateExportPreview() {
    const preview = $("#export-preview");
    if (!preview) return;

    const { dateValue } = getExportSettings();
    preview.innerHTML = renderRankingMarkdown(
      buildRankingPreviewMarkdown(dateValue)
    );
  }

  async function copyRankingPreviewMarkdown() {
    if (!navigator.clipboard?.writeText) {
      throw new Error("Clipboard access is unavailable in this browser.");
    }

    const { dateValue } = getExportSettings();
    await navigator.clipboard.writeText(
      buildRankingPreviewMarkdown(dateValue)
    );
    showNotice("Markdown copied.");
  }

  const RANKING_FILE_FORMAT = "power-ranking-ranking";
  const RANKING_FILE_FIELDS = [
    "tier", "stars", "win_streak", "lose_streak", "play_streak", "off_streak"
  ];

  // Ranking files are encrypted with AES-256-CBC. The key comes from the
  // user's passphrase through PBKDF2-SHA256 with a random salt; each file
  // also gets a random IV. Nothing about the passphrase is stored.
  const RANKING_ENCRYPTED_FORMAT = "power-ranking-ranking-encrypted";
  const RANKING_KDF_ITERATIONS = 250000;
  const RANKING_KEY_MIN_LENGTH = 8;

  function bytesToBase64(bytes) {
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }

  function base64ToBytes(text) {
    const raw = atob(String(text || ""));
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  function requireWebCrypto() {
    if (!window.crypto?.subtle) {
      throw new Error(
        "Encryption needs a secure page: open the app via https:// or http://localhost."
      );
    }
  }

  async function deriveRankingKey(passphrase, salt, iterations) {
    const material = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      material,
      { name: "AES-CBC", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptRankingText(plainText, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveRankingKey(passphrase, salt, RANKING_KDF_ITERATIONS);
    const cipher = await crypto.subtle.encrypt(
      { name: "AES-CBC", iv }, key, new TextEncoder().encode(plainText)
    );
    return {
      format: RANKING_ENCRYPTED_FORMAT,
      version: 1,
      cipher: "AES-256-CBC",
      kdf: "PBKDF2-SHA256",
      iterations: RANKING_KDF_ITERATIONS,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      data: bytesToBase64(new Uint8Array(cipher))
    };
  }

  async function decryptRankingFile(envelope, passphrase) {
    const iterations = Number(envelope.iterations);
    if (
      envelope.cipher !== "AES-256-CBC" || envelope.kdf !== "PBKDF2-SHA256"
      || !Number.isInteger(iterations) || iterations < 1000 || iterations > 10000000
    ) {
      throw new Error("This encrypted ranking file uses settings this app does not support.");
    }
    try {
      const key = await deriveRankingKey(passphrase, base64ToBytes(envelope.salt), iterations);
      const plain = await crypto.subtle.decrypt(
        { name: "AES-CBC", iv: base64ToBytes(envelope.iv) }, key, base64ToBytes(envelope.data)
      );
      return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain));
    } catch {
      // A wrong key normally fails the padding check or yields garbage.
      throw new Error("Wrong key, or the file is damaged.");
    }
  }

  function rankingExportData() {
    return {
      format: RANKING_FILE_FORMAT,
      version: 1,
      exported_at: new Date().toISOString(),
      players: (state.players || []).map(player => {
        const row = { name: player.name };
        RANKING_FILE_FIELDS.forEach(field => { row[field] = Number(player[field]) || 0; });
        row.style = player.style || "";
        row.icon = player.icon || "";
        return row;
      })
    };
  }

  function downloadJson(value, filename) {
    const blob = new Blob(
      [`${JSON.stringify(value, null, 2)}\n`],
      { type: "application/json;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  // ---- Small popover under the data buttons (export key / import key) ----
  let rankingIoPop = null;

  function closeRankingIoPop() {
    if (!rankingIoPop) return;
    rankingIoPop.cleanup();
    rankingIoPop.element.remove();
    rankingIoPop = null;
  }

  function secretInputMarkup(name, placeholder) {
    return `<input class="app-dialog-secret" name="${name}" type="text" placeholder="${placeholder}"
      autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
      data-lpignore="true" data-1p-ignore="true" data-bwignore="true">`;
  }

  function openRankingIoPop(mode, body, onSubmit) {
    closeRankingIoPop();
    const host = $(".rk-actions");
    if (!host) return;

    const element = document.createElement("form");
    element.className = "rk-pop";
    element.dataset.mode = mode;
    element.noValidate = true;
    element.innerHTML = `
      ${body}
      <p class="rk-pop-error" role="alert" hidden></p>
      <div class="rk-pop-actions">
        <button type="button" data-pop="cancel">Cancel</button>
        <button type="submit" class="primary">${mode === "export" ? "Export" : "Import"}</button>
      </div>`;
    host.appendChild(element);

    const showError = message => {
      const error = $(".rk-pop-error", element);
      error.textContent = message;
      error.hidden = !message;
    };
    const onPointerDown = event => {
      if (!element.contains(event.target) && !event.target.closest?.("[data-action$='-ranking-data']")) {
        closeRankingIoPop();
      }
    };
    const onKey = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRankingIoPop();
      }
    };
    element.addEventListener("submit", async event => {
      event.preventDefault();
      event.stopPropagation();
      const submit = $("button[type='submit']", element);
      submit.disabled = true;
      showError("");
      try {
        await onSubmit(element);
      } catch (error) {
        showError(error.message);
      } finally {
        submit.disabled = false;
      }
    });
    element.addEventListener("click", event => {
      if (event.target.closest("[data-pop='cancel']")) closeRankingIoPop();
    });
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKey, true);

    rankingIoPop = {
      mode,
      element,
      cleanup() {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("keydown", onKey, true);
      }
    };
    ($("input", element) || $("button[type='submit']", element)).focus();
  }

  function toggleRankingExportPop() {
    // A re-render may have removed an open popover from the page.
    if (rankingIoPop && !rankingIoPop.element.isConnected) closeRankingIoPop();
    if (rankingIoPop?.mode === "export") {
      closeRankingIoPop();
      return;
    }
    // Encryption is optional: without it the file is plain JSON anyone can read.
    // Web Crypto is only there on a secure page, so offer it only when present.
    const canEncrypt = Boolean(window.crypto?.subtle);
    openRankingIoPop("export", `
      <div class="rk-pop-title">Export ranking</div>
      <label class="rk-pop-check" ${canEncrypt ? "" : `title="Encryption needs https:// or http://localhost"`}>
        <input type="checkbox" name="encrypt" ${canEncrypt ? "checked" : "disabled"}>
        <span>Encrypt with a key</span>
      </label>
      <div class="rk-pop-keys" ${canEncrypt ? "" : "hidden"}>
        ${secretInputMarkup("key", `Key (min ${RANKING_KEY_MIN_LENGTH} characters)`)}
        ${secretInputMarkup("confirm", "Repeat key")}
      </div>
      <p class="rk-pop-note" ${canEncrypt ? "hidden" : ""}>Plain JSON: anyone with the file can read it.</p>
    `, async form => {
      const encrypt = form.elements.encrypt.checked;
      const key = form.elements.key.value;
      if (encrypt) {
        requireWebCrypto();
        if (key.length < RANKING_KEY_MIN_LENGTH) {
          throw new Error(`At least ${RANKING_KEY_MIN_LENGTH} characters.`);
        }
        if (form.elements.confirm.value !== key) throw new Error("Keys do not match.");
      }
      const data = rankingExportData();
      const now = new Date();
      const pad = value => String(value).padStart(2, "0");
      const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      if (encrypt) {
        downloadJson(await encryptRankingText(JSON.stringify(data), key), `ranking-${day}.encrypted.json`);
      } else {
        downloadJson(data, `ranking-${day}.json`);
      }
      closeRankingIoPop();
      showNotice(`Ranking exported${encrypt ? "" : " without encryption"} (${data.players.length} players).`);
    });
    // Show the key fields only while encryption is on.
    const pop = rankingIoPop?.element;
    if (canEncrypt) pop?.elements.key.focus();
    pop?.elements.encrypt.addEventListener("change", event => {
      const on = event.target.checked;
      $(".rk-pop-keys", pop).hidden = !on;
      $(".rk-pop-note", pop).hidden = on;
      $(".rk-pop-error", pop).hidden = true;
      (on ? pop.elements.key : $("button[type='submit']", pop)).focus();
    });
  }

  // After a file is chosen: read it, then ask for the key in the popover.
  async function importRankingFile(input) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    try {
      if (file.size > 1024 * 1024) throw new Error("Ranking file must be 1 MB or smaller.");
      let parsed;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error("The selected file is not valid JSON.");
      }
      const encrypted = parsed?.format === RANKING_ENCRYPTED_FORMAT && parsed.version === 1;
      if (!encrypted && parsed?.format !== RANKING_FILE_FORMAT) {
        throw new Error("This is not a ranking file exported from Current ranking.");
      }
      if (encrypted) requireWebCrypto();

      openRankingIoPop("import", `
        <div class="rk-pop-title">Import ranking</div>
        <div class="rk-pop-file" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</div>
        ${encrypted ? secretInputMarkup("key", "Key") : ""}
      `, async form => {
        const data = encrypted ? await decryptRankingFile(parsed, form.elements.key.value) : parsed;
        if (
          !data || data.format !== RANKING_FILE_FORMAT || data.version !== 1
          || !Array.isArray(data.players) || !data.players.length
        ) {
          throw new Error("This is not a ranking file exported from Current ranking.");
        }
        const result = await request("/admin/players/import-ranking", {
          method: "POST",
          body: { players: data.players }
        });
        closeRankingIoPop();
        showNotice(`${result?.message || "Ranking imported."} Use ↶ to undo.`);
        await refreshState();
      });
    } catch (error) {
      showNotice(error.message, "error");
    }
  }

  async function saveRankingExport() {
    const { dateValue, filename } = getExportSettings();

    if (!dateValue) {
      throw new Error("Please select an export date.");
    }

    const content = buildRankingExportText(dateValue);
    const blob = new Blob(["\uFEFF", content], {
      type: "text/plain;charset=utf-8"
    });

    if (typeof window.showSaveFilePicker === "function") {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{
          description: "Text file",
          accept: { "text/plain": [".txt"] }
        }]
      });

      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();

      showNotice(`Exported ${filename}`);
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showNotice(
      "Export started. Choose the save location in your browser settings if prompted."
    );
  }

  /* ---- Edit several players at once: tick players, then apply the same change ---- */
  const RANKING_EDIT_FIELDS = ["tier", "stars", "win_streak", "lose_streak", "play_streak", "off_streak"];
  const RANKING_STREAK_FIELDS = [
    ["win_streak", "🔥", "Win streak"],
    ["lose_streak", "🥀", "Lose streak"],
    ["play_streak", "⚽", "Play streak"],
    ["off_streak", "💤", "Off streak"]
  ];
  let rankingBulkEdit = false;
  let rankingBulkDraft = new Map();   // name -> { field: value } for edited players
  let rankingBulkSelected = new Set(); // ticked player names
  let rankingBulkFormValues = {};      // what is typed in the panel, kept across re-renders

  function rankingBulkValue(player, field) {
    const draft = rankingBulkDraft.get(player.name);
    return draft && field in draft ? draft[field] : Number(player[field] ?? 0);
  }

  function rankingBulkChangedNames() {
    const byName = new Map((state.players || []).map(p => [p.name, p]));
    return [...rankingBulkDraft.keys()].filter(name => {
      const player = byName.get(name);
      return player && RANKING_EDIT_FIELDS.some(field => rankingBulkValue(player, field) !== Number(player[field] ?? 0));
    });
  }

  // A cell showing old → new when the pending change differs.
  function rankingBulkCell(player, field, format = value => value) {
    const before = Number(player[field] ?? 0);
    const after = rankingBulkValue(player, field);
    return after === before
      ? `<span class="rk-val">${format(before)}</span>`
      : `<span class="rk-val is-changed"><s>${format(before)}</s> → <b>${format(after)}</b></span>`;
  }

  function rankingBulkRow(p, i) {
    const changed = rankingBulkChangedNames().includes(p.name);
    const ticked = rankingBulkSelected.has(p.name);
    return `
      <tr class="rk-edit-row ${changed ? "is-changed" : ""} ${ticked ? "is-selected" : ""}" data-bulk-row="${escapeHtml(p.name)}">
        <td class="rk-check"><input type="checkbox" data-bulk-select data-name="${escapeHtml(p.name)}"
          ${ticked ? "checked" : ""} aria-label="Select ${escapeHtml(p.name)}"></td>
        <td><span class="rank-no rank-no-${i < 3 ? i + 1 : 0}">${i + 1}</span></td>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${rankingBulkCell(p, "tier", value => `Tier ${value}`)}</td>
        <td>${rankingBulkCell(p, "stars", value => `${value}★`)}</td>
        ${RANKING_STREAK_FIELDS.map(([field, icon]) => `<td>${rankingBulkCell(p, field, value => `${icon} ${value}`)}</td>`).join("")}
        <td>
          <button type="button" class="rk-revert" data-action="ranking-bulk-revert" data-name="${escapeHtml(p.name)}"
            ${changed ? "" : "hidden"} title="Undo this player's changes">↺ Undo</button>
        </td>
      </tr>
    `;
  }

  function rankingBulkPanel() {
    const players = state.players || [];
    const typed = name => escapeHtml(rankingBulkFormValues[name] ?? "");
    const picked = (name, value) => (rankingBulkFormValues[name] ?? "") === value ? "selected" : "";
    const selected = players.filter(p => rankingBulkSelected.has(p.name)).length;
    const changed = rankingBulkChangedNames().length;
    return `
      <div class="rk-bulk-bar" role="region" aria-label="Edit multiple players">
        <div class="rk-bulk-top">
          <strong class="rk-bulk-selected">${selected} selected</strong>
          <button type="button" class="rk-link" data-action="ranking-bulk-select" data-select="all">Select all</button>
          <button type="button" class="rk-link" data-action="ranking-bulk-select" data-select="none" ${selected ? "" : "disabled"}>Clear</button>
          ${[1, 2, 3, 4, 5].map(t => `
            <button type="button" class="rk-link" data-action="ranking-bulk-select" data-select="tier-${t}" title="Tick every Tier ${t} player">+ T${t}</button>
          `).join("")}
        </div>
        <form class="rk-bulk-form" id="rk-bulk-form">
          <label>Tier
            <select name="tier"><option value="">Keep</option>${[1, 2, 3, 4, 5].map(t => `<option value="${t}" ${picked("tier", String(t))}>Tier ${t}</option>`).join("")}</select>
          </label>
          <label>Stars
            <span class="rk-bulk-pair">
              <select name="stars_op" aria-label="How to change stars">
                <option value="set">Set to</option>
                <option value="add" ${picked("stars_op", "add")}>+ Add</option>
                <option value="sub" ${picked("stars_op", "sub")}>− Remove</option>
              </select>
              <input name="stars" type="number" min="0" max="10" step="1" placeholder="Keep" value="${typed("stars")}">
            </span>
          </label>
          ${RANKING_STREAK_FIELDS.map(([field, icon, label]) => `
            <label>${icon} ${label}
              <input name="${field}" type="number" min="0" step="1" placeholder="Keep" value="${typed(field)}">
            </label>
          `).join("")}
          <button type="submit" class="primary" ${selected ? "" : "disabled"}>Apply to ${selected} selected</button>
        </form>
        <div class="rk-bulk-foot">
          <span class="rk-bulk-hint">Empty fields are kept. Changes are only a preview in the table until you save. Stars of 4 or more move the player up a tier.</span>
          <span class="rk-bulk-count">${changed ? `${changed} player(s) changed` : "No changes yet"}</span>
          <button type="button" data-action="ranking-bulk-toggle">Cancel</button>
          <button type="button" class="primary" data-action="ranking-bulk-save" ${changed ? "" : "disabled"}>💾 Save all</button>
        </div>
      </div>
    `;
  }

  function setRankingBulkSelection(target, checked) {
    const players = state.players || [];
    if (target === "all") players.forEach(p => rankingBulkSelected.add(p.name));
    else if (target === "none") rankingBulkSelected.clear();
    else if (String(target).startsWith("tier-")) {
      const tier = Number(String(target).slice(5));
      players.filter(p => Number(p.tier) === tier).forEach(p => rankingBulkSelected.add(p.name));
    } else if (checked) rankingBulkSelected.add(target);
    else rankingBulkSelected.delete(target);
  }

  // Apply the panel's values to every ticked player (pending until Save all).
  function applyRankingBulkForm(form) {
    const players = (state.players || []).filter(p => rankingBulkSelected.has(p.name));
    if (!players.length) throw new Error("Tick at least one player first.");
    const read = name => {
      const raw = form.elements[name]?.value.trim() ?? "";
      if (raw === "") return null;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0) throw new Error("Values must be whole numbers of 0 or more.");
      return value;
    };
    const tier = read("tier");
    const stars = read("stars");
    const starsOp = form.elements.stars_op.value;
    const streaks = Object.fromEntries(RANKING_STREAK_FIELDS.map(([field]) => [field, read(field)]));
    if (stars !== null && starsOp === "set" && stars > 10) throw new Error("Stars must be from 0 to 10.");
    if (streaks.win_streak > 0 && streaks.lose_streak > 0) {
      throw new Error("A player cannot be on a win streak and a lose streak at the same time.");
    }
    if (tier === null && stars === null && Object.values(streaks).every(value => value === null)) {
      throw new Error("Fill in at least one field to change.");
    }

    players.forEach(player => {
      const draft = rankingBulkDraft.get(player.name) || {};
      if (tier !== null) draft.tier = tier;
      if (stars !== null) {
        const current = rankingBulkValue(player, "stars");
        const next = starsOp === "add" ? current + stars : starsOp === "sub" ? current - stars : stars;
        draft.stars = Math.max(0, Math.min(10, next));
      }
      Object.entries(streaks).forEach(([field, value]) => { if (value !== null) draft[field] = value; });
      // Win and lose streaks are exclusive: the one just set wins.
      if (streaks.win_streak > 0) draft.lose_streak = 0;
      if (streaks.lose_streak > 0) draft.win_streak = 0;
      rankingBulkDraft.set(player.name, draft);
    });
    rankingBulkFormValues = {};
  }

  function setRankingBulkEdit(on) {
    rankingBulkEdit = Boolean(on);
    rankingBulkDraft = new Map();
    rankingBulkSelected = new Set();
    rankingBulkFormValues = {};
  }

  function revertRankingBulkPlayer(name) {
    rankingBulkDraft.delete(name);
  }

  async function saveRankingBulkEdit() {
    const byName = new Map((state.players || []).map(p => [p.name, p]));
    const names = rankingBulkChangedNames();
    if (!names.length) return;
    const edits = names.map(name => {
      const player = byName.get(name);
      const edit = { name };
      RANKING_EDIT_FIELDS.forEach(field => {
        const value = rankingBulkValue(player, field);
        if (!Number.isInteger(value)) throw new Error(`${name}: ${field.replace("_", " ")} must be a whole number.`);
        if (value < 0) throw new Error(`${name}: ${field.replace("_", " ")} cannot be negative.`);
        edit[field] = value;
      });
      if (edit.tier < 1 || edit.tier > 5) throw new Error(`${name}: tier must be from 1 to 5.`);
      if (edit.stars > 10) throw new Error(`${name}: stars must be from 0 to 10.`);
      if (edit.win_streak > 0 && edit.lose_streak > 0) {
        throw new Error(`${name}: a player on a win streak cannot have a lose streak.`);
      }
      return edit;
    });
    await request("/admin/players/edit-bulk", { method: "POST", body: { players: edits } });
    setRankingBulkEdit(false);
    showNotice(`${edits.length} player(s) updated.`);
    await refreshState();
  }

  // Built-in looks an Admin can give a player (display only). They cannot be
  // changed or deleted; each also serves as a starting point ("preset") for
  // a custom look, with colours close to its own CSS.
  const PLAYER_STYLES = {
    diamond: {
      icon: "💎", label: "Diamond", note: "Icy, sparkling — above gold",
      preset: { colors: ["#f3fcff", "#d4f0ff", "#e9e2ff"], border: "#6cc4ea", text: "#17587a", glow: "soft", effect: "twinkle" }
    },
    // Shown as "GOAT"; the stored key stays "mythic" so saved looks keep working.
    mythic: {
      icon: "🐐", label: "GOAT", note: "Shifting holographic rainbow — the very top",
      preset: { colors: ["#ffd6e4", "#ffeaa8", "#bfe7ff"], border: "#a97cf5", text: "#47207a", glow: "soft", effect: "holo" }
    },
    // Shown as "Chitken"; the stored key stays "rusty" so saved looks keep working.
    rusty: {
      icon: "🐣", label: "Chitken", note: "Fresh out of the egg, in a straw nest",
      preset: { colors: ["#fffcf2", "#fff8e7", "#f7ecd0"], border: "#d4a017", text: "#6b4a1f", glow: "none", effect: "none" }
    },
    cursed: {
      icon: "💀", label: "Cursed", note: "Dark and glitchy",
      preset: { colors: ["#2a2233", "#3b2d47", "#251d2c"], border: "#6e5a88", text: "#eadff7", glow: "soft", effect: "glitch" }
    }
  };
  const LOOK_EFFECTS = { none: "None", holo: "Rainbow drift", twinkle: "Sparkle", glitch: "Glitch" };
  const LOOK_GLOWS = { none: "None", soft: "Soft", strong: "Strong" };

  // Built-in and custom looks by key; custom ones (state.custom_looks) are
  // keyed by their id ("c-…").
  function playerLooks() {
    const looks = { ...PLAYER_STYLES };
    (state?.custom_looks || []).forEach(look => {
      looks[look.id] = { ...look, custom: true, note: "Custom look" };
    });
    return looks;
  }

  function playerStyleOf(player) {
    const style = player?.style || "";
    return playerLooks()[style] ? style : "";
  }

  // ` data-pstyle="…"` (plus the effect of a custom look) for an element
  // showing this player, or "".
  function lookAttrs(key) {
    const look = playerLooks()[key];
    if (!look) return "";
    const effect = look.custom && LOOK_EFFECTS[look.effect] && look.effect !== "none" ? ` data-peffect="${look.effect}"` : "";
    return ` data-pstyle="${escapeHtml(key)}"${effect}`;
  }

  function playerStyleAttr(player) {
    return lookAttrs(playerStyleOf(player));
  }

  // Icon shown next to a player's name: their own icon if an Admin chose
  // one, otherwise their look's icon, otherwise none.
  function playerIconOf(player) {
    const own = typeof player?.icon === "string" ? player.icon : "";
    if (own) return own;
    const style = playerStyleOf(player);
    return style ? playerLooks()[style].icon || "" : "";
  }

  function playerStyleBadge(player) {
    const icon = playerIconOf(player);
    if (!icon) return "";
    const style = playerStyleOf(player);
    const label = player?.icon ? "Player icon" : playerLooks()[style].label;
    return `<span class="pstyle-badge" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${escapeHtml(icon)}</span>`;
  }

  // CSS custom properties that draw a look (same ones the built-in looks set).
  // Colours are #rrggbb (the server checks), so they are safe in CSS.
  function lookCssVars(look) {
    const colors = look.colors.length ? look.colors : ["#ffffff"];
    const stops = colors.length === 1 ? [colors[0], colors[0]] : colors;
    const bg = look.effect === "holo"
      ? `linear-gradient(120deg, ${[...stops, stops[0]].join(", ")})`
      : `linear-gradient(135deg, ${stops.join(", ")})`;
    const glow = look.glow === "strong"
      ? `0 0 0 1px ${look.border}, 0 0 14px ${look.border}aa`
      : look.glow === "soft" ? `0 0 0 1px ${look.border}55, 0 0 8px ${look.border}66` : "none";
    return { "--ps-bg": bg, "--ps-border": look.border, "--ps-text": look.text, "--ps-glow": glow };
  }

  // One <style> in <head> holds the CSS of every custom look; the page body
  // is rebuilt on each render, the head is not.
  function syncCustomLookStyles() {
    let tag = document.getElementById("custom-looks-css");
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "custom-looks-css";
      document.head.appendChild(tag);
    }
    const css = (state?.custom_looks || []).map(look => {
      const hex = value => /^#[0-9a-f]{6}$/i.test(value);
      if (!/^c-[0-9a-f]+$/.test(look.id) || !(look.colors || []).every(hex) || !hex(look.border) || !hex(look.text)) return "";
      const vars = Object.entries(lookCssVars(look)).map(([name, value]) => `${name}: ${value};`).join(" ");
      return `[data-pstyle="${look.id}"] { ${vars} }\n.pstyle-name[data-pstyle="${look.id}"] { color: ${look.border}; }`;
    }).join("\n");
    if (tag.textContent !== css) tag.textContent = css;
  }

  function rankingTableContent() {
    const players = state.players || [];
    const bulk = rankingBulkEdit && roleIs("Admin");
    const tierCounts = [1, 2, 3, 4, 5].map(
      tier => players.filter(p => Number(p.tier) === tier).length
    );

    return `
      <section class="panel">
        <div class="toolbar">
          <h2 title="Tier 1 is highest; stars sort players within each tier.">Current ranking</h2>
          <div class="row-actions rk-actions">
            ${roleIs("Admin") ? `
              <div class="rk-seg" role="group" aria-label="Edit players">
                ${!bulk ? (() => {
                  const last = state.last_player_edit;
                  const who = last ? (last.names.length > 3
                    ? `${last.names.slice(0, 3).join(", ")} +${last.names.length - 3}`
                    : last.names.join(", ")) : "";
                  const title = !last ? "No player edit to undo"
                    : last.undoable ? `Undo last edit (${who})` : last.reason;
                  return `
                    <button type="button" class="rk-seg-icon" data-action="ranking-undo-edit"
                      ${last?.undoable ? "" : "disabled"}
                      title="${escapeHtml(title)}" aria-label="Undo last edit">↶</button>
                  `;
                })() : ""}
                <button type="button" class="${bulk ? "primary" : ""}" data-action="ranking-bulk-toggle"
                  title="Tick players, then change their tier, stars and streaks together">${bulk ? "✕ Close editing" : "✎ Edit multiple"}</button>
              </div>
            ` : ""}
            <div class="rk-seg" role="group" aria-label="Ranking data">
              ${roleIs("Admin") ? `
                <button type="button" class="rk-seg-icon" data-action="export-ranking-data"
                  title="Export ranking: tier, stars, streaks and looks; optionally encrypted with your key (AES-256-CBC)"
                  aria-label="Export ranking">⬇</button>
                <button type="button" class="rk-seg-icon" data-action="import-ranking-data"
                  title="Import a ranking file exported here" aria-label="Import ranking">⬆</button>
                <input id="ranking-import-file" type="file" accept=".json,application/json"
                  hidden aria-label="Choose a ranking JSON file">
              ` : ""}
              <button type="button" class="rk-seg-icon" data-action="copy-ranking-preview"
                title="Copy the ranking as a Markdown table (dated today)"
                aria-label="Copy Markdown">📋</button>
            </div>
          </div>
        </div>

        <div class="rank-cards">
          ${tierCounts.map((count, i) => `
            <div class="rank-card rank-digital tier-dial-${i + 1}">
              <span class="dial-label">Tier ${i + 1}</span>
              <div class="lcd" aria-label="${count} player${count === 1 ? "" : "s"}">
                <span class="lcd-ghost" aria-hidden="true">88</span>
                <b>${String(count).padStart(2, "0")}</b>
              </div>
              <span class="dial-sub">player${count === 1 ? "" : "s"}</span>
            </div>
          `).join("")}
        </div>

        ${bulk ? rankingBulkPanel() : ""}

        <div class="table-wrap ${bulk ? "rk-bulk" : ""}">
          <table>
            <thead>
              <tr>
                ${bulk ? `<th class="rk-check"><input type="checkbox" id="rk-bulk-all" aria-label="Select all players"
                  ${players.length && players.every(p => rankingBulkSelected.has(p.name)) ? "checked" : ""}></th>` : ""}
                <th>#</th><th>Player</th><th>Tier</th><th>Stars</th>
                <th>Win streak</th><th>Lose streak</th><th>Play streak</th><th>Off streak</th>
                ${roleIs("Admin") ? "<th>Admin actions</th>" : ""}
              </tr>
            </thead>
            <tbody>
              ${bulk && players.length ? players.map(rankingBulkRow).join("") : players.length ? players.map((p, i) => `
                <tr class="${Number(p.tier) === 1 ? "tier-1-row" : ""}">
                  <td><span class="rank-no rank-no-${i < 3 ? i + 1 : 0}">${i + 1}</span></td>
                  <td><strong class="pstyle-name"${playerStyleAttr(p)}>${Number(p.tier) === 1 ? '<span class="tier-1-crown" aria-hidden="true">👑</span>' : ""}${escapeHtml(p.name)}</strong>${playerStyleBadge(p)}</td>
                  <td><span class="tier ${Number(p.tier) === 1 ? "tier-1" : ""}">${Number(p.tier) === 1 ? "★ " : ""}Tier ${p.tier}</span></td>
                  <td><span class="stars-cell">${starsText(p.stars)}<span class="stars-count">${p.stars}</span></span></td>
                  <td><span class="streak-pill win ${(p.win_streak ?? 0) > 0 ? "on" : ""}">🔥 ${p.win_streak ?? 0}</span></td>
                  <td><span class="streak-pill lose ${(p.lose_streak ?? 0) > 0 ? "on" : ""}">🥀 ${p.lose_streak ?? 0}</span></td>
                  <td><span class="streak-pill play ${(p.play_streak ?? 0) > 0 ? "on" : ""}">⚽ ${p.play_streak ?? 0}</span></td>
                  <td><span class="streak-pill off ${(p.off_streak ?? 0) > 0 ? "on" : ""}">💤 ${p.off_streak ?? 0}</span></td>
                  ${roleIs("Admin") ? `
                    <td>
                      <div class="row-actions">
                        <button data-action="edit-player" data-name="${escapeHtml(p.name)}">Edit</button>
                      </div>
                    </td>
                  ` : ""}
                </tr>
              `).join("") : `
                <tr><td colspan="${roleIs("Admin") ? 9 : 8}" class="empty">No players found.</td></tr>
              `}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // ---- Ranking sub-tabs: the table, and the streak rules (stars per streak) ----

  let rankingView = "table"; // "table" | "streaks"
  // Where the active-tab pill was before a re-render, so it can flow on.
  let rankingTabsPillFrom = null;
  let rankingTabsPillMove = null;
  let rankingTabsResize = null;

  // Same as config.DEFAULT_STREAK_RULES on the server.
  const DEFAULT_STREAK_RULES = {
    win: { enabled: true, matches: 3, stars: 1 },
    lose: { enabled: false, matches: 3, stars: -1 },
    play: { enabled: true, matches: 3, stars: 1 },
    off: { enabled: true, matches: 2, stars: -1 }
  };
  const STREAK_RULE_MAX_MATCHES = 20;
  const STREAK_RULE_MAX_STARS = 5;
  // key, icon, name, what moves the streak, whether it gives stars again at every multiple
  const STREAK_RULE_INFO = [
    ["win", "🔥", "Win streak", "Rank 1: +1 · last (or 3rd of 4): reset.", false],
    ["lose", "🥀", "Lose streak", "Last (or 3rd of 4): +1 · rank 1: reset.", false],
    ["play", "⚽", "Play streak", "Played: +1 · missed: reset.", true],
    ["off", "💤", "Off streak", "Missed: +1 · played: reset.", true]
  ];

  // Rules used by the next saved match.
  function currentStreakRules() {
    const saved = state?.streak_rules || {};
    return Object.fromEntries(Object.keys(DEFAULT_STREAK_RULES).map(key => [
      key, { ...DEFAULT_STREAK_RULES[key], ...(saved[key] || {}) }
    ]));
  }

  function streakStarsText(stars) {
    return `${stars > 0 ? "+" : "−"}${Math.abs(stars)}★`;
  }

  // Short text for one rule, e.g. "3 in a row: +1★" or "No stars".
  function streakRuleSummary(key, rules = currentStreakRules()) {
    const rule = rules[key];
    if (!rule?.enabled) return "No stars";
    const repeats = STREAK_RULE_INFO.find(([id]) => id === key)?.[4];
    return `${rule.matches} in a row: ${streakStarsText(rule.stars)}${repeats ? `, again every ${rule.matches}` : ""}`;
  }

  function rankingContent() {
    if (!["table", "streaks"].includes(rankingView)) rankingView = "table";
    const tabs = [["table", "Current ranking"], ["streaks", "Streak rules"]];
    return `
      <nav class="drink-tabs rk-tabs" role="tablist" aria-label="Ranking sections">
        <span class="rk-tabs-pill" aria-hidden="true"></span>
        ${tabs.map(([id, label]) => `
          <button type="button" role="tab" class="drink-tab ${rankingView === id ? "active" : ""}"
            aria-selected="${rankingView === id}" data-action="set-ranking-view" data-view="${id}">
            <span>${label}</span>
          </button>
        `).join("")}
      </nav>
      <div class="rk-view">
        ${rankingView === "streaks" ? streakRulesContent() : rankingTableContent()}
      </div>
    `;
  }

  // Remember the active tab's place before the view changes.
  function rememberRankingTabsPill() {
    const active = $(".rk-tabs .drink-tab.active");
    rankingTabsPillFrom = active ? [active.offsetLeft, active.offsetLeft + active.offsetWidth] : null;
  }

  // Gooey sliding indicator under the active ranking sub-tab.
  function positionRankingTabsPill() {
    const nav = $(".rk-tabs");
    const pill = $(".rk-tabs-pill", nav || document);
    const button = $(".drink-tab.active", nav || document);
    const from = rankingTabsPillFrom;
    rankingTabsPillFrom = null;
    rankingTabsResize?.disconnect();
    rankingTabsPillMove?.cancel();
    if (!nav || !pill || !button || !button.offsetWidth) return;
    nav.classList.add("has-pill");
    // A label is light while the pill's body (not the thin neck) covers its
    // middle: the old tab stays light until the pill drains out of it, the
    // new one turns light once the pill reaches it.
    const tabs = $$(".drink-tab", nav);
    const onFrame = (lobeA, lobeB) => tabs.forEach(tab => {
      const middle = tab.offsetLeft + tab.offsetWidth / 2;
      const covered = [lobeA, lobeB].some(([left, right]) => left <= middle && middle <= right);
      tab.classList.toggle("pill-here", covered);
    });
    rankingTabsPillMove = moveGooeyPill(pill, button, { animate: Boolean(from), from, onFrame });
    // The new view comes in from the side the pill is flowing to.
    if (from) playGooeyViewIn($(".rk-view"), button.offsetLeft > from[0] ? 1 : -1);
    // Tabs stretch with the window: keep the pill on its tab.
    if (window.ResizeObserver) {
      let first = true;
      rankingTabsResize = new ResizeObserver(() => {
        if (first) { first = false; return; }
        rankingTabsPillMove?.cancel();
        rankingTabsPillMove = moveGooeyPill(pill, button, { animate: false, onFrame });
      });
      rankingTabsResize.observe(nav);
    }
  }

  function streakRulesContent(rules = currentStreakRules()) {
    const canEdit = roleIs("Admin");
    const off = canEdit ? "" : "disabled";
    return `
      <section class="panel">
        <div class="toolbar">
          <h2>Streak rules</h2>
        </div>
        <p class="muted small sr-note">
          Choose which streaks add or remove stars, and after how many matches in a row.
          Streaks keep counting either way. Changes apply to matches saved from now on;
          matches already saved keep the rules they were saved with.
          ${canEdit ? "" : "<br>Only Admin can change these rules."}
        </p>
        <form id="streak-rules-form" class="sr-grid">
          ${STREAK_RULE_INFO.map(([key, icon, label, how, repeats]) => {
            const rule = rules[key];
            return `
              <fieldset class="sr-card ${rule.enabled ? "" : "is-off"}" data-streak="${key}">
                <legend class="sr-head">
                  <span class="sr-icon" aria-hidden="true">${icon}</span>
                  <strong>${label}</strong>
                </legend>
                <label class="sr-switch-row">
                  <input type="checkbox" name="${key}_enabled" ${rule.enabled ? "checked" : ""} ${off}>
                  <span>Changes stars</span>
                </label>
                <p class="muted small sr-how">${how}</p>
                <div class="sr-fields">
                  <label class="sr-field">
                    <span>After</span>
                    <input type="number" name="${key}_matches" min="1" max="${STREAK_RULE_MAX_MATCHES}" step="1"
                      value="${rule.matches}" required ${off} aria-label="${label}: matches in a row">
                    <span>matches in a row</span>
                  </label>
                  <div class="sr-field">
                    <div class="sr-sign" role="radiogroup" aria-label="${label}: add or remove stars">
                      <label><input type="radio" name="${key}_sign" value="1" ${rule.stars > 0 ? "checked" : ""} ${off}><span>+ Add</span></label>
                      <label><input type="radio" name="${key}_sign" value="-1" ${rule.stars < 0 ? "checked" : ""} ${off}><span>− Remove</span></label>
                    </div>
                    <input type="number" name="${key}_stars" min="1" max="${STREAK_RULE_MAX_STARS}" step="1"
                      value="${Math.abs(rule.stars)}" required ${off} aria-label="${label}: number of stars">
                    <span>★</span>
                  </div>
                </div>
                <p class="small sr-summary">${repeats
                  ? "Keeps counting and gives its stars at every multiple of the count (3, 6, 9… for 3)."
                  : "Gives its stars once, on the match that reaches the count; it keeps counting after."}</p>
              </fieldset>
            `;
          }).join("")}
          ${canEdit ? `
            <div class="sr-actions">
              <button type="button" data-action="streak-rules-defaults"
                title="Fill in the original rules (not saved until you press Save)">Use defaults</button>
              <button type="submit" class="primary">Save rules</button>
            </div>
          ` : ""}
        </form>
      </section>
    `;
  }

  // Read the rules form; throws a readable error on a bad value.
  function readStreakRulesForm(form) {
    const rules = {};
    for (const [key, , label] of STREAK_RULE_INFO) {
      const matches = Number(form.elements[`${key}_matches`].value);
      const stars = Number(form.elements[`${key}_stars`].value);
      const sign = Number(form.elements[`${key}_sign`].value) < 0 ? -1 : 1;
      if (!Number.isInteger(matches) || matches < 1 || matches > STREAK_RULE_MAX_MATCHES) {
        throw new Error(`${label}: matches must be a whole number from 1 to ${STREAK_RULE_MAX_MATCHES}.`);
      }
      if (!Number.isInteger(stars) || stars < 1 || stars > STREAK_RULE_MAX_STARS) {
        throw new Error(`${label}: stars must be a whole number from 1 to ${STREAK_RULE_MAX_STARS}.`);
      }
      rules[key] = { enabled: form.elements[`${key}_enabled`].checked, matches, stars: sign * stars };
    }
    return rules;
  }

