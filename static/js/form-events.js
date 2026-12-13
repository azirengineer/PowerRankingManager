"use strict";

  function onReset(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.id !== "match-form") return;

    // Let the browser restore date and streak switches first.
    setTimeout(() => {
      if (form.isConnected) resetMatchBoard();
    }, 0);
  }

  // Follow a renamed player in state kept only in this browser.
  function renamePlayerInClientState(oldName, newName) {
    renamePlayerInRandomTeams(oldName, newName);
    if (randomTeamSelection) {
      randomTeamSelection = new Set([...randomTeamSelection].map(name => (name === oldName ? newName : name)));
    }
    if (matchAssignments.has(oldName)) {
      matchAssignments.set(newName, matchAssignments.get(oldName));
      matchAssignments.delete(oldName);
    }
    if (matchSelectedName === oldName) matchSelectedName = newName;
    if (rankingBulkDraft.has(oldName)) {
      rankingBulkDraft.set(newName, rankingBulkDraft.get(oldName));
      rankingBulkDraft.delete(oldName);
    }
    if (rankingBulkSelected.delete(oldName)) rankingBulkSelected.add(newName);
  }

  async function onSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    event.preventDefault();

    try {
      if (form.id === "rk-bulk-form") {
        applyRankingBulkForm(form);
        renderApp();
        return;
      }

      if (form.id === "bootstrap-form") {
        await submitForm(
          form,
          "/bootstrap-admin",
          x => x,
          "Admin account created. You are now signed in."
        );

      } else if (form.id === "register-form") {
        const values = formObject(form);
        await request("/register", { method: "POST", body: values });
        renderLogin();
        showNotice("Your account is inactive and waiting for Admin approval. You can sign in after it is approved.");

      } else if (form.id === "login-form") {
        await submitForm(form, "/login", x => x, "Signed in successfully.");

      } else if (form.id === "recovery-form") {
        await request("/recover-password", {
          method: "POST",
          body: formObject(form)
        });
        renderLogin();
        showNotice("Main password reset. You can now sign in.");

      } else if (form.id === "password-form") {
        const values = formObject(form);

        if (values.new_password !== values.confirm_password) {
          throw new Error("New password and confirmation do not match.");
        }

        await submitForm(
          form,
          "/change-password",
          x => x,
          "Password changed successfully."
        );

      } else if (form.id === "backup-password-form") {
        const values = formObject(form);
        if (values.new_backup_password !== values.confirm_backup_password) {
          throw new Error("Backup password and confirmation do not match.");
        }

        await request("/change-backup-password", {
          method: "POST",
          body: values
        });
        showNotice("Backup password saved successfully.");
        form.reset();

      } else if (form.id === "edit-player-form") {
        if (!roleIs("Admin")) {
          throw new Error("Only Admin can edit players.");
        }

        const values = formObject(form);
        let name = form.dataset.name;
        const newName = String(values.new_name || "").trim();
        if (!newName) throw new Error("The player name cannot be empty.");

        for (const field of [
          "tier",
          "stars",
          "win_streak",
          "lose_streak",
          "play_streak",
          "off_streak"
        ]) {
          values[field] = Number(values[field]);

          if (!Number.isInteger(values[field])) {
            throw new Error(`${field} must be an integer.`);
          }
        }

        if (values.tier < 1 || values.tier > 5) {
          throw new Error("Tier must be an integer from 1 to 5.");
        }

        if (values.stars < 0 || values.stars > 10) {
          throw new Error("Stars must be an integer from 0 to 10.");
        }

        for (const field of ["win_streak", "lose_streak", "play_streak", "off_streak"]) {
          if (values[field] < 0) {
            throw new Error(`${field} must be a non-negative integer.`);
          }
        }

        if (values.win_streak > 0 && values.lose_streak > 0) {
          throw new Error("A player on a win streak cannot have a lose streak (set one of them to 0).");
        }

        const newStyle = String(values.style || "");
        const styleChanged = newStyle !== (form.dataset.style || "");
        const newIcon = String(values.icon || "");
        const oldIcon = (state.players || []).find(player => player.name === form.dataset.name)?.icon || "";

        if (newName !== name) {
          await request("/admin/players/rename", {
            method: "POST",
            body: { old_name: name, new_name: newName }
          });
          renamePlayerInClientState(name, newName);
          name = newName;
          form.dataset.name = newName;
        }

        if (styleChanged) {
          await request("/admin/players/style", { method: "POST", body: { name, style: newStyle } });
          form.dataset.style = newStyle;
        }

        if (newIcon !== oldIcon) {
          await request("/admin/players/icon", { method: "POST", body: { name, icon: newIcon } });
        }

        await request(`/admin/players/${encodeURIComponent(name)}`, {
          method: "PATCH",
          body: {
            tier: values.tier,
            stars: values.stars,
            win_streak: values.win_streak,
            lose_streak: values.lose_streak,
            play_streak: values.play_streak,
            off_streak: values.off_streak
          }
        });

        $("#edit-player-backdrop")?.remove();
        showNotice("Player ranking and streaks updated.");
        await refreshState();

      } else if (form.id === "add-player-form") {
        const values = formObject(form);
        values.tier = Number(values.tier);
        values.stars = Number(values.stars);

        await request("/admin/players", {
          method: "POST",
          body: values
        });

        showNotice("Player added successfully.");
        activeTab = "players";
        await refreshState();

      } else if (form.id === "create-user-form") {
        await submitForm(
          form,
          "/admin/users",
          x => x,
          "User created successfully."
        );

      } else if (form.id === "streak-rules-form") {
        if (!roleIs("Admin")) throw new Error("Only Admin can change the streak rules.");
        const rules = readStreakRulesForm(form);
        const result = await request("/admin/streak-rules", { method: "POST", body: { rules } });
        state.streak_rules = result.streak_rules;
        showNotice("Streak rules saved. They apply to matches saved from now on.");
        renderApp();

      } else if (form.id === "match-form") {
        const count = matchRankCount;
        const results = Array.from({ length: count }, (_, i) => ({ rank: i + 1, members: [] }));
        matchAssignments.forEach((rank, playerName) => {
          if (rank >= 1 && rank <= count) results[rank - 1].members.push(playerName);
        });
        const emptyRank = results.find(result => result.members.length === 0);
        if (emptyRank) {
          throw new Error(`Assign at least one player to Rank ${emptyRank.rank}.`);
        }
        const previews = [...matchAssignments].map(([playerName, rank]) => {
          const player = (state.players || []).find(item => item.name === playerName);
          return player ? { name: playerName, preview: matchPreview(player, rank) } : null;
        }).filter(Boolean);

        const saveButton = form.querySelector("button[type='submit']");
        saveButton.classList.add("is-saving");
        saveButton.disabled = true;
        try {
          await request("/matches", {
            method: "POST",
            body: {
              date: form.elements.date.value,
              team_count: count,
              results,
              streaks: Object.fromEntries(["win", "lose", "play", "off"].map(key => [
                key, form.elements[`streak_${key}`]?.checked !== false
              ]))
            }
          });
        } catch (error) {
          saveButton.classList.remove("is-saving");
          saveButton.disabled = false;
          throw error;
        }
        saveButton.classList.remove("is-saving");
        saveButton.classList.add("is-saved");
        saveButton.textContent = "Saved ✓";
        showNotice("Match result saved.");
        await showMatchCelebration(results, previews);
        matchAssignments = new Map();
        matchSelectedName = null;
        matchSearch = "";
        matchStep = 1;
        await refreshState();
        window.scrollTo({ top: 0, behavior: "smooth" });

      } else if (form.id === "add-drink-shop-form") {
        const name = String(formObject(form).shop_name || "").trim();
        if (!name) throw new Error("Enter a shop name.");
        if (!await confirmLeaveDrinkMenu()) return;
        const newShop = { id: drinkMenuId(), name, menu: [] };
        const shopButton = form.querySelector("button[type='submit']");
        shopButton?.classList.add("is-saving");
        if (shopButton) shopButton.disabled = true;
        try {
          await saveDrinkShop([...drinkShopsForSave(), newShop]);
        } catch (error) {
          shopButton?.classList.remove("is-saving");
          if (shopButton) shopButton.disabled = false;
          throw error;
        }
        if (shopButton) {
          shopButton.classList.remove("is-saving");
          shopButton.classList.add("is-saved");
          shopButton.textContent = "Added ✓";
          shopButton.style.setProperty("background", "linear-gradient(145deg, #2fbf80, #1c9a62)", "important");
          shopButton.style.setProperty("color", "#fff", "important");
          shopButton.style.setProperty("opacity", "1", "important");
          shopButton.animate([
            { transform: "scale(.94)", boxShadow: "0 0 0 0 rgba(47,191,128,.6)" },
            { transform: "scale(1.06)", boxShadow: "0 0 0 10px rgba(47,191,128,.25)", offset: .5 },
            { transform: "scale(1)", boxShadow: "0 0 0 22px rgba(47,191,128,0)" }
          ], { duration: 900, easing: "ease-out" });
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        activeDrinkShopId = newShop.id;
        confirmDeleteShopId = null;
        openDrinkShopMenuId = null;
        renameDrinkShopId = null;
        drinkMenuDraft = [];
        addingDrinkShop = false;
        activeDrinkTab = "menu";
        showNotice("Shop added.");
        renderApp();

      } else if (form.matches(".drink-shop-rename-form")) {
        const shopId = form.dataset.shopId;
        const currentShop = state.drink_shop.shops.find(
          shop => shop.id === shopId
        );
        if (!currentShop) throw new Error("Shop was not found.");
        const name = String(formObject(form).shop_name || "").trim();
        if (!name) throw new Error("Enter a shop name.");
        const shops = drinkShopsForSave().map(shop => shop.id === shopId
          ? { ...shop, name }
          : shop);
        await saveDrinkShop(shops);
        renameDrinkShopId = null;
        openDrinkShopMenuId = null;
        showNotice("Shop name saved.");
        renderApp();

      } else if (form.id === "drink-menu-form") {
        const menu = prepareDrinkMenuForSave(readDrinkMenuForm());
        const saveMenuButton = form.querySelector("button[type='submit']");
        saveMenuButton?.classList.remove("needs-save");
        saveMenuButton?.classList.add("is-saving");
        if (saveMenuButton) saveMenuButton.disabled = true;
        try {
          await saveDrinkShop(drinkShopsWithMenu(menu));
        } catch (error) {
          saveMenuButton?.classList.remove("is-saving");
          if (saveMenuButton) saveMenuButton.disabled = false;
          throw error;
        }
        drinkSettlementResults.delete(activeDrinkShopId);
        if (saveMenuButton) {
          saveMenuButton.classList.remove("is-saving");
          saveMenuButton.classList.add("is-saved");
          saveMenuButton.textContent = "Saved ✓";
          await new Promise(resolve => setTimeout(resolve, 900));
        }
        drinkMenuDraft = null; // rebuild from the saved menu (drops blank rows)
        showNotice("Drink menu saved.");
        renderApp();

      } else if (form.id === "drink-order-form") {
        if (!roleIs("Admin", "Operator")) {
          throw new Error("Only Admin or Operator can add drink orders.");
        }
        const values = formObject(form);
        const selectedItem = state.drink_shop.shops
          .find(shop => shop.id === activeDrinkShopId)
          ?.menu.find(item => item.id === values.item_id);
        const toppingIds = selectedItem && selectedItem.category !== "drink"
          ? []
          :           $$("[name='topping_ids']:checked", form)
                      .map(input => input.value);
        const isToppingOrder = selectedItem?.category === "topping";
        const note = String(values.note || "").trim();
        if (!isToppingOrder && !values.size) throw new Error("Choose a size.");
        const order = {
          id: state.drink_shop.next_order_id,
          person: String(values.person || "").trim(),
          shop_id: activeDrinkShopId,
          item_id: values.item_id,
          size: isToppingOrder ? "S" : values.size,
          quantity: Number(values.quantity),
          topping_ids: toppingIds,
          ...(note ? { note } : {})
        };
        const orders = [...state.drink_shop.orders, order];
        const addButton = form.querySelector("button[type='submit']");
        addButton?.classList.remove("needs-save");
        addButton?.classList.add("is-saving");
        if (addButton) addButton.disabled = true;
        try {
          await saveDrinkShop(
            drinkShopsForSave(),
            orders,
            state.drink_shop.next_order_id + 1
          );
        } catch (error) {
          addButton?.classList.remove("is-saving");
          if (addButton) addButton.disabled = false;
          throw error;
        }
        drinkSettlementResults.delete(activeDrinkShopId);
        if (addButton) {
          addButton.classList.remove("is-saving");
          addButton.classList.add("is-saved");
          addButton.textContent = "Added ✓";
          addButton.style.setProperty("background", "linear-gradient(145deg, #2fbf80, #1c9a62)", "important");
          addButton.style.setProperty("color", "#fff", "important");
          addButton.style.setProperty("opacity", "1", "important");
          addButton.animate([
            { transform: "scale(.94)", boxShadow: "0 0 0 0 rgba(47,191,128,.6)" },
            { transform: "scale(1.06)", boxShadow: "0 0 0 10px rgba(47,191,128,.25)", offset: .5 },
            { transform: "scale(1)", boxShadow: "0 0 0 22px rgba(47,191,128,0)" }
          ], { duration: 900, easing: "ease-out" });
          await new Promise(resolve => setTimeout(resolve, 1100));
        }
        showNotice("Drink order added.");
        renderApp();
        const newRow = document.querySelector(`[data-order-id="${order.id}"]`);
        if (newRow) {
          newRow.classList.add("row-added");
          newRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }

      }
    } catch (error) {
      showNotice(error.message, "error");
    }
  }
