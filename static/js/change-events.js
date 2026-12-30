"use strict";

  async function onChange(event) {
    if (event.target.form?.id === "drink-menu-form") {
      refreshDrinkMenuSaveState();
    }
    if (event.target.form?.id === "drink-order-form") {
      syncDrinkOrderForm();
      return;
    }
    if (event.target.closest?.(".drink-order-filters")) {
      readDrinkOrderFilter();
      return;
    }

    if (event.target.matches?.("[data-bulk-select]")) {
      setRankingBulkSelection(event.target.dataset.name, event.target.checked);
      renderApp();
      return;
    }
    if (event.target.id === "rk-bulk-all") {
      setRankingBulkSelection(event.target.checked ? "all" : "none");
      renderApp();
      return;
    }

    if (event.target.id === "players-import-file") {
      await importPlayersFile(event.target);

    } else if (event.target.id === "ranking-import-file") {
      await importRankingFile(event.target);

    } else if (event.target.id === "drink-menu-import-file") {
      await importDrinkMenuFile(event.target);

    } else if (event.target.id === "drink-shop-image-file") {
      try {
        await importDrinkShopImage(event.target);
      } catch (error) {
        showNotice(error.message, "error");
      }

    } else if (event.target.id === "theme-select") {
      setTheme(event.target.value);

    } else if (event.target.matches("[name='item_id']")) {
      const activeShop = state.drink_shop.shops.find(
        shop => shop.id === activeDrinkShopId
      );
      const item = activeShop?.menu.find(
        menuItem => menuItem.id === event.target.value
      );
      const row = event.target.closest("[data-order-draft]");
      const sizeSelect = row
        ? $("[name='size']", row)
        : $("#drink-size");
      if (item && sizeSelect) {
        const selected = item.prices[sizeSelect.value] !== null
          ? sizeSelect.value
          : "";
        sizeSelect.innerHTML = drinkSizeOptions(item, selected);
      }
      const toppingsField = $("#drink-toppings-field");
      const isNoTopping = !!item && item.category !== "drink";
      if (toppingsField && !row) toppingsField.hidden = isNoTopping;
      const sizeField = $("#drink-size-field");
      if (sizeField && !row) sizeField.hidden = item?.category === "topping";

    } else if (event.target.id === "random-select-all") {
      const inputs = $$("input[name='random-player']");
      inputs.forEach(input => {
        input.checked = event.target.checked;
      });
      randomTeamSelection = event.target.checked
        ? null
        : new Set();
      updateRandomTeamSelection();
      clearRandomTeamOptions();

    } else if (event.target.matches("input[name='random-player']")) {
      randomTeamSelection = new Set(
        $$("input[name='random-player']:checked").map(input => input.value)
      );
      updateRandomTeamSelection();
      clearRandomTeamOptions();

    } else if (event.target.matches(".random-tier-all")) {
      setRandomTierSelection(event.target.dataset.tier, event.target.checked);

    } else if (event.target.matches("#edit-player-form input[name='style']")) {
      // The icon preview falls back to the chosen look's icon.
      updatePlayerIconField(event.target.form);

    } else if (event.target.matches("#streak-rules-form input[name$='_enabled']")) {
      // Fade the card of a streak that no longer changes stars.
      event.target.closest(".sr-card")?.classList.toggle("is-off", !event.target.checked);

    } else if (event.target.matches("#match-form input[name^='streak_']")) {
      // Streak switches change the star preview.
      updateMatchSettingsSummary();
      renderMatchBoard();

    } else if (event.target.matches("#match-form input[name='date']")) {
      updateMatchSettingsSummary();

    } else if (event.target.matches("[data-select-all-players]")) {
      $$("input[name='selected-player']").forEach(input => {
        input.checked = event.target.checked;
      });
      updateSelectedPlayersAction();

    } else if (event.target.matches("input[name='selected-player']")) {
      updateSelectedPlayersAction();

    } else if (event.target.id === "export-date") {
      const filenameInput = $("#export-filename");

      if (filenameInput && !filenameInput.dataset.userEdited) {
        filenameInput.value = defaultExportFilename(event.target.value);
      }

      updateExportPreview();
    }
  }

  // Win and lose streaks exclude each other: when one goes above 0 in the
  // Edit player form, the other is set to 0.
  function resetOppositeStreak(input) {
    const opposite = { win_streak: "lose_streak", lose_streak: "win_streak" }[input?.name];
    if (!opposite || !(Number(input.value) > 0)) return;
    const other = input.form?.querySelector(`input[name="${opposite}"]`);
    if (other && Number(other.value) !== 0) other.value = "0";
  }

  function updateRandomTeamSelection() {
    const inputs = $$("input[name='random-player']");
    const checkedCount = inputs.filter(input => input.checked).length;
    // A class, not CSS :has(), so older browsers also show the selected state.
    inputs.forEach(input => input.closest(".rt-chip")?.classList.toggle("is-selected", input.checked));
    const countLabel = $("#random-player-count");
    const selectAll = $("#random-select-all");

    if (countLabel) {
      countLabel.textContent = `${checkedCount}/${inputs.length} selected`;
    }
    if (selectAll) {
      selectAll.checked = inputs.length > 0 && checkedCount === inputs.length;
      selectAll.indeterminate = checkedCount > 0 && checkedCount < inputs.length;
    }
    $$(".rt-tier").forEach(group => {
      const tierInputs = $$("input[name='random-player']", group);
      const tierChecked = tierInputs.filter(input => input.checked).length;
      const count = $(".rt-tier-count", group);
      if (count) count.textContent = `${tierChecked}/${tierInputs.length}`;
      const all = $(".random-tier-all", group);
      if (all) {
        all.checked = tierInputs.length > 0 && tierChecked === tierInputs.length;
        all.indeterminate = tierChecked > 0 && tierChecked < tierInputs.length;
      }
    });
  }

  // The selection or team count changed: the shown result no longer fits, so it
  // moves to the history (Previous brings it back) and the result is cleared.
  function clearRandomTeamOptions() {
    if (randomTeamOption) {
      randomTeamHistory.push(randomTeamOption);
      randomTeamHistory = randomTeamHistory.slice(-10);
    }
    randomTeamOption = null;
    saveRandomTeamsState();
    renderRandomTeamOption(null);
  }

  function updateSelectedPlayersAction() {
    const checkboxes = $$("input[name='selected-player']");
    const checkedCount = checkboxes.filter(input => input.checked).length;
    const selectAll = $("[data-select-all-players]");
    const deleteButton = $("[data-action='delete-selected-players']");

    if (selectAll) {
      selectAll.checked = checkboxes.length > 0 && checkedCount === checkboxes.length;
      selectAll.indeterminate = checkedCount > 0 && checkedCount < checkboxes.length;
    }

    if (deleteButton) {
      deleteButton.disabled = checkedCount === 0;
      deleteButton.textContent = checkedCount
        ? `Delete selected (${checkedCount})`
        : "Delete selected";
    }
  }

  function onInput(event) {
    if (event.target.form?.id === "rk-bulk-form" && event.target.name) {
      rankingBulkFormValues[event.target.name] = event.target.value;
    }
    if (event.target.form?.id === "drink-menu-form") {
      refreshDrinkMenuSaveState();
    } else if (event.target.form?.id === "drink-order-form") {
      refreshDrinkOrderSubmitState();
      if (event.target.name === "quantity") syncDrinkOrderForm();
      if (event.target.name === "note") autoSizeDrinkOrderNote(event.target);
    }

    if (event.target.id === "drink-order-search") {
      readDrinkOrderFilter();

    } else if (event.target.id === "drink-menu-search") {
      readDrinkMenuFilter();

    } else if (event.target.matches?.("#edit-player-form input[name='win_streak'], #edit-player-form input[name='lose_streak']")) {
      resetOppositeStreak(event.target);

    } else if (event.target.id === "random-player-search") {
      randomPlayerSearch = event.target.value;
      applyRandomPlayerSearch();

    } else if (event.target.id === "drink-shop-search") {
      drinkShopSearch = event.target.value;
      applyDrinkShopSearch();

    } else if (event.target.id === "drink-bill-preview-prefix") {
      updateDrinkBillPreview();

    } else if (event.target.id === "drink-summary-preview-people") {
      updateDrinkOrderSummaryPreview();

    } else if (/^settle-(fee|discount|pct-\d)$/.test(event.target.id || "")) {
      updateDrinkSettlementField(event.target);

    } else if (event.target.id === "player-search") {
      applyPlayerSearch();

    } else if (event.target.id === "export-filename") {
      event.target.dataset.userEdited = "true";

    } else if (event.target.id === "export-date") {
      updateExportPreview();
    }
  }
