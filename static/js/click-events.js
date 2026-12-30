"use strict";

  async function onClick(event) {
    if (
      openDrinkShopMenuId &&
      !event.target.closest(".drink-shop-menu, .drink-shop-menu-toggle")
    ) {
      openDrinkShopMenuId = null;
      const menuEl = $(".drink-shop-menu");
      $$(".drink-shop-menu-toggle").forEach(toggle =>
        toggle.setAttribute("aria-expanded", "false"));
      if (menuEl) {
        menuEl.classList.add("closing");
        setTimeout(() => menuEl.remove(), 150);
      }
    }

    // Ranking bulk edit: clicking a row ticks it.
    const bulkRow = event.target.closest(".rk-edit-row");
    if (bulkRow && !event.target.closest("button, input, select, a, label")) {
      const name = bulkRow.dataset.bulkRow;
      setRankingBulkSelection(name, !rankingBulkSelected.has(name));
      renderApp();
      return;
    }

    // Close an open tier list when clicking anywhere else.
    closeTierSelects(event.target.closest?.("[data-tier-select]") || null);

    const logSummary = event.target.closest("details.log-details > summary");
    if (logSummary) {
      event.preventDefault();
      toggleLogDetails(logSummary.parentElement);
      return;
    }

    const userActionMenu = event.target.closest(".user-action-menu");
    if (!userActionMenu) {
      document.querySelectorAll(".user-action-menu[open]").forEach(menu => {
        menu.removeAttribute("open");
      });
    } else if (event.target.closest(".user-actions [data-action]")) {
      userActionMenu.removeAttribute("open");
    }

    if (openMenuItemMenuId && !event.target.closest(".menu-row-actions")) {
      openMenuItemMenuId = null;
      document.querySelectorAll(".menu-row-actions.is-open").forEach(wrap => {
        wrap.classList.remove("is-open");
        wrap.querySelector(".menu-row-menu")?.remove();
        wrap.querySelector(".menu-row-toggle")?.setAttribute("aria-expanded", "false");
      });
    }

    if (settlementChipMenu && !event.target.closest(".settle-chip-wrap")) {
      closeSettlementChipMenuDom();
    }

    const tab = event.target.closest("[data-tab]");

    if (tab) {
      activeTab = tab.dataset.tab;
      renderApp();
      const main = $("#main-content");
      if (main) {
        main.classList.add("tab-enter");
        main.addEventListener("animationend", () => {
          main.classList.remove("tab-enter");
        }, { once: true });
      }
      return;
    }

    const button = event.target.closest("[data-action]");
    const exportButton = event.target.closest("#export-ranking-button");

    if (exportButton) {
      try {
        await saveRankingExport();
      } catch (error) {
        if (error.name !== "AbortError") {
          showNotice(error.message, "error");
        }
      }

      return;
    }

    if (!button) return;

    const action = button.dataset.action;
    const name = button.dataset.name;

    try {
      if (action === "copy-ranking-preview") {
        await copyRankingPreviewMarkdown();

      } else if (action === "set-ranking-view") {
        if (rankingView === button.dataset.view) return;
        if (rankingBulkEdit && rankingBulkChangedNames().length
          && !await appConfirm("Discard the unsaved changes?", { confirmText: "Discard" })) return;
        if (rankingBulkEdit) setRankingBulkEdit(false);
        rememberRankingTabsPill();
        rankingView = button.dataset.view;
        renderApp();

      } else if (action === "streak-rules-defaults") {
        const form = $("#streak-rules-form");
        if (!form) return;
        form.outerHTML = $(".sr-grid", (() => {
          const box = document.createElement("div");
          box.innerHTML = streakRulesContent(DEFAULT_STREAK_RULES);
          return box;
        })()).outerHTML;
        showNotice("Defaults filled in. Press Save rules to use them.");

      } else if (action === "ranking-bulk-toggle") {
        if (!roleIs("Admin")) throw new Error("Only Admin can edit players.");
        if (rankingBulkEdit && rankingBulkChangedNames().length
          && !await appConfirm("Discard the unsaved changes?", { confirmText: "Discard" })) return;
        setRankingBulkEdit(!rankingBulkEdit);
        renderApp();

      } else if (action === "ranking-undo-edit") {
        const last = state.last_player_edit;
        if (!last?.undoable) throw new Error(last?.reason || "There is no player edit to undo.");
        const who = last.names.length > 5
          ? `${last.names.slice(0, 5).join(", ")} and ${last.names.length - 5} more`
          : last.names.join(", ");
        if (!await appConfirm(`Undo the last edit of ${last.names.length} player(s): ${who}?`, { confirmText: "Undo" })) return;
        const result = await request("/admin/players/undo-edit", { method: "POST", body: {} });
        showNotice(result?.message || "Last edit undone.");
        await refreshState();

      } else if (action === "ranking-bulk-select") {
        setRankingBulkSelection(button.dataset.select);
        renderApp();

      } else if (action === "ranking-bulk-revert") {
        revertRankingBulkPlayer(button.dataset.name);
        renderApp();

      } else if (action === "ranking-bulk-save") {
        button.disabled = true;
        try {
          await saveRankingBulkEdit();
        } finally {
          button.disabled = false;
        }

      } else if (action === "preview-drink-order-summary") {
        openDrinkOrderSummaryPreview();

      } else if (action === "copy-drink-order-summary") {
        await copyDrinkOrderSummary();

      } else if (action === "close-drink-order-summary-preview") {
        closeDrinkOrderSummaryPreview();

      } else if (action === "preview-drink-bill") {
        openDrinkBillPreview(button.dataset.shopId);

      } else if (action === "copy-drink-bill-preview") {
        await copyDrinkBillPreview(button);

      } else if (action === "edit-bill-heading") {
        startEditDrinkBillHeading(button);

      } else if (action === "close-drink-bill-preview") {
        closeDrinkBillPreview();

      } else if (action === "settle-chip-menu") {
        const key = `${button.dataset.from}|${button.dataset.orderId}`;
        settlementChipMenu = settlementChipMenu === key ? null : key;
        renderApp();

      } else if (action === "settle-assign") {
        assignDrinkSettlementOrder(button.dataset.orderId, button.dataset.target);
        renderApp();

      } else if (action === "settle-assign-all") {
        assignAllDrinkSettlementOrders(button.dataset.target);
        renderApp();

      } else if (action === "settle-team-count") {
        setDrinkSettlementTeamCount(Number(button.dataset.count));
        renderApp();

      } else if (action === "settle-reset-assign") {
        if (!await appConfirm("Move every order back to Not assigned?")) return;
        resetDrinkSettlementAssignments();
        renderApp();

      } else if (action === "settle-even-split") {
        evenSplitDrinkSettlement();
        renderApp();

      } else if (action === "settle-remove-guest") {
        removeDrinkSettlementGuest(Number(button.dataset.teamIndex), button.dataset.person);
        renderApp();

      } else if (action === "settle-scroll-result") {
        $("#settle-result")?.scrollIntoView({ behavior: "smooth", block: "start" });

      } else if (action === "clear-drink-order-filter") {
        clearDrinkOrderFilter();

      } else if (action === "toggle-order-toppings") {
        toggleDrinkOrderToppings(button);

      } else if (action === "remove-order-topping") {
        removeDrinkOrderTopping(button.dataset.toppingId);

      } else if (action === "drink-qty-step") {
        stepDrinkOrderQuantity(Number(button.dataset.delta) || 0);

      } else if (action === "set-drink-tab") {
        setDrinkTab(button.dataset.drinkTab);

      } else if (action === "select-drink-shop") {
        await selectDrinkShop(button.dataset.shopId);

      } else if (action === "start-add-drink-shop") {
        addingDrinkShop = true;
        openDrinkShopMenuId = null;
        renameDrinkShopId = null;
        confirmDeleteShopId = null;
        renderApp();
        $("#new-drink-shop-name")?.focus();

      } else if (action === "cancel-add-drink-shop") {
        addingDrinkShop = false;
        renderApp();

      } else if (action === "change-drink-shop-image") {
        const input = $("#drink-shop-image-file");
        if (!input) return;
        input.dataset.shopId = button.dataset.shopId;
        openDrinkShopMenuId = null;
        $(".drink-shop-menu")?.remove();
        input.click();

      } else if (action === "remove-drink-shop-image") {
        await updateDrinkShopImage(button.dataset.shopId, null);
        showNotice("Shop image removed.");

      } else if (action === "toggle-drink-shop-menu") {
        openDrinkShopMenuId = openDrinkShopMenuId === button.dataset.shopId
          ? null
          : button.dataset.shopId;
        confirmDeleteShopId = null;
        renameDrinkShopId = null;
        renderApp();

      } else if (action === "rename-drink-shop") {
        const shopId = button.dataset.shopId;
        const currentShop = state.drink_shop.shops.find(shop => shop.id === shopId);
        if (!currentShop) throw new Error("Shop was not found.");
        renameDrinkShopId = shopId;
        confirmDeleteShopId = null;
        openDrinkShopMenuId = null;
        renderApp();
        const renameInput = $(".drink-shop-rename-form input[name='shop_name']");
        renameInput?.focus();
        renameInput?.select();

      } else if (action === "cancel-rename-drink-shop") {
        renameDrinkShopId = null;
        renderApp();

      } else if (action === "delete-drink-shop") {
        const shopId = button.dataset.shopId;
        const currentShop = state.drink_shop.shops.find(shop => shop.id === shopId);
        if (!currentShop) throw new Error("Shop was not found.");
        confirmDeleteShopId = currentShop.id;
        openDrinkShopMenuId = null;
        renameDrinkShopId = null;
        renderApp();

      } else if (action === "cancel-delete-drink-shop") {
        const box = button.closest(".drink-shop-delete-confirm");
        if (box) {
          box.classList.add("closing");
          await new Promise(resolve => setTimeout(resolve, 260));
        }
        confirmDeleteShopId = null;
        renderApp();

      } else if (action === "confirm-delete-drink-shop") {
        const shopId = button.dataset.shopId;
        if (confirmDeleteShopId !== shopId) {
          throw new Error("Shop deletion confirmation expired.");
        }
        await animateRemoval(button);
        const shops = drinkShopsForSave().filter(
          shop => shop.id !== shopId
        );
        const orders = state.drink_shop.orders.filter(
          order => order.shop_id !== shopId
        );
        await saveDrinkShop(shops, orders);
        drinkSettlementDrafts.delete(shopId);
        drinkSettlementResults.delete(shopId);
        if (activeDrinkShopId === shopId) {
          activeDrinkShopId = shops[0]?.id || null;
        }
        confirmDeleteShopId = null;
        renameDrinkShopId = null;
        openDrinkShopMenuId = null;
        drinkMenuDraft = null;
        showNotice("Shop and its orders removed.");
        renderApp();

      } else if (action === "add-drink-menu-item") {
        addDrinkMenuItem();

      } else if (action === "menu-filter-cat") {
        setDrinkMenuCategoryFilter(button.dataset.cat);

      } else if (action === "toggle-menu-group") {
        toggleDrinkMenuGroup(button.dataset.cat);

      } else if (action === "toggle-menu-item-menu") {
        syncDrinkMenuDraft();
        openMenuItemMenuId = openMenuItemMenuId === button.dataset.menuItemId
          ? null
          : button.dataset.menuItemId;
        renderApp();

      } else if (action === "move-menu-item") {
        moveDrinkMenuItem(button.dataset.menuItemId, button.dataset.cat);

      } else if (action === "undo-remove-menu-item") {
        setDrinkMenuItemRemoved(button.dataset.menuItemId, false);

      } else if (action === "discard-drink-menu") {
        if (!await appConfirm("Discard all unsaved menu changes?")) return;
        drinkMenuDraft = null;
        openMenuItemMenuId = null;
        renderApp();

      } else if (action === "export-drink-menu") {
        exportDrinkMenu();
        showNotice("Saved menu exported. Orders and personal data are not included.");

      } else if (action === "import-drink-menu") {
        $("#drink-menu-import-file")?.click();

      } else if (action === "remove-drink-menu-item") {
        const menu = readDrinkMenuForm();
        const itemId = button.dataset.menuItemId;
        const affectedOrders = state.drink_shop.orders.filter(
          order => order.shop_id === activeDrinkShopId
            && (order.item_id === itemId || order.topping_ids.includes(itemId))
        );
        if (!affectedOrders.length) {
          // Not used by any order: mark it; it is removed on Save and can be undone.
          setDrinkMenuItemRemoved(itemId, true);
          return;
        }
        if (!await appConfirm(
          `This menu item is used by ${affectedOrders.length} order(s). Remove it and those order items?`
        )) return;
        openMenuItemMenuId = null;
        drinkMenuDraft = menu.filter(item => item.id !== itemId);
        const orders = state.drink_shop.orders.filter(
          order => order.shop_id !== activeDrinkShopId
            || (order.item_id !== itemId && !order.topping_ids.includes(itemId))
        );
        if (affectedOrders.length) {
          await saveDrinkShop(drinkShopsWithMenu(drinkMenuDraft), orders);
          drinkSettlementResults.delete(activeDrinkShopId);
          showNotice("Menu item and related order items removed.");
        }
        renderApp();

      } else if (action === "delete-drink-order") {
        if (!roleIs("Admin", "Operator")) {
          throw new Error("Only Admin or Operator can remove drink orders.");
        }
        const orderId = Number(button.dataset.orderId);
        const orders = state.drink_shop.orders.filter(order => order.id !== orderId);
        if (orders.length === state.drink_shop.orders.length) {
          throw new Error("Drink order was not found.");
        }
        await animateRemoval(button);
        await saveDrinkShop(drinkShopsForSave(), orders);
        drinkSettlementResults.delete(activeDrinkShopId);
        showNotice("Drink order removed.");
        renderApp();

      } else if (action === "clear-drink-shop-orders") {
        if (!roleIs("Admin", "Operator")) {
          throw new Error("Only Admin or Operator can remove drink orders.");
        }
        const shopId = activeDrinkShopId;
        const shop = state.drink_shop.shops.find(item => item.id === shopId);
        if (!shop) throw new Error("Shop was not found.");
        const orders = drinkOrdersWithoutShop(state.drink_shop.orders, shopId);
        const count = state.drink_shop.orders.length - orders.length;
        if (!count) return;
        if (!await appConfirm(
          `Remove all ${count} order(s) of ${shop.name}? Other shops are not affected. This cannot be undone.`,
          { confirmText: "Clear orders", danger: true }
        )) return;
        await animateRemovalAll(".drink-order-table tbody tr:not(.drink-order-empty)");
        await saveDrinkShop(drinkShopsForSave(), orders);
        // The settlement setup (teams, %, fee, discount) stays; only its
        // assignments of the removed orders go.
        cleanDrinkSettlementDraft(drinkSettlementDraft(shopId), orders);
        saveDrinkSettlementDrafts();
        drinkSettlementResults.delete(shopId);
        clearDrinkOrderFilter();
        showNotice(`Removed ${count} order(s) of ${shop.name}.`);
        renderApp();

      } else if (action === "view-saved-match") {
        openSavedMatch(button.dataset.matchId);

      } else if (action === "tier-select-toggle") {
        const wrap = button.closest("[data-tier-select]");
        setTierSelectOpen(wrap, !wrap.classList.contains("is-open"));

      } else if (action === "tier-select-pick") {
        pickTierSelect(button);

      } else if (action === "match-show-editor") {
        showMatchView(null);

      } else if (action === "close-saved-match") {
        closeSavedMatch();

      } else if (action === "match-step") {
        setMatchStep(Number(button.dataset.step));

      } else if (action === "match-rank-count") {
        setMatchRankCount(Number(button.dataset.count));

      } else if (action === "match-select-player") {
        selectMatchPlayer(button.dataset.matchChip);

      } else if (action === "match-drop-selected") {
        if (matchSelectedName) assignMatchPlayer(matchSelectedName, Number(button.dataset.rank));

      } else if (action === "match-rank-swap") {
        swapMatchRanks(Number(button.dataset.rank), Number(button.dataset.dir));

      } else if (action === "match-unassign") {
        assignMatchPlayer(button.dataset.name, null);

      } else if (action === "match-import-random") {
        importRandomTeamsIntoMatch();

      } else if (action === "generate-random-teams") {
        rollRandomTeams(button);

      } else if (action === "random-team-count") {
        setRandomTeamCount(Number(button.dataset.count));

      } else if (action === "random-teams-previous") {
        showPreviousRandomTeams();

      } else if (action === "reset-random-teams") {
        if (!await appConfirm("Clear the current teams and all earlier results? Previous will no longer bring them back.", { confirmText: "Reset" })) return;
        resetRandomTeams();

      } else if (action === "copy-random-teams") {
        await copyRandomTeams();

      } else if (action === "rename-random-team") {
        startRenameRandomTeam(button);

      } else if (action === "show-auth-view") {
        const targetView = $(`#${CSS.escape(button.dataset.view || "")}`);
        if (!targetView?.classList.contains("auth-view")) {
          throw new Error("Invalid sign-in view.");
        }

        $$(".auth-view").forEach(view => view.classList.add("hidden"));
        targetView.classList.remove("hidden");

      } else if (action === "refresh") {
        await refreshState();
        showNotice("Ranking refreshed.");

      } else if (action === "view-as") {
        if (state?.current_user?.role !== "Admin") return;
        const role = button.dataset.role;
        viewAsRole = PREVIEW_ROLES.includes(role) ? role : "";
        // Admin-only dialogs and menus do not belong to the previewed role.
        $$(".edit-modal-backdrop").forEach(modal => modal.remove());
        renderApp();
        if (!viewAsRole) startApprovalNotificationPolling();
        showNotice(viewAsRole ? `Previewing as ${viewAsRole}.` : "Back to your Admin view.");

      } else if (action === "logout") {
        viewAsRole = "";
        await request("/logout", { method: "POST", body: {} });
        state = await request("/state");
        activeTab = "ranking";
        renderApp();
        showNotice("Logged out.");

      } else if (action === "password") {
        const main = $("#main-content");

        if (main) {
          main.insertAdjacentHTML("afterbegin", passwordModal());
          setupPasswordToggles();

          $("#password-panel")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        }

      } else if (action === "close-password") {
        $("#password-panel")?.remove();

      } else if (action === "export-ranking-data") {
        toggleRankingExportPop();

      } else if (action === "import-ranking-data") {
        closeRankingIoPop();
        $("#ranking-import-file")?.click();

      } else if (action === "export-players") {
        exportPlayers();
        showNotice("Players exported.");

      } else if (action === "import-players") {
        $("#players-import-file")?.click();

      } else if (action === "delete-selected-players") {
        if (!roleIs("Admin")) {
          throw new Error("Only Admin can delete players.");
        }

        const names = $$("input[name='selected-player']:checked")
          .map(input => input.value);

        if (!names.length) {
          throw new Error("Select at least one player to delete.");
        }

        const playerList = names.map(playerName => `"${playerName}"`).join(", ");
        if (!await appConfirm(
          `Remove ${names.length} selected player(s) from the active roster: ${playerList}? Match history and existing logs will remain unchanged.`
        )) {
          return;
        }

        await request("/admin/players/delete-bulk", {
          method: "POST",
          body: { names, confirm: true }
        });

        showNotice(`${names.length} player(s) removed. Match history and logs were kept.`);
        activeTab = "players";
        await refreshState();

      } else if (action === "delete-player") {
        if (!roleIs("Admin")) {
          throw new Error("Only Admin can delete players.");
        }

        if (!await appConfirm(
          `Remove "${name}" from the active roster? Existing match history and logs will be kept unchanged.`
        )) {
          return;
        }

        await animateRemoval(button);
        await request("/admin/players/delete", {
          method: "POST",
          body: { name, confirm: true }
        });

        showNotice(`Player "${name}" removed. Match history and logs were kept.`);
        activeTab = "players";
        await refreshState();

      } else if (action === "edit-player") {
        if (!roleIs("Admin")) {
          throw new Error("Only Admin can edit players.");
        }

        const player = (state.players || []).find(p => p.name === name);
        if (!player) return;

        $("#edit-player-backdrop")?.remove();

        document.body.insertAdjacentHTML(
          "beforeend",
          editPlayerModal(player)
        );
        updatePlayerIconField($("#edit-player-form"));

      } else if (action === "open-icon-picker") {
        const form = button.closest("form");
        if (!form) return;
        openEmojiPicker({
          current: form.elements.icon.value,
          onPick: emoji => {
            form.elements.icon.value = emoji;
            updatePlayerIconField(form);
            $("[data-action='open-icon-picker']", form)?.focus();
          }
        });

      } else if (action === "new-look" || action === "edit-look") {
        // Custom looks: the editor opens above the Edit Player dialog, and
        // the look options there are redrawn after a save or delete.
        if (!roleIs("Admin")) return;
        const form = button.closest("form");
        if (!form) return;
        const id = action === "edit-look" ? button.dataset.look : "";
        openLookEditor({
          id,
          sampleName: form.dataset.name || "Player",
          onDone: savedId => {
            const selected = form.elements.style?.value || "";
            // A new look gets picked; a deleted look that was picked falls back to Normal.
            const next = !id && savedId ? savedId : (playerLooks()[selected] ? selected : "");
            refreshLookOptions(form, next);
          }
        });

      } else if (action === "clear-player-icon") {
        const form = button.closest("form");
        if (!form) return;
        form.elements.icon.value = "";
        updatePlayerIconField(form);
        $("[data-action='open-icon-picker']", form)?.focus();

      } else if (action === "adjust-streak") {
        const field = button.dataset.field;
        const step = Number(button.dataset.step);

        const allowedFields = [
          "win_streak",
          "lose_streak",
          "play_streak",
          "off_streak"
        ];

        if (!allowedFields.includes(field)) return;
        if (step !== -1 && step !== 1) return;

        const input = button.parentElement.querySelector(
          `input[name="${field}"]`
        );

        if (!input) return;

        const currentValue = input.value.trim() === ""
          ? 0
          : Number(input.value);

        if (!Number.isInteger(currentValue) || currentValue < 0) {
          input.value = "0";
          return;
        }

        input.value = String(Math.max(0, currentValue + step));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        resetOppositeStreak(input);

      } else if (action === "cancel-player-edit") {
        $("#edit-player-backdrop")?.remove();

      } else if (action === "clear-history") {
        if (!await appConfirm(
          "Hide all displayed match history? Source records and rankings will remain unchanged."
        )) {
          return;
        }

        await request("/admin/history/delete", {
          method: "POST",
          body: { confirm: true }
        });

        showNotice("Displayed history cleared.");
        await refreshState();

      } else if (action === "delete-match") {
        const matchId = Number(button.dataset.matchId);
        closeSavedMatch();

        if (!Number.isInteger(matchId) || matchId < 1) {
          throw new Error("Invalid match ID.");
        }

        if (!await appConfirm(
          `Permanently delete Match #${matchId}? Ranking and streaks will be rebuilt from the remaining matches, including saved manual player edits. Recent ranking-change logs will remain unchanged.`
        )) {
          return;
        }

        await animateRemoval(button);
        await request("/admin/history/delete-match", {
          method: "POST",
          body: { match_id: matchId, confirm: true }
        });

        showNotice(`Match #${matchId} permanently deleted; ranking rebuilt.`);
        await refreshState();

      } else if (action === "delete-all-history") {
        if (!await appConfirm(
          "Permanently delete ALL source match records? Recent ranking-change logs will remain unchanged. This cannot be undone. Ranking and streaks will be rebuilt from initial player data and saved manual player edits."
        )) {
          return;
        }

        await animateRemovalAll(".history-match");
        await request("/admin/history/delete-all", {
          method: "POST",
          body: { confirm: true }
        });

        showNotice("All match history permanently deleted; ranking rebuilt with saved manual player edits.");
        await refreshState();

      } else if (action === "restore-history") {
        await request("/admin/history/restore", {
          method: "POST",
          body: {}
        });

        showNotice("Hidden match history restored.");
        await refreshState();

      } else if (action === "clear-logs") {
        closeSavedMatch();
        if (!await appConfirm(
          "Clear recent ranking-change logs? Rankings and match history will remain unchanged."
        )) {
          return;
        }

        await animateRemovalAll(".log-entry");
        await request("/admin/logs/clear", {
          method: "POST",
          body: { confirm: true }
        });

        showNotice("Match logs cleared.");
        await refreshState();

      } else if (action === "save-user") {
        const role = $(`[data-user-role="${CSS.escape(name)}"]`)?.value;

        await request(`/admin/users/${encodeURIComponent(name)}`, {
          method: "PATCH",
          body: { role }
        });

        showNotice(`Role updated for ${name}.`);
        await refreshState();

      } else if (action === "approve-user") {
        await request(`/admin/users/${encodeURIComponent(name)}`, {
          method: "PATCH",
          body: { approved: true }
        });

        showNotice(`Account ${name} approved.`);
        await refreshState();

      } else if (action === "delete-user") {
        if (!await appConfirm(`Permanently delete user ${name}?`)) return;

        await animateRemoval(button);
        await request("/admin/users/delete", {
          method: "POST",
          body: { username: name }
        });

        showNotice(`User ${name} deleted.`);
        await refreshState();

      } else if (action === "toggle-user") {
        const active = button.dataset.active === "false";

        await request(`/admin/users/${encodeURIComponent(name)}`, {
          method: "PATCH",
          body: { active }
        });

        showNotice(`User ${name} ${active ? "activated" : "deactivated"}.`);
        await refreshState();

      } else if (action === "reset-password") {
        const new_password = await appPrompt(
          `Enter a temporary password for ${name} (minimum 10 characters):`,
          { type: "password" }
        );

        if (new_password === null) return;

        if (new_password.length < 10) {
          throw new Error("Password must contain at least 10 characters.");
        }

        await request(`/admin/users/${encodeURIComponent(name)}/reset-password`, {
          method: "PATCH",
          body: { new_password }
        });

        showNotice(`Password reset for ${name}. The user must sign in again.`);

      } else if (action === "unlock-user") {
        await request(`/admin/users/${encodeURIComponent(name)}`, {
          method: "PATCH",
          body: { unlock: true }
        });

        showNotice(`Account ${name} unlocked.`);
        await refreshState();
      }
    } catch (error) {
      undoRemovalAnimations();
      showNotice(error.message, "error");
    }
  }

  let activeRemovalAnimations = [];

  function undoRemovalAnimations() {
    activeRemovalAnimations.forEach(animation => animation.cancel());
    activeRemovalAnimations = [];
  }

  // Fades and collapses the row that owns the button; resolves when finished.
  // The row stays hidden until the next render, or until an error undoes it.
  async function animateRemoval(button) {
    const row = button.closest(
      "tr, .team-box, .user-account-card, .drink-settlement-assigned-person, li"
    );
    if (!row || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const height = row.offsetHeight;
    const isTableRow = row.tagName === "TR";
    const frames = isTableRow
      ? [
          { opacity: 1 },
          { opacity: 0 }
        ]
      : [
          { opacity: 1, height: `${height}px`, marginBottom: getComputedStyle(row).marginBottom },
          { opacity: 0, height: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" }
        ];
    row.style.overflow = "hidden";
    const animation = row.animate(frames, {
      duration: 280,
      easing: "cubic-bezier(.4, 0, .2, 1)",
      fill: "forwards"
    });
    activeRemovalAnimations.push(animation);
    await animation.finished.catch(() => {});
  }

  async function animateRemovalAll(selector) {
    const rows = $$(selector, $("#main-content") || document);
    if (!rows.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = rows.map((row, index) => {
      const height = row.offsetHeight;
      row.style.overflow = "hidden";
      const animation = row.animate(
        [
          { opacity: 1, height: `${height}px`, marginBottom: getComputedStyle(row).marginBottom },
          { opacity: 0, height: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" }
        ],
        {
          duration: 320,
          delay: Math.min(index, 8) * 60,
          easing: "cubic-bezier(.4, 0, .2, 1)",
          fill: "both"
        }
      );
      activeRemovalAnimations.push(animation);
      return animation.finished.catch(() => {});
    });
    await Promise.all(animations);
  }

  function toggleLogDetails(details) {
    const body = details.querySelector(".log-details-body");
    if (!body || details.dataset.animating) {
      details.open = !details.open;
      return;
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const opening = !details.open;
    if (reduceMotion) {
      details.open = opening;
      return;
    }

    details.dataset.animating = "true";
    if (opening) details.open = true;
    const height = body.scrollHeight;
    const frames = [
      { height: "0px", opacity: 0, overflow: "hidden" },
      { height: `${height}px`, opacity: 1, overflow: "hidden" }
    ];
    const animation = body.animate(opening ? frames : frames.slice().reverse(), {
      duration: 280,
      easing: "ease-in-out"
    });
    animation.onfinish = () => {
      if (!opening) details.open = false;
      delete details.dataset.animating;
    };
  }

  function onKeyDown(event) {
    if (handleTierSelectKey(event)) {
      event.preventDefault();
      return;
    }
    if (handleMatchKey(event)) {
      event.preventDefault();
      return;
    }
    if (event.key === "Enter" && event.target.matches?.(".settle-guest-input")) {
      event.preventDefault();
      try {
        addDrinkSettlementGuest(event.target);
      } catch (error) {
        showNotice(error.message, "error");
      }
      return;
    }
    if (event.key === "Escape" && settlementChipMenu) {
      settlementChipMenu = null;
      renderApp();
      event.preventDefault();
      return;
    }
    if (event.key !== "Escape") return;

    const openMenus = [...document.querySelectorAll(".user-action-menu[open]")];
    if (!openMenus.length) return;

    openMenus.forEach(menu => menu.removeAttribute("open"));
    openMenus[openMenus.length - 1].querySelector(".user-action-menu-trigger").focus();
    event.preventDefault();
  }
