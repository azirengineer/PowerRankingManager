"use strict";

  function renderApp() {
    if (!state?.current_user) return renderLogin();

    // A restored or stale tab may not exist for this role; fall back to Ranking.
    // Match history now lives in the Matches tab.
    if (activeTab === "history") activeTab = "matches";
    const allowedTabs = [
      "ranking", "random-teams", "matches", "drink-shop",
      ...(roleIs("Admin") ? ["players", "users"] : [])
    ];
    if (!allowedTabs.includes(activeTab)) activeTab = "ranking";
    syncCustomLookStyles();

    const content =
      activeTab === "ranking" ? rankingContent() :
      activeTab === "random-teams" ? randomTeamsContent() :
      activeTab === "matches" ? matchContent() :
      activeTab === "drink-shop" ? drinkShopContent() :
      activeTab === "players" ? playersContent() :
      usersContent();

    shell(`
      ${sidebar()}

      <main id="main-content">
        ${state.current_user.must_change_password ? `
          <div class="panel">
            <strong>Password update required.</strong>
            Please change your password before continuing.
          </div>
        ` : ""}

        ${isPreviewingRole() ? `
          <div class="view-as-banner" role="status">
            <span>👁 Previewing as <strong>${escapeHtml(effectiveRole())}</strong>: the app looks as it does for that role.
            Anything you still do here runs with your Admin account.</span>
            <button type="button" data-action="view-as" data-role="Admin">Back to Admin</button>
          </div>
        ` : ""}

        ${content}

        ${activeTab === "matches" ? `
          <p class="footer-note">
            Result changes: 4 ranks = +2, +1, -1, -2 stars;
            3 ranks = +1, 0, -1; 2 ranks = +1, -1.
            Streak rewards and penalties are applied after the match result.
          </p>
        ` : ""}
      </main>
    `, "has-sidebar");

    setupPasswordToggles();

    if (activeTab === "matches") buildTeamFields();
    if (activeTab === "ranking") {
      updateExportPreview();
      positionRankingTabsPill();
    }
    if (activeTab === "random-teams") {
      renderRandomTeamOption(randomTeamOption);
      updateRandomTeamSelection();
      applyRandomPlayerSearch();
    }
    if (activeTab !== "drink-shop") drinkMenuDraft = null;
    if (activeTab === "drink-shop") {
      syncDrinkOrderForm();
      applyDrinkOrderFilter();
      applyDrinkMenuFilter();
      refreshDrinkMenuSaveState();
      applyDrinkShopSearch();
      revealActiveDrinkShop();
      bindDrinkShopDrag();
      bindDrinkSettlementDrag();
      saveDrinkSettlementDrafts();
      measureDrinkOrderTableHeader();
    }
    saveViewState();
  }

  async function refreshState() {
    state = await request("/state");
    if (!state.current_user) activeTab = "ranking";
    renderApp();
    if (roleIs("Admin")) startApprovalNotificationPolling();
  }

  function formObject(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  async function submitForm(form, path, transform = x => x, success = "Saved successfully.") {
    const body = transform(formObject(form), form);
    await request(path, { method: "POST", body });
    showNotice(success);
    await refreshState();
  }
