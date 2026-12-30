"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const featureSource = readFileSync(
  path.join(__dirname, "..", "static", "js", "features", "drink-orders.js"),
  "utf8"
);

// Two ways to describe a setup, matching the two draft shapes the app reads:
// - by person (default): teams[i].members lists names; privatePeople pay
//   separately.
// - by order (byOrder: true), the shape the settlement screen saves: each row
//   has "to" (a team index or "standalone"); teams[i].guests lists members
//   without orders.
function calculate({
  rows,
  teams,
  privatePeople = [],
  fee = 0,
  discount = 0,
  shopId = "shop",
  byOrder = false
}) {
  const shops = new Map();
  const orders = rows.map((row, index) => {
    const rowShopId = row.shopId || shopId;
    if (!shops.has(rowShopId)) {
      shops.set(rowShopId, {
        id: rowShopId,
        name: rowShopId === "shop" ? "Atto" : rowShopId,
        menu: []
      });
    }
    const itemId = `item-${index}`;
    shops.get(rowShopId).menu.push({
      id: itemId,
      name: row.product || `Item ${index}`,
      category: "drink",
      prices: { S: row.price, M: null, L: null }
    });
    return {
      id: index,
      person: row.person,
      shop_id: rowShopId,
      item_id: itemId,
      size: "S",
      quantity: row.quantity === undefined ? 1 : row.quantity,
      topping_ids: [],
      note: row.note || ""
    };
  });
  const orderedPeople = new Set(
    orders
      .filter(order => order.shop_id === shopId)
      .map(order => order.person.toLocaleLowerCase("vi"))
  );
  const draftTeams = Array.from({ length: Math.max(4, teams.length) }, (_, index) => {
    const team = teams[index] || { percentage: 0, members: [], guests: [] };
    if (byOrder) {
      return {
        percentage: String(team.percentage),
        orderedMembers: [],
        orderIds: orders.filter((_, rowIndex) => rows[rowIndex].to === index).map(order => String(order.id)),
        extraMembers: (team.guests || []).join("\n")
      };
    }
    const orderedMembers = team.members.filter(name => (
      orderedPeople.has(name.toLocaleLowerCase("vi"))
    ));
    const otherMembers = team.members.filter(name => (
      !orderedPeople.has(name.toLocaleLowerCase("vi"))
    ));
    return {
      percentage: String(team.percentage),
      orderedMembers,
      extraMembers: otherMembers.join("\n")
    };
  });
  const draft = {
    teamCount: teams.length,
    fee: String(fee),
    discount: String(discount),
    standalonePeople: "",
    standaloneOrderedPeople: privatePeople,
    teams: draftTeams
  };
  if (byOrder) {
    draft.standaloneOrderIds = orders
      .filter((_, rowIndex) => rows[rowIndex].to === "standalone")
      .map(order => String(order.id));
  }
  const context = vm.createContext({
    state: {
      drink_shop: {
        shops: [...shops.values()],
        orders
      }
    },
    draft
  });
  vm.runInContext(featureSource, context);
  return vm.runInContext(`calculateDrinkSettlement(${JSON.stringify(shopId)}, draft)`, context);
}

function assertReconciles(result) {
  const privateTotal = result.privatePeople.reduce((sum, person) => sum + person.total, 0);
  const roundedTotal = result.privatePeople.reduce(
    (sum, person) => sum + person.roundedTotal,
    0
  ) + result.teams.reduce(
    (sum, team) => sum + team.people.reduce(
      (teamSum, person) => teamSum + person.roundedTotal,
      0
    ),
    0
  );
  assert.equal(
    privateTotal + result.teams.reduce(
      (sum, team) => sum + team.people.reduce((teamSum, person) => teamSum + person.total, 0),
      0
    ),
    result.finalBill
  );
  assert.equal(roundedTotal, result.roundedTotal);
  assert.equal(result.roundedTotal - result.finalBill, result.roundingAdjustment);
  for (const person of [
    ...result.privatePeople,
    ...result.teams.flatMap(team => team.people)
  ]) {
    assert.equal(person.roundedTotal % 1000, 0);
    assert.equal(person.roundedTotal, Math.floor(person.total / 1000 + 0.5) * 1000);
  }
  for (const team of result.teams) {
    assert.equal(
      team.people.reduce((sum, person) => sum + person.total, 0),
      team.budget
    );
  }
}

// Final amount per person, before rounding to 1.000 ₫, summed over every
// group they appear in.
function totalsByName(result) {
  const totals = {};
  for (const person of [...result.privatePeople, ...result.teams.flatMap(team => team.people)]) {
    totals[person.name] = (totals[person.name] || 0) + person.total;
  }
  return totals;
}

// Checks the result against the spec's formulas. Exact values are fractions;
// each rounded amount must be within 1 đồng of its exact value, and the
// rounded amounts must add up exactly.
function assertSpecInvariants(result) {
  const A = BigInt(result.productTotal);
  const B = BigInt(result.finalBill);
  const C = BigInt(result.teamPool);
  assert.equal(result.finalBill, result.productTotal + result.fee - result.discount);
  // newprice_i = A_i / A × B; they add up to B.
  assert.equal(result.orders.reduce((sum, order) => sum + order.newPrice, 0), result.finalBill);
  for (const order of result.orders) {
    const diff = BigInt(order.newPrice) * A - BigInt(order.originalTotal) * B;
    assert.ok(diff < A && -diff < A, `newprice of order ${order.id} is off by a đồng or more`);
  }
  // Separate payers pay exactly their newprices; C = B − separate.
  const separate = result.orders
    .filter(order => order.assignment === "standalone")
    .reduce((sum, order) => sum + order.newPrice, 0);
  assert.equal(result.privateTotal, separate);
  assert.equal(result.privateTotal + result.teamPool, result.finalBill);
  // Budgets: C × percent, adding up to C.
  assert.equal(result.teams.reduce((sum, team) => sum + team.budget, 0), result.teamPool);
  for (const team of result.teams) {
    const points = BigInt(Math.round(team.percentage * 100));
    const budgetDiff = BigInt(team.budget) * 10000n - C * points;
    assert.ok(budgetDiff < 10000n && -budgetDiff < 10000n, `Team ${team.index + 1} budget`);
    // The team's orders keep their newprice.
    const ownOrders = result.orders.filter(order => order.assignment === team.index);
    const own = ownOrders.reduce((sum, order) => sum + order.newPrice, 0);
    assert.equal(team.adjustedOrderTotal, own);
    assert.equal(team.productTotal, own);
    for (const person of team.people) {
      const key = person.name.toLocaleLowerCase("vi");
      assert.equal(
        person.productCost,
        ownOrders
          .filter(order => order.person.toLocaleLowerCase("vi") === key)
          .reduce((sum, order) => sum + order.newPrice, 0),
        `${person.name} in Team ${team.index + 1} pays the newprice of their orders`
      );
      assert.ok(person.total >= 0, `${person.name} pays a negative amount`);
    }
    // Difference = budget − orders, shared by every member.
    assert.equal(team.productTotal + team.sharedCost, team.budget);
    assert.equal(team.people.reduce((sum, person) => sum + person.sharedCost, 0), team.sharedCost);
    if (team.sharedCost >= 0) {
      const shares = team.people.map(person => person.sharedCost);
      assert.ok(Math.max(...shares) - Math.min(...shares) <= 1, `Team ${team.index + 1} shares are not equal`);
      for (let index = 1; index < shares.length; index += 1) {
        assert.ok(shares[index] <= shares[index - 1], "leftover đồng go to the first members listed");
      }
    } else {
      // Equal cuts for everyone who still pays something; those taken to
      // zero had less than an equal cut.
      const open = team.people.filter(person => person.total > 0).map(person => -person.sharedCost);
      if (open.length) {
        assert.ok(Math.max(...open) - Math.min(...open) <= 1, `Team ${team.index + 1} cuts are not equal`);
        for (const person of team.people.filter(member => member.total === 0)) {
          assert.ok(person.productCost <= Math.max(...open), `${person.name} was cut more than an equal part`);
        }
      }
    }
    if (team.percentage === 0) {
      assert.ok(team.people.every(person => person.total === 0), "a 0% team pays nothing");
    }
  }
  // Σ FinalPrice = B.
  const everyone = Object.values(totalsByName(result)).reduce((sum, amount) => sum + amount, 0);
  assert.equal(everyone, result.finalBill);
  assertReconciles(result);
}

test("one team with all members ordering", () => {
  const result = calculate({
    rows: [{ person: "A", price: 10 }, { person: "B", price: 20 }],
    teams: [{ percentage: 100, members: ["A", "B"] }]
  });
  assert.equal(result.teams[0].people.length, 2);
  assertSpecInvariants(result);
});

test("one team includes members without orders", () => {
  const result = calculate({
    rows: [{ person: "A", price: 30 }, { person: "B", price: 20 }],
    teams: [{ percentage: 100, members: ["A", "B", "C"] }]
  });
  assert.equal(result.teams[0].people.find(person => person.name === "C").quantity, 0);
  assertSpecInvariants(result);
});

test("multiple teams split budgets by configured percentages", () => {
  const result = calculate({
    rows: [{ person: "A", price: 60 }, { person: "B", price: 40 }],
    teams: [
      { percentage: 60, members: ["A"] },
      { percentage: 40, members: ["B"] }
    ]
  });
  assert.deepEqual(result.teams.map(team => team.budget), [60000, 40000]);
  assertSpecInvariants(result);
});

test("a zero-percent team receives a zero budget", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [
      { percentage: 100, members: ["A"] },
      { percentage: 0, members: ["B"] }
    ]
  });
  assert.equal(result.teams[1].budget, 0);
  assert.equal(result.teams[1].people[0].total, 0);
  assertSpecInvariants(result);
});

test("a 100-percent team receives the full team pool", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }]
  });
  assert.equal(result.teams[0].budget, result.teamPool);
  assertSpecInvariants(result);
});

test("individual orders pay their proportional product allocation", () => {
  const result = calculate({
    rows: [{ person: "A", price: 60 }, { person: "Private", price: 40 }],
    teams: [{ percentage: 100, members: ["A"] }],
    privatePeople: ["Private"]
  });
  assert.equal(result.privatePeople[0].total, 40000);
  assert.equal(result.privatePeople[0].roundedTotal, 40000);
  assertSpecInvariants(result);
});

test("multiple individual orders are included in their total", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 40 },
      { person: "P1", price: 20 },
      { person: "P2", price: 40 }
    ],
    teams: [{ percentage: 100, members: ["A"] }],
    privatePeople: ["P1", "P2"]
  });
  assert.equal(result.privateTotal, 60000);
  assertSpecInvariants(result);
});

test("one person can have multiple order lines", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 10, quantity: 2 },
      { person: "A", price: 15 }
    ],
    teams: [{ percentage: 100, members: ["A"] }]
  });
  assert.equal(result.teams[0].people[0].originalTotal, 35000);
  assert.equal(result.teams[0].people[0].quantity, 3);
  assertSpecInvariants(result);
});

test("settlement remains scoped to the selected shop", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 10, shopId: "shop" },
      { person: "A", price: 30, shopId: "other-shop" }
    ],
    teams: [{ percentage: 100, members: ["A"] }]
  });
  assert.equal(result.shopName, "Atto");
  assert.equal(result.productTotal, 10000);
  assertSpecInvariants(result);
});

test("additional fees are included in proportional allocation", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }],
    fee: 10
  });
  assert.equal(result.finalBill, 110000);
  assertSpecInvariants(result);
});

test("discounts reduce the proportional final bill", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }],
    discount: 10
  });
  assert.equal(result.finalBill, 90000);
  assertSpecInvariants(result);
});

test("zero fees and discounts preserve the original total", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }]
  });
  assert.equal(result.finalBill, result.productTotal);
  assertSpecInvariants(result);
});

test("a discount equal to the bill with fees produces a zero bill", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }],
    fee: 10,
    discount: 110
  });
  assert.equal(result.finalBill, 0);
  assertSpecInvariants(result);
});

test("the documented sample calculates 235,000 VND and reconciles", () => {
  const result = calculate({
    rows: [
      { person: "su1", price: 30 },
      { person: "su1", price: 40 },
      { person: "su2", price: 40 },
      { person: "su3", price: 20 },
      { person: "su3", price: 20 },
      { person: "su4", price: 20 },
      { person: "bu", price: 45 }
    ],
    teams: [
      { percentage: 100, members: ["su1", "su2", "ben"] },
      { percentage: 0, members: ["su3", "su4"] }
    ],
    privatePeople: ["bu"],
    fee: 50,
    discount: 30
  });
  assert.equal(result.productTotal, 215000);
  assert.equal(result.privatePeople[0].total, 49186);
  assert.equal(result.privatePeople[0].roundedTotal, 49000);
  assert.equal(result.teamPool, 185814);
  // Team 1 (100%) pays its own orders in full (their newprices), and its
  // members share what Team 2's orders cost.
  assert.equal(result.teams[0].adjustedOrderTotal, 120233);
  assert.equal(result.teams[0].productTotal, 120233);
  assert.equal(result.teams[0].sharedCost, 65581);
  assert.deepEqual(totalsByName(result), { su1: 98373, su2: 65581, ben: 21860, su3: 0, su4: 0, bu: 49186 });
  assert.equal(result.finalBill, 235000);
  assert.equal(result.roundedTotal, 235000);
  assertSpecInvariants(result);
});

test("individual bills round to the nearest thousand and can differ from the invoice total", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 10 },
      { person: "B", price: 10 },
      { person: "C", price: 10 }
    ],
    teams: [{ percentage: 100, members: ["A", "B", "C"] }],
    fee: 1
  });
  assert.deepEqual(
    Array.from(result.teams[0].people, person => person.roundedTotal),
    [10000, 10000, 10000]
  );
  assert.equal(result.finalBill, 31000);
  assert.equal(result.roundedTotal, 30000);
  assert.equal(result.roundingAdjustment, -1000);
  assertSpecInvariants(result);
});

test("an exact half-thousand payable rounds up", () => {
  const result = calculate({
    rows: [{ person: "A", price: 1 }, { person: "B", price: 1 }],
    teams: [{ percentage: 100, members: ["A", "B"] }],
    fee: 1
  });
  assert.deepEqual(
    Array.from(result.teams[0].people, person => person.roundedTotal),
    [2000, 2000]
  );
  assert.equal(result.finalBill, 3000);
  assert.equal(result.roundedTotal, 4000);
  assertSpecInvariants(result);
});

test("bill preview markdown lists rounded payable amounts by individual and team groups", () => {
  const context = vm.createContext({
    formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫`
  });
  vm.runInContext(featureSource, context);
  context.previewResult = {
    privatePeople: [
      { name: "bu", roundedTotal: 49000 },
      { name: "private-name", roundedTotal: 0 }
    ],
    teams: [
      { index: 0, people: [{ name: "su1", roundedTotal: 42000 }] },
      { index: 1, people: [{ name: "member.2", roundedTotal: 0 }] }
    ]
  };
  const markdown = vm.runInContext(
    "buildDrinkBillPreviewMarkdown(previewResult)",
    context
  );
  // People paying 0 are left off, and Team 2 pays nothing, so it is too.
  assert.equal(markdown, [
    "### Individual orders",
    "+ bu - **49.000 ₫**",
    "",
    "### Team 1",
    "+ su1 - **42.000 ₫**"
  ].join("\n"));
});

test("bill preview leaves out 0 ₫ people and 0 ₫ parts of a breakdown", () => {
  const context = vm.createContext({ formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫` });
  vm.runInContext(featureSource, context);
  context.previewResult = {
    privatePeople: [{ name: "An", roundedTotal: 12000 }, { name: "Zero", roundedTotal: 0 }],
    teams: [
      { index: 0, percentage: 70, people: [{ name: "Bo", roundedTotal: 30000 }, { name: "guest", roundedTotal: 0 }] },
      { index: 1, percentage: 30, people: [{ name: "An", roundedTotal: 0 }, { name: "Cu", roundedTotal: 8000 }] }
    ]
  };
  const markdown = vm.runInContext("buildDrinkBillPreviewMarkdown(previewResult)", context);
  // An is listed in Team 2 (their lowest team) but their Team 2 part is 0,
  // so no breakdown is shown.
  assert.equal(markdown, [
    "### Team 1: 70%",
    "+ Bo - **30.000 ₫**",
    "",
    "### Team 2: 30%",
    "+ An - **12.000 ₫**",
    "+ Cu - **8.000 ₫**"
  ].join("\n"));
});

test("bill preview lists a person once, in their lowest team, with the summed amount", () => {
  const context = vm.createContext({
    formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫`
  });
  vm.runInContext(featureSource, context);
  context.previewResult = {
    privatePeople: [{ name: "An", roundedTotal: 10000 }, { name: "Bo", roundedTotal: 5000 }],
    teams: [
      { index: 0, percentage: 50, people: [{ name: "Cu", roundedTotal: 20000 }] },
      { index: 1, percentage: 33.34, people: [{ name: "an", roundedTotal: 7000 }, { name: "Cu", roundedTotal: 3000 }] },
      { index: 2, percentage: 16.66, people: [{ name: "Cu", roundedTotal: 1000 }] }
    ]
  };
  const markdown = vm.runInContext("buildDrinkBillPreviewMarkdown(previewResult)", context);
  assert.equal(markdown, [
    "### Individual orders",
    "+ Bo - **5.000 ₫**",
    "",
    "### Team 1: 50%",
    "+ Cu - **24.000 ₫** (Team 1: 20.000 + Team 2: 3.000 + Team 3: 1.000)",
    "",
    "### Team 2: 33.34%",
    "+ an - **17.000 ₫** (Team 2: 7.000 + Individual orders: 10.000)"
  ].join("\n"));
});

test("bill preview numbers each person with the entered prefix across groups", () => {
  const context = vm.createContext({
    formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫`
  });
  vm.runInContext(featureSource, context);
  context.previewResult = {
    privatePeople: [{ name: "bu", roundedTotal: 45000 }],
    teams: [
      { index: 0, people: [{ name: "su1", roundedTotal: 42000 }, { name: "ben", roundedTotal: 14000 }] },
      { index: 1, people: [{ name: "su3", roundedTotal: 46000 }] }
    ]
  };
  const markdown = vm.runInContext(
    "buildDrinkBillPreviewMarkdown(previewResult, 'Yyy')",
    context
  );
  assert.equal(markdown, [
    "### Individual orders",
    "+ Yyy1 - bu - **45.000 ₫**",
    "",
    "### Team 1",
    "+ Yyy2 - su1 - **42.000 ₫**",
    "+ Yyy3 - ben - **14.000 ₫**",
    "",
    "### Team 2",
    "+ Yyy4 - su3 - **46.000 ₫**"
  ].join("\n"));
});

test("invalid team percentages are rejected", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 99, members: ["A"] }]
  }), /exactly 100%/);
});

test("non-positive order quantities are rejected", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 100, quantity: 0 }],
    teams: [{ percentage: 100, members: ["A"] }]
  }), /positive whole number/);
});

test("discounts greater than the bill with fees are rejected", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }],
    discount: 101
  }), /cannot be greater than B/);
});

test("duplicate team members are rejected", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [
      { percentage: 50, members: ["A"] },
      { percentage: 50, members: ["A"] }
    ]
  }), /listed more than once/);
});

test("a person cannot be assigned to a team and individual orders", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [{ percentage: 100, members: ["A"] }],
    privatePeople: ["A"]
  }), /listed more than once/);
});

test("orders without a group assignment are rejected", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 60 }, { person: "B", price: 40 }],
    teams: [{ percentage: 100, members: ["A"] }]
  }), /Assign B to a team or to separate orders/);
});

test("a team without orders still gets its configured budget", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [
      { percentage: 50, members: ["A"] },
      { percentage: 50, members: ["B", "C"] }
    ]
  });
  assert.equal(result.teams[1].productTotal, 0);
  assert.equal(result.teams[1].people.reduce((sum, person) => sum + person.total, 0), 50000);
  assertSpecInvariants(result);
});

test("largest remainders allocate fractional VND deterministically", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [
      { percentage: 33.33, members: ["A"] },
      { percentage: 66.67, members: ["B"] }
    ],
    fee: 1
  });
  assert.deepEqual(Array.from(result.teams, team => team.budget), [33663, 67337]);
  assertSpecInvariants(result);
});

test("final totals and each team budget reconcile exactly", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 30 },
      { person: "B", price: 20 },
      { person: "P1", price: 10 },
      { person: "P2", price: 40 }
    ],
    teams: [
      { percentage: 60, members: ["A", "C"] },
      { percentage: 40, members: ["B"] }
    ],
    privatePeople: ["P1", "P2"],
    fee: 13,
    discount: 7
  });
  assertSpecInvariants(result);
});

// ---- Spec cases: each one also runs the formula checks above. ----

test("spec 1: multiple teams with different penalty percentages", () => {
  const result = calculate({
    rows: [{ person: "A", price: 60 }, { person: "B", price: 100 }, { person: "C", price: 40 }],
    teams: [
      { percentage: 50, members: ["A", "X"] },
      { percentage: 30, members: ["B"] },
      { percentage: 20, members: ["C"] }
    ]
  });
  assert.deepEqual(Array.from(result.teams, team => team.budget), [100000, 60000, 40000]);
  // Orders keep their price; the difference to the budget is shared.
  assert.deepEqual(Array.from(result.teams, team => team.productTotal), [60000, 100000, 40000]);
  assert.deepEqual(Array.from(result.teams, team => team.sharedCost), [40000, -40000, 0]);
  assert.deepEqual(totalsByName(result), { A: 80000, X: 20000, B: 60000, C: 40000 });
  assertSpecInvariants(result);
});

test("spec 2: a 0% team and all its members pay nothing", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }, { person: "B", price: 50 }],
    teams: [
      { percentage: 100, members: ["A"] },
      { percentage: 0, members: ["B", "G"] }
    ]
  });
  assert.equal(result.teams[1].budget, 0);
  // Team 1 pays its own order and, as its remaining budget, Team 2's.
  assert.equal(result.teams[0].productTotal, 100000);
  assert.equal(result.teams[0].sharedCost, 50000);
  assert.deepEqual(totalsByName(result), { A: 150000, B: 0, G: 0 });
  assertSpecInvariants(result);
});

test("spec 3: a member without orders pays only the equal share", () => {
  const result = calculate({
    rows: [{ person: "A", price: 40 }, { person: "B", price: 60 }],
    teams: [
      { percentage: 70, members: ["A", "C"] },
      { percentage: 30, members: ["B"] }
    ]
  });
  const c = result.teams[0].people.find(person => person.name === "C");
  assert.equal(c.productCost, 0);
  assert.equal(c.total, c.sharedCost);
  assert.deepEqual(totalsByName(result), { A: 55000, C: 15000, B: 30000 });
  assertSpecInvariants(result);
});

test("spec 4: a team where every member has orders", () => {
  const result = calculate({
    rows: [{ person: "A", price: 30 }, { person: "B", price: 50 }, { person: "C", price: 20 }],
    teams: [
      { percentage: 60, members: ["A", "B"] },
      { percentage: 40, members: ["C"] }
    ]
  });
  assert.deepEqual(
    Array.from(result.teams[0].people, person => [person.productCost, person.sharedCost]),
    [[30000, -10000], [50000, -10000]]
  );
  assert.deepEqual(totalsByName(result), { A: 20000, B: 40000, C: 40000 });
  assertSpecInvariants(result);
});

test("spec 5: a team where no member has orders shares its whole budget", () => {
  const result = calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [
      { percentage: 60, members: ["A"] },
      { percentage: 40, members: ["G1", "G2"] }
    ]
  });
  assert.equal(result.teams[1].productTotal, 0);
  assert.deepEqual(totalsByName(result), { A: 60000, G1: 20000, G2: 20000 });
  assertSpecInvariants(result);
});

test("spec 6: separate payers pay their newprice; teams share the rest by percentage", () => {
  const result = calculate({
    rows: [{ person: "A", price: 60 }, { person: "B", price: 20 }, { person: "P", price: 20 }],
    teams: [
      { percentage: 70, members: ["A", "G"] },
      { percentage: 30, members: ["B"] }
    ],
    privatePeople: ["P"]
  });
  assert.equal(result.privatePeople[0].total, 20000);
  assert.equal(result.teamPool, 80000);
  // Team 1's budget (56.000) is below its order (60.000): the 4.000 discount
  // cannot go to G, who ordered nothing, so it all goes to A.
  assert.equal(result.teams[0].productTotal, 60000);
  assert.equal(result.teams[0].sharedCost, -4000);
  assert.deepEqual(totalsByName(result), { P: 20000, A: 56000, G: 0, B: 24000 });
  assertSpecInvariants(result);
});

test("spec 7: one member's several orders add up before the equal share", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 10, quantity: 2 },
      { person: "A", price: 15 },
      { person: "B", price: 25 }
    ],
    teams: [
      { percentage: 50, members: ["A", "G"] },
      { percentage: 50, members: ["B"] }
    ]
  });
  const a = result.teams[0].people.find(person => person.name === "A");
  assert.equal(a.productCost, 35000);
  assert.equal(a.sharedCost, -5000);
  assert.deepEqual(totalsByName(result), { A: 30000, G: 0, B: 30000 });
  assertSpecInvariants(result);
});

test("spec 8: fees raise every order's newprice in proportion", () => {
  const result = calculate({
    rows: [{ person: "A", price: 30 }, { person: "B", price: 70 }],
    teams: [
      { percentage: 50, members: ["A", "G"] },
      { percentage: 50, members: ["B"] }
    ],
    fee: 20
  });
  assert.equal(result.finalBill, 120000);
  assert.deepEqual(Array.from(result.orders, order => order.newPrice), [36000, 84000]);
  assert.deepEqual(totalsByName(result), { A: 48000, G: 12000, B: 60000 });
  assertSpecInvariants(result);
});

test("spec 9: discounts lower every order's newprice in proportion", () => {
  const result = calculate({
    rows: [{ person: "A", price: 30 }, { person: "B", price: 70 }],
    teams: [
      { percentage: 50, members: ["A", "G"] },
      { percentage: 50, members: ["B"] }
    ],
    discount: 20
  });
  assert.equal(result.finalBill, 80000);
  assert.deepEqual(Array.from(result.orders, order => order.newPrice), [24000, 56000]);
  assert.deepEqual(totalsByName(result), { A: 32000, G: 8000, B: 40000 });
  assertSpecInvariants(result);
});

test("spec 10: a team with no members is an error, even at 0%", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 100 }],
    teams: [
      { percentage: 100, members: ["A"] },
      { percentage: 0, members: [] }
    ]
  }), /Team 2 has no members/);
  assert.throws(() => calculate({
    byOrder: true,
    rows: [{ person: "A", price: 100, to: 0 }],
    teams: [{ percentage: 100 }, { percentage: 0 }]
  }), /Team 2 has no members/);
});

test("spec 11: invalid team percentages are rejected", () => {
  const withPercentages = (...percentages) => () => calculate({
    rows: [{ person: "A", price: 100 }],
    teams: percentages.map((percentage, index) => ({
      percentage,
      members: index === 0 ? ["A"] : [`G${index}`]
    }))
  });
  assert.throws(withPercentages(60, 30), /exactly 100%/);
  assert.throws(withPercentages(110, -10), /from 0 to 100/);
  assert.throws(withPercentages(50.005, 49.995), /at most 2 decimal places/);
  assert.throws(withPercentages("", 100), /from 0 to 100/);
  assert.throws(withPercentages("abc", 100), /from 0 to 100/);
});

test("spec 12: a zero original total is an error, not a division by zero", () => {
  assert.throws(() => calculate({
    rows: [{ person: "A", price: 0 }],
    teams: [{ percentage: 100, members: ["A"] }],
    fee: 10
  }), /original product total must be greater than zero/);
});

test("spec 13: a zero shared fund gives every team member zero", () => {
  const allSeparate = calculate({
    rows: [{ person: "P", price: 50 }],
    teams: [{ percentage: 100, members: ["G"] }],
    privatePeople: ["P"]
  });
  assert.equal(allSeparate.teamPool, 0);
  assert.deepEqual(totalsByName(allSeparate), { P: 50000, G: 0 });
  assertSpecInvariants(allSeparate);

  const fullyDiscounted = calculate({
    rows: [{ person: "A", price: 40 }, { person: "B", price: 60 }],
    teams: [
      { percentage: 70, members: ["A"] },
      { percentage: 30, members: ["B"] }
    ],
    discount: 100
  });
  assert.equal(fullyDiscounted.teamPool, 0);
  assert.deepEqual(totalsByName(fullyDiscounted), { A: 0, B: 0 });
  assertSpecInvariants(fullyDiscounted);
});

test("spec 14: leftover đồng go deterministically to the first members listed", () => {
  const setup = {
    rows: [{ person: "A", price: 10 }, { person: "B", price: 15 }],
    teams: [
      { percentage: 50, members: ["A", "G1", "G2"] },
      { percentage: 50, members: ["B"] }
    ]
  };
  const result = calculate(setup);
  // Team 1: budget 12.500, orders 10.000, difference 2.500 over 3 members.
  assert.deepEqual(Array.from(result.teams[0].people, person => person.sharedCost), [834, 833, 833]);
  assert.deepEqual(totalsByName(result), { A: 10834, G1: 833, G2: 833, B: 12500 });
  // Same input, same split (compared as JSON: the results come from different vm contexts).
  assert.equal(JSON.stringify(calculate(setup)), JSON.stringify(result));
  assertSpecInvariants(result);

  // newprices that are not whole đồng: 31.000 ₫ over three equal orders.
  const thirds = calculate({
    rows: [{ person: "A", price: 10 }, { person: "B", price: 10 }, { person: "C", price: 10 }],
    teams: [
      { percentage: 33.33, members: ["A", "G"] },
      { percentage: 66.67, members: ["B", "C"] }
    ],
    fee: 1
  });
  assert.deepEqual(Array.from(thirds.orders, order => order.newPrice), [10334, 10333, 10333]);
  assertSpecInvariants(thirds);
});

test("spec 15: many teams and members always add up to the final bill", () => {
  // Deterministic pseudo-random setups (linear congruential generator).
  let seed = 20261218;
  const random = limit => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % limit;
  };
  for (let round = 0; round < 25; round += 1) {
    const teamCount = 1 + random(12);
    let left = 10000;
    const points = Array.from({ length: teamCount }, (_, index) => {
      if (index === teamCount - 1) return left;
      const value = random(3) === 0 ? 0 : random(left + 1);
      left -= value;
      return value;
    });
    const rows = [];
    const teams = points.map((point, teamIndex) => {
      const members = Array.from({ length: 1 + random(15) }, (_, memberIndex) => `t${teamIndex}m${memberIndex}`);
      members.forEach(name => {
        const orderCount = random(4);
        for (let order = 0; order < orderCount; order += 1) {
          rows.push({ person: name, price: 1 + random(90), quantity: 1 + random(3) });
        }
      });
      return { percentage: point / 100, members };
    });
    const privatePeople = Array.from({ length: random(5) }, (_, index) => `p${index}`);
    privatePeople.forEach(name => rows.push({ person: name, price: 1 + random(90) }));
    if (!rows.length) rows.push({ person: teams[0].members[0], price: 25 });
    const productTotal = rows.reduce((sum, row) => sum + row.price * (row.quantity || 1), 0);
    const fee = random(60);
    const discount = random(Math.min(productTotal + fee, 80) + 1);
    const result = calculate({ rows, teams, privatePeople, fee, discount });
    assert.equal(result.teams.length, teamCount);
    assertSpecInvariants(result);
  }
});

test("by order: a person's orders can go to different teams and to separate", () => {
  const result = calculate({
    byOrder: true,
    rows: [
      { person: "An", price: 40, to: 0 },
      { person: "An", price: 20, to: 1 },
      { person: "An", price: 10, to: "standalone" },
      { person: "Bo", price: 30, to: 1 }
    ],
    teams: [
      { percentage: 60, guests: ["Cu"] },
      { percentage: 40 }
    ],
    fee: 10
  });
  assert.equal(result.finalBill, 110000);
  assert.deepEqual(Array.from(result.orders, order => order.newPrice), [44000, 22000, 11000, 33000]);
  assert.equal(result.privateTotal, 11000);
  // Team 1: budget 59.400, An's order 44.000, +15.400 over An and Cu.
  // Team 2: budget 39.600, orders 55.000, −15.400 over An and Bo.
  assert.deepEqual(Array.from(result.teams, team => team.budget), [59400, 39600]);
  assert.deepEqual(Array.from(result.teams, team => team.productTotal), [44000, 55000]);
  assert.deepEqual(Array.from(result.teams, team => team.sharedCost), [15400, -15400]);
  assert.deepEqual(totalsByName(result), { An: 11000 + 51700 + 14300, Cu: 7700, Bo: 25300 });
  assertSpecInvariants(result);
});

test("by order: more than four teams are calculated", () => {
  const result = calculate({
    byOrder: true,
    rows: Array.from({ length: 6 }, (_, index) => ({ person: `P${index}`, price: 10 * (index + 1), to: index })),
    teams: [40, 25, 20, 15, 0, 0].map(percentage => ({ percentage }))
  });
  assert.equal(result.teams.length, 6);
  assertSpecInvariants(result);
});

test("clearing a shop's orders keeps other shops' orders", () => {
  const context = vm.createContext({ state: { drink_shop: { shops: [], orders: [] } } });
  vm.runInContext(featureSource, context);
  const orders = [
    { id: 1, shop_id: "a", person: "An" },
    { id: 2, shop_id: "b", person: "Bo" },
    { id: 3, shop_id: "a", person: "Cu" }
  ];
  const left = context.drinkOrdersWithoutShop(orders, "a");
  assert.deepEqual(Array.from(left, order => order.id), [2]);
  assert.equal(orders.length, 3, "the input list is not changed");
});

// ---- Item summary (Orders tab) ----

function summarize(orders, menu) {
  const context = vm.createContext({ state: { drink_shop: { shops: [], orders: [] } } });
  vm.runInContext(featureSource, context);
  return JSON.parse(JSON.stringify(context.summarizeDrinkOrderItems(orders, menu)));
}

const summaryMenu = [
  { id: "milk", name: "Trà sữa", category: "drink", prices: { S: 25, M: 30, L: 35 } },
  { id: "peach", name: "Trà đào", category: "drink", prices: { S: 25, M: 30, L: null } },
  { id: "cake", name: "Bánh flan", category: "food", prices: { S: 15, M: null, L: null } },
  { id: "pearl", name: "Trân châu", category: "topping", prices: { S: 5, M: null, L: null } },
  { id: "jelly", name: "Thạch", category: "topping", prices: { S: 5, M: null, L: null } }
];
const order = (id, person, item_id, extra = {}) => ({
  id, person, shop_id: "s", item_id, size: "M", quantity: 1, topping_ids: [], note: "", ...extra
});

test("item summary merges orders without a note and keeps noted ones apart", () => {
  const rows = summarize([
    order(1, "An", "milk"),
    order(2, "Bo", "milk", { quantity: 2 }),
    order(3, "Cu", "milk", { note: "Ít đá" }),
    order(4, "Du", "milk", { note: "  ít   đá " }),
    order(5, "Em", "milk", { note: "Không đường" }),
    order(6, "An", "milk")
  ], summaryMenu);
  assert.deepEqual(rows.map(row => [row.name, row.size, row.note, row.quantity]), [
    ["Trà sữa", "M", "", 4],
    ["Trà sữa", "M", "Ít đá", 2],
    ["Trà sữa", "M", "Không đường", 1]
  ]);
  assert.deepEqual(rows[0].people, [{ name: "An", quantity: 2 }, { name: "Bo", quantity: 2 }]);
  // The first spelling of a merged note is the one shown.
  assert.deepEqual(rows[1].people.map(person => person.name), ["Cu", "Du"]);
});

test("item summary separates sizes and toppings, in menu-category order", () => {
  const rows = summarize([
    order(1, "An", "cake", { size: "S" }),
    order(2, "Bo", "milk", { size: "L" }),
    order(3, "Cu", "milk", { size: "S" }),
    order(4, "Du", "milk", { size: "S", topping_ids: ["pearl", "jelly"] }),
    order(5, "Em", "milk", { size: "S", topping_ids: ["jelly", "pearl"] }),
    order(6, "Gi", "pearl", { size: "S" }),
    order(7, "Ha", "gone")
  ], summaryMenu);
  assert.deepEqual(rows.map(row => [row.name, row.size, row.toppings.join("+"), row.quantity]), [
    ["Trà sữa", "S", "", 1],
    ["Trà sữa", "S", "Thạch+Trân châu", 2],
    ["Trà sữa", "L", "", 1],
    ["Bánh flan", "S", "", 1],
    ["Trân châu", "", "", 1]
  ]);
});

// ---- Bill preview: item details for people with several orders ----

test("bill preview lists the items of people with more than one order", () => {
  const result = calculate({
    rows: [
      { person: "An", product: "Tea", price: 30 },
      { person: "An", product: "Tea", price: 30 },
      { person: "An", product: "Cake", price: 20, note: "no sugar" },
      { person: "Bo", product: "Coffee", price: 25 },
      { person: "Cu", product: "Juice", price: 40 },
      { person: "Cu", product: "Juice", price: 40, quantity: 2 }
    ],
    teams: [
      { percentage: 100, members: ["An", "Bo"] },
      { percentage: 0, members: ["Cu"] }
    ]
  });
  // The harness gives each row its own menu item, so equal products from
  // different rows still merge by label: An's two teas become one line.
  const context = vm.createContext({ formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫` });
  vm.runInContext(featureSource, context);
  context.previewResult = JSON.parse(JSON.stringify(result));
  const markdown = vm.runInContext("buildDrinkBillPreviewMarkdown(previewResult)", context);
  const lines = markdown.split("\n");
  const an = lines.findIndex(line => line.startsWith("+ An - "));
  assert.deepEqual(lines.slice(an + 1, an + 3), [
    "    - Tea (S) ×2: 60.000",
    "    - Cake (S) (no sugar): 20.000"
  ]);
  const bo = lines.findIndex(line => line.startsWith("+ Bo - "));
  assert.ok(!lines[bo + 1]?.startsWith("    - "), "one order: no item lines");
  assert.equal(lines.at(-1), "_Team order prices are menu prices, before fee, discount and team split._");
  // Team 2 pays nothing, so Cu (two orders) is not on the bill at all.
  assert.ok(!markdown.includes("Cu"));
});

test("item summary Markdown lists quantity, item, note and optionally who ordered", () => {
  const context = vm.createContext({ state: { drink_shop: { shops: [], orders: [] } } });
  vm.runInContext(featureSource, context);
  const rows = context.summarizeDrinkOrderItems([
    order(1, "An", "milk"),
    order(2, "Bo", "milk", { quantity: 2 }),
    order(3, "Cu", "peach", { topping_ids: ["pearl"], note: "ít đá" }),
    order(4, "Du", "cake", { size: "S", note: "*no* sugar" })
  ], summaryMenu);
  assert.equal(context.buildDrinkOrderSummaryMarkdown("Atto", rows), [
    "### Atto: 5 item(s)",
    "+ **1** × Trà đào (M) + Trân châu - _ít đá_",
    "+ **3** × Trà sữa (M)",
    "+ **1** × Bánh flan (S) - _\\*no\\* sugar_"
  ].join("\n"));
  assert.equal(
    context.buildDrinkOrderSummaryMarkdown("Atto", rows, { people: true }).split("\n")[2],
    "+ **3** × Trà sữa (M) (An, Bo ×2)"
  );
});

// ---- A team's discount: equal cuts, nobody below zero ----

test("a team's discount is cut equally without taking anyone below zero", () => {
  const context = vm.createContext({ state: { drink_shop: { shops: [], orders: [] } } });
  vm.runInContext(featureSource, context);
  const spread = (amounts, reduction) => Array.from(context.spreadDrinkReduction(amounts, reduction));
  // Equal part 2.500: the guest (0) and the 3.000 order are taken whole,
  // the other two share the remaining 7.000.
  assert.deepEqual(spread([10000, 0, 3000, 8000], 10000), [3500, 0, 3000, 3500]);
  // Leftover đồng go to the first listed.
  assert.deepEqual(spread([5, 5, 5], 4), [2, 1, 1]);
  assert.deepEqual(spread([5, 5, 5], 15), [5, 5, 5]);
  assert.deepEqual(spread([7, 0], 0), [0, 0]);
  assert.throws(() => spread([5, 5], 11), /cannot be larger/);
});

test("a team below its order total: guests pay nothing, ordering members share the discount", () => {
  const result = calculate({
    rows: [
      { person: "A", price: 50 },
      { person: "B", price: 10 },
      { person: "C", price: 40 }
    ],
    teams: [
      { percentage: 30, members: ["A", "B", "G"] },
      { percentage: 70, members: ["C"] }
    ]
  });
  // Team 1: budget 30.000, orders 60.000, discount 30.000. Equal part
  // 10.000: G (0) and B (10.000) go to zero, A takes the other 20.000.
  assert.deepEqual(
    Array.from(result.teams[0].people, person => [person.name, person.sharedCost, person.total]),
    [["A", -20000, 30000], ["B", -10000, 0], ["G", 0, 0]]
  );
  assert.deepEqual(totalsByName(result), { A: 30000, B: 0, G: 0, C: 70000 });
  assertSpecInvariants(result);
});

test("the order form suggests salted coffee in size L", () => {
  const context = vm.createContext({
    state: { drink_shop: { shops: [], orders: [] } },
    escapeHtml: value => String(value),
    formatDrinkMoney: value => String(value)
  });
  vm.runInContext(featureSource, context);
  const menu = [
    { id: "tea", name: "Trà sữa", category: "drink", prices: { S: 25, M: 30, L: 35 } },
    { id: "salt", name: "Cà Phê  Muối", category: "drink", prices: { S: 20, M: 25, L: 30 } }
  ];
  assert.equal(context.defaultDrinkOrderItemId(menu), "salt");
  assert.equal(context.defaultDrinkOrderItemId([{ ...menu[1], id: "c2", name: "Cafe muoi" }, menu[0]]), "c2");
  assert.equal(context.defaultDrinkOrderItemId([menu[0]]), "tea", "no salted coffee: first item");
  assert.match(context.drinkOrderItemOptions(menu), /value="salt"\s+selected/);
  assert.match(context.drinkSizeChoices(menu[1]), /value="L" required\s+checked/);
  // An item without L suggests its largest size; a chosen size is kept.
  assert.match(context.drinkSizeChoices({ prices: { S: 20, M: 25, L: null } }), /value="M" required\s+checked/);
  assert.match(context.drinkSizeChoices(menu[0], "S"), /value="S" required\s+checked/);
});

test("bill preview shows separate orders at the price paid, after fee and discount", () => {
  const markdownOf = result => {
    const context = vm.createContext({ formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫` });
    vm.runInContext(featureSource, context);
    context.previewResult = JSON.parse(JSON.stringify(result));
    return vm.runInContext("buildDrinkBillPreviewMarkdown(previewResult)", context).split("\n");
  };
  const separate = markdownOf(calculate({
    rows: [
      { person: "P", product: "Tea", price: 30 },
      { person: "P", product: "Cake", price: 20 },
      { person: "A", product: "Coffee", price: 50 }
    ],
    teams: [{ percentage: 100, members: ["A"] }],
    privatePeople: ["P"],
    fee: 10
  }));
  const p = separate.findIndex(line => line.startsWith("+ P - "));
  assert.equal(separate[p], "+ P - **55.000 ₫**");
  // 30.000 and 20.000 with a 10% fee: the lines add up to what P pays.
  assert.deepEqual(separate.slice(p + 1, p + 3), ["    - Tea (S): 33.000", "    - Cake (S): 22.000"]);
  assert.equal(separate.at(-1), "_Separate order prices include fee and discount._");

  // Someone paying one order separately and one in a team: the separate
  // line is marked, and the note explains both.
  const mixed = markdownOf(calculate({
    byOrder: true,
    rows: [
      { person: "An", product: "Tea", price: 20, to: "standalone" },
      { person: "An", product: "Tea", price: 20, to: 0 },
      { person: "Bo", product: "Juice", price: 60, to: 0 }
    ],
    teams: [{ percentage: 100 }]
  }));
  const an = mixed.findIndex(line => line.startsWith("+ An - "));
  assert.deepEqual(mixed.slice(an + 1, an + 3), ["    - Tea (S) · separate: 20.000", "    - Tea (S): 20.000"]);
  assert.equal(
    mixed.at(-1),
    "_Separate order prices include fee and discount. Team order prices are menu prices, before fee, discount and team split._"
  );
});

test("separate detail lines are whole thousands that add up to the rounded total", () => {
  const context = vm.createContext({ formatVnd: amount => `${amount.toLocaleString("vi-VN")} ₫` });
  vm.runInContext(featureSource, context);
  const details = JSON.parse(JSON.stringify(context.drinkBillOrderDetails([
    { person: "Duan", product: "Trà sữa (M)", quantity: 1, note: "", assignment: "standalone", originalTotal: 30000, newPrice: 30469 },
    { person: "Duan", product: "Bánh flan (S)", quantity: 2, note: "", assignment: "standalone", originalTotal: 30000, newPrice: 30469 },
    { person: "Duan", product: "Trà đào (M)", quantity: 1, note: "", assignment: 0, originalTotal: 35000, newPrice: 38281 }
  ], "Duan")));
  // 30.469 + 30.469 = 60.938 → 61.000: the extra thousand goes to the first line.
  assert.deepEqual(details.lines.map(line => line.amount), [31000, 30000, 35000]);
});
