"use strict";

  const DRINK_TABS = [
    ["menu", "Shops & Menu"],
    ["orders", "Orders"],
    ["settlement", "Bill settlement"]
  ];

  function drinkMenuId() {
    return globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : `menu-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function blankDrinkMenuItem(category = "drink") {
    return {
      id: drinkMenuId(),
      name: "",
      category,
      prices: { S: null, M: null, L: null }
    };
  }

  function drinkShopContent() {
    const drinkShop = state.drink_shop || { shops: [], orders: [], next_order_id: 1 };
    const shops = drinkShop.shops;
    const canManage = roleIs("Admin", "Operator");
    if (!shops.some(shop => shop.id === activeDrinkShopId)) {
      activeDrinkShopId = shops[0]?.id || null;
      drinkMenuDraft = null;
    }
    const shop = shops.find(item => item.id === activeDrinkShopId);
    if (shop && !Array.isArray(drinkMenuDraft)) {
      drinkMenuDraft = shop.menu.map(item => ({
        ...item,
        prices: { ...item.prices }
      }));
    }

    const savedDrinks = (shop?.menu || []).filter(
      item => item.category === "drink"
    );
    const savedFoods = (shop?.menu || []).filter(
      item => item.category === "food"
    );
    const savedToppings = (shop?.menu || []).filter(
      item => item.category === "topping"
    );
    const activeShopOrders = drinkShop.orders.filter(
      order => order.shop_id === activeDrinkShopId
    );
    const orderedPeople = uniqueSettlementPeople(
      activeShopOrders.map(order => String(order.person).trim()).filter(Boolean)
    );
    const shopsById = new Map(shops.map(item => [item.id, item]));
    const totalsByPerson = new Map();
    const itemCounts = { drink: 0, food: 0, topping: 0 };
    let orderNumber = 0;
    const orderRows = activeShopOrders.map(order => {
      const orderShop = shopsById.get(order.shop_id);
      const orderMenu = new Map((orderShop?.menu || []).map(item => [item.id, item]));
      const drink = orderMenu.get(order.item_id);
      if (!drink) return "";
      const toppingItems = order.topping_ids
        .map(id => orderMenu.get(id))
        .filter(Boolean);
      const basePrice = Number(drink.prices[order.size]) || 0;
      const toppingPrice = toppingItems.reduce(
        (sum, item) => sum + (Number(item.prices.S ?? item.prices.M ?? item.prices.L) || 0),
        0
      );
      const total = (basePrice + toppingPrice) * order.quantity;
      const quantity = Number(order.quantity) || 0;
      if (drink.category in itemCounts) itemCounts[drink.category] += quantity;
      itemCounts.topping += toppingItems.length * quantity;
      orderNumber += 1;
      totalsByPerson.set(
        order.person,
        (totalsByPerson.get(order.person) || 0) + total
      );

      const searchText = normalizeDrinkSearch([
        order.person,
        drink.name,
        ...toppingItems.map(item => item.name),
        order.note || ""
      ].join(" "));
      return `
        <tr data-order-id="${order.id}" class="drink-order-row"
          data-person="${escapeHtml(order.person)}"
          data-category="${escapeHtml(drink.category)}"
          data-search="${escapeHtml(searchText)}"
          data-has-note="${order.note ? "1" : "0"}"
          data-has-toppings="${toppingItems.length ? "1" : "0"}"
          data-qty="${quantity}"
          data-topping-count="${toppingItems.length * quantity}"
          data-total="${total}">
          <td class="drink-order-no">${orderNumber}</td>
          <td>${escapeHtml(order.person)}</td>
          <td>${escapeHtml(drink.name)}${drink.category === "topping" ? "" : ` (${order.size})`}${order.note
            ? `<div class="drink-order-note" title="${escapeHtml(order.note)}">📝 ${escapeHtml(order.note)}</div>`
            : ""}</td>
          <td>${order.quantity}</td>
          <td>${toppingItems.length
            ? toppingItems.map(item => escapeHtml(item.name)).join(", ")
            : "—"}</td>
          <td>${formatDrinkMoney(total)}</td>
          <td>${canManage ? `<button type="button" class="danger drink-order-remove"
            data-action="delete-drink-order" data-order-id="${order.id}"
            title="Remove order #${orderNumber}" aria-label="Remove order #${orderNumber}">✕</button>` : ""}</td>
        </tr>
      `;
    }).join("");

    const shopOrderCount = activeShopOrders.length;
    const menuCount = shop?.menu.length || 0;
    const canOrder = !!(shop && (savedDrinks.length || savedFoods.length || savedToppings.length));
    const validTabs = DRINK_TABS.map(([id]) => id);
    if (!validTabs.includes(activeDrinkTab)) {
      activeDrinkTab = shop && canOrder ? "orders" : "menu";
    }
    const tabBadges = {
      menu: shops.length,
      orders: activeShopOrders.length,
      settlement: shopOrderCount
    };
    const pane = (id, markup) => `
      <div class="drink-tab-pane" id="drink-tab-${id}" role="tabpanel"
        aria-labelledby="drink-tab-button-${id}" ${activeDrinkTab === id ? "" : "hidden"}>
        ${markup}
      </div>
    `;

    return `
      <section class="panel drink-tabs-header">
        <div class="drink-tabs-top">
          <div class="drink-tabs-title">
            <h2>Drink orders</h2>
            ${canManage ? "" : `<p class="muted small">Only Admin or Operator can edit the drink menu and orders.</p>`}
          </div>
        </div>
        <nav class="drink-tabs" role="tablist" aria-label="Drink order sections">
          ${DRINK_TABS.map(([id, label]) => `
            <button type="button" role="tab" id="drink-tab-button-${id}"
              class="drink-tab ${activeDrinkTab === id ? "active" : ""}"
              aria-selected="${activeDrinkTab === id ? "true" : "false"}"
              aria-controls="drink-tab-${id}"
              data-action="set-drink-tab" data-drink-tab="${id}">
              <span>${label}</span>
              ${tabBadges[id] ? `<span class="drink-tab-badge">${tabBadges[id]}</span>` : ""}
              ${id === "menu" && drinkMenuIsDirty() ? `<span class="drink-tab-dot" title="Unsaved menu changes" aria-label="Unsaved changes"></span>` : ""}
            </button>
          `).join("")}
        </nav>
      </section>

      ${pane("menu", `
      <div class="shops-menu-layout">
        <section class="panel shop-rail" aria-label="Shops">
          <div class="shop-rail-head">
            <h2>Shops <span class="settle-count">${shops.length}</span></h2>
            ${shops.length >= DRINK_SHOP_SEARCH_FROM ? `
              <input type="search" id="drink-shop-search" class="shop-rail-search"
                value="${escapeHtml(drinkShopSearch)}" placeholder="Search shop…"
                autocomplete="off" aria-label="Search shops">
            ` : ""}
          </div>
          <div class="drink-shop-grid is-rail ${shops.length >= DRINK_SHOP_COMPACT_FROM ? "is-compact" : ""}">
            ${shops.map(item => drinkShopCard(item, drinkShop.orders, canManage)).join("")}
            ${canManage ? (addingDrinkShop ? `
              <form id="add-drink-shop-form" class="drink-shop-card drink-shop-card-add is-editing">
                <label for="new-drink-shop-name">New shop name</label>
                <input id="new-drink-shop-name" name="shop_name" maxlength="120" required
                  placeholder="Shop name">
                <div class="drink-shop-card-form-actions">
                  <button type="submit" class="primary">Add shop</button>
                  <button type="button" data-action="cancel-add-drink-shop">Cancel</button>
                </div>
              </form>
            ` : `
              <button type="button" class="drink-shop-card drink-shop-card-add"
                data-action="start-add-drink-shop" aria-label="Add shop">
                <span class="drink-shop-card-plus" aria-hidden="true">+</span>
                <span>Add shop</span>
              </button>
            `) : ""}
          </div>
          ${!shops.length && !canManage ? `<p class="muted small">No shops have been added yet.</p>` : ""}
          ${canManage ? `<input id="drink-shop-image-file" type="file" accept="image/jpeg,image/png,image/webp"
            hidden aria-label="Choose a shop image">` : ""}
        </section>
        <section class="panel drink-menu-panel">
          ${shop ? drinkMenuEditor(shop, canManage) : `
            <h2 class="menu-empty-title">Menu</h2>
            <p class="muted">${canManage
              ? "Add a shop on the left to start creating its menu."
              : "No shops have been added yet."}</p>
          `}
        </section>
      </div>
      `)}

      ${pane("orders", `
      <div class="drink-orders-layout">
      <section class="panel drink-order-entry">
        <h2 class="pos-title">Add an order${shop ? ` <span class="muted">· ${escapeHtml(shop.name)}</span>` : ""}</h2>
        ${shop && (savedDrinks.length || savedFoods.length || savedToppings.length) && canManage ? `
          ${drinkOrderForm(savedDrinks, savedFoods, savedToppings)}
        ` : `<p class="muted">${canManage
          ? "Select a shop and save at least one drink in its menu before recording orders."
          : "Order entry is available to Admin and Operator roles."}</p>`}
      </section>

      <section class="panel drink-order-list">
        <div class="toolbar">
          <h2>Orders and totals${shop ? ` · ${escapeHtml(shop.name)}` : ""}</h2>
          <div class="drink-order-list-actions">
            ${canManage && shop ? `
              <button type="button" class="danger drink-order-clear" data-action="clear-drink-shop-orders"
                ${activeShopOrders.length ? "" : "disabled"}
                title="Remove every order of ${escapeHtml(shop.name)}">Clear orders</button>
            ` : ""}
            <strong id="drink-order-grand-total">${formatDrinkMoney([...totalsByPerson.values()].reduce((sum, total) => sum + total, 0))}</strong>
          </div>
        </div>
        ${totalsByPerson.size ? `
          <div class="drink-order-counts" aria-label="Item totals">
            <div class="drink-order-count"><span>Orders</span><strong id="drink-order-count-orders">${orderNumber}</strong></div>
            <div class="drink-order-count"><span>Drinks (cups)</span><strong id="drink-order-count-drink">${itemCounts.drink}</strong></div>
            <div class="drink-order-count"><span>Food</span><strong id="drink-order-count-food">${itemCounts.food}</strong></div>
            <div class="drink-order-count"><span>Toppings</span><strong id="drink-order-count-topping">${itemCounts.topping}</strong></div>
          </div>
          ${drinkOrderFilterBar(orderedPeople)}
          <div class="drink-filter-summary" id="drink-filter-summary" hidden aria-live="polite">
            <span class="drink-filter-summary-label">Filtered</span>
            <span class="drink-filter-summary-item"><strong id="drink-filter-sum-orders">0</strong> orders</span>
            <span class="drink-filter-summary-item" data-zero-hide><strong id="drink-filter-sum-drink">0</strong> cups</span>
            <span class="drink-filter-summary-item" data-zero-hide><strong id="drink-filter-sum-food">0</strong> food</span>
            <span class="drink-filter-summary-item" data-zero-hide><strong id="drink-filter-sum-topping">0</strong> toppings</span>
            <span class="drink-filter-summary-total">
              <small id="drink-filter-sum-share"></small>
              <strong id="drink-filter-sum-total">0 ₫</strong>
            </span>
          </div>
          <div class="table-wrap drink-order-table">
            <table>
              <thead><tr><th title="Order number">№</th><th>Person</th><th>Item</th><th>Qty</th><th>Toppings</th><th>Total</th><th></th></tr></thead>
              <tbody>
                ${orderRows}
                <tr class="drink-order-empty" hidden>
                  <td colspan="7" class="muted">No orders match the filters.</td>
                </tr>
              </tbody>
            </table>
          </div>
          ${drinkOrderSummaryMarkup(summarizeDrinkOrderItems(activeShopOrders, shop?.menu || []))}
        ` : `<p class="muted">No orders have been added yet.</p>`}
      </section>
      </div>
      `)}

      ${pane("settlement", shop && activeShopOrders.length
        ? drinkSettlementView(shop.id, orderedPeople)
        : `
          <section class="panel">
            <h2>Bill settlement${shop ? ` · ${escapeHtml(shop.name)}` : ""}</h2>
            <p class="muted">${shop
              ? "Add at least one order for this shop before calculating the bill."
              : "Select a shop to calculate its bill."}</p>
          </section>
        `)}
    `;
  }

  function setDrinkTab(tabId) {
    if (!DRINK_TABS.some(([id]) => id === tabId) || tabId === activeDrinkTab) return;
    // Keep unsaved menu edits when the menu form is hidden by a re-render.
    syncDrinkMenuDraft();
    activeDrinkTab = tabId;
    renderApp();
    const pane = $(`#drink-tab-${tabId}`);
    if (pane) {
      pane.classList.add("drink-tab-enter");
      pane.addEventListener("animationend", () => {
        pane.classList.remove("drink-tab-enter");
      }, { once: true });
    }
  }

  // Before leaving the current shop: if its menu has unsaved edits, ask to
  // Save / Discard / Cancel. Returns false when the user cancels.
  async function confirmLeaveDrinkMenu() {
    const draftMenu = $("#drink-menu-form") ? readDrinkMenuDraftFromForm() : drinkMenuDraft;
    if (Array.isArray(draftMenu) && drinkMenuIsDirty(draftMenu)) {
      const shopName = state.drink_shop.shops.find(item => item.id === activeDrinkShopId)?.name || "this shop";
      const choice = await appChoice(
        `The menu of ${shopName} has unsaved changes. Save them before switching shop?`,
        { confirmText: "Save", extraText: "Discard", cancelText: "Cancel" }
      );
      if (choice === "cancel") return false;
      if (choice === "confirm") {
        await saveDrinkShop(drinkShopsWithMenu(prepareDrinkMenuForSave(draftMenu)));
        drinkSettlementResults.delete(activeDrinkShopId);
        showNotice("Menu saved.");
      }
    }
    return true;
  }

  // From this many shops the non-selected ones shrink to compact rows,
  // and the rail gets a search box.
  const DRINK_SHOP_COMPACT_FROM = 5;
  const DRINK_SHOP_SEARCH_FROM = 6;
  let drinkShopRailScrolledTo = null;
  let drinkShopRailScroll = 0;

  // Filters the shop rail by name without re-rendering (keeps focus while typing).
  function applyDrinkShopSearch() {
    const grid = $(".drink-shop-grid.is-rail");
    if (!grid) return;
    const terms = normalizeDrinkSearch(drinkShopSearch).split(" ").filter(Boolean);
    $$(".drink-shop-card[data-shop-id]", grid).forEach(card => {
      const name = normalizeDrinkSearch($(".drink-shop-card-name", card)?.textContent);
      card.hidden = !terms.every(term => name.includes(term));
    });
  }

  // Scrolls the rail (not the page) so the selected shop is visible, only when
  // the selection changed, so the user's own scrolling is not undone.
  function revealActiveDrinkShop() {
    const rail = $(".panel.shop-rail");
    if (!rail) return;
    // The rail is rebuilt on every render; keep where the user had scrolled it.
    rail.scrollTop = drinkShopRailScroll;
    rail.addEventListener("scroll", () => { drinkShopRailScroll = rail.scrollTop; }, { passive: true });
    const card = $(".drink-shop-card.active", rail);
    if (!card || drinkShopRailScrolledTo === activeDrinkShopId) return;
    drinkShopRailScrolledTo = activeDrinkShopId;
    const railBox = rail.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    const head = $(".shop-rail-head", rail)?.offsetHeight || 0;
    if (cardBox.top < railBox.top + head) {
      rail.scrollTop -= railBox.top + head - cardBox.top + 8;
    } else if (cardBox.bottom > railBox.bottom) {
      rail.scrollTop += cardBox.bottom - railBox.bottom + 8;
    }
    drinkShopRailScroll = rail.scrollTop;
  }

  // Drag and drop to reorder shops in the rail. The card moves live in the DOM
  // while dragging; the new order is saved once, when the drag ends.
  function bindDrinkShopDrag() {
    const grid = $(".drink-shop-grid.is-rail");
    if (!grid) return;
    let dragged = null;
    let startOrder = "";
    const order = () => $$(".drink-shop-card[data-shop-id]", grid).map(card => card.dataset.shopId);
    grid.addEventListener("dragstart", event => {
      const card = event.target.closest?.(".drink-shop-card[draggable='true']");
      if (!card) return;
      dragged = card;
      startOrder = order().join("|");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", card.dataset.shopId);
      requestAnimationFrame(() => card.classList.add("is-dragging"));
    });
    grid.addEventListener("dragover", event => {
      if (!dragged) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const target = event.target.closest?.(".drink-shop-card[data-shop-id]");
      if (!target || target === dragged || target.hidden) return;
      const draggedFirst = dragged.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
      target.parentNode.insertBefore(dragged, draggedFirst ? target.nextSibling : target);
    });
    grid.addEventListener("drop", event => {
      if (dragged) event.preventDefault();
    });
    grid.addEventListener("dragend", () => {
      if (!dragged) return;
      dragged.classList.remove("is-dragging");
      dragged = null;
      const ids = order();
      if (ids.join("|") !== startOrder) reorderDrinkShops(ids);
    });
  }

  async function reorderDrinkShops(ids) {
    const previous = state.drink_shop.shops;
    const byId = new Map(previous.map(shop => [shop.id, shop]));
    const shops = ids.map(id => byId.get(id)).filter(Boolean);
    if (shops.length !== previous.length) {
      renderApp();
      return;
    }
    state.drink_shop.shops = shops;
    try {
      await saveDrinkShop(shops);
    } catch (error) {
      state.drink_shop.shops = previous;
      showNotice(error.message, "error");
    }
    renderApp();
  }

  // Returns false when the user cancels because of unsaved menu changes.
  async function selectDrinkShop(shopId) {
    if (!shopId || shopId === activeDrinkShopId) return true;
    if (!await confirmLeaveDrinkMenu()) return false;
    activeDrinkShopId = shopId;
    openMenuItemMenuId = null;
    confirmDeleteShopId = null;
    renameDrinkShopId = null;
    openDrinkShopMenuId = null;
    drinkMenuDraft = null;
    const before = snapshotDrinkShopRail();
    renderApp();
    animateDrinkShopRail(before);
    return true;
  }

  // Height of each shop card in the rail, before the page is rebuilt.
  function snapshotDrinkShopRail() {
    const grid = $(".drink-shop-grid.is-rail");
    if (!grid) return null;
    const heights = new Map();
    $$(".drink-shop-card[data-shop-id]", grid).forEach(card => {
      heights.set(card.dataset.shopId, card.getBoundingClientRect().height);
    });
    return heights;
  }

  // The page was rebuilt with the new shop selected. The newly selected card
  // grows open (its image fading in) and the old one folds shut, by animating
  // their height. Height is part of the layout, so the cards around them move
  // along by themselves on every frame; they must not get a transform of
  // their own, or they would move twice and snap into place at the end.
  function animateDrinkShopRail(before) {
    const grid = $(".drink-shop-grid.is-rail");
    if (!before || !grid || !grid.animate) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timing = { duration: 420, easing: "cubic-bezier(.33, 1, .68, 1)" };
    // Measure every card first, then start the animations. Starting one
    // pins that card to its old height at once; measuring the next card after
    // that saw the rail too tall, with a scrollbar that made it 10px narrower,
    // so the opening card aimed 5px short and jumped at the end.
    const changes = $$(".drink-shop-card[data-shop-id]", grid).map(card => ({
      card,
      oldHeight: before.get(card.dataset.shopId),
      height: card.getBoundingClientRect().height
    })).filter(({ oldHeight, height }) => oldHeight !== undefined && Math.abs(oldHeight - height) > 1);
    changes.forEach(({ card, oldHeight, height }) => {
      // Clip while the height changes; the card is overflow: visible otherwise.
      card.style.overflow = "hidden";
      const reset = () => { card.style.overflow = ""; };
      card.animate([{ height: `${oldHeight}px` }, { height: `${height}px` }], timing)
        .finished.then(reset, reset);
      if (card.classList.contains("active")) {
        $(".drink-shop-card-media", card)?.animate([
          { opacity: 0, transform: "scale(1.06)" },
          { opacity: 1, transform: "none" }
        ], timing);
      }
    });
  }

  function drinkShopCard(item, orders, canManage) {
    const isActive = item.id === activeDrinkShopId;
    const id = escapeHtml(item.id);
    const name = escapeHtml(item.name);
    const orderCount = orders.filter(order => order.shop_id === item.id).length;
    const image = isDrinkShopImage(item.image) ? item.image : "";
    // No dragging while the rename form / delete confirm is open on this card.
    const canDrag = canManage && renameDrinkShopId !== item.id && confirmDeleteShopId !== item.id;
    return `
      <article class="drink-shop-card ${isActive ? "active" : ""} ${openDrinkShopMenuId === item.id ? "menu-open" : ""} ${canManage && (renameDrinkShopId === item.id || confirmDeleteShopId === item.id) ? "has-overlay" : ""}"
        data-shop-id="${id}" ${canDrag ? `draggable="true"` : ""}>
        <button type="button" class="drink-shop-card-select"
          data-action="select-drink-shop" data-shop-id="${id}"
          aria-pressed="${isActive ? "true" : "false"}" aria-label="Select ${name}">
          <span class="drink-shop-card-media">
            ${image
              ? `<img src="${escapeHtml(image)}" alt="" loading="lazy">`
              : `<span class="drink-shop-card-initial" aria-hidden="true">${escapeHtml(
                  [...item.name.trim()][0]?.toUpperCase() || "?"
                )}</span>`}
          </span>
          <span class="drink-shop-card-body">
            <span class="drink-shop-card-name" title="${name}">${name}</span>
            <span class="drink-shop-card-meta"><span>${item.menu.length} item(s)</span><span class="drink-shop-card-meta-sep"> · </span><span>${orderCount} order(s)</span></span>
          </span>
          ${isActive ? `<span class="drink-shop-card-badge">Selected</span>` : ""}
        </button>
        ${canManage ? `
          <button type="button" class="drink-shop-card-icon drink-shop-card-photo"
            data-action="change-drink-shop-image" data-shop-id="${id}"
            title="${image ? "Change image" : "Add image"}"
            aria-label="${image ? "Change" : "Add"} image for ${name}">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none"
              stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>
            </svg>
          </button>
          <button type="button" class="drink-shop-card-icon drink-shop-menu-toggle"
            data-action="toggle-drink-shop-menu" data-shop-id="${id}"
            aria-label="Options for ${name}"
            aria-expanded="${openDrinkShopMenuId === item.id ? "true" : "false"}">⋯</button>
          ${openDrinkShopMenuId === item.id ? `
            <div class="drink-shop-menu">
              <button type="button" data-action="change-drink-shop-image"
                data-shop-id="${id}">${image ? "Change image" : "Add image"}</button>
              ${image ? `<button type="button" data-action="remove-drink-shop-image"
                data-shop-id="${id}">Remove image</button>` : ""}
              <button type="button" data-action="rename-drink-shop"
                data-shop-id="${id}">Rename</button>
              <button type="button" class="danger" data-action="delete-drink-shop"
                data-shop-id="${id}">Delete</button>
            </div>
          ` : ""}
          ${renameDrinkShopId === item.id ? `
            <form class="drink-shop-rename-form drink-shop-card-overlay" data-shop-id="${id}">
              <input id="drink-shop-name-${id}" name="shop_name" maxlength="120"
                value="${name}" aria-label="Shop name" required>
              <div class="drink-shop-card-form-actions">
                <button type="submit" class="primary">Save</button>
                <button type="button" data-action="cancel-rename-drink-shop">Cancel</button>
              </div>
            </form>
          ` : ""}
          ${confirmDeleteShopId === item.id ? `
            <div class="drink-shop-delete-confirm drink-shop-card-overlay">
              <p class="small">Delete <strong>${name}</strong>, its menu and ${orderCount} order(s)?</p>
              <div class="drink-shop-actions">
                <button type="button" class="danger" data-action="confirm-delete-drink-shop"
                  data-shop-id="${id}">Confirm delete</button>
                <button type="button" data-action="cancel-delete-drink-shop">Cancel</button>
              </div>
            </div>
          ` : ""}
        ` : ""}
      </article>
    `;
  }

  const DRINK_SHOP_IMAGE_PATTERN = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const DRINK_SHOP_IMAGE_MAX_LENGTH = 200000;

  function isDrinkShopImage(value) {
    return typeof value === "string"
      && value.length <= DRINK_SHOP_IMAGE_MAX_LENGTH
      && DRINK_SHOP_IMAGE_PATTERN.test(value);
  }

  async function resizeDrinkShopImage(file, width = 480, height = 300) {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
      throw new Error("Choose a JPEG, PNG or WebP image.");
    }
    if (file.size > 15 * 1024 * 1024) {
      throw new Error("The image must be smaller than 15 MB.");
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("The image could not be read."));
        element.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      // Cover-crop to the card's aspect ratio.
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      context.drawImage(
        image,
        (width - drawWidth) / 2,
        (height - drawHeight) / 2,
        drawWidth,
        drawHeight
      );
      for (const quality of [0.82, 0.7, 0.55]) {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= DRINK_SHOP_IMAGE_MAX_LENGTH) return dataUrl;
      }
      throw new Error("The image is too detailed to store. Try another image.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function updateDrinkShopImage(shopId, image) {
    if (!state.drink_shop.shops.some(shop => shop.id === shopId)) {
      throw new Error("Shop was not found.");
    }
    const shops = drinkShopsForSave().map(shop => {
      if (shop.id !== shopId) return shop;
      const { image: _previous, ...rest } = shop;
      return image ? { ...rest, image } : rest;
    });
    await saveDrinkShop(shops);
    openDrinkShopMenuId = null;
    renderApp();
  }

  async function importDrinkShopImage(input) {
    const shopId = input.dataset.shopId;
    const file = input.files?.[0];
    input.value = "";
    if (!shopId || !file) return;
    const card = $(`.drink-shop-card[data-shop-id="${CSS.escape(shopId)}"]`);
    card?.classList.add("is-uploading");
    try {
      await updateDrinkShopImage(shopId, await resizeDrinkShopImage(file));
      showNotice("Shop image saved.");
    } finally {
      card?.classList.remove("is-uploading");
    }
  }

  const DRINK_ORDER_CATEGORIES = [
    ["drink", "Drinks"],
    ["food", "Food"],
    ["topping", "Topping only"]
  ];

  function drinkToppingPrice(item) {
    return Number(item?.prices.S ?? item?.prices.M ?? item?.prices.L) || 0;
  }

  // The item the order form suggests first: salted coffee when the shop's
  // menu has it (any spelling: "Cà phê muối", "Cafe muối", "cafe muoi"...),
  // otherwise the first item.
  const DRINK_ORDER_DEFAULT_ITEM_NAMES = ["caphemuoi", "cafemuoi"];

  function defaultDrinkOrderItemId(items) {
    const preferred = items.find(item => {
      const name = normalizeDrinkSearch(item.name).replace(/\s+/g, "");
      return DRINK_ORDER_DEFAULT_ITEM_NAMES.some(wanted => name.includes(wanted));
    });
    return (preferred || items[0])?.id || "";
  }

  function drinkOrderItemOptions(items, selectedId = defaultDrinkOrderItemId(items)) {
    return items.map((item, index) => `
      <option value="${escapeHtml(item.id)}"
        ${item.id === selectedId || (!selectedId && index === 0) ? "selected" : ""}>
        ${escapeHtml(item.name)}
      </option>
    `).join("");
  }

  function drinkSizeChoices(item, selectedSize = "") {
    const sizes = ["S", "M", "L"].filter(
      size => item?.prices[size] !== null && item?.prices[size] !== undefined
    );
    // Suggest L, or the largest size the item has.
    const selected = sizes.includes(selectedSize) ? selectedSize : sizes[sizes.length - 1];
    return sizes.map(size => `
      <label class="pos-segment pos-size">
        <input type="radio" name="size" value="${size}" required
          ${size === selected ? "checked" : ""}>
        <span><strong>${size}</strong><small>${formatDrinkMoney(item.prices[size])}</small></span>
      </label>
    `).join("");
  }

  function drinkOrderForm(savedDrinks, savedFoods, savedToppings) {
    const itemsByCategory = {
      drink: savedDrinks,
      food: savedFoods,
      topping: savedToppings
    };
    const categories = DRINK_ORDER_CATEGORIES.filter(([id]) => itemsByCategory[id].length);
    const [firstCategory] = categories[0];
    const firstItem = itemsByCategory[firstCategory].find(item => (
      item.id === defaultDrinkOrderItemId(itemsByCategory[firstCategory])
    ));
    const usesSize = firstCategory !== "topping";
    const usesToppings = firstCategory === "drink" && savedToppings.length > 0;
    return `
      <form id="drink-order-form" class="pos-form" autocomplete="off">
        <div class="pos-row">
          <label class="pos-label" for="drink-person">Person</label>
          <input id="drink-person" name="person" maxlength="120" required
            autocomplete="off" placeholder="Who is ordering?">
        </div>

        ${categories.length > 1 ? `
          <div class="pos-row">
            <span class="pos-label" id="drink-type-label">Type</span>
            <div class="pos-segmented" role="radiogroup" aria-labelledby="drink-type-label"
              style="--segments:${categories.length}">
              ${categories.map(([id, label]) => `
                <label class="pos-segment">
                  <input type="radio" name="order_category" value="${id}"
                    ${id === firstCategory ? "checked" : ""}>
                  <span>${label}</span>
                </label>
              `).join("")}
            </div>
          </div>
        ` : `<input type="hidden" name="order_category" value="${firstCategory}">`}

        <div class="pos-row">
          <label class="pos-label" for="drink-item">Item</label>
          <select id="drink-item" name="item_id" required data-category="${firstCategory}">
            ${drinkOrderItemOptions(itemsByCategory[firstCategory])}
          </select>
        </div>

        <div class="pos-row" id="drink-size-field" ${usesSize ? "" : "hidden"}>
          <span class="pos-label" id="drink-size-label">Size</span>
          <div class="pos-segmented pos-sizes" id="drink-size-options" role="radiogroup"
            aria-labelledby="drink-size-label">
            ${usesSize ? drinkSizeChoices(firstItem) : ""}
          </div>
        </div>

        <div class="pos-row">
          <label class="pos-label" for="drink-quantity">Qty</label>
          <div class="pos-qty">
            <button type="button" data-action="drink-qty-step" data-delta="-1"
              aria-label="Decrease quantity">−</button>
            <input id="drink-quantity" name="quantity" type="number"
              min="1" max="100" step="1" value="1" required inputmode="numeric">
            <button type="button" data-action="drink-qty-step" data-delta="1"
              aria-label="Increase quantity">+</button>
          </div>
        </div>

        ${savedToppings.length ? `
          <div class="pos-row pos-row-top" id="drink-toppings-field" ${usesToppings ? "" : "hidden"}>
            <span class="pos-label">Toppings</span>
            <div class="pos-toppings">
              <div class="pos-toppings-head">
                <div class="pos-topping-chips" id="drink-topping-chips" aria-live="polite">
                  <span class="muted small">None</span>
                </div>
                <button type="button" class="pos-toppings-toggle" data-action="toggle-order-toppings"
                  aria-expanded="${drinkOrderToppingsOpen ? "true" : "false"}"
                  aria-controls="drink-topping-list">
                  <span class="pos-toppings-count" id="drink-topping-count">0</span>
                  <span>${drinkOrderToppingsOpen ? "Done" : "Choose"}</span>
                  <span class="pos-chevron" aria-hidden="true">▾</span>
                </button>
              </div>
              <div class="pos-topping-list" id="drink-topping-list" ${drinkOrderToppingsOpen ? "" : "hidden"}>
                ${savedToppings.map(item => `
                  <label class="pos-topping">
                    <input type="checkbox" name="topping_ids" value="${escapeHtml(item.id)}"
                      ${usesToppings ? "" : "disabled"}>
                    <span class="pos-topping-name">${escapeHtml(item.name)}</span>
                    <span class="pos-topping-price">+${formatDrinkMoney(drinkToppingPrice(item))}</span>
                  </label>
                `).join("")}
              </div>
            </div>
          </div>
        ` : ""}

        <div class="pos-row pos-row-top">
          <label class="pos-label" for="drink-note">Note</label>
          <textarea id="drink-note" name="note" rows="1" maxlength="200"
            placeholder="Optional — less sugar, less ice…"></textarea>
        </div>

        <div class="pos-footer">
          <div class="pos-summary" id="drink-order-preview" aria-live="polite"></div>
          <button type="submit" class="primary pos-submit">Add order</button>
        </div>
      </form>
    `;
  }

  // Keeps the order form consistent with the chosen type and item, patching the
  // DOM in place so typed values and focus survive:
  // drinks → size → qty → toppings; food → size → qty; topping only → qty.
  function syncDrinkOrderForm() {
    const form = $("#drink-order-form");
    if (!form) return;
    const shop = state.drink_shop?.shops?.find(item => item.id === activeDrinkShopId);
    if (!shop) return;
    const category = form.elements.order_category?.value
      || $("[name='order_category']:checked", form)?.value
      || "drink";
    const itemSelect = form.elements.item_id;
    const categoryChanged = itemSelect.dataset.category !== category;
    if (categoryChanged) {
      itemSelect.innerHTML = drinkOrderItemOptions(
        shop.menu.filter(item => item.category === category)
      );
      itemSelect.dataset.category = category;
    }
    const item = shop.menu.find(menuItem => menuItem.id === itemSelect.value);

    const usesSize = category !== "topping";
    const sizeField = $("#drink-size-field", form);
    const sizeOptions = $("#drink-size-options", form);
    if (sizeField) sizeField.hidden = !usesSize;
    if (sizeOptions) {
      const wantedId = usesSize ? item?.id || "" : "";
      if (sizeOptions.dataset.itemId !== wantedId) {
        // A new type starts again from the suggested size (L); another item
        // of the same type keeps the size already chosen.
        const currentSize = categoryChanged ? "" : $("[name='size']:checked", form)?.value || "";
        sizeOptions.innerHTML = usesSize && item ? drinkSizeChoices(item, currentSize) : "";
        sizeOptions.dataset.itemId = wantedId;
      }
      sizeOptions.style.setProperty(
        "--segments",
        String(Math.max(1, sizeOptions.querySelectorAll("input").length))
      );
    }

    const usesToppings = category === "drink";
    const toppingsField = $("#drink-toppings-field", form);
    const toppings = [];
    if (toppingsField) {
      toppingsField.hidden = !usesToppings;
      $$("[name='topping_ids']", toppingsField).forEach(input => {
        input.disabled = !usesToppings;
        if (!usesToppings) input.checked = false;
        if (input.checked) {
          const topping = shop.menu.find(menuItem => menuItem.id === input.value);
          if (topping) toppings.push(topping);
        }
      });
      const count = $("#drink-topping-count", toppingsField);
      if (count) {
        count.textContent = String(toppings.length);
        count.classList.toggle("has-value", toppings.length > 0);
      }
      const chips = $("#drink-topping-chips", toppingsField);
      if (chips) {
        chips.innerHTML = toppings.length
          ? toppings.map(topping => `
            <span class="pos-chip">
              ${escapeHtml(topping.name)}
              <button type="button" data-action="remove-order-topping"
                data-topping-id="${escapeHtml(topping.id)}"
                aria-label="Remove ${escapeHtml(topping.name)}">✕</button>
            </span>
          `).join("")
          : `<span class="muted small">None</span>`;
      }
    }

    const preview = $("#drink-order-preview", form);
    if (!preview) return;
    if (!item) {
      preview.innerHTML = `<span class="muted small">Choose an item</span>`;
      return;
    }
    const quantity = Math.max(0, Math.floor(Number(form.elements.quantity.value) || 0));
    const size = usesSize ? $("[name='size']:checked", form)?.value : "S";
    const basePrice = usesSize ? Number(item.prices[size]) || 0 : drinkToppingPrice(item);
    const unitPrice = basePrice + toppings.reduce(
      (sum, topping) => sum + drinkToppingPrice(topping), 0
    );
    const detail = [
      `${escapeHtml(item.name)}${usesSize && size ? ` (${size})` : ""}`,
      ...toppings.map(topping => escapeHtml(topping.name))
    ].join(" + ");
    preview.innerHTML = `
      <span class="pos-summary-detail" title="${detail}">${detail} × ${quantity}</span>
      <strong class="pos-summary-total">${formatDrinkMoney(unitPrice * quantity)}</strong>
    `;
  }

  function toggleDrinkOrderToppings(button) {
    drinkOrderToppingsOpen = !drinkOrderToppingsOpen;
    button.setAttribute("aria-expanded", String(drinkOrderToppingsOpen));
    const label = button.querySelector("span:nth-child(2)");
    if (label) label.textContent = drinkOrderToppingsOpen ? "Done" : "Choose";
    const list = $("#drink-topping-list");
    if (list) list.hidden = !drinkOrderToppingsOpen;
  }

  function removeDrinkOrderTopping(toppingId) {
    const input = $$("#drink-order-form [name='topping_ids']")
      .find(checkbox => checkbox.value === toppingId);
    if (input) input.checked = false;
    syncDrinkOrderForm();
  }

  function autoSizeDrinkOrderNote(textarea) {
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  // A note as shown and compared: trimmed, inner spaces collapsed.
  function drinkOrderNoteText(note) {
    return String(note || "").replace(/\s+/g, " ").trim();
  }

  const DRINK_SIZE_ORDER = { S: 0, M: 1, L: 2 };

  // Counts what to order from the shop: one row per item, size, set of
  // toppings and note. Orders without a note are merged; orders with a
  // note are merged only with orders whose note is the same (ignoring case
  // and extra spaces), so a special request is never lost in a total.
  // Orders whose item is no longer on the menu are skipped, as in the
  // orders table.
  function summarizeDrinkOrderItems(orders, menu) {
    const menuById = new Map(menu.map(item => [item.id, item]));
    const categoryOrder = new Map(DRINK_ORDER_CATEGORIES.map(([id], index) => [id, index]));
    const rows = new Map();
    orders.forEach(order => {
      const item = menuById.get(order.item_id);
      if (!item) return;
      const toppings = (order.topping_ids || [])
        .map(id => menuById.get(id))
        .filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id));
      const size = item.category === "topping" ? "" : String(order.size || "");
      const note = drinkOrderNoteText(order.note);
      const key = [
        item.id,
        size,
        toppings.map(topping => topping.id).join(","),
        note.toLocaleLowerCase("vi")
      ].join("|");
      const quantity = Number(order.quantity) || 0;
      const person = String(order.person || "").trim();
      const row = rows.get(key) || {
        key,
        itemId: item.id,
        name: item.name,
        category: item.category,
        size,
        toppings: toppings.map(topping => topping.name),
        note,
        quantity: 0,
        people: []
      };
      row.quantity += quantity;
      const entry = row.people.find(existing => (
        existing.name.toLocaleLowerCase("vi") === person.toLocaleLowerCase("vi")
      ));
      if (entry) entry.quantity += quantity;
      else row.people.push({ name: person, quantity });
      rows.set(key, row);
    });
    return [...rows.values()].sort((a, b) => (
      (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99)
      || a.name.localeCompare(b.name, "vi")
      || (DRINK_SIZE_ORDER[a.size] ?? 9) - (DRINK_SIZE_ORDER[b.size] ?? 9)
      || a.toppings.join(", ").localeCompare(b.toppings.join(", "), "vi")
      || (a.note ? 1 : 0) - (b.note ? 1 : 0)
      || a.note.localeCompare(b.note, "vi")
    ));
  }

  function drinkOrderSummaryMarkup(rows) {
    if (!rows.length) return "";
    const items = rows.reduce((sum, row) => sum + row.quantity, 0);
    return `
      <details class="drink-order-summary" open>
        <summary>
          <span class="drink-order-summary-title">Item summary</span>
          <span class="drink-order-summary-sub">${rows.length} line(s) · ${items} item(s)</span>
        </summary>
        <div class="drink-order-summary-tools">
          <button type="button" data-action="preview-drink-order-summary">Preview Markdown</button>
        </div>
        <div class="table-wrap drink-order-summary-table">
          <table>
            <thead><tr><th>Item</th><th>Toppings</th><th>Note</th><th>Qty</th><th>Ordered by</th></tr></thead>
            <tbody>
              ${rows.map(row => `
                <tr>
                  <td>${escapeHtml(row.name)}${row.size ? ` (${escapeHtml(row.size)})` : ""}</td>
                  <td>${row.toppings.length ? row.toppings.map(escapeHtml).join(", ") : "—"}</td>
                  <td>${row.note ? `<span class="drink-order-note">📝 ${escapeHtml(row.note)}</span>` : "—"}</td>
                  <td class="drink-order-summary-qty">${row.quantity}</td>
                  <td class="drink-order-summary-people">${row.people.map(person => (
                    `${escapeHtml(person.name)}${person.quantity > 1 ? ` ×${person.quantity}` : ""}`
                  )).join(", ")}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </details>
    `;
  }

  function drinkOrderSummaryItemLabel(row) {
    return `${row.name}${row.size ? ` (${row.size})` : ""}${row.toppings.length
      ? ` + ${row.toppings.join(", ")}`
      : ""}`;
  }

  // The item summary as Markdown, to send to the shop or the group:
  //   ### Atto: 11 item(s)
  //   + **4** × Trà sữa (M)
  //   + **2** × Trà đào (M) + Trân châu - _ít đá_ (Duan, Minh)
  function buildDrinkOrderSummaryMarkdown(shopName, rows, { people = false } = {}) {
    const items = rows.reduce((sum, row) => sum + row.quantity, 0);
    return [
      `### ${escapeDrinkBillMarkdown(shopName)}: ${items} item(s)`,
      ...rows.map(row => {
        const note = row.note ? ` - _${escapeDrinkBillInline(row.note)}_` : "";
        const who = people
          ? ` (${row.people.map(person => (
            `${escapeDrinkBillInline(person.name)}${person.quantity > 1 ? ` ×${person.quantity}` : ""}`
          )).join(", ")})`
          : "";
        return `+ **${row.quantity}** × ${escapeDrinkBillInline(drinkOrderSummaryItemLabel(row))}${note}${who}`;
      })
    ].join("\n");
  }

  // On screen: the same lines as the Markdown, drawn directly.
  function drinkOrderSummaryPreviewHtml(shopName, rows, { people = false } = {}) {
    const items = rows.reduce((sum, row) => sum + row.quantity, 0);
    return `
      <section class="drink-bill-group">
        <h3><span>${escapeHtml(shopName)}</span><small>${rows.length} line(s) · <strong>${items} item(s)</strong></small></h3>
        <ul>
          ${rows.map(row => `
            <li><strong>${row.quantity}</strong> × ${escapeHtml(drinkOrderSummaryItemLabel(row))}${row.note
              ? ` - <em>${escapeHtml(row.note)}</em>`
              : ""}${people
              ? ` <span class="drink-bill-breakdown">(${row.people.map(person => (
                `${escapeHtml(person.name)}${person.quantity > 1 ? ` ×${person.quantity}` : ""}`
              )).join(", ")})</span>`
              : ""}</li>
          `).join("")}
        </ul>
      </section>
    `;
  }

  function activeDrinkOrderSummary() {
    const shop = state.drink_shop.shops.find(item => item.id === activeDrinkShopId);
    if (!shop) throw new Error("Shop was not found.");
    const orders = state.drink_shop.orders.filter(order => order.shop_id === shop.id);
    return { shop, rows: summarizeDrinkOrderItems(orders, shop.menu) };
  }

  function openDrinkOrderSummaryPreview() {
    const { shop, rows } = activeDrinkOrderSummary();
    if (!rows.length) throw new Error("There are no orders to summarize.");
    $("#drink-summary-preview-dialog")?.remove();
    document.body.insertAdjacentHTML("beforeend", `
      <dialog class="drink-bill-preview-dialog" id="drink-summary-preview-dialog"
        aria-labelledby="drink-summary-preview-title">
        <div class="drink-bill-preview-content">
          <div class="drink-bill-preview-head">
            <h2 id="drink-summary-preview-title">Item summary · ${escapeHtml(shop.name)}</h2>
            <button type="button" class="drink-bill-preview-close"
              data-action="close-drink-order-summary-preview" aria-label="Close item summary preview">✕</button>
          </div>
          <div class="drink-bill-preview-tools">
            <label class="drink-filter-check">
              <input type="checkbox" id="drink-summary-preview-people">
              <span>Show who ordered</span>
            </label>
          </div>
          <div class="export-preview drink-bill-preview-body" id="drink-summary-markdown-preview">
            ${drinkOrderSummaryPreviewHtml(shop.name, rows)}
          </div>
          <div class="drink-bill-preview-foot">
            <p class="drink-bill-preview-copy-status" id="drink-summary-preview-copy-status"
              role="status" aria-live="polite"></p>
            <button type="button" class="primary" data-action="copy-drink-order-summary">Copy Markdown</button>
          </div>
        </div>
      </dialog>
    `);
    $("#drink-summary-preview-dialog").showModal();
  }

  function updateDrinkOrderSummaryPreview() {
    const preview = $("#drink-summary-markdown-preview");
    if (!preview) return;
    const { shop, rows } = activeDrinkOrderSummary();
    preview.innerHTML = drinkOrderSummaryPreviewHtml(shop.name, rows, {
      people: !!$("#drink-summary-preview-people")?.checked
    });
  }

  async function copyDrinkOrderSummary() {
    const status = $("#drink-summary-preview-copy-status");
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      const { shop, rows } = activeDrinkOrderSummary();
      await navigator.clipboard.writeText(buildDrinkOrderSummaryMarkdown(shop.name, rows, {
        people: !!$("#drink-summary-preview-people")?.checked
      }));
      status.textContent = "Markdown copied.";
    } catch (error) {
      status.textContent = `Copy failed: ${error.message} Select the preview text and copy it manually.`;
    }
  }

  function closeDrinkOrderSummaryPreview() {
    $("#drink-summary-preview-dialog")?.close();
    $("#drink-summary-preview-dialog")?.remove();
  }

  function normalizeDrinkSearch(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ")
      .trim();
  }

  function drinkOrderFilterBar(people) {
    const filter = drinkOrderFilter;
    if (filter.person && !people.includes(filter.person)) filter.person = "";
    return `
      <div class="drink-order-filters" role="search" aria-label="Filter orders">
        <div class="drink-filter-row drink-filter-primary">
          <input type="search" id="drink-order-search" value="${escapeHtml(filter.q)}"
            placeholder="Search person, item, topping, note…" autocomplete="off"
            aria-label="Search orders">
          <button type="button" class="drink-order-filter-clear"
            data-action="clear-drink-order-filter" disabled
            title="Reset filters" aria-label="Reset filters"><span aria-hidden="true">↺</span></button>
        </div>
        <div class="drink-filter-row drink-filter-secondary">
          <div class="drink-filter-group">
            <select id="drink-order-filter-person" aria-label="Filter by person">
              <option value="">All people</option>
              ${[...people].sort((a, b) => a.localeCompare(b, "vi")).map(person => `
                <option value="${escapeHtml(person)}" ${person === filter.person ? "selected" : ""}>
                  ${escapeHtml(person)}
                </option>
              `).join("")}
            </select>
            <select id="drink-order-filter-type" aria-label="Filter by type">
              <option value="">All types</option>
              ${DRINK_ORDER_CATEGORIES.map(([id, label]) => `
                <option value="${id}" ${id === filter.type ? "selected" : ""}>${label}</option>
              `).join("")}
            </select>
          </div>
          <div class="drink-filter-group" role="group" aria-label="Only show">
            <label class="drink-filter-check">
              <input type="checkbox" id="drink-order-filter-note" ${filter.note ? "checked" : ""}>
              <span>Has note</span>
            </label>
            <label class="drink-filter-check">
              <input type="checkbox" id="drink-order-filter-toppings" ${filter.toppings ? "checked" : ""}>
              <span>With toppings</span>
            </label>
          </div>
        </div>
      </div>
    `;
  }

  function readDrinkOrderFilter() {
    drinkOrderFilter = {
      q: $("#drink-order-search")?.value || "",
      person: $("#drink-order-filter-person")?.value || "",
      type: $("#drink-order-filter-type")?.value || "",
      note: !!$("#drink-order-filter-note")?.checked,
      toppings: !!$("#drink-order-filter-toppings")?.checked
    };
    applyDrinkOrderFilter();
  }

  function clearDrinkOrderFilter() {
    drinkOrderFilter = { q: "", person: "", type: "", note: false, toppings: false };
    const search = $("#drink-order-search");
    if (search) search.value = "";
    ["#drink-order-filter-person", "#drink-order-filter-type"].forEach(selector => {
      const select = $(selector);
      if (select) select.value = "";
    });
    ["#drink-order-filter-note", "#drink-order-filter-toppings"].forEach(selector => {
      const box = $(selector);
      if (box) box.checked = false;
    });
    applyDrinkOrderFilter();
    search?.focus();
  }

  // Shows only matching rows and recomputes the counts and total for them,
  // without re-rendering, so typing in the search box keeps focus.
  function applyDrinkOrderFilter() {
    const rows = $$(".drink-order-table tr.drink-order-row");
    if (!rows.length) return;
    const filter = drinkOrderFilter;
    const terms = normalizeDrinkSearch(filter.q).split(" ").filter(Boolean);
    const sums = { orders: 0, drink: 0, food: 0, topping: 0, total: 0 };
    for (const row of rows) {
      const data = row.dataset;
      const visible = (!filter.person
          || data.person.toLocaleLowerCase("vi") === filter.person.toLocaleLowerCase("vi"))
        && (!filter.type || data.category === filter.type)
        && (!filter.note || data.hasNote === "1")
        && (!filter.toppings || data.hasToppings === "1")
        && terms.every(term => data.search.includes(term));
      row.hidden = !visible;
      if (!visible) continue;
      const quantity = Number(data.qty) || 0;
      sums.orders += 1;
      if (data.category in sums) sums[data.category] += quantity;
      sums.topping += Number(data.toppingCount) || 0;
      sums.total += Number(data.total) || 0;
    }
    const isFiltered = !!(terms.length || filter.person || filter.type || filter.note || filter.toppings);
    const setText = (selector, value) => {
      const element = $(selector);
      if (element) element.textContent = value;
    };
    // The cards above always show the whole shop; the filtered figures get
    // their own strip that only appears while a filter is active.
    const strip = $("#drink-filter-summary");
    if (strip) {
      strip.hidden = !isFiltered;
      setText("#drink-filter-sum-orders", sums.orders);
      setText("#drink-filter-sum-drink", sums.drink);
      setText("#drink-filter-sum-food", sums.food);
      setText("#drink-filter-sum-topping", sums.topping);
      setText("#drink-filter-sum-total", formatDrinkMoney(sums.total));
      const grandTotal = rows.reduce((sum, row) => sum + (Number(row.dataset.total) || 0), 0);
      setText(
        "#drink-filter-sum-share",
        grandTotal ? `${Math.round((sums.total / grandTotal) * 100)}% of total` : ""
      );
      strip.querySelectorAll("[data-zero-hide]").forEach(item => {
        item.hidden = Number(item.querySelector("strong")?.textContent) === 0;
      });
    }
    const clear = $(".drink-order-filter-clear");
    if (clear) clear.disabled = !isFiltered;
    const empty = $(".drink-order-table tr.drink-order-empty");
    if (empty) empty.hidden = sums.orders > 0;
  }

  function measureDrinkOrderTableHeader() {
    const wrap = $(".drink-order-table");
    const head = wrap && $("thead", wrap);
    if (!head?.offsetHeight) return; // Orders tab hidden; CSS falls back to 32px.
    // Measure with fractional pixels (Windows display scaling makes the header
    // e.g. 31.6px tall); a rounded offsetHeight leaves the painted line 1px off.
    // Use a header cell: cells are sticky, the thead box itself scrolls away.
    const cell = $("th", head);
    const top = wrap.getBoundingClientRect().top + wrap.clientTop;
    const height = cell.getBoundingClientRect().bottom - top;
    wrap.style.setProperty("--drink-order-head-h", `${height.toFixed(2)}px`);
  }

  function stepDrinkOrderQuantity(delta) {
    const input = $("#drink-quantity");
    if (!input) return;
    const current = Math.floor(Number(input.value) || 0);
    input.value = String(Math.min(100, Math.max(1, current + delta)));
    syncDrinkOrderForm();
  }

  // ---- Menu tab: grouped, filterable editor with a sticky save bar ----

  const DRINK_MENU_GROUPS = [
    ["drink", "Drinks"],
    ["food", "Food"],
    ["topping", "Toppings"]
  ];

  function drinkMenuEditor(shop, canManage) {
    const draft = drinkMenuDraft || [];
    const savedById = new Map(shop.menu.map(item => [item.id, item]));
    const live = draft.filter(item => !item._removed);
    const counts = Object.fromEntries(DRINK_MENU_GROUPS.map(([id]) => [
      id, live.filter(item => item.category === id).length
    ]));
    const filter = drinkMenuFilter;
    return `
      <div class="menu-toolbar">
        <div class="menu-toolbar-row">
          <h2 class="menu-title">Menu <span class="muted">· ${escapeHtml(shop.name)}</span></h2>
          ${canManage ? `
            <div class="menu-actions">
              <button type="button" class="primary" data-action="add-drink-menu-item">+ Add item</button>
              <button type="button" data-action="import-drink-menu">Import</button>
              <button type="button" data-action="export-drink-menu">Export</button>
              <input id="drink-menu-import-file" type="file" accept=".json,application/json"
                hidden aria-label="Choose a drink menu JSON file">
            </div>
          ` : ""}
        </div>
        <div class="menu-toolbar-row">
          <input type="search" id="drink-menu-search" class="menu-search" autocomplete="off"
            value="${escapeHtml(filter.q)}" placeholder="Search item…" aria-label="Search menu items">
          <div class="menu-cats" role="radiogroup" aria-label="Filter by type">
            ${[["all", "All", live.length], ...DRINK_MENU_GROUPS.map(([id, label]) => [id, label, counts[id]])]
              .map(([id, label, count]) => `
                <button type="button" role="radio" data-action="menu-filter-cat" data-cat="${id}"
                  class="${filter.cat === id ? "active" : ""}" aria-checked="${filter.cat === id}">
                  ${label} <span class="menu-cat-count" data-count-cat="${id}">${count}</span>
                </button>
              `).join("")}
          </div>
        </div>
        <p class="muted small menu-hint">Prices are in thousands of đồng (25 = 25.000 ₫). Leave a size empty if it is not sold.</p>
      </div>

      <form id="drink-menu-form" novalidate>
        <div class="menu-table-wrap">
          <table class="menu-table">
            <colgroup>
              <col class="menu-col-name"><col class="menu-col-price"><col class="menu-col-price">
              <col class="menu-col-price"><col class="menu-col-act">
            </colgroup>
            ${DRINK_MENU_GROUPS.map(([cat, label]) => {
              const items = draft.filter(item => item.category === cat);
              const collapsed = drinkMenuCollapsed.has(cat);
              return `
                <tbody class="menu-group" data-cat="${cat}" ${items.length ? "" : "hidden"}>
                  <tr class="menu-group-head">
                    <th scope="colgroup">
                      <button type="button" class="menu-group-toggle" data-action="toggle-menu-group"
                        data-cat="${cat}" aria-expanded="${!collapsed}">
                        <span class="menu-chevron" aria-hidden="true">▾</span>
                        ${label} <span class="menu-group-count" data-group-count="${cat}">${counts[cat]}</span>
                      </button>
                    </th>
                    ${cat === "topping"
                      ? `<th>Price (k)</th><th></th><th></th>`
                      : `<th>S (k)</th><th>M (k)</th><th>L (k)</th>`}
                    <th></th>
                  </tr>
                  ${items.map(item => drinkMenuRow(item, savedById.get(item.id), canManage, collapsed)).join("")}
                </tbody>
              `;
            }).join("")}
            <tbody class="menu-empty" hidden>
              <tr><td colspan="5" class="muted">No menu items match.</td></tr>
            </tbody>
          </table>
        </div>
        ${canManage ? `
          <div class="menu-save-bar" id="drink-menu-save-bar" hidden>
            <span class="menu-save-status"><span class="menu-dot" aria-hidden="true"></span>
              <span id="drink-menu-change-count">0 unsaved changes</span>
              <span class="menu-dup-warning" id="drink-menu-dup-warning" hidden></span>
            </span>
            <button type="button" data-action="discard-drink-menu">Discard</button>
            <button type="submit" class="primary">Save menu</button>
          </div>
        ` : ""}
      </form>
    `;
  }

  function drinkMenuRow(item, saved, canManage, collapsed) {
    const id = escapeHtml(item.id);
    const isTopping = item.category === "topping";
    const isOpen = openMenuItemMenuId === item.id;
    const priceCell = size => `
      <td class="menu-price">
        <input name="price-${size}" type="number" min="0" max="1000000" step="1"
          inputmode="numeric" placeholder="–" value="${item.prices[size] ?? ""}"
          ${canManage && !item._removed ? "" : "disabled"}
          aria-label="${isTopping ? "Price" : `${size} price`} in thousands">
      </td>
    `;
    return `
      <tr class="menu-row ${item._removed ? "is-removed" : ""}" data-menu-item-id="${id}"
        data-category="${escapeHtml(item.category)}" data-saved="${saved ? "1" : "0"}"
        ${item._removed ? `data-removed="1"` : ""} ${collapsed ? "hidden" : ""}>
        <td class="menu-name">
          <span class="menu-mark" aria-hidden="true"></span>
          <input name="menu-name" maxlength="120" value="${escapeHtml(item.name)}"
            placeholder="Item name" aria-label="Menu item name"
            ${canManage && !item._removed ? "" : "disabled"}>
        </td>
        ${priceCell("S")}
        ${isTopping ? `<td></td><td></td>` : `${priceCell("M")}${priceCell("L")}`}
        <td class="menu-act">
          ${!canManage ? "" : item._removed ? `
            <button type="button" class="menu-undo" data-action="undo-remove-menu-item"
              data-menu-item-id="${id}">Undo</button>
          ` : `
            <span class="menu-row-actions ${isOpen ? "is-open" : ""}">
              <button type="button" class="menu-row-toggle" data-action="toggle-menu-item-menu"
                data-menu-item-id="${id}" aria-label="Options for ${escapeHtml(item.name || "item")}"
                aria-expanded="${isOpen}">⋯</button>
              ${isOpen ? `
                <span class="menu-row-menu" role="menu">
                  ${DRINK_MENU_GROUPS.filter(([cat]) => cat !== item.category).map(([cat, label]) => `
                    <button type="button" role="menuitem" data-action="move-menu-item"
                      data-menu-item-id="${id}" data-cat="${cat}">Move to ${label}</button>
                  `).join("")}
                  <button type="button" role="menuitem" class="danger"
                    data-action="remove-drink-menu-item" data-menu-item-id="${id}">Delete</button>
                </span>
              ` : ""}
            </span>
          `}
        </td>
      </tr>
    `;
  }

  // Reads the editor, keeping rows marked for removal (so Undo survives re-renders).
  function readDrinkMenuDraftFromForm() {
    return $$("tr[data-menu-item-id]", $("#drink-menu-form")).map(row => {
      const category = row.dataset.category;
      const prices = {};
      for (const size of ["S", "M", "L"]) {
        const value = ($(`[name="price-${size}"]`, row)?.value || "").trim();
        prices[size] = value === "" || (category === "topping" && size !== "S") ? null : Number(value);
      }
      return {
        id: row.dataset.menuItemId,
        name: $("[name='menu-name']", row).value.trim(),
        category,
        prices,
        ...(row.dataset.removed === "1" ? { _removed: true } : {})
      };
    });
  }

  function syncDrinkMenuDraft() {
    if ($("#drink-menu-form")) drinkMenuDraft = readDrinkMenuDraftFromForm();
  }

  function addDrinkMenuItem() {
    syncDrinkMenuDraft();
    const cat = drinkMenuFilter.cat === "all" ? "drink" : drinkMenuFilter.cat;
    const item = { ...blankDrinkMenuItem(cat) };
    const firstIndex = drinkMenuDraft.findIndex(entry => entry.category === cat);
    drinkMenuDraft.splice(firstIndex >= 0 ? firstIndex : drinkMenuDraft.length, 0, item);
    drinkMenuCollapsed.delete(cat);
    if (drinkMenuFilter.q) drinkMenuFilter.q = "";
    renderApp();
    const row = $(`#drink-menu-form tr[data-menu-item-id="${CSS.escape(item.id)}"]`);
    if (row) {
      row.classList.add("row-added");
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      $("[name='menu-name']", row)?.focus({ preventScroll: true });
    }
  }

  function moveDrinkMenuItem(itemId, cat) {
    syncDrinkMenuDraft();
    const item = drinkMenuDraft.find(entry => entry.id === itemId);
    if (!item) return;
    item.category = cat;
    if (cat === "topping") {
      const price = item.prices.S ?? item.prices.M ?? item.prices.L;
      item.prices = { S: price, M: null, L: null };
    }
    openMenuItemMenuId = null;
    drinkMenuCollapsed.delete(cat);
    renderApp();
  }

  function setDrinkMenuItemRemoved(itemId, removed) {
    syncDrinkMenuDraft();
    const item = drinkMenuDraft.find(entry => entry.id === itemId);
    if (!item) return;
    const shop = state.drink_shop.shops.find(entry => entry.id === activeDrinkShopId);
    const isSaved = shop?.menu.some(entry => entry.id === itemId);
    if (removed && !isSaved) {
      // A new, unsaved row: nothing to undo, just drop it.
      drinkMenuDraft = drinkMenuDraft.filter(entry => entry.id !== itemId);
    } else if (removed) {
      item._removed = true;
    } else {
      delete item._removed;
    }
    openMenuItemMenuId = null;
    renderApp();
  }

  function readDrinkMenuFilter() {
    drinkMenuFilter.q = $("#drink-menu-search")?.value || "";
    applyDrinkMenuFilter();
  }

  // Shows matching rows (search + type) without re-rendering, so typing keeps focus.
  function applyDrinkMenuFilter() {
    const form = $("#drink-menu-form");
    if (!form) return;
    const terms = normalizeDrinkSearch(drinkMenuFilter.q).split(" ").filter(Boolean);
    let visibleTotal = 0;
    $$("tbody.menu-group", form).forEach(group => {
      const cat = group.dataset.cat;
      const catMatch = drinkMenuFilter.cat === "all" || drinkMenuFilter.cat === cat;
      const collapsed = drinkMenuCollapsed.has(cat) && !terms.length;
      let visibleRows = 0;
      $$("tr.menu-row", group).forEach(row => {
        const name = normalizeDrinkSearch($("[name='menu-name']", row).value);
        const match = catMatch && terms.every(term => name.includes(term));
        if (match) visibleRows += 1;
        row.hidden = !match || collapsed;
      });
      group.hidden = !catMatch || (!visibleRows && (terms.length || !$$("tr.menu-row", group).length));
      const toggle = $(".menu-group-toggle", group);
      if (toggle) toggle.setAttribute("aria-expanded", String(!collapsed));
      group.classList.toggle("is-collapsed", collapsed);
      visibleTotal += visibleRows;
    });
    const empty = $("tbody.menu-empty", form);
    if (empty) empty.hidden = visibleTotal > 0;
  }

  function toggleDrinkMenuGroup(cat) {
    if (drinkMenuCollapsed.has(cat)) drinkMenuCollapsed.delete(cat);
    else drinkMenuCollapsed.add(cat);
    applyDrinkMenuFilter();
  }

  function setDrinkMenuCategoryFilter(cat) {
    drinkMenuFilter.cat = cat;
    $$(".menu-cats button").forEach(button => {
      const active = button.dataset.cat === cat;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", String(active));
    });
    applyDrinkMenuFilter();
  }

  function drinkSizeOptions(item, selectedSize = "") {
    return ["S", "M", "L"]
      .filter(size => item.prices[size] !== null && item.prices[size] !== undefined)
      .map((size, index) => `
        <option value="${size}" ${size === selectedSize || (!selectedSize && index === 0) ? "selected" : ""}>
          ${size} — ${formatDrinkMoney(item.prices[size])}
        </option>
      `).join("");
  }

  function formatDrinkMoney(thousands) {
    return `${(Number(thousands) * 1000).toLocaleString("vi-VN")} ₫`;
  }

  function formatVnd(amount) {
    return `${Math.round(Number(amount)).toLocaleString("vi-VN")} ₫`;
  }

  // The settlement setup of each shop is kept in this browser (localStorage),
  // so a reload (F5) does not lose fee, discount, teams and assignments.
  const DRINK_SETTLEMENT_STORAGE_KEY = "power-ranking-drink-settlement";
  // Team counts offered by the settlement picker. Only the picker uses this:
  // drafts, saved setups and the calculation accept any number of teams.
  const DRINK_SETTLEMENT_TEAM_CHOICES = [1, 2, 3, 4];

  function isDrinkSettlementTeamCount(value) {
    return Number.isSafeInteger(value) && value >= 1;
  }

  function blankDrinkSettlementTeam(percentage = "0") {
    return { percentage, orderedMembers: [], orderIds: [], extraMembers: "" };
  }

  // Grows the draft's team list so it has at least "count" teams.
  function ensureDrinkSettlementTeams(draft, count) {
    while (draft.teams.length < count) draft.teams.push(blankDrinkSettlementTeam());
    return draft;
  }

  function loadDrinkSettlementDrafts() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRINK_SETTLEMENT_STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return;
      Object.entries(saved).forEach(([shopId, value]) => {
        if (!value || typeof value !== "object") return;
        const draft = drinkSettlementDraft(shopId);
        const text = item => (typeof item === "string" || typeof item === "number" ? String(item) : null);
        const ids = list => (Array.isArray(list) ? list.map(text).filter(Boolean) : []);
        if (isDrinkSettlementTeamCount(Number(value.teamCount))) {
          draft.teamCount = Number(value.teamCount);
          ensureDrinkSettlementTeams(draft, draft.teamCount);
        }
        if (text(value.fee) !== null) draft.fee = text(value.fee);
        if (text(value.discount) !== null) draft.discount = text(value.discount);
        draft.standaloneOrderIds = ids(value.standaloneOrderIds);
        (Array.isArray(value.teams) ? value.teams : []).forEach((team, index) => {
          if (!team || typeof team !== "object") return;
          ensureDrinkSettlementTeams(draft, index + 1);
          if (text(team.percentage) !== null) draft.teams[index].percentage = text(team.percentage);
          draft.teams[index].orderIds = ids(team.orderIds);
          if (typeof team.extraMembers === "string") draft.teams[index].extraMembers = team.extraMembers;
        });
      });
    } catch {
      // Unreadable saved data: start from the defaults.
    }
  }

  function saveDrinkSettlementDrafts() {
    try {
      const saved = {};
      drinkSettlementDrafts.forEach((draft, shopId) => {
        if (!state.drink_shop?.shops?.some(shop => shop.id === shopId)) return;
        saved[shopId] = {
          teamCount: draft.teamCount,
          fee: draft.fee,
          discount: draft.discount,
          standaloneOrderIds: draft.standaloneOrderIds,
          teams: draft.teams.map(team => ({
            percentage: team.percentage,
            orderIds: team.orderIds,
            extraMembers: team.extraMembers
          }))
        };
      });
      localStorage.setItem(DRINK_SETTLEMENT_STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Storage full or blocked: the setup still works for this page.
    }
  }

  function resetDrinkSettlementAssignments() {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    draft.standaloneOrderIds = [];
    draft.teams.forEach(team => { team.orderIds = []; });
    settlementChipMenu = null;
  }

  function drinkSettlementDraft(shopId) {
    if (!drinkSettlementDrafts.has(shopId)) {
      drinkSettlementDrafts.set(shopId, {
        teamCount: 2,
        fee: "0",
        discount: "0",
        standalonePeople: "",
        standaloneOrderedPeople: [],
        // Assignment is per order: a person's orders can go to different places.
        standaloneOrderIds: [],
        teams: [
          blankDrinkSettlementTeam("50"),
          blankDrinkSettlementTeam("50"),
          ...DRINK_SETTLEMENT_TEAM_CHOICES.slice(2).map(() => blankDrinkSettlementTeam())
        ]
      });
    }
    return drinkSettlementDrafts.get(shopId);
  }

  // One entry per order of the shop, numbered like the Orders table.
  function settlementOrderSummary(shopId) {
    const shop = state.drink_shop.shops.find(item => item.id === shopId);
    const menu = new Map((shop?.menu || []).map(item => [item.id, item]));
    return state.drink_shop.orders
      .filter(order => order.shop_id === shopId)
      .map((order, index) => {
        const item = menu.get(order.item_id);
        const toppings = order.topping_ids.map(id => menu.get(id)).filter(Boolean);
        const quantity = Number(order.quantity) || 0;
        const unit = (Number(item?.prices[order.size]) || 0)
          + toppings.reduce((sum, topping) => sum + drinkToppingPrice(topping), 0);
        const label = `${item?.name || "?"}${item && item.category !== "topping" ? ` (${order.size})` : ""}`
          + (quantity > 1 ? ` ×${quantity}` : "");
        return {
          id: String(order.id),
          number: index + 1,
          person: String(order.person).trim(),
          label,
          title: [
            `№${index + 1}`,
            label + (toppings.length ? ` + ${toppings.map(topping => topping.name).join(", ")}` : ""),
            order.note || ""
          ].filter(Boolean).join(" · "),
          amount: unit * quantity
        };
      });
  }

  function settlementOrderAssignment(draft, orderId) {
    if (draft.standaloneOrderIds.includes(orderId)) return "standalone";
    const index = draft.teams
      .slice(0, Number(draft.teamCount))
      .findIndex(team => team.orderIds.includes(orderId));
    return index >= 0 ? `team-${index}` : "pool";
  }

  // ---- Bill settlement: setup on the left, live result on the right ----

  function settlementPeopleSummary(shopId) {
    const shop = state.drink_shop.shops.find(item => item.id === shopId);
    const menu = new Map((shop?.menu || []).map(item => [item.id, item]));
    const people = new Map();
    state.drink_shop.orders
      .filter(order => order.shop_id === shopId)
      .forEach(order => {
        const name = String(order.person).trim();
        if (!name) return;
        const key = settlementPersonKey(name);
        const item = menu.get(order.item_id);
        const toppings = order.topping_ids.map(id => menu.get(id)).filter(Boolean);
        const unit = (Number(item?.prices[order.size]) || 0)
          + toppings.reduce((sum, topping) => sum + drinkToppingPrice(topping), 0);
        const entry = people.get(key) || { name, amount: 0 };
        entry.amount += unit * (Number(order.quantity) || 0);
        people.set(key, entry);
      });
    return people;
  }

  // Orders left once every order of one shop is removed. Orders of other
  // shops, menus and settlement setups are kept.
  function drinkOrdersWithoutShop(orders, shopId) {
    return orders.filter(order => order.shop_id !== shopId);
  }

  // Drops orders that were removed since they were assigned.
  function cleanDrinkSettlementDraft(draft, orders) {
    const ids = new Set(orders.map(order => order.id));
    const stillThere = id => ids.has(String(id));
    draft.standaloneOrderIds = (draft.standaloneOrderIds || []).filter(stillThere);
    draft.teams.forEach(team => {
      team.orderIds = (team.orderIds || []).filter(stillThere);
    });
    return draft;
  }

  function settlementPercentTotal(draft) {
    const points = draft.teams
      .slice(0, Number(draft.teamCount))
      .reduce((sum, team) => sum + Math.round((Number(team.percentage) || 0) * 100), 0);
    return points / 100;
  }

  // One value per team in the draft: the first "count" share 100%, the rest 0.
  function evenSettlementPercentages(count, length = count) {
    const base = Math.floor(10000 / count);
    return Array.from({ length: Math.max(count, length) }, (_, index) => {
      if (index >= count) return "0";
      const points = base + (index === 0 ? 10000 - base * count : 0);
      return String(points / 100);
    });
  }

  function runDrinkSettlement(shopId) {
    try {
      const result = calculateDrinkSettlement(shopId, drinkSettlementDraft(shopId));
      drinkSettlementResults.set(shopId, result);
      return { result };
    } catch (error) {
      drinkSettlementResults.delete(shopId);
      return { error: error.message };
    }
  }

  function drinkSettlementView(shopId, orderedPeople) {
    const orders = settlementOrderSummary(shopId);
    const orderById = new Map(orders.map(order => [order.id, order]));
    const draft = cleanDrinkSettlementDraft(drinkSettlementDraft(shopId), orders);
    const teamCount = Number(draft.teamCount);
    const unassigned = orders.filter(order => settlementOrderAssignment(draft, order.id) === "pool");
    const ordersOf = ids => ids.map(id => orderById.get(String(id))).filter(Boolean);
    const productTotal = orders.reduce((sum, order) => sum + order.amount, 0);
    const percentTotal = settlementPercentTotal(draft);
    const outcome = runDrinkSettlement(shopId);
    const targets = [
      ...Array.from({ length: teamCount }, (_, index) => [`team-${index}`, `Team ${index + 1}`]),
      ["standalone", "Separate"]
    ];

    const orderChip = (order, from) => {
      const isOpen = settlementChipMenu === `${from}|${order.id}`;
      const orderId = escapeHtml(order.id);
      // Assigned chips take their team's colour (Separate: neutral) so they
      // stand apart from each other and from the unassigned pool.
      const color = from.startsWith("team-") ? from.slice(5) : from === "standalone" ? "sep" : "";
      return `
        <span class="settle-chip-wrap ${isOpen ? "is-open" : ""}"
          ${isOpen ? "" : `draggable="true"`} data-order-id="${orderId}" data-from="${escapeHtml(from)}">
          <button type="button" class="settle-chip ${from === "pool" ? "is-pool" : ""}"
            ${color ? `data-team-color="${color}"` : ""}
            data-action="settle-chip-menu" data-order-id="${orderId}"
            data-from="${escapeHtml(from)}" aria-expanded="${isOpen}"
            aria-haspopup="true" title="${escapeHtml(order.title)}">
            <span>${escapeHtml(order.person)}</span>
            <small class="settle-chip-item">${escapeHtml(order.label)}</small>
            <small>${formatDrinkMoney(order.amount)}</small>
          </button>
          ${isOpen ? `
            <span class="settle-chip-menu" role="menu">
              <span class="settle-chip-menu-title">${from === "pool" ? "Assign to" : "Move to"}</span>
              ${targets.filter(([id]) => id !== from).map(([id, label]) => `
                <button type="button" role="menuitem" data-action="settle-assign"
                  data-order-id="${orderId}" data-target="${id}">${label}</button>
              `).join("")}
              ${from === "pool" ? "" : `
                <button type="button" role="menuitem" class="danger" data-action="settle-assign"
                  data-order-id="${orderId}" data-target="pool">Unassign</button>
              `}
            </span>
          ` : ""}
        </span>
      `;
    };

    const guestChips = (team, index) => splitSettlementNamesLoose(team.extraMembers).map(name => `
      <span class="settle-chip is-guest" title="Did not order; shares the team's remaining cost">
        <span>${escapeHtml(name)}</span>
        <button type="button" class="settle-chip-x" data-action="settle-remove-guest"
          data-team-index="${index}" data-person="${escapeHtml(name)}"
          aria-label="Remove ${escapeHtml(name)}">✕</button>
      </span>
    `).join("");

    return `
      <div class="settle-layout">
        <section class="panel settle-setup" aria-label="Settlement setup">
          <h2 class="settle-title">Bill settlement <span class="muted">· Setup</span></h2>

          <div class="settle-block">
            <div class="settle-bill">
              <div class="settle-bill-item">
                <span>Original</span>
                <strong>${formatDrinkMoney(productTotal)}</strong>
              </div>
              <label class="settle-bill-item settle-bill-input" for="settle-fee">
                <span>+ Fee (k)</span>
                <input id="settle-fee" type="number" min="0" step="1" inputmode="numeric"
                  value="${escapeHtml(draft.fee)}">
              </label>
              <label class="settle-bill-item settle-bill-input" for="settle-discount">
                <span>− Discount (k)</span>
                <input id="settle-discount" type="number" min="0" step="1" inputmode="numeric"
                  value="${escapeHtml(draft.discount)}">
              </label>
              <div class="settle-bill-item settle-bill-final">
                <span>Final bill</span>
                <strong id="settle-final-preview">${formatDrinkMoney(
                  productTotal + (Number(draft.fee) || 0) - (Number(draft.discount) || 0)
                )}</strong>
              </div>
            </div>
          </div>

          <div class="settle-block settle-pool ${unassigned.length ? "has-people" : "is-done"}"
            data-settle-drop="pool">
            <div class="settle-block-head">
              <h3>Not assigned <span class="settle-count">${unassigned.length}</span></h3>
              <span class="settle-quick">
                ${unassigned.length ? `
                  <span class="muted small">All to</span>
                  ${targets.map(([id, label]) => `
                    <button type="button" data-action="settle-assign-all" data-target="${id}">${
                      id === "standalone" ? "Separate" : `T${Number(id.slice(5)) + 1}`
                    }</button>
                  `).join("")}
                ` : ""}
                <button type="button" data-action="settle-reset-assign"
                  ${unassigned.length === orders.length ? "disabled" : ""}
                  title="Move every order back to Not assigned">↺ Reset assign</button>
              </span>
            </div>
            <div class="settle-chips">
              ${unassigned.length
                ? unassigned.map(order => orderChip(order, "pool")).join("")
                : `<span class="settle-done">✓ Every order is assigned</span>`}
            </div>
            ${unassigned.length ? `<p class="muted small settle-hint">Click or drag an order to assign it.</p>` : ""}
          </div>

          <div class="settle-block">
            <div class="settle-block-head">
              <h3>Teams</h3>
              <div class="settle-team-count" role="radiogroup" aria-label="Number of teams">
                ${DRINK_SETTLEMENT_TEAM_CHOICES.map(count => `
                  <button type="button" role="radio" aria-checked="${count === teamCount}"
                    class="${count === teamCount ? "active" : ""}"
                    data-action="settle-team-count" data-count="${count}">${count}</button>
                `).join("")}
              </div>
              <span class="settle-sum ${percentTotal === 100 ? "ok" : "bad"}" id="settle-sum">
                Σ ${percentTotal}%${percentTotal === 100 ? " ✓" : ""}
              </span>
              <button type="button" class="settle-even" data-action="settle-even-split"
                title="Split percentages evenly">Even split</button>
            </div>
            <div class="settle-teams">
              ${draft.teams.slice(0, teamCount).map((team, index) => `
                <div class="settle-team" data-team-index="${index}" data-settle-drop="team-${index}"
                  data-team-color="${index}">
                  <div class="settle-team-head">
                    <strong>Team ${index + 1}</strong>
                    <label class="settle-pct">
                      <input id="settle-pct-${index}" type="number" min="0" max="100" step="0.01"
                        inputmode="decimal" value="${escapeHtml(team.percentage)}"
                        aria-label="Team ${index + 1} percentage">
                      <span>%</span>
                    </label>
                    <span class="muted small settle-team-meta">${
                      uniqueSettlementPeople(ordersOf(team.orderIds).map(order => order.person)).length
                        + splitSettlementNamesLoose(team.extraMembers).length
                    } member(s)</span>
                  </div>
                  <div class="settle-chips">
                    ${ordersOf(team.orderIds).map(order => orderChip(order, `team-${index}`)).join("")}
                    ${guestChips(team, index)}
                    <input class="settle-guest-input" id="settle-guest-${index}" data-team-index="${index}"
                      maxlength="60" autocomplete="off" placeholder="+ Guest (no order) ↵"
                      aria-label="Add a Team ${index + 1} member who did not order">
                  </div>
                </div>
              `).join("")}
            </div>
          </div>

          <div class="settle-block" data-settle-drop="standalone">
            <div class="settle-block-head">
              <h3>Paying separately <span class="settle-count">${draft.standaloneOrderIds.length}</span></h3>
              <span class="muted small">Orders paid by the person who ordered, outside any team.</span>
            </div>
            <div class="settle-chips">
              ${draft.standaloneOrderIds.length
                ? ordersOf(draft.standaloneOrderIds).map(order => orderChip(order, "standalone")).join("")
                : `<span class="muted small">None. Click an order above and choose "Separate".</span>`}
            </div>
          </div>

          <div class="settle-mobile-bar">
            <span>Payable <strong id="settle-mobile-total">${
              outcome.result ? formatVnd(outcome.result.roundedTotal) : "—"
            }</strong></span>
            <button type="button" data-action="settle-scroll-result">See result ↓</button>
          </div>
        </section>

        <section class="panel settle-result" id="settle-result" aria-live="polite">
          ${drinkSettlementResultMarkup(outcome)}
        </section>
      </div>
    `;
  }

  // Rounding shown to people is the rounding of each payable amount to
  // 1.000 ₫, as a signed difference (+ means people pay a little more).
  function signedVnd(amount) {
    return `${amount > 0 ? "+" : amount < 0 ? "−" : ""}${formatVnd(Math.abs(amount))}`;
  }

  function teamPayable(team) {
    return team.people.reduce((sum, person) => sum + person.roundedTotal, 0);
  }

  function drinkSettlementResultMarkup({ result, error }) {
    if (!result) {
      return `
        <div class="settle-result-head">
          <h2 class="settle-title">Result</h2>
          <button type="button" class="primary" disabled>Preview bill</button>
        </div>
        <div class="settle-status">
          <strong>Not ready yet</strong>
          <span>${escapeHtml(error)}</span>
        </div>
      `;
    }
    const line = person => `
      <details class="settle-line">
        <summary>
          <span class="settle-line-name">${escapeHtml(person.name)}${person.originalTotal ? "" : ` <em class="muted">guest</em>`}</span>
          <span class="settle-line-items" title="${escapeHtml(person.products.join(" · "))}">${person.products.length
            ? escapeHtml(person.products.join(" · "))
            : "No order"}${person.quantity ? ` ×${person.quantity}` : ""}</span>
          <strong class="settle-line-pay">${formatVnd(person.roundedTotal)}</strong>
        </summary>
        <div class="settle-line-calc">
          <span><i>Original</i>${formatVnd(person.originalTotal)}</span>
          <span><i>Allocated</i>${formatVnd(person.productCost)}</span>
          <span><i>Team difference</i>${signedVnd(person.sharedCost || 0)}</span>
          <span><i>Calculated</i>${formatVnd(person.total)}</span>
        </div>
      </details>
    `;
    const group = (title, meta, people) => `
      <section class="settle-group">
        <h3><span>${title}</span><small>${meta}</small></h3>
        ${people.map(line).join("")}
      </section>
    `;
    return `
      <div class="settle-result-head">
        <h2 class="settle-title">Result <span class="muted">· ${escapeHtml(result.shopName)}</span></h2>
        <button type="button" class="primary" data-action="preview-drink-bill"
          data-shop-id="${escapeHtml(result.shopId)}">Preview bill</button>
      </div>
      <div class="settle-hero">
        ${result.fee || result.discount ? `
          <div class="settle-hero-math">
            ${formatVnd(result.productTotal)}
            ${result.fee ? ` + ${formatVnd(result.fee)}` : ""}
            ${result.discount ? ` − ${formatVnd(result.discount)}` : ""}
          </div>
        ` : ""}
        <div class="settle-hero-row">
          <div><span>Final bill</span><strong>${formatVnd(result.finalBill)}</strong></div>
          <div><span>Payable (rounded)</span><strong class="accent">${formatVnd(result.roundedTotal)}</strong></div>
        </div>
      </div>
      <div class="settle-groups">
        ${result.privatePeople.length
          ? group("Separate", `${result.privatePeople.length} people`, result.privatePeople)
          : ""}
        ${result.teams.map(team => group(
          `Team ${team.index + 1}`,
          `${team.percentage}% · ${formatVnd(team.budget)} · ${team.people.length} people`,
          team.people
        )).join("")}
      </div>
      <details class="settle-explain">
        <summary>
          <svg class="settle-explain-icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"
            fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/>
          </svg>
          <span>How it's calculated</span>
          <span class="settle-explain-sub">fees, rounding &amp; team budgets</span>
        </summary>
        <div class="settle-explain-body">
          <p>The final bill (original + fee − discount) is allocated to each order in proportion to its
            original price. People paying separately pay their allocated orders. Each team gets its
            percentage of the remaining pool as its budget. The team's orders keep their allocated price;
            the difference between the budget and those prices is shared equally by all members, including
            guests without orders: added when the budget is higher, taken off when it is lower, but nobody
            goes below zero. A 0% team pays nothing. Each payable amount is rounded to the
            nearest 1.000 ₫ (half up), so the sum may differ slightly from the final bill.</p>
          <dl class="settle-explain-stats">
            <div><dt>Allocation ratio</dt><dd>${result.finalBill} / ${result.productTotal}
              = ${result.allocationRatio.toFixed(8)}</dd></div>
            <div><dt>Separate orders</dt><dd>${formatVnd(result.privateTotal)}</dd></div>
            <div><dt>Team pool</dt><dd>${formatVnd(result.teamPool)}</dd></div>
            <div><dt>Rounding to 1.000 ₫ (total)</dt><dd>${signedVnd(result.roundingAdjustment)}</dd></div>
            ${result.privatePeople.length ? `
              <div><dt>Rounding to 1.000 ₫ (separate)</dt><dd>${signedVnd(
                result.privatePeople.reduce((sum, person) => sum + person.roundedTotal - person.total, 0)
              )}</dd></div>
            ` : ""}
          </dl>
          ${result.teams.length ? `
            <div class="settle-explain-table-wrap">
              <table class="settle-explain-table">
                <thead><tr>
                  <th></th><th>Budget</th><th>Products</th>
                  <th title="Budget minus products, shared equally by the team's members">Difference</th>
                  <th>Payable</th>
                  <th title="Payable minus budget: each person's amount is rounded to 1.000 ₫">Rounding (1.000 ₫)</th>
                </tr></thead>
                <tbody>
                  ${result.teams.map(team => `
                    <tr>
                      <th>Team ${team.index + 1}</th>
                      <td>${formatVnd(team.budget)}</td>
                      <td>${formatVnd(team.productTotal)}</td>
                      <td>${signedVnd(team.sharedCost)}</td>
                      <td>${formatVnd(teamPayable(team))}</td>
                      <td>${signedVnd(teamPayable(team) - team.budget)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : ""}
        </div>
      </details>
    `;
  }

  // Recomputes only the result column and the small live indicators, so the
  // field being typed in keeps focus.
  function refreshDrinkSettlementLive() {
    const panel = $("#settle-result");
    if (!panel || !activeDrinkShopId) return;
    saveDrinkSettlementDrafts();
    const draft = drinkSettlementDraft(activeDrinkShopId);
    const total = settlementPercentTotal(draft);
    const sum = $("#settle-sum");
    if (sum) {
      sum.textContent = `Σ ${total}%${total === 100 ? " ✓" : ""}`;
      sum.classList.toggle("ok", total === 100);
      sum.classList.toggle("bad", total !== 100);
    }
    const original = [...settlementPeopleSummary(activeDrinkShopId).values()]
      .reduce((sumAmount, person) => sumAmount + person.amount, 0);
    const finalPreview = $("#settle-final-preview");
    if (finalPreview) {
      finalPreview.textContent = formatDrinkMoney(
        original + (Number(draft.fee) || 0) - (Number(draft.discount) || 0)
      );
    }
    const openLines = new Set($$(".settle-line[open] .settle-line-name", panel).map(el => el.textContent));
    const outcome = runDrinkSettlement(activeDrinkShopId);
    const mobileTotal = $("#settle-mobile-total");
    if (mobileTotal) {
      mobileTotal.textContent = outcome.result ? formatVnd(outcome.result.roundedTotal) : "—";
    }
    panel.innerHTML = drinkSettlementResultMarkup(outcome);
    $$(".settle-line", panel).forEach(lineEl => {
      if (openLines.has($(".settle-line-name", lineEl)?.textContent)) lineEl.open = true;
    });
  }

  function updateDrinkSettlementField(input) {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    if (input.id === "settle-fee") draft.fee = input.value;
    else if (input.id === "settle-discount") draft.discount = input.value;
    else if (input.id.startsWith("settle-pct-")) {
      draft.teams[Number(input.id.slice("settle-pct-".length))].percentage = input.value;
    } else return false;
    refreshDrinkSettlementLive();
    return true;
  }

  function assignDrinkSettlementOrder(orderId, target) {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    const id = String(orderId);
    const notThisOrder = item => String(item) !== id;
    draft.standaloneOrderIds = draft.standaloneOrderIds.filter(notThisOrder);
    draft.teams.forEach(team => { team.orderIds = team.orderIds.filter(notThisOrder); });
    if (target === "standalone") draft.standaloneOrderIds.push(id);
    else if (target.startsWith("team-")) draft.teams[Number(target.slice(5))].orderIds.push(id);
    settlementChipMenu = null;
  }

  // Drag an order chip onto Not assigned, a team or Paying separately.
  // While dragging, a bar fixed at the bottom of the screen also offers every
  // destination, so a long list never has to be scrolled to reach a team.
  function bindDrinkSettlementDrag() {
    const setup = $(".settle-setup");
    if (!setup) return;
    placeSettlementPoolMenu();
    let dragged = null;
    let dropBar = null;
    const clearZones = () => $$(".is-drop-target")
      .forEach(zone => zone.classList.remove("is-drop-target"));
    const removeDropBar = () => {
      dropBar?.remove();
      dropBar = null;
    };
    const showDropBar = from => {
      const draft = drinkSettlementDraft(activeDrinkShopId);
      const targets = [
        ...Array.from({ length: Number(draft.teamCount) }, (_, index) => [`team-${index}`, `Team ${index + 1}`, String(index)]),
        ["standalone", "Separate", "sep"],
        ["pool", "Unassign", ""]
      ].filter(([id]) => id !== from);
      document.body.insertAdjacentHTML("beforeend", `
        <div class="settle-drop-bar" aria-hidden="true">
          <span class="settle-drop-bar-label">Drop on</span>
          ${targets.map(([id, label, color]) => `
            <span class="settle-drop-bar-zone" data-settle-drop="${id}"
              ${color ? `data-team-color="${color}"` : ""}>${label}</span>
          `).join("")}
        </div>
      `);
      dropBar = document.body.lastElementChild;
      bindZoneEvents(dropBar);
    };
    const onDragOver = event => {
      if (!dragged) return;
      const zone = event.target.closest?.("[data-settle-drop]");
      if (!zone || zone.dataset.settleDrop === dragged.dataset.from) {
        clearZones();
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (!zone.classList.contains("is-drop-target")) {
        clearZones();
        zone.classList.add("is-drop-target");
      }
    };
    const onDrop = event => {
      if (!dragged) return;
      const zone = event.target.closest?.("[data-settle-drop]");
      event.preventDefault();
      const orderId = dragged.dataset.orderId;
      dragged = null;
      clearZones();
      removeDropBar();
      if (!zone) return;
      assignDrinkSettlementOrder(orderId, zone.dataset.settleDrop);
      renderApp();
    };
    function bindZoneEvents(root) {
      root.addEventListener("dragover", onDragOver);
      root.addEventListener("drop", onDrop);
    }
    bindZoneEvents(setup);
    setup.addEventListener("dragstart", event => {
      const chip = event.target.closest?.(".settle-chip-wrap[draggable='true']");
      if (!chip) return;
      dragged = chip;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", chip.dataset.orderId);
      // Changing the page inside dragstart can cancel the drag; wait a frame.
      requestAnimationFrame(() => {
        if (dragged !== chip) return;
        chip.classList.add("is-dragging");
        showDropBar(chip.dataset.from);
      });
    });
    setup.addEventListener("dragend", () => {
      dragged?.classList.remove("is-dragging");
      dragged = null;
      clearZones();
      removeDropBar();
    });
  }

  // The Not assigned list scrolls inside its own box, which would clip a chip's
  // menu; so a menu opened there is placed on the screen (fixed) under its chip,
  // and closed when the list or the page scrolls.
  function placeSettlementPoolMenu() {
    const list = $(".settle-pool .settle-chips");
    if (!list) return;
    const closeOnScroll = () => {
      if ($(".settle-chip-menu", list)) closeSettlementChipMenuDom();
    };
    list.addEventListener("scroll", closeOnScroll, { passive: true });
    const menu = $(".settle-chip-wrap.is-open .settle-chip-menu", list);
    if (!menu) return;
    const chip = menu.closest(".settle-chip-wrap");
    const box = chip.getBoundingClientRect();
    menu.classList.add("is-fixed");
    const below = box.bottom + 4;
    const fitsBelow = below + menu.offsetHeight <= window.innerHeight - 8;
    menu.style.top = `${fitsBelow ? below : Math.max(8, box.top - 4 - menu.offsetHeight)}px`;
    menu.style.left = `${Math.min(box.left, window.innerWidth - menu.offsetWidth - 8)}px`;
    window.addEventListener("scroll", closeOnScroll, { passive: true, once: true });
  }

  function closeSettlementChipMenuDom() {
    settlementChipMenu = null;
    $$(".settle-chip-wrap.is-open").forEach(wrap => {
      wrap.classList.remove("is-open");
      wrap.setAttribute("draggable", "true");
      $(".settle-chip-menu", wrap)?.remove();
      $(".settle-chip", wrap)?.setAttribute("aria-expanded", "false");
    });
  }

  function assignAllDrinkSettlementOrders(target) {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    settlementOrderSummary(activeDrinkShopId)
      .filter(order => settlementOrderAssignment(draft, order.id) === "pool")
      .forEach(order => assignDrinkSettlementOrder(order.id, target));
  }

  function setDrinkSettlementTeamCount(count) {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    if (!isDrinkSettlementTeamCount(count) || count === Number(draft.teamCount)) return;
    ensureDrinkSettlementTeams(draft, count);
    // Members of removed teams go back to "Not assigned".
    draft.teams.forEach((team, index) => {
      if (index >= count) {
        team.orderedMembers = [];
        team.orderIds = [];
        team.extraMembers = "";
      }
    });
    draft.teamCount = count;
    evenSettlementPercentages(count, draft.teams.length).forEach((value, index) => {
      draft.teams[index].percentage = value;
    });
  }

  function evenSplitDrinkSettlement() {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    evenSettlementPercentages(Number(draft.teamCount), draft.teams.length).forEach((value, index) => {
      draft.teams[index].percentage = value;
    });
  }

  function splitSettlementNamesLoose(value) {
    return String(value || "").split(/[\n,]+/).map(name => name.trim()).filter(Boolean);
  }

  function addDrinkSettlementGuest(input) {
    const index = Number(input.dataset.teamIndex);
    const name = input.value.trim();
    if (!name) return;
    const draft = drinkSettlementDraft(activeDrinkShopId);
    const existing = splitSettlementNamesLoose(draft.teams[index].extraMembers);
    if (existing.some(item => settlementPersonKey(item) === settlementPersonKey(name))) {
      throw new Error(`${name} is already in Team ${index + 1}.`);
    }
    draft.teams[index].extraMembers = [...existing, name].join("\n");
    renderApp();
    $(`#settle-guest-${index}`)?.focus();
  }

  function removeDrinkSettlementGuest(index, name) {
    const draft = drinkSettlementDraft(activeDrinkShopId);
    draft.teams[index].extraMembers = splitSettlementNamesLoose(draft.teams[index].extraMembers)
      .filter(item => settlementPersonKey(item) !== settlementPersonKey(name))
      .join("\n");
  }

  // Takes "reduction" off a list of amounts in equal parts without taking
  // any amount below zero. Amounts too small for an equal part go to zero,
  // and what they could not absorb is shared by the others, again equally;
  // leftover đồng go one each to the first amounts listed that can take
  // them. Returns how much is taken from each amount.
  function spreadDrinkReduction(amounts, reduction) {
    const total = amounts.reduce((sum, amount) => sum + amount, 0);
    if (!Number.isSafeInteger(reduction) || reduction < 0 || reduction > total) {
      throw new Error("A team's discount cannot be larger than what its members ordered.");
    }
    const cuts = amounts.map(() => 0);
    let left = reduction;
    let open = amounts.map((_, index) => index);
    for (;;) {
      // An amount at or below an equal part of what is left is taken whole.
      const used = open.filter(index => amounts[index] * open.length <= left);
      if (!used.length || !left) break;
      used.forEach(index => {
        cuts[index] = amounts[index];
        left -= amounts[index];
      });
      open = open.filter(index => !used.includes(index));
    }
    if (left) {
      // Every open amount is above an equal part, so it can take one more đồng.
      const parts = allocateDrinkAmount(left, open.map(() => 1));
      open.forEach((index, position) => { cuts[index] = parts[position]; });
    }
    return cuts;
  }

  // Splits one shop's bill. Money is in whole đồng (menu prices are thousands).
  //
  //   A  original total: sum of quantity × unit price of every order
  //   B  final bill: A + fee − discount
  //   newprice   each order's share of B, in proportion to its original price
  //   separate   people paying their own orders pay exactly their newprice
  //   C  shared fund: B − everything paid separately
  //   team j     budget = C × percent_j
  //              its orders keep their newprice
  //              difference = budget − sum of its orders' newprices, split
  //              equally among all its members (members without orders
  //              included): added if positive, taken off if negative, but
  //              nobody goes below zero
  //   person     pays the newprices of their orders + their part of the
  //              difference
  //
  // Every step is rounded to whole đồng with deterministic largest-remainder
  // allocation, so the people's totals add up to B exactly. Each person's
  // payable amount is then rounded to 1.000 ₫ for collection.
  function calculateDrinkSettlement(shopId, draft) {
    const drinkShop = state.drink_shop;
    const shop = drinkShop.shops.find(item => item.id === shopId);
    if (!shop) throw new Error("Shop was not found.");
    const teamCount = Number(draft.teamCount);
    if (!Number.isSafeInteger(teamCount) || teamCount < 0) {
      throw new Error("The number of teams must be a whole number.");
    }
    if (!Array.isArray(draft.teams) || draft.teams.length < teamCount) {
      throw new Error("Settings are missing for some teams.");
    }
    const orderLines = drinkShop.orders
      .filter(order => order.shop_id === shopId)
      .map(order => {
        const quantity = Number(order.quantity);
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
          throw new Error(`The order quantity for ${order.person} must be a positive whole number.`);
        }
        const menu = new Map(shop.menu.map(item => [item.id, item]));
        const drink = menu.get(order.item_id);
        if (!drink) throw new Error(`Menu item for ${order.person} was not found.`);
        const toppings = order.topping_ids.map(id => {
          const item = menu.get(id);
          if (!item) throw new Error(`A topping for ${order.person} was not found.`);
          return item;
        });
        const drinkPrice = drink.prices[order.size];
        const toppingPrices = toppings.map(item => item.prices.S ?? item.prices.M ?? item.prices.L);
        if (![drinkPrice, ...toppingPrices].every(price => (
          Number.isSafeInteger(price) && price >= 0
        ))) {
          throw new Error(`The product price for ${order.person} must be a non-negative whole number.`);
        }
        const unitPrice = drinkPrice + toppingPrices.reduce((sum, price) => sum + price, 0);
        if (!Number.isSafeInteger(unitPrice)) {
          throw new Error(`The product price for ${order.person} is too large to calculate safely.`);
        }
        const amountBigInt = BigInt(unitPrice) * BigInt(quantity) * 1000n;
        if (amountBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw new Error(`The order total for ${order.person} is too large to calculate safely.`);
        }
        const amount = Number(amountBigInt);
        const person = String(order.person).trim();
        if (!person) throw new Error("Every order must have a person's name.");
        return {
          id: order.id,
          person,
          product: `${drink.name}${drink.category === "topping" ? "" : ` (${order.size})`}${toppings.length
            ? ` + ${toppings.map(item => item.name).join(", ")}`
            : ""}`,
          quantity,
          note: drinkOrderNoteText(order.note),
          amount
        };
      });
    const productTotal = orderLines.reduce((sum, line) => sum + line.amount, 0);
    if (!Number.isSafeInteger(productTotal)) {
      throw new Error("Product total is too large to calculate safely.");
    }
    if (productTotal <= 0) {
      throw new Error("The original product total must be greater than zero for proportional allocation.");
    }
    const feeInput = Number(draft.fee);
    const discountInput = Number(draft.discount);
    if (!Number.isSafeInteger(feeInput) || feeInput < 0
      || !Number.isSafeInteger(feeInput * 1000)) {
      throw new Error("Additional fees must be a non-negative whole number of thousands of đồng.");
    }
    if (!Number.isSafeInteger(discountInput) || discountInput < 0
      || !Number.isSafeInteger(discountInput * 1000)) {
      throw new Error("Discount must be a non-negative whole number of thousands of đồng.");
    }
    const fee = feeInput * 1000;
    const discount = discountInput * 1000;
    const totalWithFees = productTotal + fee;
    if (!Number.isSafeInteger(totalWithFees)) {
      throw new Error("Total with fees is too large to calculate safely.");
    }
    if (discount > totalWithFees) {
      throw new Error("Discount cannot be greater than B (total with fees).");
    }
    const byOrder = Array.isArray(draft.standaloneOrderIds);
    const teams = draft.teams.slice(0, teamCount).map((team, index) => {
      const percentage = Number(team.percentage);
      const percentagePoints = Math.round(percentage * 100);
      if (String(team.percentage ?? "").trim() === ""
        || !Number.isFinite(percentage) || percentage < 0 || percentage > 100
        || !Number.isSafeInteger(percentagePoints)
        // Tolerance, not ===: in floating point 33.34 * 100 is 3333.9999999999995.
        || Math.abs(percentagePoints - percentage * 100) > 1e-6) {
        throw new Error(`Team ${index + 1} percentage must be from 0 to 100 with at most 2 decimal places.`);
      }
      const extraMembers = splitSettlementNames(team.extraMembers);
      const orderedNames = new Set(orderLines.map(line => line.person.toLocaleLowerCase("vi")));
      const extraWhoOrdered = extraMembers.find(
        name => orderedNames.has(name.toLocaleLowerCase("vi"))
      );
      if (extraWhoOrdered) {
        throw new Error(
          `${extraWhoOrdered} already ordered, so they cannot be listed under members who did not order (Team ${index + 1}).`
        );
      }
      // Per-order mode: ordered members come from the orders assigned to the team.
      const members = byOrder ? [] : [...team.orderedMembers, ...extraMembers];
      if (!byOrder && !members.length) {
        throw new Error(`Team ${index + 1} has no members. Every team needs at least one member.`);
      }
      return { index, percentage, percentagePoints, members, extraMembers };
    });
    if (teams.length && teams.reduce((sum, team) => sum + team.percentagePoints, 0) !== 10000) {
      throw new Error("Team percentages must total exactly 100%.");
    }

    // Each order line goes to a team index or to "standalone". In per-order
    // mode (draft.standaloneOrderIds present) a person's orders can go to
    // different places; otherwise all of a person's orders follow the person.
    const lineAssignments = new Array(orderLines.length);
    let standaloneNames;
    if (byOrder) {
      const lineIndexById = new Map(orderLines.map((line, lineIndex) => [String(line.id), lineIndex]));
      const assignOrder = (id, assignment) => {
        const lineIndex = lineIndexById.get(String(id));
        if (lineIndex === undefined) return;
        if (lineAssignments[lineIndex] !== undefined) {
          throw new Error(`An order of ${orderLines[lineIndex].person} is assigned more than once.`);
        }
        lineAssignments[lineIndex] = assignment;
      };
      teams.forEach(team => (draft.teams[team.index].orderIds || [])
        .forEach(id => assignOrder(id, team.index)));
      draft.standaloneOrderIds.forEach(id => assignOrder(id, "standalone"));
      orderLines.forEach((line, lineIndex) => {
        if (lineAssignments[lineIndex] === undefined) {
          throw new Error(`Assign ${line.person}'s order (${line.product}) to a team or to separate orders.`);
        }
      });
      const peopleFor = assignment => uniqueSettlementPeople(
        orderLines.filter((_, lineIndex) => lineAssignments[lineIndex] === assignment)
          .map(line => line.person)
      );
      const guests = new Set();
      teams.forEach(team => {
        team.extraMembers.forEach(name => {
          const key = name.toLocaleLowerCase("vi");
          if (guests.has(key)) throw new Error(`${name} is listed more than once in the settlement setup.`);
          guests.add(key);
        });
        team.members = [...peopleFor(team.index), ...team.extraMembers];
        if (!team.members.length) {
          throw new Error(`Team ${team.index + 1} has no members. Every team needs at least one member.`);
        }
      });
      standaloneNames = peopleFor("standalone");
    } else {
      standaloneNames = [
        ...draft.standaloneOrderedPeople,
        ...splitSettlementNames(draft.standalonePeople)
      ];
      const assignedPeople = new Map();
      const registerPerson = (name, assignment) => {
        const key = name.toLocaleLowerCase("vi");
        if (assignedPeople.has(key)) {
          throw new Error(`${name} is listed more than once in the settlement setup.`);
        }
        assignedPeople.set(key, { name, assignment });
      };
      teams.forEach(team => team.members.forEach(name => registerPerson(name, team.index)));
      standaloneNames.forEach(name => registerPerson(name, "standalone"));
      const orderedKeys = new Set(orderLines.map(line => line.person.toLocaleLowerCase("vi")));
      orderLines.forEach((line, lineIndex) => {
        const assigned = assignedPeople.get(line.person.toLocaleLowerCase("vi"));
        if (!assigned) throw new Error(`Assign ${line.person} to a team or to separate orders.`);
        lineAssignments[lineIndex] = assigned.assignment;
      });
      for (const name of standaloneNames) {
        if (!orderedKeys.has(name.toLocaleLowerCase("vi"))) {
          throw new Error(`${name} has no order to pay separately.`);
        }
      }
    }

    // Steps 1–3: B, and each order's newprice. B is split over every order,
    // separate ones included, by original price; the newprices add up to B.
    const finalBill = totalWithFees - discount;
    const newPrices = allocateDrinkRatioAmounts(
      orderLines.map(line => line.amount),
      finalBill,
      productTotal,
      finalBill
    );

    // Step 4: separate payments and the shared fund C. A separate payer pays
    // exactly the newprice of the orders they pay separately.
    const separateOrders = new Map();
    orderLines.forEach((line, lineIndex) => {
      if (lineAssignments[lineIndex] !== "standalone") return;
      const key = line.person.toLocaleLowerCase("vi");
      const entry = separateOrders.get(key)
        || { amount: 0, newPrice: 0, quantity: 0, products: [] };
      entry.amount += line.amount;
      entry.newPrice += newPrices[lineIndex];
      entry.quantity += line.quantity;
      entry.products.push(line.product);
      separateOrders.set(key, entry);
    });
    const privatePeople = standaloneNames.map(name => {
      const person = separateOrders.get(name.toLocaleLowerCase("vi"));
      return {
        name,
        quantity: person.quantity,
        products: person.products,
        originalTotal: person.amount,
        productCost: person.newPrice,
        total: person.newPrice,
        roundedTotal: roundDrinkBillToThousands(person.newPrice)
      };
    });
    const privateOriginalTotal = privatePeople.reduce((sum, person) => sum + person.originalTotal, 0);
    const privateTotal = privatePeople.reduce((sum, person) => sum + person.total, 0);
    const teamPool = finalBill - privateTotal;
    const sharedLineCount = lineAssignments.filter(assignment => assignment !== "standalone").length;
    if (!teams.length && (sharedLineCount || teamPool)) {
      throw new Error("Add at least one team to share the orders that are not paid separately.");
    }

    // Steps 5–8, for every team. Budgets split C by percentage (they add up
    // to C). The team's orders keep their newprice. The difference between
    // the budget and what its orders cost is shared equally by all its
    // members, those without orders included: added when the budget is
    // larger, taken off when it is smaller, but never below zero (see
    // spreadDrinkReduction).
    const teamBudgets = allocateDrinkAmount(
      teamPool,
      teams.map(team => team.percentagePoints)
    );
    const teamBudgetAdjustments = teams.map((team, index) => (
      teamBudgets[index] - floorDrinkRatio(teamPool, team.percentagePoints, 10000)
    ));
    const settledTeams = teams.map((team, index) => {
      const budget = teamBudgets[index];
      const lineIndexes = orderLines
        .map((_, lineIndex) => lineIndex)
        .filter(lineIndex => lineAssignments[lineIndex] === team.index);
      const teamLines = lineIndexes.map(lineIndex => orderLines[lineIndex]);
      const memberProductTotals = new Map();
      lineIndexes.forEach(lineIndex => {
        const key = orderLines[lineIndex].person.toLocaleLowerCase("vi");
        memberProductTotals.set(key, (memberProductTotals.get(key) || 0) + newPrices[lineIndex]);
      });
      const orderTotal = lineIndexes.reduce((sum, lineIndex) => sum + newPrices[lineIndex], 0);
      const memberOrderTotals = team.members.map(name => (
        memberProductTotals.get(name.toLocaleLowerCase("vi")) || 0
      ));
      const difference = budget - orderTotal;
      // Leftover đồng go one each to the first members listed.
      const memberShares = difference >= 0
        ? allocateDrinkAmount(difference, team.members.map(() => 1))
        : spreadDrinkReduction(memberOrderTotals, -difference).map(cut => (cut ? -cut : 0));
      const orderPeople = new Map(teamLines.reduce((entries, line) => {
        const key = line.person.toLocaleLowerCase("vi");
        const person = entries.get(key) || {
          name: line.person,
          originalTotal: 0,
          quantity: 0,
          products: []
        };
        person.originalTotal += line.amount;
        person.quantity += line.quantity;
        person.products.push(line.product);
        entries.set(key, person);
        return entries;
      }, new Map()));
      const people = team.members.map((name, memberIndex) => {
        const orderedPerson = orderPeople.get(name.toLocaleLowerCase("vi"));
        const productCost = memberOrderTotals[memberIndex];
        const memberShare = memberShares[memberIndex];
        return {
          name,
          originalTotal: orderedPerson?.originalTotal || 0,
          quantity: orderedPerson?.quantity || 0,
          products: orderedPerson?.products || [],
          productCost,
          sharedCost: memberShare,
          total: productCost + memberShare,
          roundedTotal: roundDrinkBillToThousands(productCost + memberShare)
        };
      });
      if (people.reduce((sum, person) => sum + person.total, 0) !== budget
        || people.some(person => person.total < 0)) {
        throw new Error(`Team ${index + 1} allocations do not reconcile to its budget.`);
      }
      return {
        index,
        percentage: team.percentage,
        budget,
        adjustedOrderTotal: orderTotal,
        productTotal: orderTotal,
        sharedCost: difference,
        budgetRoundingAdjustment: teamBudgetAdjustments[index],
        productRoundingAdjustment: 0,
        memberShareRemainder: difference > 0 ? difference % (team.members.length || 1) : 0,
        people
      };
    });

    // Step 9 and the checks: every đồng of B is paid by someone, once.
    if (newPrices.reduce((sum, amount) => sum + amount, 0) !== finalBill
      || privateTotal + teamPool !== finalBill
      || teamBudgets.reduce((sum, amount) => sum + amount, 0) !== teamPool
      || settledTeams.reduce((sum, team) => sum + team.productTotal + team.sharedCost, 0) !== teamPool) {
      throw new Error("The bill split does not reconcile to the final bill.");
    }
    const settledTotal = privateTotal
      + settledTeams.reduce(
        (sum, team) => sum + team.people.reduce((memberSum, person) => memberSum + person.total, 0),
        0
      );
    if (settledTotal !== finalBill) {
      throw new Error("The consolidated person totals do not reconcile to the final bill.");
    }
    const roundedTotal = privatePeople.reduce((sum, person) => sum + person.roundedTotal, 0)
      + settledTeams.reduce(
        (sum, team) => sum + team.people.reduce(
          (memberSum, person) => memberSum + person.roundedTotal,
          0
        ),
        0
      );
    if (!Number.isSafeInteger(roundedTotal)) {
      throw new Error("Total payable after rounding is too large to calculate safely.");
    }

    return {
      shopId,
      shopName: shop.name,
      productTotal,
      fee,
      totalWithFees,
      discount,
      finalBill,
      allocationRatio: finalBill / productTotal,
      orders: orderLines.map((line, lineIndex) => ({
        id: line.id,
        person: line.person,
        product: line.product,
        quantity: line.quantity,
        note: line.note,
        originalTotal: line.amount,
        newPrice: newPrices[lineIndex],
        assignment: lineAssignments[lineIndex]
      })),
      privateTotal,
      privateRoundingAdjustment: privateTotal
        - floorDrinkRatio(privateOriginalTotal, finalBill, productTotal),
      teamPool,
      settledTotal,
      roundedTotal,
      roundingAdjustment: roundedTotal - finalBill,
      privatePeople,
      teams: settledTeams
    };
  }

  // Bill headings can be renamed. Kept in this browser; an empty field uses
  // the default text.
  const DRINK_BILL_DEFAULT_HEADINGS = {
    individual: "Individual orders",
    team: number => `Team ${number}`
  };
  const DRINK_BILL_HEADINGS_KEY = "power-ranking-drink-bill-headings";
  let drinkBillHeadingSettings = null;

  function drinkBillHeadingSettingsGet() {
    if (!drinkBillHeadingSettings) {
      drinkBillHeadingSettings = { individual: "", teams: ["", "", "", ""] };
      try {
        const saved = JSON.parse(localStorage.getItem(DRINK_BILL_HEADINGS_KEY) || "null");
        if (saved && typeof saved === "object") {
          if (typeof saved.individual === "string") drinkBillHeadingSettings.individual = saved.individual;
          if (Array.isArray(saved.teams)) {
            saved.teams.slice(0, 4).forEach((value, index) => {
              if (typeof value === "string") drinkBillHeadingSettings.teams[index] = value;
            });
          }
        }
      } catch {
        // Unreadable saved headings: keep the defaults.
      }
    }
    return drinkBillHeadingSettings;
  }

  function saveDrinkBillHeadingSettings() {
    try {
      localStorage.setItem(DRINK_BILL_HEADINGS_KEY, JSON.stringify(drinkBillHeadingSettingsGet()));
    } catch {
      // Storage blocked: the headings still apply to this page.
    }
  }

  // Resolved heading texts: { individual, teams: [4 strings] }.
  function drinkBillLabels(settings = { individual: "", teams: [] }) {
    const preset = DRINK_BILL_DEFAULT_HEADINGS;
    return {
      individual: settings.individual?.trim() || preset.individual,
      teams: [0, 1, 2, 3].map(index => settings.teams?.[index]?.trim() || preset.team(index + 1))
    };
  }

  // The bill's groups: separate orders first, then each team that pays
  // something (a team with nothing to pay is left out of the bill).
  // Someone who appears in several groups is listed once, with the sum of
  // their amounts: in the lowest-numbered team they belong to, or under
  // individual orders only when they are in no team.
  // What a person ordered, for the bill's detail lines. Orders paid
  // separately show what is paid for them (their price after fee and
  // discount, in whole thousands); team orders show the menu price, since the team split
  // changes what they cost. Identical orders (same item, size, toppings,
  // note, and paid the same way) are merged into one line with their
  // quantity.
  function drinkBillOrderDetails(orders, name) {
    const key = String(name).trim().toLocaleLowerCase("vi");
    const lines = new Map();
    let count = 0;
    (orders || []).forEach(order => {
      if (String(order.person).trim().toLocaleLowerCase("vi") !== key) return;
      count += 1;
      const note = drinkOrderNoteText(order.note);
      const separate = order.assignment === "standalone";
      const lineKey = `${separate ? "separate" : "team"}|${order.product}|${note.toLocaleLowerCase("vi")}`;
      const line = lines.get(lineKey)
        || { product: order.product, note, separate, quantity: 0, amount: 0 };
      line.quantity += Number(order.quantity) || 0;
      line.amount += Number(separate ? order.newPrice : order.originalTotal) || 0;
      lines.set(lineKey, line);
    });
    const list = [...lines.values()];
    // Separate lines are shown in whole thousands, like the amounts people
    // pay. They are rounded together (largest remainder) so they still add
    // up to the person's rounded separate total.
    const separateLines = list.filter(line => line.separate);
    const separateTotal = separateLines.reduce((sum, line) => sum + line.amount, 0);
    const thousands = allocateDrinkAmount(
      roundDrinkBillToThousands(separateTotal) / 1000,
      separateLines.map(line => line.amount)
    );
    separateLines.forEach((line, index) => { line.amount = thousands[index] * 1000; });
    // Someone with both kinds sees which lines they pay separately.
    const mixed = list.some(line => line.separate) && list.some(line => !line.separate);
    list.forEach(line => { line.marked = mixed && line.separate; });
    return { count, lines: list };
  }

  function drinkBillDetailLabel(line) {
    return `${line.product}${line.quantity > 1 ? ` ×${line.quantity}` : ""}${line.note ? ` (${line.note})` : ""}${line.marked ? " · separate" : ""}`;
  }

  // The note under the bill says what the detail prices are.
  function drinkBillItemsNote(sections) {
    const lines = sections.flatMap(section => section.people.flatMap(person => person.items));
    const notes = [];
    if (lines.some(line => line.separate)) {
      notes.push("Separate order prices include fee and discount.");
    }
    if (lines.some(line => !line.separate)) {
      notes.push("Team order prices are menu prices, before fee, discount and team split.");
    }
    return notes.join(" ");
  }

  function drinkBillPreviewSections(result, labels = drinkBillLabels()) {
    const sections = [];
    const teamLabel = index => labels.teams[index] || DRINK_BILL_DEFAULT_HEADINGS.team(index + 1);
    const payable = people => people.reduce((sum, person) => sum + (person.roundedTotal || 0), 0);
    const teams = [...result.teams].sort((a, b) => a.index - b.index);
    const keyOf = person => String(person.name).trim().toLocaleLowerCase("vi");
    const home = new Map();
    teams.forEach(team => team.people.forEach(person => {
      if (!home.has(keyOf(person))) home.set(keyOf(person), team.index);
    }));
    result.privatePeople.forEach(person => {
      if (!home.has(keyOf(person))) home.set(keyOf(person), "individual");
    });
    const groups = new Map([["individual", new Map()], ...teams.map(team => [team.index, new Map()])]);
    const add = (person, label) => {
      const group = groups.get(home.get(keyOf(person)));
      const entry = group.get(keyOf(person)) || { name: person.name, roundedTotal: 0, parts: [] };
      entry.roundedTotal += person.roundedTotal || 0;
      entry.parts.push({ label, amount: person.roundedTotal || 0 });
      group.set(keyOf(person), entry);
    };
    teams.forEach(team => team.people.forEach(person => add(person, teamLabel(team.index))));
    result.privatePeople.forEach(person => add(person, labels.individual));
    // People who pay nothing are left off the bill, and so are 0 parts of
    // someone's breakdown.
    const paying = group => [...group.values()]
      .filter(person => person.roundedTotal > 0)
      .map(person => ({ ...person, parts: person.parts.filter(part => part.amount > 0) }));
    const individual = paying(groups.get("individual"));
    if (individual.length) {
      sections.push({
        key: "individual", title: labels.individual, people: individual, total: payable(individual)
      });
    }
    teams.forEach(team => {
      const people = paying(groups.get(team.index));
      if (!people.length) return;
      sections.push({
        key: `team-${team.index}`,
        title: teamLabel(team.index),
        percentage: team.percentage,
        people,
        total: payable(people)
      });
    });
    // Numbering (for the prefix) runs across the whole bill. Someone with
    // more than one order also gets the list of what they ordered.
    let number = 0;
    sections.forEach(section => section.people.forEach(person => {
      person.number = ++number;
      const details = drinkBillOrderDetails(result.orders, person.name);
      person.items = details.count > 1 ? details.lines : [];
    }));
    return sections;
  }


  function buildDrinkBillPreviewMarkdown(result, prefix = "", labels = drinkBillLabels()) {
    const amount = value => Number(value).toLocaleString("vi-VN");
    const sections = drinkBillPreviewSections(result, labels);
    const itemsNote = drinkBillItemsNote(sections);
    return sections.map(section => [
      `### ${escapeDrinkBillMarkdown(section.title)}${section.percentage !== undefined ? `: ${section.percentage}%` : ""}`,
      ...section.people.map(person => {
        const identifier = prefix ? `${escapeDrinkBillMarkdown(prefix)}${person.number} - ` : "";
        // A person merged from several groups shows where the total comes from.
        const breakdown = person.parts.length > 1
          ? ` (${person.parts.map(part => `${escapeDrinkBillMarkdown(part.label)}: ${amount(part.amount)}`).join(" + ")})`
          : "";
        const items = person.items.map(line => (
          `\n    - ${escapeDrinkBillInline(drinkBillDetailLabel(line))}: ${amount(line.amount)}`
        )).join("");
        return `+ ${identifier}${escapeDrinkBillMarkdown(person.name)} - **${formatVnd(person.roundedTotal)}**${breakdown}${items}`;
      })
    ].join("\n")).concat(itemsNote ? [`_${itemsNote}_`] : []).join("\n\n");
  }

  // On screen: the same content as the Markdown, drawn directly (bold amount,
  // muted breakdown), with each group's %, people and total in its heading.
  function drinkBillPreviewHtml(result, prefix = "") {
    const amount = value => Number(value).toLocaleString("vi-VN");
    const labels = drinkBillLabels(drinkBillHeadingSettingsGet());
    const sections = drinkBillPreviewSections(result, labels);
    const itemsNote = drinkBillItemsNote(sections);
    return sections.map(section => `
      <section class="drink-bill-group">
        <h3>
          <button type="button" class="drink-bill-heading-btn" data-action="edit-bill-heading"
            data-heading="${section.key}" title="Rename this heading">
            <span class="drink-bill-heading-text">${escapeHtml(section.title)}</span>
            <span class="drink-bill-heading-pencil" aria-hidden="true">✎</span>
          </button>
          <small>${section.percentage !== undefined ? `${escapeHtml(section.percentage)}% · ` : ""}${
            section.people.length} people · <strong>${formatVnd(section.total)}</strong></small>
        </h3>
        <ul>
          ${section.people.map(person => `
            <li>${prefix ? `${escapeHtml(prefix)}${person.number} - ` : ""}${escapeHtml(person.name)}
              - <strong>${formatVnd(person.roundedTotal)}</strong>${person.parts.length > 1
                ? ` <span class="drink-bill-breakdown">(${person.parts.map(part => (
                  `${escapeHtml(part.label)}: ${amount(part.amount)}`
                )).join(" + ")})</span>`
                : ""}${person.items.length ? `
                <ul class="drink-bill-items">
                  ${person.items.map(line => `
                    <li>${escapeHtml(drinkBillDetailLabel(line))}: ${amount(line.amount)}</li>
                  `).join("")}
                </ul>` : ""}</li>
          `).join("")}
        </ul>
      </section>
    `).join("") + (itemsNote ? `<p class="drink-bill-items-note">${escapeHtml(itemsNote)}</p>` : "");
  }

  function drinkBillPreviewSummary(result) {
    const sections = drinkBillPreviewSections(result);
    const people = sections.reduce((sum, section) => sum + section.people.length, 0);
    const total = sections.reduce((sum, section) => sum + section.total, 0);
    return `${people} people · <strong>${formatVnd(total)}</strong>`;
  }

  // Click a group heading in the preview to rename it in place.
  // Enter or leaving the field saves; Esc cancels; an empty name restores the default.
  function startEditDrinkBillHeading(button) {
    const key = button.dataset.heading;
    const settings = drinkBillHeadingSettingsGet();
    const index = key.startsWith("team-") ? Number(key.slice(5)) : -1;
    const fallback = index >= 0
      ? DRINK_BILL_DEFAULT_HEADINGS.team(index + 1)
      : DRINK_BILL_DEFAULT_HEADINGS.individual;
    const input = document.createElement("input");
    input.type = "text";
    input.className = "drink-bill-heading-edit";
    input.maxLength = 40;
    input.autocomplete = "off";
    input.placeholder = fallback;
    input.value = $(".drink-bill-heading-text", button)?.textContent || fallback;
    input.setAttribute("aria-label", "Heading name");
    button.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = save => {
      if (done) return;
      done = true;
      if (save) {
        const value = input.value.trim();
        const stored = value === fallback ? "" : value;
        if (index >= 0) settings.teams[index] = stored;
        else settings.individual = stored;
        saveDrinkBillHeadingSettings();
      }
      updateDrinkBillPreview();
    };
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      } else if (event.key === "Escape") {
        // Keep the dialog open: its cancel handler checks for this field,
        // so remove the field only after that has run.
        event.preventDefault();
        setTimeout(() => finish(false), 0);
      }
    });
    input.addEventListener("blur", () => finish(true));
  }

  // For text inside a detail line: only what would change the formatting
  // mid-line is escaped, so (M), + and . stay readable when the bill is
  // pasted into a chat that shows Markdown as plain text.
  function escapeDrinkBillInline(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/([`*_\[\]])/g, "\\$1")
      .replace(/[\r\n]+/g, " ");
  }

  function escapeDrinkBillMarkdown(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/([`*_{}\[\]()#+.!|>])/g, "\\$1")
      .replace(/[\r\n]+/g, " ");
  }

  function openDrinkBillPreview(shopId) {
    const result = drinkSettlementResults.get(shopId);
    if (!result) throw new Error("Calculate the bill before opening its preview.");
    const existingPreview = $("#drink-bill-preview-dialog");
    if (existingPreview) existingPreview.remove();
    document.body.insertAdjacentHTML("beforeend", `
      <dialog class="drink-bill-preview-dialog" id="drink-bill-preview-dialog"
        aria-labelledby="drink-bill-preview-title">
        <div class="drink-bill-preview-content">
          <div class="drink-bill-preview-head">
            <h2 id="drink-bill-preview-title">Bill preview · ${escapeHtml(result.shopName)}</h2>
            <button type="button" class="drink-bill-preview-close"
              data-action="close-drink-bill-preview" aria-label="Close bill preview">✕</button>
          </div>
          <div class="drink-bill-preview-tools">
            <label for="drink-bill-preview-prefix">Prefix</label>
            <input id="drink-bill-preview-prefix" type="text" maxlength="40"
              placeholder="Yyy (optional)" autocomplete="off">
            <span class="drink-bill-preview-summary">${drinkBillPreviewSummary(result)}</span>
          </div>
          <div class="export-preview drink-bill-preview-body" id="drink-bill-markdown-preview">
            ${drinkBillPreviewHtml(result, "")}
          </div>
          <div class="drink-bill-preview-foot">
            <p class="drink-bill-preview-copy-status" id="drink-bill-preview-copy-status"
              role="status" aria-live="polite"></p>
            <button type="button" class="primary" data-action="copy-drink-bill-preview"
              data-shop-id="${escapeHtml(shopId)}">Copy Markdown</button>
          </div>
        </div>
      </dialog>
    `);
    const dialog = $("#drink-bill-preview-dialog");
    // Esc while renaming a heading cancels the rename, not the dialog.
    dialog.addEventListener("cancel", event => {
      if ($(".drink-bill-heading-edit", dialog)) event.preventDefault();
    });
    dialog.showModal();
  }

  function updateDrinkBillPreview() {
    const result = drinkSettlementResults.get(
      $("[data-action='copy-drink-bill-preview']")?.dataset.shopId
    );
    const preview = $("#drink-bill-markdown-preview");
    if (!result || !preview) return;
    const prefix = $("#drink-bill-preview-prefix").value;
    preview.innerHTML = drinkBillPreviewHtml(result, prefix);
  }

  async function copyDrinkBillPreview(button) {
    const status = $("#drink-bill-preview-copy-status");
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      const result = drinkSettlementResults.get(button.dataset.shopId);
      if (!result) throw new Error("The calculated bill is no longer available.");
      const prefix = $("#drink-bill-preview-prefix")?.value || "";
      await navigator.clipboard.writeText(buildDrinkBillPreviewMarkdown(
        result, prefix, drinkBillLabels(drinkBillHeadingSettingsGet())
      ));
      status.textContent = "Markdown copied.";
    } catch (error) {
      status.textContent = `Copy failed: ${error.message} Select the preview text and copy it manually.`;
    }
  }

  function closeDrinkBillPreview() {
    $("#drink-bill-preview-dialog")?.close();
    $("#drink-bill-preview-dialog")?.remove();
  }

  function roundDrinkBillToThousands(amount) {
    const rounded = (BigInt(amount) + 500n) / 1000n * 1000n;
    if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("A person's rounded bill is too large to calculate safely.");
    }
    return Number(rounded);
  }

  function roundDrinkRatio(amount, numerator, denominator) {
    const divisor = BigInt(denominator);
    if (divisor <= 0n) throw new Error("Proportional allocation requires a positive original bill.");
    const product = BigInt(amount) * BigInt(numerator);
    return Number((product * 2n + divisor) / (divisor * 2n));
  }

  function floorDrinkRatio(amount, numerator, denominator) {
    const divisor = BigInt(denominator);
    if (divisor <= 0n) throw new Error("Proportional allocation requires a positive original bill.");
    return Number(BigInt(amount) * BigInt(numerator) / divisor);
  }

  function allocateDrinkRatioAmounts(amounts, numerator, denominator, target) {
    const divisor = BigInt(denominator);
    if (divisor <= 0n) throw new Error("Proportional allocation requires a positive original bill.");
    const numeratorValue = BigInt(numerator);
    const portions = amounts.map(amount => BigInt(amount) * numeratorValue);
    const allocations = portions.map(portion => portion / divisor);
    let remaining = BigInt(target) - allocations.reduce((sum, amount) => sum + amount, 0n);
    const remainderOrder = portions
      .map((portion, index) => ({ index, remainder: portion % divisor }))
      .sort((left, right) => left.remainder > right.remainder ? -1
        : left.remainder < right.remainder ? 1
          : left.index - right.index);
    if (remaining < 0n || remaining > BigInt(amounts.length)) {
      throw new Error("Proportional allocation rounding could not be reconciled.");
    }
    for (let index = 0; index < Number(remaining); index += 1) {
      allocations[remainderOrder[index].index] += 1n;
    }
    return allocations.map(Number);
  }

  function splitSettlementNames(value) {
    const names = String(value || "")
      .split(/[\n,]+/)
      .map(name => name.trim())
      .filter(Boolean);
    const seen = new Set();
    for (const name of names) {
      const key = name.toLocaleLowerCase("vi");
      if (seen.has(key)) throw new Error(`${name} appears more than once in the same list.`);
      seen.add(key);
    }
    return names;
  }

  function settlementPersonKey(name) {
    return String(name).trim().toLocaleLowerCase("vi");
  }

  function uniqueSettlementPeople(names) {
    const people = new Map();
    names.forEach(name => {
      const trimmed = String(name).trim();
      const key = settlementPersonKey(trimmed);
      if (key && !people.has(key)) people.set(key, trimmed);
    });
    return [...people.values()];
  }

  function allocateDrinkAmount(total, weights) {
    const totalAmount = BigInt(total);
    const integerWeights = weights.map(weight => BigInt(weight));
    const weightTotal = integerWeights.reduce((sum, weight) => sum + weight, 0n);
    if (totalAmount === 0n || weightTotal === 0n) return weights.map(() => 0);
    const portions = integerWeights.map(weight => totalAmount * weight);
    const allocations = portions.map(portion => portion / weightTotal);
    let remaining = totalAmount - allocations.reduce((sum, amount) => sum + amount, 0n);
    const remainderOrder = weights
      .map((weight, index) => ({
        index,
        remainder: portions[index] % weightTotal
      }))
      .sort((left, right) => left.remainder > right.remainder ? -1
        : left.remainder < right.remainder ? 1
          : left.index - right.index);
    for (let index = 0; index < Number(remaining); index += 1) {
      allocations[remainderOrder[index].index] += 1n;
    }
    return allocations.map(Number);
  }

  // Order-independent: the editor shows items grouped by type, which can differ
  // from the saved order, and that alone is not an edit.
  function drinkMenuSignature(menu) {
    return JSON.stringify(menu.filter(item => !item._removed).map(item => [
      item.id,
      String(item.name || "").trim(),
      item.category,
      ["S", "M", "L"].map(size => item.prices?.[size] ?? null)
    ]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
  }

  function drinkMenuIsDirty(menu = drinkMenuDraft) {
    const shop = state.drink_shop?.shops?.find(item => item.id === activeDrinkShopId);
    return !!shop && Array.isArray(menu)
      && drinkMenuSignature(menu) !== drinkMenuSignature(shop.menu);
  }

  // Marks new / edited / removed / duplicate rows and shows the save bar only
  // when there is something to save. Runs on every edit without re-rendering.
  function refreshDrinkMenuSaveState() {
    const form = $("#drink-menu-form");
    if (!form) return;
    const shop = state.drink_shop?.shops?.find(item => item.id === activeDrinkShopId);
    const savedById = new Map((shop?.menu || []).map(item => [item.id, item]));
    const rows = $$("tr.menu-row", form);
    const items = readDrinkMenuDraftFromForm();
    const signature = item => drinkMenuSignature([item]);
    const byName = new Map();
    let changes = 0;
    rows.forEach((row, index) => {
      const item = items[index];
      const saved = savedById.get(item.id);
      const isNew = !saved;
      const isRemoved = !!item._removed;
      const isModified = !isNew && !isRemoved && signature(item) !== signature(saved);
      row.classList.toggle("is-new", isNew);
      row.classList.toggle("is-modified", isModified);
      if (isNew || isRemoved || isModified) changes += 1;
      row.classList.remove("is-dup");
      row.removeAttribute("title");
      if (!isRemoved && item.name) {
        const key = `${item.category}:${normalizeDrinkSearch(item.name)}`;
        byName.set(key, [...(byName.get(key) || []), row]);
      }
    });
    const duplicates = [...byName.values()].filter(group => group.length > 1);
    duplicates.flat().forEach(row => {
      row.classList.add("is-dup");
      row.title = "Another item in this group has the same name";
    });

    const bar = $("#drink-menu-save-bar");
    if (bar) {
      bar.hidden = changes === 0;
      const count = $("#drink-menu-change-count");
      if (count) count.textContent = `${changes} unsaved change${changes === 1 ? "" : "s"}`;
      const dup = $("#drink-menu-dup-warning");
      if (dup) {
        dup.hidden = !duplicates.length;
        dup.textContent = duplicates.length
          ? `· ${duplicates.length} duplicate name${duplicates.length === 1 ? "" : "s"}`
          : "";
      }
    }
    const menuTab = $("#drink-tab-button-menu");
    if (menuTab) {
      let dot = $(".drink-tab-dot", menuTab);
      if (changes && !dot) {
        menuTab.insertAdjacentHTML("beforeend",
          `<span class="drink-tab-dot" title="Unsaved menu changes" aria-label="Unsaved changes"></span>`);
      } else if (!changes && dot) {
        dot.remove();
      }
    }
  }

  function refreshDrinkOrderSubmitState() {
    const form = $("#drink-order-form");
    const button = form && $("button[type='submit']", form);
    if (!button) return;
    button.classList.toggle("needs-save", !!form.elements.person.value.trim());
  }

  // Drops blank rows and rejects a menu that existing orders cannot use.
  function prepareDrinkMenuForSave(draftMenu) {
    const menu = draftMenu
      .filter(item => !item._removed)
      .filter(item => item.name || Object.values(item.prices).some(price => price !== null))
      .map(({ _removed, ...item }) => item);
    if (menu.some(item => !item.name)) {
      throw new Error("Enter a name for each menu item with a price.");
    }
    const menuById = new Map(menu.map(item => [item.id, item]));
    const conflicts = state.drink_shop.orders.filter(order => (
      order.shop_id === activeDrinkShopId
      && (!menuById.has(order.item_id)
        || (menuById.get(order.item_id).category === "topping" && order.topping_ids.length)
        || order.topping_ids.some(id => menuById.get(id)?.category !== "topping"))
    ));
    if (conflicts.length) {
      const names = [...new Set(conflicts.map(order => order.person))].join(", ");
      throw new Error(
        "Cannot save: existing orders (" + names + ") use items whose type changed or were removed. "
        + "Delete those orders first."
      );
    }
    return menu;
  }

  // The menu to save: rows marked for removal are left out.
  function readDrinkMenuForm() {
    return readDrinkMenuDraftFromForm().filter(item => !item._removed);
  }

  function exportDrinkMenu() {
    const shop = state.drink_shop?.shops?.find(item => item.id === activeDrinkShopId);
    if (!shop) throw new Error("Select a shop before exporting its menu.");

    const exportData = {
      format: "power-ranking-drink-menu",
      version: 1,
      shop_name: shop.name,
      items: shop.menu.map(({ name, category, prices }) => ({
        name,
        category,
        prices: { S: prices.S, M: prices.M, L: prices.L }
      }))
    };
    const blob = new Blob(
      [`${JSON.stringify(exportData, null, 2)}\n`],
      { type: "application/json;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const filename = shop.name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "drink-menu";
    link.href = url;
    link.download = `${filename}-menu.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function importDrinkMenuFile(input) {
    const file = input.files?.[0];
    if (!file) return;

    try {
      if (file.size > 1024 * 1024) {
        throw new Error("Menu file must be 1 MB or smaller.");
      }

      let data;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error("The selected file is not valid JSON.");
      }
      if (
        !data || typeof data !== "object"
        || data.format !== "power-ranking-drink-menu"
        || data.version !== 1
        || !Array.isArray(data.items)
        || data.items.length > 500
      ) {
        throw new Error("This is not a supported drink menu export file.");
      }

      const importedItems = [];
      const importedKeys = new Set();
      for (const [index, item] of data.items.entries()) {
        if (
          !item || typeof item !== "object"
          || typeof item.name !== "string"
          || !item.name.trim()
          || item.name.trim().length > 120
          || !["drink", "topping", "food"].includes(item.category)
          || !item.prices || typeof item.prices !== "object"
          || Array.isArray(item.prices)
        ) {
          throw new Error(`Menu item ${index + 1} has invalid name, type, or prices.`);
        }

        const prices = {};
        for (const size of ["S", "M", "L"]) {
          const price = item.prices[size] ?? null;
          if (price !== null && (!Number.isInteger(price) || price < 0 || price > 1000000)) {
            throw new Error(`Menu item ${index + 1} has an invalid ${size} price.`);
          }
          prices[size] = price;
        }
        if (Object.values(prices).every(price => price === null)) {
          throw new Error(`Menu item ${index + 1} needs at least one price.`);
        }

        const key = `${item.category}:${item.name.trim().toLocaleLowerCase()}`;
        if (importedKeys.has(key)) {
          throw new Error(`The imported menu contains a duplicate item: ${item.name.trim()}.`);
        }
        importedKeys.add(key);
        importedItems.push({
          name: item.name.trim(),
          category: item.category,
          prices
        });
      }

      const existingMenu = $("#drink-menu-form")
        ? readDrinkMenuForm()
        : [...drinkMenuDraft];
      const mergedMenu = [...existingMenu];
      let updatedCount = 0;
      let addedCount = 0;
      for (const importedItem of importedItems) {
        const existingItem = mergedMenu.find(item => (
          item.category === importedItem.category
          && item.name.trim().toLocaleLowerCase()
            === importedItem.name.toLocaleLowerCase()
        ));
        if (existingItem) {
          existingItem.name = importedItem.name;
          existingItem.prices = importedItem.prices;
          updatedCount += 1;
        } else {
          mergedMenu.push({ ...blankDrinkMenuItem(importedItem.category), ...importedItem });
          addedCount += 1;
        }
      }
      if (mergedMenu.length > 500) {
        throw new Error("A shop cannot contain more than 500 menu items.");
      }

      drinkMenuDraft = mergedMenu;
      await saveDrinkShop(drinkShopsWithMenu(mergedMenu));
      drinkSettlementResults.delete(activeDrinkShopId);
      showNotice(
        `Menu imported and saved: ${addedCount} added, ${updatedCount} updated.`
      );
      renderApp();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      input.value = "";
    }
  }

  async function saveDrinkShop(
    shops = state.drink_shop.shops,
    orders = state.drink_shop.orders,
    nextOrderId = state.drink_shop.next_order_id
  ) {
    syncDrinkMenuDraft();
    const menuBefore = state.drink_shop.shops.find(shop => shop.id === activeDrinkShopId)?.menu;
    const draftBefore = drinkMenuDraft;
    const saved = await request("/drink-shop", {
      method: "POST",
      body: {
        shops,
        orders,
        next_order_id: nextOrderId
      }
    });
    state.drink_shop = saved.drink_shop;
    const activeShop = state.drink_shop.shops.find(
      shop => shop.id === activeDrinkShopId
    );
    // A save that did not touch this shop's menu (rename, image, orders...)
    // keeps any unsaved menu edits instead of resetting them.
    if (activeShop && Array.isArray(draftBefore) && menuBefore
      && drinkMenuSignature(menuBefore) === drinkMenuSignature(activeShop.menu)) {
      drinkMenuDraft = draftBefore;
      return;
    }
    drinkMenuDraft = activeShop ? activeShop.menu.map(item => ({
      ...item,
      prices: { ...item.prices }
    })) : null;
  }

  function drinkShopsWithMenu(menu) {
    return state.drink_shop.shops.map(shop => shop.id === activeDrinkShopId
      ? { ...shop, menu }
      : shop);
  }

  // Shop-level saves (add, rename, image, delete) keep the menu as last saved;
  // menu edits are saved only through the menu's own Save button.
  function drinkShopsForSave() {
    return state.drink_shop.shops;
  }
