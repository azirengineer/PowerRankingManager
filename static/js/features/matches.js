"use strict";

  // ---- Record match: players are dragged (or clicked) onto rank columns ----

  // Same rules as the server (config.MATCH_STAR_CHANGES / transition_stars).
  const MATCH_STAR_CHANGES_CLIENT = {
    2: { 1: 1, 2: -1 },
    3: { 1: 1, 2: 0, 3: -1 },
    4: { 1: 2, 2: 1, 3: -1, 4: -2 }
  };
  const MATCH_RANK_MEDALS = ["🥇", "🥈", "🥉", ""];
  let matchRankCount = 2;
  let matchAssignments = new Map(); // player name -> rank
  let matchSearch = "";
  let matchSelectedName = null;
  let matchJustAssigned = null;

  function matchStreakCounts() {
    const form = $("#match-form");
    return Object.fromEntries(["win", "lose", "play", "off"].map(key => [
      key, form?.elements[`streak_${key}`]?.checked !== false
    ]));
  }

  function transitionStarsClient(tier, stars, delta) {
    let t = Number(tier);
    let s = Number(stars);
    for (let step = 0; step < Math.abs(delta); step++) {
      if (delta > 0) {
        if (t === 1) { s = Math.min(10, s + 1); continue; }
        s += 1;
        if (s >= 4) { t -= 1; s = 0; }
      } else {
        if (t === 5) { s = Math.max(0, s - 1); continue; }
        s -= 1;
        if (s < 0) { t += 1; s = 3; }
      }
    }
    return { tier: t, stars: s };
  }

  // What saving would do to one player (rank = null for an absent player).
  function matchPreview(player, rank) {
    const counts = matchStreakCounts();
    let result = { tier: Number(player.tier), stars: Number(player.stars) };
    const notes = [];
    let delta = 0;
    let bonus = 0;
    if (rank) {
      delta = MATCH_STAR_CHANGES_CLIENT[matchRankCount][rank] || 0;
      result = transitionStarsClient(result.tier, result.stars, delta);
      const winStreak = counts.win ? (rank === 1 ? (Number(player.win_streak) || 0) + 1 : 0) : Number(player.win_streak) || 0;
      const playStreak = counts.play ? (Number(player.play_streak) || 0) + 1 : Number(player.play_streak) || 0;
      if (counts.win && winStreak === 3) { bonus += 1; notes.push("🔥 3 wins +1★"); }
      if (counts.play && playStreak >= 3) { bonus += 1; notes.push("⚽ 3 played +1★"); }
    } else if (counts.off && (Number(player.off_streak) || 0) + 1 >= 2) {
      bonus = -1;
      notes.push("💤 2nd absence −1★");
    }
    if (bonus) result = transitionStarsClient(result.tier, result.stars, bonus);
    return {
      before: { tier: Number(player.tier), stars: Number(player.stars) },
      after: result,
      delta,
      bonus,
      notes,
      promoted: result.tier < Number(player.tier),
      demoted: result.tier > Number(player.tier)
    };
  }

  function matchStarDelta(rank) {
    const value = MATCH_STAR_CHANGES_CLIENT[matchRankCount][rank] || 0;
    return value > 0 ? `+${value}★` : value < 0 ? `−${Math.abs(value)}★` : "±0★";
  }

  // A match is one card in two steps: 1) match settings, 2) pick players.
  let matchStep = 1;
  const MATCH_STREAK_SETTINGS = [
    ["win", "🔥", "Win streak", "Rank 1 adds to it, any other rank resets it. 3 in a row: +1★."],
    ["lose", "🥀", "Lose streak", "Last place adds to it, any other rank resets it."],
    ["play", "⚽", "Play streak", "Playing adds to it. 3 in a row: +1★."],
    ["off", "💤", "Off streak", "Missing the match adds to it. 2 in a row: −1★."]
  ];

  function matchContent() {
    if (!roleIs("Admin", "Operator")) {
      return `
        <div class="rm-layout">
          <section class="panel rm-view" id="rm-view" aria-labelledby="rm-view-title">
            ${(() => { const match = findSavedMatch(matchViewId); if (!match) matchViewId = null; return match ? savedMatchViewMarkup(match) : matchViewPlaceholder(); })()}
          </section>
          ${matchSideMarkup()}
        </div>
      `;
    }

    const viewedMatch = findSavedMatch(matchViewId);
    if (!viewedMatch) matchViewId = null;
    return `
      <div class="rm-layout">
      <section class="panel rm-view" id="rm-view" aria-labelledby="rm-view-title" ${viewedMatch ? "" : "hidden"}>
        ${viewedMatch ? savedMatchViewMarkup(viewedMatch) : ""}
      </section>
      <section class="panel rm" ${viewedMatch ? "hidden" : ""}>
        <form id="match-form" class="rm-card">
          <header class="rm-card-head">
            <h2 title="Each saved match is one step for every streak, even when several matches share a date.">New match</h2>
            <ol class="rm-steps">
              <li class="rm-steps-pill" aria-hidden="true"></li>
              <li class="rm-step ${matchStep === 1 ? "active" : "done"}" data-step="1">
                <button type="button" data-action="match-step" data-step="1"><span>1</span> Match settings</button>
              </li>
              <li class="rm-step ${matchStep === 2 ? "active" : ""}" data-step="2">
                <button type="button" data-action="match-step" data-step="2"><span>2</span> Players &amp; ranks</button>
              </li>
            </ol>
          </header>

          <section class="rm-pane" data-pane="1" ${matchStep === 1 ? "" : "hidden"}>
            <div class="rm-top">
              <label class="rm-field">
                <span>Date</span>
                <input name="date" type="date" required value="${getLocalDateString()}">
              </label>
              <div class="rm-field">
                <span>Ranks</span>
                <div class="rm-count" role="radiogroup" aria-label="Number of teams / ranks">
                  ${[2, 3, 4].map(count => `
                    <button type="button" role="radio" data-action="match-rank-count" data-count="${count}"
                      class="${count === matchRankCount ? "active" : ""}"
                      aria-checked="${count === matchRankCount}">${count}</button>
                  `).join("")}
                </div>
              </div>
              <input type="hidden" name="team_count" id="team-count" value="${matchRankCount}">
            </div>

            <fieldset class="rm-settings">
              <legend>Does this match count toward…</legend>
              ${MATCH_STREAK_SETTINGS.map(([key, icon, label, description]) => `
                <label class="rm-setting">
                  <input type="checkbox" name="streak_${key}" checked>
                  <span class="rm-setting-icon" aria-hidden="true">${icon}</span>
                  <span class="rm-setting-text">
                    <strong>${label}</strong>
                    <small>${description}</small>
                  </span>
                  <span class="rm-switch" aria-hidden="true"></span>
                </label>
              `).join("")}
              <p class="muted small rm-settings-note">A streak that is not counted stays unchanged for this match:
                no increase, no reset, no reward or penalty. Stars from the rank always apply.</p>
            </fieldset>

            <div class="rm-bar">
              <span class="rm-status">Step 1 of 2</span>
              <button type="button" class="primary" data-action="match-step" data-step="2">Next: pick players →</button>
            </div>
          </section>

          <section class="rm-pane" data-pane="2" ${matchStep === 2 ? "" : "hidden"}>
            <div class="rm-summary">
              <span id="match-settings-summary"></span>
              <button type="button" class="rm-link" data-action="match-step" data-step="1">✎ Edit settings</button>
              <button type="button" class="rm-import" data-action="match-import-random"
                title="Use the teams from the Random teams tab: Team 1 → Rank 1, Team 2 → Rank 2…">⤵ Import from Random teams</button>
            </div>

            <div id="match-board" class="rm-board"></div>

            <div class="rm-bar">
              <span class="rm-status" id="match-status"></span>
              <button type="reset">Reset</button>
              <button class="primary" type="submit">💾 Save match result</button>
            </div>
          </section>
        </form>
      </section>
      ${matchSideMarkup()}
      </div>
    `;
  }

  /* ---- Right side: saved matches, click one to see it again ---- */
  const MATCH_STREAK_NAMES = { win: "Win", lose: "Lose", play: "Play", off: "Off" };

  function matchSkippedStreaks(match) {
    return Object.keys(MATCH_STREAK_NAMES).filter(key => match.streaks && match.streaks[key] === false);
  }

  function matchSideMarkup() {
    const history = (state.match_history || []).slice().reverse();
    return `
      <aside class="panel rm-side" aria-label="Saved matches">
        <div class="rm-side-head">
          <h2>Saved matches</h2>
          <span class="rm-side-count">${history.length}</span>
        </div>
        ${roleIs("Admin") ? `
          <div class="rm-side-tools">
            ${Number(state.hidden_match_count) > 0 ? `
              <button type="button" data-action="restore-history" title="Show the hidden matches again">↺ Restore hidden (${Number(state.hidden_match_count)})</button>
            ` : ""}
            ${history.length ? `
              <button type="button" data-action="clear-history" title="Hide the listed matches; records and ranking stay">Hide all</button>
            ` : ""}
            ${(state.match_logs || []).length ? `
              <button type="button" data-action="clear-logs" title="Clear the ranking-change logs; ranking and matches stay">Clear logs</button>
            ` : ""}
            ${Number(state.source_match_count) > 0 ? `
              <button type="button" class="danger" data-action="delete-all-history" title="Permanently delete every match and rebuild the ranking">Delete all</button>
            ` : ""}
          </div>
        ` : ""}
        ${roleIs("Admin", "Operator") ? `
          <div class="rm-draft ${matchViewId === null ? "is-active" : ""}" id="rm-draft-card" aria-live="polite"
            data-action="match-show-editor" role="button" tabindex="0" title="Back to the match you are setting up"></div>
        ` : ""}
        ${history.length ? `
          <ul class="rm-side-list">
            ${history.map(match => {
              const results = (match.results || []).slice().sort((a, b) => a.rank - b.rank);
              const winners = results[0]?.members || [];
              const players = results.reduce((sum, r) => sum + (r.members || []).length, 0);
              const skipped = matchSkippedStreaks(match);
              return `
                <li>
                  <button type="button" class="rm-side-card ${String(matchViewId) === String(match.id) ? "active" : ""}" data-action="view-saved-match" data-match-id="${match.id}">
                    <span class="rm-side-top">
                      <strong>Match #${match.id ?? "?"}</strong>
                      <span>${escapeHtml(match.date || "")}</span>
                    </span>
                    <span class="rm-side-winners" title="Rank 1">🏆 ${winners.length ? winners.map(escapeHtml).join(", ") : "—"}</span>
                    <span class="rm-side-meta">
                      <span>${match.team_count} ranks · ${players} players</span>
                      ${skipped.length ? `<span class="rm-side-skip" title="Streaks not counted in this match">No ${skipped.map(key => MATCH_STREAK_NAMES[key]).join(", ")}</span>` : ""}
                    </span>
                  </button>
                </li>
              `;
            }).join("")}
          </ul>
        ` : `<p class="rm-side-empty">No saved matches yet. Saved matches show up here.</p>`}
      </aside>
    `;
  }

  // Before/after of each player in one match, from that match's ranking log (if it is still kept).
  function savedMatchChanges(matchId) {
    const log = (state.match_logs || []).slice().reverse().find(item => String(item.match_id) === String(matchId));
    const changes = new Map();
    (log?.events || []).forEach(event => {
      if (!event.player) return;
      const entry = changes.get(event.player) || { before: event.before, after: event.after, reasons: [] };
      if (!entry.before) entry.before = event.before;
      if (event.after) entry.after = event.after;
      const reason = formatRankingChangeReason(event);
      if (reason) entry.reasons.push(reason);
      changes.set(event.player, entry);
    });
    return { changes, hasLog: Boolean(log), log };
  }

  function savedMatchPlayer(name, change) {
    if (!change || !change.before || !change.after) {
      return `<li><span class="rm-detail-name">${escapeHtml(name)}</span></li>`;
    }
    const { before, after } = change;
    const move = after.tier < before.tier ? `<span class="rm-detail-up">⬆ T${after.tier}</span>`
      : after.tier > before.tier ? `<span class="rm-detail-down">⬇ T${after.tier}</span>` : "";
    return `
      <li title="${escapeHtml(change.reasons.join("; "))}">
        <span class="rm-detail-name">${escapeHtml(name)}</span>
        <span class="rm-detail-stars">T${before.tier} ${before.stars}★ → T${after.tier} ${after.stars}★</span>
        ${move}
      </li>
    `;
  }

  // The saved matches act as tabs: null = the New match card, otherwise a match id.
  let matchViewId = null;

  function findSavedMatch(matchId) {
    return (state.match_history || []).find(item => String(item.id) === String(matchId)) || null;
  }

  function savedMatchViewMarkup(match) {
    const results = (match.results || []).slice().sort((a, b) => a.rank - b.rank);
    const { changes, hasLog, log } = savedMatchChanges(match.id);
    const assigned = new Set(results.flatMap(r => r.members || []));
    const absent = [...changes.keys()].filter(name => !assigned.has(name));
    return `
      <div class="rm-detail-head">
        <div>
          <h2 id="rm-view-title">Match #${match.id ?? "?"}</h2>
          <span class="rm-detail-sub">${escapeHtml(match.date || "")} · ${match.team_count} ranks</span>
        </div>
        ${roleIs("Admin", "Operator") ? `
          <button type="button" class="rm-view-back" data-action="match-show-editor">＋ New match</button>
        ` : ""}
      </div>
      <div class="rm-detail-pills">
        <span class="rm-detail-pills-label">Streaks in this match:</span>
        ${MATCH_STREAK_SETTINGS.map(([key, icon, label]) => {
          const on = !(match.streaks && match.streaks[key] === false);
          return `<span class="rm-detail-streak ${on ? "is-on" : "is-off"}">
            ${icon} ${escapeHtml(label)}
            <b>${on ? "✓ Counted" : "✕ Not counted"}</b>
          </span>`;
        }).join("")}
      </div>
      <div class="rm-detail-body">
        <div class="rm-detail-ranks">
          ${results.map(r => `
            <section class="rm-detail-rank rm-detail-rank-${r.rank}">
              <h3>${MATCH_RANK_MEDALS[r.rank - 1] || ""} Rank ${r.rank}</h3>
              <ul>${(r.members || []).map(name => savedMatchPlayer(name, changes.get(name))).join("")}</ul>
            </section>
          `).join("")}
        </div>
        ${absent.length ? `
          <section class="rm-detail-absent">
            <h3>💤 Absent</h3>
            <ul>${absent.map(name => savedMatchPlayer(name, changes.get(name))).join("")}</ul>
          </section>
        ` : ""}
        ${hasLog ? `
          <details class="rm-detail-log" ${(log.events || []).length ? "" : "hidden"}>
            <summary>📜 Ranking changes <span>${(log.events || []).length}</span></summary>
            <ul>
              ${(log.events || []).map(event => `
                <li>
                  <strong>${escapeHtml(event.player || "")}</strong>
                  <span>${escapeHtml([formatRankingChangeReason(event), formatRankingChange(event)].filter(Boolean).join("; "))}</span>
                </li>
              `).join("")}
            </ul>
          </details>
        ` : `<p class="rm-detail-note">Star changes are not shown: the ranking log of this match is no longer kept.</p>`}
      </div>
      ${roleIs("Admin") ? `
        <div class="rm-detail-foot">
          <span>Deleting rebuilds the ranking from the remaining matches.</span>
          <button type="button" class="danger" data-action="delete-match" data-match-id="${match.id}">🗑 Delete permanently</button>
        </div>
      ` : ""}
    `;
  }

  function matchViewPlaceholder() {
    return `
      <div class="rm-view-empty">
        <span aria-hidden="true">📋</span>
        <strong>Pick a match</strong>
        <span class="muted small">Click a saved match on the right to see its details.</span>
      </div>
    `;
  }

  // Switch the left side between the New match card (null) and a saved match, without re-rendering the form.
  function showMatchView(matchId) {
    const match = matchId === null ? null : findSavedMatch(matchId);
    if (matchId !== null && !match) throw new Error("This match is no longer in the history.");
    const canRecord = roleIs("Admin", "Operator");
    matchViewId = match ? match.id : null;
    const view = $("#rm-view");
    const editor = $(".rm-layout > .panel.rm");
    if (view) {
      view.innerHTML = match ? savedMatchViewMarkup(match) : canRecord ? "" : matchViewPlaceholder();
      view.hidden = !match && canRecord;
    }
    if (editor) editor.hidden = Boolean(match);
    if (!match) positionMatchStepPill(false);
    $$(".rm-side-card").forEach(card => card.classList.toggle("active", match !== null && card.dataset.matchId === String(match.id)));
    $("#rm-draft-card")?.classList.toggle("is-active", !match);
  }

  function openSavedMatch(matchId) {
    showMatchView(String(matchViewId) === String(matchId) && roleIs("Admin", "Operator") ? null : matchId);
  }

  function closeSavedMatch() {
    const dialog = $("#rm-detail-dialog");
    if (!dialog) return;
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  function updateMatchSettingsSummary() {
    const summary = $("#match-settings-summary");
    const form = $("#match-form");
    if (!summary || !form) return;
    const date = form.elements.date?.value || "";
    const [y, m, d] = date.split("-");
    const counts = matchStreakCounts();
    summary.innerHTML = `
      <span class="rm-pill">📅 ${escapeHtml(d && m && y ? `${d}/${m}/${y}` : date)}</span>
      <span class="rm-pill">${matchRankCount} ranks</span>
      ${MATCH_STREAK_SETTINGS.map(([key, icon, label]) => `
        <span class="rm-pill ${counts[key] ? "" : "is-off"}" title="${label}: ${counts[key] ? "counted" : "not counted"}">${icon} ${label.replace(" streak", "")}</span>
      `).join("")}
    `;
    updateMatchDraftCard();
  }

  // Placeholder card on the Saved matches side: the match being set up right now.
  function updateMatchDraftCard() {
    const card = $("#rm-draft-card");
    const form = $("#match-form");
    if (!card || !form) return;
    const date = form.elements.date?.value || "";
    const [y, m, d] = date.split("-");
    const counts = matchStreakCounts();
    const skipped = MATCH_STREAK_SETTINGS.filter(([key]) => !counts[key]).map(([, , label]) => label.replace(" streak", ""));
    const ranks = Array.from({ length: matchRankCount }, (_, index) => index + 1);
    const filled = new Set(matchAssignments.values());
    const winners = [...matchAssignments].filter(([, rank]) => rank === 1).map(([name]) => name);
    card.innerHTML = `
      <div class="rm-draft-top">
        <strong>New match</strong>
        <span class="rm-draft-badge"><i aria-hidden="true"></i>Editing</span>
      </div>
      <div class="rm-draft-line">📅 ${escapeHtml(d && m && y ? `${d}/${m}/${y}` : date || "No date")} · ${matchRankCount} ranks · Step ${matchStep}/2</div>
      <div class="rm-draft-ranks" aria-label="Ranks with players">
        ${ranks.map(rank => `<span class="${filled.has(rank) ? "is-filled" : ""}" title="Rank ${rank}">${rank}</span>`).join("")}
        <em>${matchAssignments.size} assigned</em>
      </div>
      ${winners.length ? `<div class="rm-draft-line rm-draft-winners">🏆 ${winners.map(escapeHtml).join(", ")}</div>` : ""}
      <div class="rm-draft-line ${skipped.length ? "rm-draft-skip" : ""}">${skipped.length ? `No ${escapeHtml(skipped.join(", "))} streak` : "All streaks counted"}</div>
    `;
  }

  function setMatchStep(step) {
    if (step === 2 && !$("#match-form")?.elements.date?.value) {
      throw new Error("Choose the match date first.");
    }
    matchStep = step === 2 ? 2 : 1;
    $$(".rm-pane").forEach(pane => { pane.hidden = Number(pane.dataset.pane) !== matchStep; });
    $$(".rm-step").forEach(item => {
      const n = Number(item.dataset.step);
      item.classList.toggle("active", n === matchStep);
      item.classList.toggle("done", n < matchStep);
    });
    updateMatchSettingsSummary();
    positionMatchStepPill(true);
    if (matchStep === 2) renderMatchBoard();
  }

  // The outline of the active step is one liquid pill. Moving to the other
  // step, a drop flows out of the old button's outline, joined to it by a
  // thin neck that hugs the rounded ends of both buttons, then the old part
  // drains into the new button.
  let matchStepPillFrame = null;

  // Outline from x=left to x=right; when the two lobes are apart they are
  // joined by a neck whose top/bottom dip by `depth`.
  function matchStepPillPath(lobeA, lobeB, height, depth) {
    const r = height / 2;
    const top = 0.5;
    const bottom = height - 0.5;
    const radius = Math.max(r - 0.5, 0.5);
    const left = lobeA[0];
    const right = lobeB[1];
    if (lobeA[1] >= lobeB[0] || depth <= 0) {
      return [
        `M ${left + r} ${top}`, `L ${right - r} ${top}`,
        `A ${radius} ${radius} 0 0 1 ${right - r} ${bottom}`,
        `L ${left + r} ${bottom}`,
        `A ${radius} ${radius} 0 0 1 ${left + r} ${top}`, "Z"
      ].join(" ");
    }
    const x2 = lobeA[1];
    const x3 = lobeB[0];
    const mid = (x2 + x3) / 2;
    const dipTop = top + depth;
    const dipBottom = bottom - depth;
    return [
      `M ${left + r} ${top}`,
      `L ${Math.max(left + r, x2 - r)} ${top}`,
      `C ${x2 - r * 0.45} ${top} ${x2 - r * 0.1} ${dipTop} ${mid} ${dipTop}`,
      `C ${x3 + r * 0.1} ${dipTop} ${x3 + r * 0.45} ${top} ${Math.min(right - r, x3 + r)} ${top}`,
      `L ${right - r} ${top}`,
      `A ${radius} ${radius} 0 0 1 ${right - r} ${bottom}`,
      `L ${Math.min(right - r, x3 + r)} ${bottom}`,
      `C ${x3 + r * 0.45} ${bottom} ${x3 + r * 0.1} ${dipBottom} ${mid} ${dipBottom}`,
      `C ${x2 - r * 0.1} ${dipBottom} ${x2 - r * 0.45} ${bottom} ${Math.max(left + r, x2 - r)} ${bottom}`,
      `L ${left + r} ${bottom}`,
      `A ${radius} ${radius} 0 0 1 ${left + r} ${top}`, "Z"
    ].join(" ");
  }

  function drawMatchStepPill(pill, lobeA, lobeB, height, depth) {
    const left = lobeA[0];
    const width = Math.max(lobeB[1] - left, height);
    pill.style.left = `${left}px`;
    pill.style.width = `${width}px`;
    pill.style.height = `${height}px`;
    const shift = value => value - left;
    const svg = pill.querySelector("svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.querySelector("path").setAttribute("d", matchStepPillPath(
      [shift(lobeA[0]), shift(lobeA[1])], [shift(lobeB[0]), shift(lobeB[1])], height, depth
    ));
  }

  function positionMatchStepPill(animate) {
    const list = $(".rm-steps");
    const pill = $(".rm-steps-pill", list || document);
    const button = $(".rm-step.active button", list || document);
    if (!list || !pill || !button || !button.offsetWidth) return;
    list.classList.add("has-pill");
    if (!pill.querySelector("svg")) {
      pill.innerHTML = `<svg><path></path></svg>`;
    }
    cancelAnimationFrame(matchStepPillFrame);
    const height = button.offsetHeight;
    pill.style.top = `${button.offsetTop}px`;
    const to = [button.offsetLeft, button.offsetLeft + button.offsetWidth];
    const hadPlace = Boolean(pill.style.width);
    const from = [pill.offsetLeft, pill.offsetLeft + pill.offsetWidth];
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduce || !hadPlace || (from[0] === to[0] && from[1] === to[1])) {
      drawMatchStepPill(pill, to, to, height, 0);
      return;
    }
    const movingRight = to[0] > from[0];
    // The two buttons, left one first.
    const [leftButton, rightButton] = movingRight ? [from, to] : [to, from];
    const duration = 620;
    const maxDepth = height * 0.3;
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const start = performance.now();
    const frame = now => {
      const t = Math.min(1, (now - start) / duration);
      const lead = ease(Math.min(1, t / 0.6));
      const trail = ease(Math.max(0, (t - 0.35) / 0.65));
      const left = movingRight ? from[0] + (to[0] - from[0]) * trail : from[0] + (to[0] - from[0]) * lead;
      const right = movingRight ? from[1] + (to[1] - from[1]) * lead : from[1] + (to[1] - from[1]) * trail;
      // Each lobe keeps the shape of its button and is never thinner than a circle.
      const lobeA = [left, Math.min(right, Math.max(leftButton[1], left + height))];
      const lobeB = [Math.max(left, Math.min(rightButton[0], right - height)), right];
      drawMatchStepPill(pill, lobeA, lobeB, height, t < 1 ? maxDepth : 0);
      if (t < 1) matchStepPillFrame = requestAnimationFrame(frame);
    };
    matchStepPillFrame = requestAnimationFrame(frame);
  }

  function matchBoardMarkup() {
    const players = state.players || [];
    const terms = normalizeDrinkSearch(matchSearch).split(" ").filter(Boolean);
    const matches = player => terms.every(term => normalizeDrinkSearch(player.name).includes(term));
    const pool = players.filter(player => !matchAssignments.has(player.name));
    const tiers = [...new Set(pool.map(player => String(player.tier)))].sort((a, b) => a - b);
    const byName = new Map(players.map(player => [player.name, player]));
    const streakBadge = player => {
      const win = Number(player.win_streak) || 0;
      const lose = Number(player.lose_streak) || 0;
      if (win > 0) {
        // The flame only from 3 wins in a row.
        return win >= 3 ? `<span class="rm-badge rm-fire" title="Win streak ${win}">🔥${win}</span>` : "";
      }
      return lose >= 2 ? `<span class="rm-badge" title="Lose streak ${lose}">🥀${lose}</span>` : "";
    };

    const poolChip = player => {
      const preview = matchPreview(player, null);
      return `
        <span class="rm-chip ${matchSelectedName === player.name ? "is-selected" : ""}"
          data-tier="${escapeHtml(player.tier)}" data-match-chip="${escapeHtml(player.name)}"${playerStyleAttr(player)}
          data-action="match-select-player" draggable="true" tabindex="0" role="button"
          ${matches(player) ? "" : "hidden"}
          title="Tier ${escapeHtml(player.tier)} · ${escapeHtml(player.stars)} stars${preview.notes.length ? ` · if absent: ${preview.notes.join(", ")}` : ""}">
          <span class="rm-chip-name">${escapeHtml(player.name)}</span>
          ${playerStyleBadge(player)}
          ${streakBadge(player)}
          ${preview.bonus < 0 ? `<span class="rm-badge rm-warn" title="${escapeHtml(preview.notes.join(", "))}">💤−1</span>` : ""}
        </span>
      `;
    };

    const visiblePool = pool.filter(matches);
    return `
      <section class="rm-pool" data-match-drop="pool" aria-label="Players not assigned">
        <div class="rm-pool-head">
          <strong>Not assigned <span class="rm-count-badge">${pool.length}</span></strong>
          <input type="search" id="player-search" placeholder="Search player…" autocomplete="off"
            value="${escapeHtml(matchSearch)}" aria-label="Search player">
          ${matchSelectedName ? `<span class="rm-hint">Now click a rank or press 1–${matchRankCount} · Esc to cancel</span>`
            : `<span class="rm-hint">Drag onto a rank, or click a player then a rank</span>`}
        </div>
        ${pool.length ? tiers.map(tier => {
          const tierPlayers = pool.filter(player => String(player.tier) === tier);
          return `
            <div class="rm-tier" data-tier="${escapeHtml(tier)}" ${tierPlayers.some(matches) ? "" : "hidden"}>
              <span class="rm-tier-label"><span class="rm-tier-dot"></span>T${escapeHtml(tier)}</span>
              <div class="rm-chips">${tierPlayers.map(poolChip).join("")}</div>
            </div>
          `;
        }).join("") : `<p class="rm-all-done">✓ Everyone is assigned. Players left here are counted as absent.</p>`}
        ${pool.length && !visiblePool.length ? `<p class="muted small">No player matches the search.</p>` : ""}
      </section>

      <div class="rm-podium rm-podium-${matchRankCount}">
        ${Array.from({ length: matchRankCount }, (_, index) => {
          const rank = index + 1;
          const names = [...matchAssignments].filter(([, value]) => value === rank).map(([name]) => name);
          return `
            <section class="rm-rank rm-rank-${rank} ${matchSelectedName ? "is-target" : ""}"
              data-match-drop="rank-${rank}" data-action="match-drop-selected" data-rank="${rank}">
              <header class="rm-rank-head">
                <span class="rm-medal" aria-hidden="true">${MATCH_RANK_MEDALS[index] || rank}</span>
                <strong>Rank ${rank}</strong>
                <span class="rm-delta ${matchStarDelta(rank).startsWith("+") ? "up" : matchStarDelta(rank).startsWith("−") ? "down" : ""}">${matchStarDelta(rank)}</span>
                <span class="rm-rank-move">
                  <button type="button" data-action="match-rank-swap" data-rank="${rank}" data-dir="-1"
                    ${rank === 1 ? "disabled" : ""} title="Swap with the rank above" aria-label="Move Rank ${rank} players up">◀</button>
                  <button type="button" data-action="match-rank-swap" data-rank="${rank}" data-dir="1"
                    ${rank === matchRankCount ? "disabled" : ""} title="Swap with the rank below" aria-label="Move Rank ${rank} players down">▶</button>
                </span>
              </header>
              <ul class="rm-rank-list">
                ${names.length ? names.map(name => {
                  const player = byName.get(name);
                  if (!player) return "";
                  const preview = matchPreview(player, rank);
                  return `
                    <li class="rm-row ${matchJustAssigned === name ? "is-new" : ""}" data-tier="${escapeHtml(player.tier)}"
                      data-match-chip="${escapeHtml(name)}" draggable="true"${playerStyleAttr(player)}
                      title="${escapeHtml(preview.notes.join(" · ") || `Tier ${player.tier} · ${player.stars} stars`)}">
                      <span class="rm-row-name">${escapeHtml(name)}</span>
                      ${playerStyleBadge(player)}
                      ${streakBadge(player)}
                      <span class="rm-row-stars">${preview.before.stars}★ → <b>${preview.after.stars}★</b></span>
                      ${preview.promoted ? `<span class="rm-tier-change up">⬆ T${preview.after.tier}</span>`
                        : preview.demoted ? `<span class="rm-tier-change down">⬇ T${preview.after.tier}</span>`
                        : preview.bonus > 0 ? `<span class="rm-tier-change bonus">+${preview.bonus}★</span>` : ""}
                      <button type="button" class="rm-row-x" data-action="match-unassign" data-name="${escapeHtml(name)}"
                        aria-label="Remove ${escapeHtml(name)} from Rank ${rank}">✕</button>
                    </li>
                  `;
                }).join("") : `<li class="rm-empty">Drop players here</li>`}
              </ul>
            </section>
          `;
        }).join("")}
      </div>
    `;
  }

  function updateMatchStatus() {
    const status = $("#match-status");
    if (!status) return;
    const total = (state.players || []).length;
    const missing = Array.from({ length: matchRankCount }, (_, index) => index + 1)
      .filter(rank => ![...matchAssignments.values()].includes(rank));
    status.innerHTML = `<b>${matchAssignments.size}</b>/${total} assigned${missing.length
      ? ` · <span class="rm-missing">missing Rank ${missing.join(", ")}</span>`
      : ` · <span class="rm-ready">ready ✓</span>`}`;
    const save = $("#match-form button[type='submit']");
    if (save && !save.classList.contains("is-saving") && !save.classList.contains("is-saved")) {
      save.disabled = missing.length > 0;
    }
    updateMatchDraftCard();
  }

  function renderMatchBoard() {
    const board = $("#match-board");
    if (!board) return;
    const searchFocused = document.activeElement?.id === "player-search";
    const caret = searchFocused ? document.activeElement.selectionStart : null;
    board.innerHTML = matchBoardMarkup();
    matchJustAssigned = null;
    updateMatchStatus();
    if (searchFocused) {
      const search = $("#player-search");
      search?.focus();
      if (search && caret !== null) search.setSelectionRange(caret, caret);
    }
  }

  // Called after the tab renders (name kept from the old dropdown form).
  function buildTeamFields() {
    const board = $("#match-board");
    if (!board) return;
    // Drop assignments of players who no longer exist.
    const names = new Set((state.players || []).map(player => player.name));
    matchAssignments.forEach((_, name) => { if (!names.has(name)) matchAssignments.delete(name); });
    updateMatchSettingsSummary();
    positionMatchStepPill(false);
    renderMatchBoard();
    bindMatchDrag(board);
  }

  function updateMatchSummary() {
    renderMatchBoard();
  }

  function applyPlayerSearch() {
    const input = $("#player-search");
    if (input) matchSearch = input.value;
    renderMatchBoard();
  }

  function assignMatchPlayer(name, rank) {
    if (!name) return;
    if (rank) {
      matchAssignments.set(name, rank);
      matchJustAssigned = name;
    } else {
      matchAssignments.delete(name);
    }
    matchSelectedName = null;
    renderMatchBoard();
  }

  function selectMatchPlayer(name) {
    matchSelectedName = matchSelectedName === name ? null : name;
    renderMatchBoard();
  }

  function setMatchRankCount(count) {
    if (![2, 3, 4].includes(count) || count === matchRankCount) return;
    matchRankCount = count;
    // Players on ranks that no longer exist go back to Not assigned.
    matchAssignments.forEach((rank, name) => { if (rank > count) matchAssignments.delete(name); });
    $$(".rm-count button").forEach(button => {
      const active = Number(button.dataset.count) === count;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
    });
    const hidden = $("#team-count");
    if (hidden) hidden.value = String(count);
    updateMatchSettingsSummary();
    renderMatchBoard();
  }

  function swapMatchRanks(rank, dir) {
    const other = rank + dir;
    if (other < 1 || other > matchRankCount) return;
    matchAssignments.forEach((value, name) => {
      if (value === rank) matchAssignments.set(name, other);
      else if (value === other) matchAssignments.set(name, rank);
    });
    renderMatchBoard();
  }

  function resetMatchBoard() {
    matchAssignments = new Map();
    matchSelectedName = null;
    matchSearch = "";
    renderMatchBoard();
    setMatchStep(1);
  }

  // Team 1 → Rank 1, Team 2 → Rank 2… from the Random teams result.
  function importRandomTeamsIntoMatch() {
    loadRandomTeamsState();
    const option = randomTeamOption;
    if (!option?.teams?.length) {
      throw new Error("No Random teams result yet. Randomize teams first.");
    }
    setMatchRankCount(option.teams.length);
    matchAssignments = new Map();
    option.teams.forEach((team, index) => team.players.forEach(player => {
      matchAssignments.set(player.name, index + 1);
    }));
    matchSelectedName = null;
    renderMatchBoard();
    showNotice("Teams imported. Use ◀ ▶ to put each team on its finishing rank.");
  }

  function bindMatchDrag(board) {
    if (board.dataset.dragBound) return;
    board.dataset.dragBound = "1";
    let dragged = null;
    const clear = () => $$(".rm-drop-over", board).forEach(zone => zone.classList.remove("rm-drop-over"));
    board.addEventListener("dragstart", event => {
      const chip = event.target.closest?.("[data-match-chip]");
      if (!chip) return;
      dragged = chip.dataset.matchChip;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragged);
      requestAnimationFrame(() => chip.classList.add("is-dragging"));
    });
    board.addEventListener("dragover", event => {
      if (!dragged) return;
      const zone = event.target.closest?.("[data-match-drop]");
      if (!zone) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (!zone.classList.contains("rm-drop-over")) {
        clear();
        zone.classList.add("rm-drop-over");
      }
    });
    board.addEventListener("dragleave", event => {
      if (!board.contains(event.relatedTarget)) clear();
    });
    board.addEventListener("drop", event => {
      if (!dragged) return;
      event.preventDefault();
      const zone = event.target.closest?.("[data-match-drop]");
      const name = dragged;
      dragged = null;
      clear();
      if (!zone) return;
      const target = zone.dataset.matchDrop;
      assignMatchPlayer(name, target === "pool" ? null : Number(target.slice(5)));
    });
    board.addEventListener("dragend", () => {
      dragged = null;
      clear();
      $$(".is-dragging", board).forEach(el => el.classList.remove("is-dragging"));
    });
  }

  // Keys 1–4 assign the selected player; Esc cancels the selection.
  function handleMatchKey(event) {
    if (activeTab !== "matches") return false;
    if ((event.key === "Enter" || event.key === " ") && event.target.id === "rm-draft-card") {
      event.preventDefault();
      showMatchView(null);
      return true;
    }
    // Keyboard shortcuts only while the New match card is shown.
    if (matchViewId !== null || !$("#match-board")) return false;
    if (event.target.matches?.("input, select, textarea")) return false;
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".rm-chip[data-match-chip]")) {
      selectMatchPlayer(event.target.dataset.matchChip);
      requestAnimationFrame(() => $(`.rm-chip[data-match-chip="${CSS.escape(matchSelectedName || "")}"]`)?.focus());
      return true;
    }
    if (event.key === "Escape" && matchSelectedName) {
      matchSelectedName = null;
      renderMatchBoard();
      return true;
    }
    const rank = Number(event.key);
    if (matchSelectedName && rank >= 1 && rank <= matchRankCount) {
      assignMatchPlayer(matchSelectedName, rank);
      return true;
    }
    return false;
  }

  // Short podium celebration after saving (click anywhere to close).
  function showMatchCelebration(results, previews) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
    const winners = results.find(result => result.rank === 1)?.members || [];
    const promoted = previews.filter(item => item.preview.promoted);
    const overlay = document.createElement("div");
    overlay.className = "rm-celebrate";
    overlay.innerHTML = `
      <div class="rm-celebrate-card">
        <div class="rm-celebrate-trophy" aria-hidden="true">🏆</div>
        <h2>Rank 1</h2>
        <p class="rm-celebrate-names">${winners.map(escapeHtml).join(" · ")}</p>
        ${promoted.length ? `
          <p class="rm-celebrate-promo">⬆ Promoted: ${promoted.map(item => (
            `<b>${escapeHtml(item.name)}</b> → T${item.preview.after.tier}`
          )).join(", ")}</p>
        ` : ""}
        <span class="muted small">Click to continue</span>
      </div>
      <div class="rm-celebrate-confetti" aria-hidden="true">
        ${Array.from({ length: 60 }, (_, index) => `
          <i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 400}ms;
            animation-duration:${1200 + Math.random() * 900}ms;
            background:${index % 3 === 0 ? "#f59e0b" : index % 3 === 1 ? "var(--accent)" : "#fcd34d"};
            --rm-x:${(Math.random() - 0.5) * 220}px;--rm-r:${Math.random() * 720 - 360}deg"></i>
        `).join("")}
      </div>
    `;
    document.body.appendChild(overlay);
    return new Promise(resolve => {
      const close = () => {
        overlay.classList.add("is-leaving");
        setTimeout(() => { overlay.remove(); resolve(); }, 250);
      };
      const timer = setTimeout(close, 2600);
      overlay.addEventListener("click", () => { clearTimeout(timer); close(); }, { once: true });
    });
  }
