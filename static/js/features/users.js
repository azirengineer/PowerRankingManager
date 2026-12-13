"use strict";

  function usersContent() {
    if (!roleIs("Admin")) return "";
    const users = state.users || [];

    return `
      <div class="section-grid users-grid">
        <section class="panel">
          <h2>Create user</h2>
          <p class="muted small">Password must contain at least 10 characters.</p>

          <form id="create-user-form">
            <div class="field">
              <label>Username</label>
              <input name="username" minlength="3" maxlength="64" required>
            </div>

            <div class="form-grid" style="margin-top:12px">
              <div class="field">
                <label>Temporary password</label>
                <input name="password" type="password" minlength="10" required>
              </div>

              <div class="field">
                <label>Role</label>
                <select name="role">
                  <option>Viewer</option>
                  <option>Operator</option>
                  <option>Admin</option>
                </select>
              </div>
            </div>

            <div class="form-grid" style="margin-top:12px">
              <div class="field">
                <label>Backup password (optional)</label>
                <input name="backup_password" type="password" minlength="10" autocomplete="new-password">
              </div>
              <div class="field">
                <label>Confirm backup password</label>
                <input name="backup_confirm" type="password" minlength="10" autocomplete="new-password">
              </div>
            </div>

            <div class="form-actions">
              <button class="primary" type="submit">Create user</button>
            </div>
          </form>
        </section>

        <section class="panel">
          <h2>User accounts</h2>
          <p class="muted small">
            Pending approval: ${state.pending_user_approval_count || 0} / 100
          </p>

          <div class="user-account-list">
            ${users.map(u => `
              <article class="user-account-card">
                <div class="user-account-heading">
                  <h3>
                      ${escapeHtml(u.username)}
                      ${u.username === state.current_user.username ? ' <span class="badge">you</span>' : ""}
                  </h3>
                  <div class="user-account-heading-actions">
                    <span class="user-account-status ${u.approved === false ? "pending" : u.active === false ? "inactive" : "active"}">
                      ${u.approved === false ? "Pending approval" : u.active === false ? "Inactive" : "Active"}
                    </span>
                    <details class="user-action-menu">
                      <summary class="user-action-menu-trigger"
                        aria-label="More actions for ${escapeHtml(u.username)}"
                        title="More actions">...</summary>
                      <div class="user-actions">
                        <button data-action="save-user" data-name="${escapeHtml(u.username)}">Save role</button>

                        ${u.username !== state.current_user.username ? `
                          <button data-action="toggle-user" data-name="${escapeHtml(u.username)}" data-active="${u.active === false ? "false" : "true"}">
                            ${u.active === false ? "Activate" : "Deactivate"}
                          </button>
                          <button class="danger" data-action="delete-user" data-name="${escapeHtml(u.username)}">Delete</button>
                        ` : ""}

                        ${u.approved === false ? `
                          <button class="primary" data-action="approve-user" data-name="${escapeHtml(u.username)}">Approve</button>
                        ` : ""}
                        <button data-action="reset-password" data-name="${escapeHtml(u.username)}">Reset password</button>
                        ${u.locked ? `
                          <button class="primary" data-action="unlock-user" data-name="${escapeHtml(u.username)}">Unlock</button>
                        ` : ""}
                      </div>
                    </details>
                  </div>
                </div>

                <div class="user-account-details">
                  <div class="field">
                    <label for="user-role-${escapeHtml(u.username)}">Role</label>
                    <select id="user-role-${escapeHtml(u.username)}" data-user-role="${escapeHtml(u.username)}">
                      ${["Admin", "Operator", "Viewer"].map(r => `
                        <option ${u.role === r ? "selected" : ""}>${r}</option>
                      `).join("")}
                    </select>
                  </div>
                  <div class="user-account-flags" aria-label="Account details">
                    ${u.approved === false ? '<span class="user-account-flag">Inactive</span>' : ""}
                    ${u.locked ? '<span class="user-account-flag">Locked</span>' : ""}
                    ${u.must_change_password ? '<span class="user-account-flag">Password change required</span>' : ""}
                    <span class="user-account-flag">
                      ${u.has_backup_password ? "Backup password set" : "No backup password"}
                    </span>
                  </div>
                </div>
              </article>
            `).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function passwordModal() {
    return `
      <div class="panel" id="password-panel">
        <h2>Change password</h2>

        <form id="password-form">
          <div class="form-grid">
            <div class="field">
              <label>Current password</label>
              <input type="password" name="current_password" required>
            </div>

            <div class="field">
              <label>New password (minimum 10 characters)</label>
              <input type="password" name="new_password" minlength="10" required>
            </div>

            <div class="field">
              <label>Confirm new password</label>
              <input type="password" name="confirm_password" minlength="10" required>
            </div>
          </div>

          <div class="form-actions">
            <button class="primary" type="submit">Update password</button>
            <button type="button" data-action="close-password">Cancel</button>
          </div>
        </form>

        <hr style="border:0;border-top:1px solid var(--line);margin:22px 0">
        <h3>Backup password</h3>
        <p class="muted small">A backup password lets you reset your main password if you forget it. Changing it requires your current main password.</p>

        <form id="backup-password-form">
          <div class="form-grid">
            <div class="field">
              <label>Current main password</label>
              <input type="password" name="current_password" required autocomplete="current-password">
            </div>
            <div class="field">
              <label>New backup password (minimum 10 characters)</label>
              <input type="password" name="new_backup_password" minlength="10" required autocomplete="new-password">
            </div>
            <div class="field">
              <label>Confirm backup password</label>
              <input type="password" name="confirm_backup_password" minlength="10" required autocomplete="new-password">
            </div>
          </div>
          <div class="form-actions">
            <button class="primary" type="submit">Save backup password</button>
          </div>
        </form>
      </div>
    `;
  }

  /* ---- Tier picker: a custom dropdown whose list opens attached to the
     field (one shape, shared border), instead of the browser's own list. ---- */
  function tierSelectMarkup(tier) {
    return `
      <div class="tier-select" data-tier-select>
        <input type="hidden" name="tier" value="${tier}">
        <button type="button" class="tier-select-btn" id="edit-tier"
          data-action="tier-select-toggle" aria-haspopup="listbox" aria-expanded="false">
          <span class="tier-select-value">Tier ${tier}</span>
          <span class="tier-select-chevron" aria-hidden="true"></span>
        </button>
        <ul class="tier-select-list" role="listbox" aria-labelledby="edit-tier" hidden>
          ${[1, 2, 3, 4, 5].map(t => `
            <li role="option" class="tier-select-option" data-action="tier-select-pick" data-value="${t}"
              aria-selected="${t === tier}" tabindex="-1">
              <span>Tier ${t}</span>
              <span class="tier-select-check" aria-hidden="true">✓</span>
            </li>
          `).join("")}
        </ul>
      </div>
    `;
  }

  function setTierSelectOpen(wrap, open) {
    if (!wrap) return;
    const list = wrap.querySelector(".tier-select-list");
    const button = wrap.querySelector(".tier-select-btn");
    list.hidden = !open;
    wrap.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
    if (open) {
      (list.querySelector('[aria-selected="true"]') || list.firstElementChild)?.focus();
    }
  }

  function pickTierSelect(option) {
    const wrap = option.closest("[data-tier-select]");
    const value = option.dataset.value;
    wrap.querySelector('input[name="tier"]').value = value;
    wrap.querySelector(".tier-select-value").textContent = `Tier ${value}`;
    wrap.querySelectorAll(".tier-select-option").forEach(item => {
      item.setAttribute("aria-selected", String(item === option));
    });
    setTierSelectOpen(wrap, false);
    wrap.querySelector(".tier-select-btn").focus();
  }

  function closeTierSelects(except = null) {
    document.querySelectorAll("[data-tier-select].is-open").forEach(wrap => {
      if (wrap !== except) setTierSelectOpen(wrap, false);
    });
  }

  // Arrow keys move, Enter/Space pick, Esc closes (returns true if handled).
  function handleTierSelectKey(event) {
    const wrap = event.target.closest?.("[data-tier-select]");
    if (!wrap) return false;
    const open = wrap.classList.contains("is-open");
    if (event.target.matches(".tier-select-btn") && !open && ["ArrowDown", "ArrowUp"].includes(event.key)) {
      setTierSelectOpen(wrap, true);
      return true;
    }
    if (!open || !event.target.matches(".tier-select-option")) return false;
    const options = [...wrap.querySelectorAll(".tier-select-option")];
    const index = options.indexOf(event.target);
    if (event.key === "ArrowDown") options[Math.min(index + 1, options.length - 1)].focus();
    else if (event.key === "ArrowUp") options[Math.max(index - 1, 0)].focus();
    else if (event.key === "Enter" || event.key === " ") pickTierSelect(event.target);
    else if (event.key === "Escape") {
      setTierSelectOpen(wrap, false);
      wrap.querySelector(".tier-select-btn").focus();
    } else if (event.key === "Tab") {
      setTierSelectOpen(wrap, false);
      return false;
    } else return false;
    return true;
  }

  // Show what the Edit Player icon field will save: the chosen icon, or the
  // icon of the look picked above it, or nothing.
  function updatePlayerIconField(form) {
    if (!form) return;
    const own = form.elements.icon.value;
    const look = PLAYER_STYLES[form.elements.style?.value || ""];
    const shown = own || look?.icon || "";
    $(".picon-preview", form).textContent = shown || "—";
    $(".picon-preview", form).classList.toggle("is-empty", !shown);
    $("[data-action='clear-player-icon']", form).hidden = !own;
    $(".picon-hint", form).textContent = own
      ? "Own icon, shown next to the name instead of the look's icon."
      : look?.icon
        ? `Using the ${look.label} look's icon. Choose one to give this player their own.`
        : "No icon. Choose one to show it next to the name.";
  }

  // ---- Emoji picker: every emoji (EMOJI_GROUPS), by group, with search ----
  function closeEmojiPicker() {
    const picker = $("#emoji-picker-backdrop");
    if (!picker) return;
    picker.cleanup?.();
    picker.remove();
  }

  function emojiButtons(items, current) {
    return items.map(([emoji, name]) => `
      <button type="button" class="emoji-option ${emoji === current ? "is-current" : ""}"
        data-emoji="${escapeHtml(emoji)}" title="${escapeHtml(name)}" aria-label="${escapeHtml(name)}">${emoji}</button>
    `).join("");
  }

  function openEmojiPicker({ current = "", onPick }) {
    closeEmojiPicker();
    const groups = typeof EMOJI_GROUPS !== "undefined" ? EMOJI_GROUPS : [];
    document.body.insertAdjacentHTML("beforeend", `
      <div class="emoji-picker-backdrop" id="emoji-picker-backdrop">
        <section class="emoji-picker" role="dialog" aria-modal="true" aria-label="Choose an icon">
          <header class="emoji-picker-head">
            <input type="search" class="emoji-picker-search" placeholder="Search emoji (English), e.g. chick"
              autocomplete="off" aria-label="Search emoji">
            <button type="button" class="emoji-picker-close" data-emoji-close aria-label="Close">✕</button>
          </header>
          <nav class="emoji-picker-tabs" aria-label="Emoji groups">
            ${groups.map(([label, icon], index) => `
              <button type="button" data-emoji-group="${index}" title="${escapeHtml(label)}"
                aria-label="${escapeHtml(label)}" class="${index === 0 ? "active" : ""}">${icon}</button>
            `).join("")}
          </nav>
          <div class="emoji-picker-body">
            ${groups.map(([label, , items], index) => `
              <section class="emoji-picker-group" data-emoji-section="${index}">
                <h3>${escapeHtml(label)}</h3>
                <div class="emoji-grid">${emojiButtons(items, current)}</div>
              </section>
            `).join("")}
            <div class="emoji-picker-results" hidden>
              <div class="emoji-grid"></div>
              <p class="muted small emoji-picker-empty" hidden>No emoji found.</p>
            </div>
          </div>
        </section>
      </div>
    `);
    const backdrop = $("#emoji-picker-backdrop");
    const body = $(".emoji-picker-body", backdrop);
    const search = $(".emoji-picker-search", backdrop);
    const results = $(".emoji-picker-results", backdrop);
    const sections = $$(".emoji-picker-group", backdrop);
    const tabs = $$("[data-emoji-group]", backdrop);
    // name -> lower-case words, for search
    const all = groups.flatMap(([label, , items]) => items.map(([emoji, name]) => [emoji, name, `${name} ${label}`.toLowerCase()]));

    backdrop.addEventListener("click", event => {
      const option = event.target.closest("[data-emoji]");
      if (option) {
        onPick(option.dataset.emoji);
        closeEmojiPicker();
        return;
      }
      const tab = event.target.closest("[data-emoji-group]");
      if (tab) {
        search.value = "";
        search.dispatchEvent(new Event("input"));
        const section = sections[Number(tab.dataset.emojiGroup)];
        // .emoji-picker-body is position: relative, so offsetTop is inside it.
        body.scrollTop = section.offsetTop;
        tabs.forEach(item => item.classList.toggle("active", item === tab));
        return;
      }
      if (event.target === backdrop || event.target.closest("[data-emoji-close]")) closeEmojiPicker();
    });
    search.addEventListener("input", () => {
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const searching = words.length > 0;
      sections.forEach(section => { section.hidden = searching; });
      results.hidden = !searching;
      if (!searching) return;
      const found = all.filter(([, , text]) => words.every(word => text.includes(word)));
      $(".emoji-grid", results).innerHTML = emojiButtons(found, current);
      $(".emoji-picker-empty", results).hidden = found.length > 0;
      body.scrollTop = 0;
    });
    // Keep the group tab in step with scrolling.
    body.addEventListener("scroll", () => {
      if (!results.hidden) return;
      const top = body.scrollTop + 8;
      let index = 0;
      sections.forEach((section, i) => { if (section.offsetTop <= top) index = i; });
      tabs.forEach((tab, i) => tab.classList.toggle("active", i === index));
    }, { passive: true });
    // Escape closes only the picker, not the Edit Player dialog under it.
    const onKey = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeEmojiPicker();
    };
    document.addEventListener("keydown", onKey, true);
    backdrop.cleanup = () => document.removeEventListener("keydown", onKey, true);
    search.focus();
  }

  // Render the Edit Player modal with direct streak controls.
  function editPlayerModal(player) {
    const streaks = [
      ["win_streak", "Win streak", "Consecutive wins"],
      ["lose_streak", "Lose streak", "Consecutive last places"],
      ["play_streak", "Play streak", "Consecutive matches played"],
      ["off_streak", "Off streak", "Consecutive matches missed"]
    ];

    return `
      <div class="edit-modal-backdrop" id="edit-player-backdrop">
        <section class="edit-modal" role="dialog"
          aria-modal="true" aria-labelledby="edit-player-title">

          <h2 id="edit-player-title">Edit player</h2>
          <p class="muted player-name-line"><span class="player-icon" aria-hidden="true">⚽</span>${escapeHtml(player.name)}</p>

          <form id="edit-player-form" data-name="${escapeHtml(player.name)}" data-style="${escapeHtml(playerStyleOf(player))}">
            <div class="field">
              <label for="edit-name">Name</label>
              <input id="edit-name" name="new_name" type="text" required maxlength="60"
                autocomplete="off" value="${escapeHtml(player.name)}">
              <p class="muted small">Renaming also updates match history and logs.</p>
            </div>

            <fieldset class="pstyle-pick">
              <legend>Special look</legend>
              <label class="pstyle-option">
                <input type="radio" name="style" value="" ${playerStyleOf(player) ? "" : "checked"}>
                <span class="pstyle-sample">${escapeHtml(player.name)}</span>
                <small>Normal</small>
              </label>
              ${Object.entries(PLAYER_STYLES).map(([key, item]) => `
                <label class="pstyle-option" title="${escapeHtml(item.note)}">
                  <input type="radio" name="style" value="${key}" ${playerStyleOf(player) === key ? "checked" : ""}>
                  <span class="pstyle-sample" data-pstyle="${key}">${escapeHtml(player.name)}</span>
                  <small>${item.icon ? `${item.icon} ` : ""}${item.label}</small>
                </label>
              `).join("")}
            </fieldset>

            <div class="field picon-field">
              <span class="picon-label">Icon</span>
              <div class="picon-row">
                <span class="picon-preview" aria-live="polite"></span>
                <input type="hidden" name="icon" value="${escapeHtml(player.icon || "")}">
                <button type="button" data-action="open-icon-picker">Choose icon…</button>
                <button type="button" data-action="clear-player-icon">Use look icon</button>
              </div>
              <p class="muted small picon-hint"></p>
            </div>

            <div class="form-grid">
              <div class="field">
                <label for="edit-tier">Tier</label>
                ${tierSelectMarkup(Number(player.tier))}
              </div>

              <div class="field">
                <label for="edit-stars">Stars (0-10)</label>
                <input id="edit-stars" name="stars" type="number"
                  min="0" max="10" step="1" required
                  value="${Math.max(0, Math.min(10, Number(player.stars) || 0))}">
              </div>
            </div>

            <h3 class="streak-title">Streak settings</h3>

            <div class="streak-grid">
            ${streaks.map(([field, label, description]) => `
              <div class="streak-control">
                <div>
                  <strong>${label}</strong>
                  <div class="muted small">${description}</div>
                </div>

                <div class="streak-buttons">
                  <button type="button" class="ghost"
                    data-action="adjust-streak"
                    data-field="${field}" data-step="-1"
                    aria-label="Decrease ${label}">−</button>

                  <input class="streak-value" type="number"
                    name="${field}" min="0" step="1" required
                    value="${Math.max(0, Number(player[field]) || 0)}"
                    aria-label="${label}">

                  <button type="button" class="ghost"
                    data-action="adjust-streak"
                    data-field="${field}" data-step="1"
                    aria-label="Increase ${label}">+</button>
                </div>
              </div>
            `).join("")}
            </div>

            <div class="edit-modal-actions">
              <button type="button" class="ghost"
                data-action="cancel-player-edit">Cancel</button>
              <button type="submit" class="primary">Save changes</button>
            </div>
          </form>
        </section>
      </div>
    `;
  }
