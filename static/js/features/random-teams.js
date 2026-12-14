"use strict";

  function getRandomTeamScore(player) {
    return Number(player.tier_points) * 4;
  }

  function formatRandomTeamScore(scoreUnits) {
    return Number((scoreUnits / 4).toFixed(2));
  }

  function createRandomTeamOption(players, teamCount, excludedSignature = "") {
    let bestOption = null;
    let bestSignature = "";
    let fallbackOption = null;
    let fallbackSignature = "";
    const attempts = 1000;

    function isBetter(candidate, current) {
      return !current || candidate.violation < current.violation
        || (candidate.violation === current.violation
          && (candidate.tierSpread < current.tierSpread
            || (candidate.tierSpread === current.tierSpread
              && candidate.spread < current.spread)));
    }

    function getMetrics(teams) {
      let violation = 0;
      for (let first = 0; first < teams.length; first++) {
        for (let second = first + 1; second < teams.length; second++) {
          const firstTeam = teams[first];
          const secondTeam = teams[second];
          if (firstTeam.points < secondTeam.points
            && firstTeam.players.length <= secondTeam.players.length) {
            violation += secondTeam.points - firstTeam.points;
          } else if (secondTeam.points < firstTeam.points
            && secondTeam.players.length <= firstTeam.players.length) {
            violation += firstTeam.points - secondTeam.points;
          }
        }
      }

      const tierSpread = [1, 2, 3, 4].reduce((total, tier) => {
        const tierCounts = teams.map(team =>
          team.players.filter(player => Number(player.tier) === tier).length
        );
        const countSpread = Math.max(...tierCounts) - Math.min(...tierCounts);
        return total + countSpread * (5 - tier);
      }, 0);

      const totals = teams.map(team => team.points);
      return {
        violation,
        tierSpread,
        spread: Math.max(...totals) - Math.min(...totals),
        countSpread: Math.max(...teams.map(team => team.players.length))
          - Math.min(...teams.map(team => team.players.length))
      };
    }

    for (let attempt = 0; attempt < attempts; attempt++) {
      const rankedPlayers = players
        .map(player => ({ player, random: Math.random() }))
        .sort((a, b) => getRandomTeamScore(b.player) - getRandomTeamScore(a.player)
          || a.random - b.random)
        .map(item => item.player);

      const baseSize = Math.floor(players.length / teamCount);
      const extraCount = players.length % teamCount;
      const teamSizes = Array(teamCount).fill(baseSize);
      const extraTeamIndexes = Array.from({ length: teamCount }, (_, index) => index)
        .sort(() => Math.random() - 0.5)
        .slice(0, extraCount);
      for (const index of extraTeamIndexes) teamSizes[index]++;

      const teams = teamSizes.map(size => ({
        players: [],
        capacity: size,
        points: 0
      }));

      for (const player of rankedPlayers) {
        const availableTeams = teams.filter(team =>
          team.players.length < team.capacity
        );
        const fewestPlayers = Math.min(
          ...availableTeams.map(team => team.players.length)
        );
        const candidates = availableTeams.filter(team =>
          team.players.length === fewestPlayers
        );
        const lowestPoints = Math.min(...candidates.map(team => team.points));
        const balancedCandidates = candidates.filter(team =>
          team.points === lowestPoints
        );
        const team = balancedCandidates[
          Math.floor(Math.random() * balancedCandidates.length)
        ];
        team.players.push(player);
        team.points += getRandomTeamScore(player);
      }

      for (let step = 0; step < players.length * 2; step++) {
        const currentMetrics = getMetrics(teams);
        let bestSwapMetrics = currentMetrics;
        const improvingSwaps = [];

        for (let firstIndex = 0; firstIndex < teams.length; firstIndex++) {
          for (let secondIndex = firstIndex + 1; secondIndex < teams.length; secondIndex++) {
            const firstTeam = teams[firstIndex];
            const secondTeam = teams[secondIndex];

            for (let firstPlayerIndex = 0;
              firstPlayerIndex < firstTeam.players.length;
              firstPlayerIndex++) {
              for (let secondPlayerIndex = 0;
                secondPlayerIndex < secondTeam.players.length;
                secondPlayerIndex++) {
                const firstPoints = getRandomTeamScore(
                  firstTeam.players[firstPlayerIndex]
                );
                const secondPoints = getRandomTeamScore(
                  secondTeam.players[secondPlayerIndex]
                );
                firstTeam.points += secondPoints - firstPoints;
                secondTeam.points += firstPoints - secondPoints;
                const metrics = getMetrics(teams);
                firstTeam.points -= secondPoints - firstPoints;
                secondTeam.points -= firstPoints - secondPoints;

                const improves = metrics.violation < bestSwapMetrics.violation
                  || (metrics.violation === bestSwapMetrics.violation
                    && (metrics.tierSpread < bestSwapMetrics.tierSpread
                      || (metrics.tierSpread === bestSwapMetrics.tierSpread
                        && metrics.spread < bestSwapMetrics.spread)));
                const tiesBest = improvingSwaps.length > 0
                  && metrics.violation === bestSwapMetrics.violation
                  && metrics.tierSpread === bestSwapMetrics.tierSpread
                  && metrics.spread === bestSwapMetrics.spread;
                if (improves) {
                  bestSwapMetrics = metrics;
                  improvingSwaps.length = 0;
                  improvingSwaps.push({
                    firstIndex,
                    secondIndex,
                    firstPlayerIndex,
                    secondPlayerIndex,
                    firstPoints,
                    secondPoints
                  });
                } else if (tiesBest) {
                  improvingSwaps.push({
                    firstIndex,
                    secondIndex,
                    firstPlayerIndex,
                    secondPlayerIndex,
                    firstPoints,
                    secondPoints
                  });
                }
              }
            }
          }
        }

        if (!improvingSwaps.length) break;
        const bestSwap = improvingSwaps[
          Math.floor(Math.random() * improvingSwaps.length)
        ];
        const firstTeam = teams[bestSwap.firstIndex];
        const secondTeam = teams[bestSwap.secondIndex];
        [firstTeam.players[bestSwap.firstPlayerIndex],
          secondTeam.players[bestSwap.secondPlayerIndex]] =
          [secondTeam.players[bestSwap.secondPlayerIndex],
            firstTeam.players[bestSwap.firstPlayerIndex]];
        firstTeam.points += bestSwap.secondPoints - bestSwap.firstPoints;
        secondTeam.points += bestSwap.firstPoints - bestSwap.secondPoints;
      }

      const metrics = getMetrics(teams);
      const signature = JSON.stringify(
        teams.map(team => team.players.map(player => player.name).sort())
          .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
      );

      const candidate = { teams, ...metrics };
      if (isBetter(candidate, fallbackOption)) {
        fallbackOption = candidate;
        fallbackSignature = signature;
      }
      if (signature === excludedSignature) continue;

      if (isBetter(candidate, bestOption)) {
        bestOption = candidate;
        bestSignature = signature;
      }
    }

    return bestOption || fallbackOption
      ? {
        option: bestOption || fallbackOption,
        signature: bestOption ? bestSignature : fallbackSignature
      }
      : null;
  }

  // ---- Random teams: players grouped by tier on the left, teams on the right ----

  const RANDOM_TEAMS_STORAGE_KEY = "power-ranking-random-teams";
  const RANDOM_TEAM_DEFAULT_NAMES = ["Team 1", "Team 2", "Team 3", "Team 4"];
  let randomTeamCount = 2;
  let randomTeamHistory = [];
  let randomTeamNames = ["", "", "", ""];
  let randomPlayerSearch = "";
  let randomTeamsLoaded = false;

  function randomTeamName(index) {
    return randomTeamNames[index]?.trim() || RANDOM_TEAM_DEFAULT_NAMES[index] || `Team ${index + 1}`;
  }

  function randomTeamSignatureOf(option) {
    return JSON.stringify(
      option.teams.map(team => team.players.map(player => player.name).sort())
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
    );
  }

  function serializeRandomTeamOption(option) {
    return option ? {
      teams: option.teams.map(team => team.players.map(player => player.name)),
      violation: option.violation,
      tierSpread: option.tierSpread,
      spread: option.spread,
      manual: Boolean(option.manual)
    } : null;
  }

  // Rebuilds a saved result from the current players; null if someone is gone.
  function restoreRandomTeamOption(saved) {
    if (!saved || !Array.isArray(saved.teams)) return null;
    const byName = new Map((state.players || []).map(player => [player.name, player]));
    const teams = saved.teams.map(names => {
      const players = (Array.isArray(names) ? names : []).map(name => byName.get(name));
      if (players.some(player => !player)) return null;
      return { players, points: players.reduce((sum, player) => sum + getRandomTeamScore(player), 0) };
    });
    if (teams.some(team => !team) || teams.length < 2) return null;
    const totals = teams.map(team => team.points);
    return {
      teams,
      violation: Number(saved.violation) || 0,
      tierSpread: Number(saved.tierSpread) || 0,
      spread: Math.max(...totals) - Math.min(...totals),
      manual: Boolean(saved.manual)
    };
  }

  // Selection, team count, names, the current result and a few earlier ones
  // are kept in this browser so a reload (F5) keeps them.
  function loadRandomTeamsState() {
    if (randomTeamsLoaded || !state.players) return;
    randomTeamsLoaded = true;
    try {
      const saved = JSON.parse(localStorage.getItem(RANDOM_TEAMS_STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return;
      if ([2, 3, 4].includes(Number(saved.count))) randomTeamCount = Number(saved.count);
      if (Array.isArray(saved.names)) {
        randomTeamNames = [0, 1, 2, 3].map(index => (
          typeof saved.names[index] === "string" ? saved.names[index] : ""
        ));
      }
      if (Array.isArray(saved.selection)) randomTeamSelection = new Set(saved.selection.map(String));
      randomTeamOption = restoreRandomTeamOption(saved.option);
      if (randomTeamOption) previousRandomTeamSignature = randomTeamSignatureOf(randomTeamOption);
      randomTeamHistory = (Array.isArray(saved.history) ? saved.history : [])
        .map(restoreRandomTeamOption).filter(Boolean).slice(-10);
    } catch {
      // Unreadable saved data: start fresh.
    }
  }

  function saveRandomTeamsState() {
    try {
      localStorage.setItem(RANDOM_TEAMS_STORAGE_KEY, JSON.stringify({
        count: randomTeamCount,
        names: randomTeamNames,
        selection: randomTeamSelection === null ? null : [...randomTeamSelection],
        option: serializeRandomTeamOption(randomTeamOption),
        history: randomTeamHistory.map(serializeRandomTeamOption)
      }));
    } catch {
      // Storage blocked: the tab still works for this page.
    }
  }

  // After a player is renamed on the server, follow the new name in this
  // browser's saved Random teams state (selection, current teams, history).
  function renamePlayerInRandomTeams(oldName, newName) {
    const swap = name => (name === oldName ? newName : name);
    const remap = option => {
      const saved = serializeRandomTeamOption(option);
      if (saved) saved.teams = saved.teams.map(team => team.map(swap));
      return saved;
    };
    try {
      localStorage.setItem(RANDOM_TEAMS_STORAGE_KEY, JSON.stringify({
        count: randomTeamCount,
        names: randomTeamNames,
        selection: randomTeamSelection === null ? null : [...randomTeamSelection].map(swap),
        option: remap(randomTeamOption),
        history: randomTeamHistory.map(remap)
      }));
    } catch {
      // Storage blocked: nothing to follow.
    }
    // Re-read it with the refreshed players on the next render.
    randomTeamsLoaded = false;
  }

  // Losing streak (from the server): consecutive last places.
  const RANDOM_LOSS_STREAK_FROM = 2;
  // The burning flame only shows from 3 wins in a row.
  const RANDOM_WIN_STREAK_FROM = 3;

  function randomIsLosing(player) {
    return !(Number(player.win_streak) > 0)
      && Math.max(0, Number(player.lose_streak) || 0) >= RANDOM_LOSS_STREAK_FROM;
  }

  // A burning flame for a win streak; a wilted rose for a
  // losing streak of 2 or more last places.
  function randomWinStreak(player) {
    // A player on a win streak has no lose streak.
    const streak = Math.max(0, Number(player.win_streak) || 0);
    if (streak >= RANDOM_WIN_STREAK_FROM) {
      return `<span class="rt-fire" title="Win streak: ${streak}" aria-label="Win streak ${streak}"><span class="rt-flame" aria-hidden="true">🔥</span><small>${streak}</small></span>`;
    }
    if (streak > 0) return "";
    const losses = Math.max(0, Number(player.lose_streak) || 0);
    return losses >= RANDOM_LOSS_STREAK_FROM
      ? `<span class="rt-bottom" title="Losing streak: last place ${losses} matches in a row" aria-label="Losing streak ${losses}"><span class="rt-sink" aria-hidden="true">🥀</span><small>${losses}</small></span>`
      : "";
  }

  function randomBalanceLabel(option) {
    const spread = formatRandomTeamScore(option.spread);
    // Upbeat wording only: the teams are fine to play, nobody needs to
    // worry about a small score difference.
    if (spread === 0 && option.violation === 0) return ["Perfectly balanced", "great"];
    if (spread <= 0.5) return ["Well matched", "great"];
    if (spread <= 1.5) return ["Game on!", "ok"];
    return ["Ready to play", "ok"];
  }

  function renderRandomTeamOption(option, animate = false) {
    const container = $("#random-team-results");
    if (!container) return;
    updateRandomResultActions();
    if (!option) {
      container.innerHTML = `
        <div class="rt-empty">
          <span class="rt-empty-dice" aria-hidden="true">🎲</span>
          <strong>No teams yet</strong>
          <span class="muted small">Pick the players, choose how many teams, then roll the dice.</span>
        </div>
      `;
      return;
    }
    const teamCount = option.teams.length;
    const maxPoints = Math.max(...option.teams.map(team => team.points), 1);
    const [balanceText, balanceTone] = randomBalanceLabel(option);
    container.innerHTML = `
      <div class="rt-balance rt-tone-${balanceTone}">
        <div class="rt-balance-head">
          <strong>${balanceText}</strong>
          <span class="muted small">${option.manual ? `<span class="rt-manual" title="Players were moved by hand">✋ Edited</span> · ` : ""}Score difference ${formatRandomTeamScore(option.spread)}</span>
        </div>
        <div class="rt-balance-bars">
          ${option.teams.map((team, index) => `
            <div class="rt-balance-row" data-team-color="${index}">
              <span class="rt-balance-name">${escapeHtml(randomTeamName(index))}</span>
              <span class="rt-balance-track"><span class="rt-balance-fill"
                style="width:${Math.max(4, team.points / maxPoints * 100).toFixed(1)}%"></span></span>
              <span class="rt-balance-points">${formatRandomTeamScore(team.points)}</span>
            </div>
          `).join("")}
        </div>
      </div>
      <div class="rt-teams rt-teams-${teamCount}">
        ${option.teams.map((team, teamIndex) => {
          const players = team.players.slice().sort((a, b) =>
            Number(a.tier) - Number(b.tier) || a.name.localeCompare(b.name));
          return `
            <article class="rt-team" data-team-color="${teamIndex}" data-rt-drop="${teamIndex}">
              <header class="rt-team-head">
                <button type="button" class="rt-team-name" data-action="rename-random-team"
                  data-team-index="${teamIndex}" title="Rename this team">
                  <span class="rt-team-name-text">${escapeHtml(randomTeamName(teamIndex))}</span>
                  <span class="rt-pencil" aria-hidden="true">✎</span>
                </button>
                <span class="rt-team-meta">${team.players.length} players</span>
              </header>
              <ul class="rt-members">
                ${players.map((player, playerIndex) => `
                  <li class="rt-member ${animate ? "rt-deal" : ""} ${randomIsLosing(player) ? "is-losing" : ""} ${randomJustMoved.has(player.name) ? "rt-moved" : ""}" data-tier="${escapeHtml(player.tier)}"
                    draggable="true" data-rt-player="${escapeHtml(player.name)}" data-team-index="${teamIndex}"${playerStyleAttr(player)}
                    ${animate ? `style="animation-delay:${Math.min(playerIndex * teamCount + teamIndex, 40) * 65}ms"` : ""}
                    title="Tier ${escapeHtml(player.tier)} · ${escapeHtml(player.tier_points)} points · win streak ${escapeHtml(Math.max(0, Number(player.win_streak) || 0))}">
                    <span class="rt-tier-dot" aria-hidden="true"></span>
                    <span class="rt-member-name">${Number(player.tier) === 1 ? `<span class="rt-captain" title="Tier 1">👑</span>` : ""}${escapeHtml(player.name)}</span>${playerStyleBadge(player)}
                    <span class="rt-member-streak">${randomWinStreak(player)}</span>
                    <span class="rt-member-tier">T${escapeHtml(player.tier)}</span>
                  </li>
                `).join("")}
              </ul>
            </article>
          `;
        }).join("")}
      </div>
    `;
    randomJustMoved = new Set();
    bindRandomTeamDrag(container);
    if (animate && option.violation === 0 && formatRandomTeamScore(option.spread) === 0) {
      setTimeout(() => launchRandomConfetti(container), Math.min(option.teams.flatMap(team => team.players).length, 40) * 65);
    }
  }

  // ---- Drag a member onto another team: drop on a player to swap, on the card to move ----
  let randomJustMoved = new Set();

  function moveRandomTeamPlayer(name, fromIndex, toIndex, swapName = null) {
    if (!randomTeamOption || fromIndex === toIndex) return;
    const teams = randomTeamOption.teams.map(team => ({ players: team.players.slice() }));
    const from = teams[fromIndex];
    const to = teams[toIndex];
    if (!from || !to) return;
    const player = from.players.find(item => item.name === name);
    if (!player) return;
    const other = swapName ? to.players.find(item => item.name === swapName) : null;
    if (!other && from.players.length <= 1) {
      throw new Error("A team needs at least one player. Drop onto a player to swap instead.");
    }
    from.players = from.players.filter(item => item !== player);
    to.players.push(player);
    if (other) {
      to.players = to.players.filter(item => item !== other);
      from.players.push(other);
    }
    teams.forEach(team => {
      team.points = team.players.reduce((sum, item) => sum + getRandomTeamScore(item), 0);
    });
    const totals = teams.map(team => team.points);
    randomTeamHistory.push(randomTeamOption);
    randomTeamHistory = randomTeamHistory.slice(-10);
    randomTeamOption = {
      teams,
      violation: 0,
      tierSpread: randomTeamOption.tierSpread,
      spread: Math.max(...totals) - Math.min(...totals),
      manual: true
    };
    previousRandomTeamSignature = randomTeamSignatureOf(randomTeamOption);
    randomJustMoved = new Set([name, other?.name].filter(Boolean));
    saveRandomTeamsState();
    renderRandomTeamOption(randomTeamOption);
  }

  function bindRandomTeamDrag(container) {
    if (container.dataset.dragBound) return;
    container.dataset.dragBound = "1";
    let dragged = null;
    const clear = () => {
      $$(".rt-drop-over, .rt-swap-over", container).forEach(el => el.classList.remove("rt-drop-over", "rt-swap-over"));
    };
    container.addEventListener("dragstart", event => {
      const item = event.target.closest?.("[data-rt-player]");
      if (!item) return;
      dragged = { name: item.dataset.rtPlayer, team: Number(item.dataset.teamIndex) };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", dragged.name);
      requestAnimationFrame(() => item.classList.add("rt-dragging"));
      container.classList.add("rt-is-dragging");
    });
    container.addEventListener("dragend", () => {
      dragged = null;
      clear();
      container.classList.remove("rt-is-dragging");
      $$(".rt-dragging", container).forEach(el => el.classList.remove("rt-dragging"));
    });
    container.addEventListener("dragover", event => {
      if (!dragged) return;
      const zone = event.target.closest?.("[data-rt-drop]");
      if (!zone || Number(zone.dataset.rtDrop) === dragged.team) { clear(); return; }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const target = event.target.closest?.("[data-rt-player]");
      clear();
      zone.classList.add("rt-drop-over");
      if (target) target.classList.add("rt-swap-over");
    });
    container.addEventListener("dragleave", event => {
      if (!container.contains(event.relatedTarget)) clear();
    });
    container.addEventListener("drop", event => {
      if (!dragged) return;
      const zone = event.target.closest?.("[data-rt-drop]");
      if (!zone) return;
      event.preventDefault();
      const target = event.target.closest?.("[data-rt-player]");
      const move = dragged;
      dragged = null;
      clear();
      try {
        moveRandomTeamPlayer(move.name, move.team, Number(zone.dataset.rtDrop), target?.dataset.rtPlayer || null);
      } catch (error) {
        showNotice(error.message, "error");
      }
    });
  }

  function launchRandomConfetti(container) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const layer = document.createElement("div");
    layer.className = "rt-confetti";
    layer.setAttribute("aria-hidden", "true");
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#5549c9";
    const colors = [accent, "#f59e0b", accent, "#fcd34d"];
    layer.innerHTML = Array.from({ length: 46 }, (_, index) => `
      <i style="left:${Math.random() * 100}%;background:${colors[index % colors.length]};
        animation-delay:${Math.random() * 250}ms;animation-duration:${900 + Math.random() * 700}ms;
        --rt-x:${(Math.random() - 0.5) * 160}px;--rt-r:${Math.random() * 720 - 360}deg"></i>
    `).join("");
    container.appendChild(layer);
    setTimeout(() => layer.remove(), 2000);
  }

  function updateRandomResultActions() {
    const previous = $("[data-action='random-teams-previous']");
    if (previous) {
      previous.disabled = !randomTeamHistory.length;
      previous.title = randomTeamHistory.length
        ? `Back to the previous result (${randomTeamHistory.length} saved)`
        : "No earlier result";
    }
    const copy = $("[data-action='copy-random-teams']");
    if (copy) copy.disabled = !randomTeamOption;
    const reset = $("[data-action='reset-random-teams']");
    if (reset) reset.disabled = !randomTeamOption && !randomTeamHistory.length;
    const label = $(".rt-roll-label");
    if (label) label.textContent = randomTeamOption ? "Reroll" : "Randomize";
  }

  function randomTeamsMarkdown(option) {
    return option.teams.map((team, index) => [
      `### ${randomTeamName(index)} · ${formatRandomTeamScore(team.points)} points`,
      ...team.players.slice()
        .sort((a, b) => Number(a.tier) - Number(b.tier) || a.name.localeCompare(b.name))
        .map(player => `+ ${player.name} (Tier ${player.tier})`)
    ].join("\n")).join("\n\n");
  }

  async function copyRandomTeams() {
    if (!randomTeamOption) return;
    if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable in this browser.");
    await navigator.clipboard.writeText(randomTeamsMarkdown(randomTeamOption));
    showNotice("Teams copied.");
  }

  // Rolls with a short dice shake on the button, then deals the players out.
  function rollRandomTeams(button) {
    const selectedPlayers = $$("input[name='random-player']:checked")
      .map(input => (state.players || []).find(player => player.name === input.value))
      .filter(Boolean);
    if (![2, 3, 4].includes(randomTeamCount)) {
      throw new Error("The number of teams must be between 2 and 4.");
    }
    if (selectedPlayers.length < randomTeamCount) {
      throw new Error(`Select at least ${randomTeamCount} players to create ${randomTeamCount} teams.`);
    }
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    button?.classList.add("is-rolling");
    if (button) button.disabled = true;
    setTimeout(() => {
      button?.classList.remove("is-rolling");
      if (button) button.disabled = false;
      const result = createRandomTeamOption(selectedPlayers, randomTeamCount, previousRandomTeamSignature);
      if (!result) {
        showNotice("Not enough players to create the teams.", "error");
        return;
      }
      if (randomTeamOption) {
        randomTeamHistory.push(randomTeamOption);
        randomTeamHistory = randomTeamHistory.slice(-10);
      }
      randomTeamOption = result.option;
      previousRandomTeamSignature = result.signature;
      saveRandomTeamsState();
      renderRandomTeamOption(randomTeamOption, true);
    }, reduceMotion ? 0 : 550);
  }

  // Clears the current teams and the Previous history (nothing is kept).
  function resetRandomTeams() {
    randomTeamOption = null;
    randomTeamHistory = [];
    previousRandomTeamSignature = "";
    saveRandomTeamsState();
    renderRandomTeamOption(null);
  }

  function showPreviousRandomTeams() {
    const previous = randomTeamHistory.pop();
    if (!previous) return;
    randomTeamOption = previous;
    previousRandomTeamSignature = randomTeamSignatureOf(previous);
    saveRandomTeamsState();
    renderRandomTeamOption(randomTeamOption, true);
  }

  function setRandomTeamCount(count) {
    if (![2, 3, 4].includes(count) || count === randomTeamCount) return;
    randomTeamCount = count;
    $$(".rt-count button").forEach(button => {
      const active = Number(button.dataset.count) === count;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
    });
    clearRandomTeamOptions();
  }

  // Click a team name to rename it in place (Enter/leave saves, Esc cancels).
  function startRenameRandomTeam(button) {
    const index = Number(button.dataset.teamIndex);
    const input = document.createElement("input");
    input.type = "text";
    input.className = "rt-team-name-edit";
    input.maxLength = 30;
    input.autocomplete = "off";
    input.placeholder = RANDOM_TEAM_DEFAULT_NAMES[index] || `Team ${index + 1}`;
    input.value = randomTeamName(index);
    input.setAttribute("aria-label", "Team name");
    button.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = save => {
      if (done) return;
      done = true;
      if (save) {
        const value = input.value.trim();
        randomTeamNames[index] = value === RANDOM_TEAM_DEFAULT_NAMES[index] ? "" : value;
        saveRandomTeamsState();
      }
      renderRandomTeamOption(randomTeamOption);
    };
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));
  }

  function applyRandomPlayerSearch() {
    const terms = normalizeDrinkSearch(randomPlayerSearch).split(" ").filter(Boolean);
    $$(".rt-tier").forEach(group => {
      let visible = 0;
      $$(".rt-chip", group).forEach(chip => {
        const match = terms.every(term => normalizeDrinkSearch(chip.dataset.name).includes(term));
        chip.hidden = !match;
        if (match) visible += 1;
      });
      group.hidden = visible === 0;
    });
    const empty = $(".rt-no-match");
    if (empty) empty.hidden = $$(".rt-tier").some(group => !group.hidden);
  }

  function setRandomTierSelection(tier, checked) {
    $$(`.rt-tier[data-tier="${CSS.escape(tier)}"] input[name='random-player']`).forEach(input => {
      input.checked = checked;
    });
    randomTeamSelection = new Set($$("input[name='random-player']:checked").map(input => input.value));
    if (randomTeamSelection.size === $$("input[name='random-player']").length) randomTeamSelection = null;
    updateRandomTeamSelection();
    clearRandomTeamOptions();
  }

  function randomTeamsContent() {
    loadRandomTeamsState();
    const players = state.players || [];
    const activeNames = new Set(players.map(player => player.name));
    const selectedNames = randomTeamSelection === null
      ? activeNames
      : new Set([...randomTeamSelection].filter(name => activeNames.has(name)));
    const tiers = [...new Set(players.map(player => String(player.tier)))]
      .sort((a, b) => Number(a) - Number(b));

    return `
      <div class="rt-layout">
        <section class="panel rt-setup" aria-label="Players">
          <div class="rt-head">
            <h2 title="Balances by Tier points; lower-scoring teams get more players.">Random teams</h2>
            <span class="rt-selected" id="random-player-count">${selectedNames.size}/${players.length} selected</span>
          </div>
          ${players.length ? `
            <div class="rt-tools">
              <input type="search" id="random-player-search" placeholder="Search player…"
                value="${escapeHtml(randomPlayerSearch)}" autocomplete="off" aria-label="Search players">
              <label class="rt-check">
                <input id="random-select-all" type="checkbox"
                  ${selectedNames.size === players.length ? "checked" : ""}>
                All
              </label>
            </div>
            <div class="rt-tiers">
              ${tiers.map(tier => {
                const tierPlayers = players.filter(player => String(player.tier) === tier);
                const selectedCount = tierPlayers.filter(player => selectedNames.has(player.name)).length;
                return `
                  <section class="rt-tier" data-tier="${escapeHtml(tier)}">
                    <div class="rt-tier-head">
                      <span class="rt-tier-dot" aria-hidden="true"></span>
                      <strong>Tier ${escapeHtml(tier)}</strong>
                      <span class="muted small">${tierPlayers[0] ? `${escapeHtml(tierPlayers[0].tier_points)} pts each · ` : ""}<span class="rt-tier-count">${selectedCount}/${tierPlayers.length}</span></span>
                      <label class="rt-check rt-tier-all">
                        <input type="checkbox" class="random-tier-all" data-tier="${escapeHtml(tier)}"
                          ${selectedCount === tierPlayers.length ? "checked" : ""}>
                        All
                      </label>
                    </div>
                    <div class="rt-chips">
                      ${tierPlayers.map(player => `
                        <label class="rt-chip ${randomIsLosing(player) ? "is-losing" : ""} ${selectedNames.has(player.name) ? "is-selected" : ""}" data-name="${escapeHtml(player.name)}"${playerStyleAttr(player)}
                          title="Tier ${escapeHtml(player.tier)} · ${escapeHtml(player.tier_points)} points · win streak ${escapeHtml(Math.max(0, Number(player.win_streak) || 0))}">
                          <input type="checkbox" name="random-player" value="${escapeHtml(player.name)}"
                            ${selectedNames.has(player.name) ? "checked" : ""}>
                          <span class="rt-chip-name">${escapeHtml(player.name)}</span>
                          ${playerStyleBadge(player)}
                          ${randomWinStreak(player)}
                        </label>
                      `).join("")}
                    </div>
                  </section>
                `;
              }).join("")}
              <p class="muted small rt-no-match" hidden>No player matches the search.</p>
            </div>
          ` : `<p class="empty">No players available.</p>`}
          <div class="rt-bar">
            <span class="muted small">Teams</span>
            <div class="rt-count" role="radiogroup" aria-label="Number of teams">
              ${[2, 3, 4].map(count => `
                <button type="button" role="radio" data-action="random-team-count" data-count="${count}"
                  class="${count === randomTeamCount ? "active" : ""}"
                  aria-checked="${count === randomTeamCount}">${count}</button>
              `).join("")}
            </div>
            <button type="button" class="primary rt-roll" data-action="generate-random-teams"
              ${players.length < 2 ? "disabled" : ""}>
              <span class="rt-dice" aria-hidden="true">🎲</span>
              <span class="rt-roll-label">${randomTeamOption ? "Reroll" : "Randomize"}</span>
            </button>
          </div>
        </section>

        <section class="panel rt-result" aria-label="Teams">
          <div class="rt-head">
            <h2>Teams</h2>
            <div class="rt-actions">
              <button type="button" data-action="random-teams-previous">⏮ Previous</button>
              <button type="button" data-action="copy-random-teams">📋 Copy</button>
              <button type="button" data-action="reset-random-teams"
                title="Clear the current teams and all earlier results">↺ Reset</button>
            </div>
          </div>
          <div id="random-team-results" class="rt-results"></div>
        </section>
      </div>
    `;
  }
