# Power Ranking Manager

A self-hosted web app for a casual football group. It keeps a **tiered power ranking** of players, builds **balanced random teams**, records **match results** that move players up and down the ranking, and handles the group's **drink orders and bill splitting**.

The backend uses only the Python standard library, so there is nothing to install. The frontend is plain HTML, CSS and JavaScript served by the same process.

## Features

- **Ranking**: players sorted by tier (Tier 1 is highest), then by stars. Shows win, lose, play and off streaks.
  - Admins can edit one player or many at once, and undo the last edit.
  - Copy the ranking as a Markdown table.
  - Export and import the ranking as a JSON file, optionally encrypted with a key (AES-256).
- **Streak rules**: choose which streaks add or remove stars, how many stars, and after how many matches in a row.
- **Random teams**: split the selected players into 2–4 teams. Team sizes differ by at most one player, and teams are balanced by tier. Players can be dragged between teams.
- **Matches**: record a result in two steps:
  1. Pick the date, the number of ranks (2–4) and which streaks the match counts toward.
  2. Drag players onto their finishing rank, or import the teams from Random teams.

  Before you save, each player shows a preview of their new tier and stars. Saved matches are listed beside the form with full details.
- **Drink orders**: several shops, each with its own menu of drinks, food and toppings in S/M/L sizes. You can record orders, clear all orders of the selected shop at once (Admin and Operator), and export or import a shop's menu as JSON. An item summary counts what to order from the shop (orders with different notes stay on separate lines), with a Markdown preview to copy. Bills can be settled per person or per team; the bill preview lists the items of anyone with more than one order.
- **Players and users**: admins add, rename and delete players, and can give a player a special look and their own icon. The built-in looks (Diamond, GOAT, Chitken, Cursed) are fixed; admins can also create custom looks with a name, icon, 1–3 background colours, border and text colours, a glow and an effect (rainbow drift, sparkle or glitch), starting from a built-in one if they like. A player's own icon is chosen from every emoji (searchable, grouped). Admins also manage accounts, roles and pending sign-ups.
- **Themes**: Light and Dark, both in a Liquid Glass style: translucent, blurred panels over a soft colour background. Animations respect the system "reduce motion" setting, and the panels turn solid when the system asks for reduced transparency or the browser cannot blur.

## How the ranking works

- **Tiers and stars.** There are 5 tiers; Tier 1 is the highest.
  - A player who reaches 4 stars moves up a tier and starts again at 0 stars.
  - A player who drops below 0 stars moves down a tier and starts at 3 stars.
  - In Tier 1, stars go up to 10.
- **Match result.** Stars change by finishing rank:

  | Ranks in the match | 1st | 2nd | 3rd | 4th |
  |---|---|---|---|---|
  | 2 | +1 | −1 | | |
  | 3 | +1 | 0 | −1 | |
  | 4 | +2 | +1 | −1 | −2 |

- **Streaks** are applied after the result. The defaults are:
  - 3 wins in a row: +1 star.
  - 3 matches played in a row: +1 star.
  - 2 matches missed in a row: −1 star.
  - The lose streak is counted but changes no stars.
  - Play and off streaks keep counting after they give stars and give them again at every multiple of the count (3, 6, 9… for 3). Win and lose streaks give theirs once, on the match that reaches the count.
  - 1st place adds to the win streak and resets the lose streak. A losing place (last, or 3rd of 4) adds to the lose streak and resets the win streak. Any other place (2nd of 3 or 2nd of 4) leaves both as they are. A missed match resets the win streak and leaves the lose streak as it is.

  Admins can change these under **Ranking → Streak rules**. A changed rule applies only to matches saved after the change; each saved match keeps the rules it was saved with.
- **Recalculation.** Saved matches are the source of truth. Deleting a match recalculates the whole ranking from the remaining matches, keeping manual edits made by admins.

## How a bill is split

Under **Drink orders → Bill settlement**, each order goes to a team or is paid separately. Then:

1. **Final bill** = original total + fee − discount. Every order's share of it (its *allocated price*) is proportional to its original price.
2. People paying separately pay their allocated orders. The rest of the final bill is the **shared fund**.
3. Each team's **budget** is its percentage of the shared fund. The percentages must add up to 100%.
4. A team's orders keep their allocated price. The **difference** between the team's budget and those prices is shared **equally** by all its members, including guests who ordered nothing: added when the budget is higher, taken off when it is lower. Nobody goes below zero: someone whose orders cost less than an equal part of the discount pays nothing, and the rest of the discount is shared by the others.
5. A person pays their orders plus their part of the difference. A 0% team pays nothing. Every team needs at least one member.

Amounts are worked out in whole đồng, and the left-over đồng go to the first members listed, so the amounts add up to the final bill exactly. Each person's amount is then rounded to the nearest 1.000 ₫ for collection.

## Requirements

- Python 3.9 or newer.
- A modern browser with JavaScript enabled.
- Optional: Node.js, only to run the tests.

## Getting started

From the project folder:

```bash
python run.py
```

On Windows you can also use `py -3 run.py` or double-click `run.bat`.

Open <http://127.0.0.1:5000>. Keep the terminal open while you use the app, and press `Ctrl+C` to stop it.

On the first run, the app asks you to create the first **Admin** account. There is no default password. Passwords need at least 10 characters. You can also set a backup password, which is used to recover the account.

### Configuration

| Environment variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `5000` | Port to listen on |
| `COOKIE_SECURE` | off | Set to `1` to mark the session cookie `Secure` (when served over HTTPS) |

By default the app only listens on this computer. Do not expose it to a public network without HTTPS and a proper deployment.

## Roles

| Role | Can do |
|---|---|
| **Viewer** | See the ranking, streak rules, teams, matches, menus and orders |
| **Operator** | Everything a Viewer can, plus record matches and manage shops, menus and orders |
| **Admin** | Everything, including editing players and the ranking, streak rules, deleting matches, and managing user accounts |

New sign-ups wait for an admin's approval.

Admins can use **View as** (bottom of the sidebar) to see the app as an Operator or a Viewer sees it, to review those roles. It only changes what is shown. Anything still done in that view runs with the admin's own account.

### Account security

- Passwords are hashed with scrypt.
- An account is locked after 5 failed logins.
- Sessions last 8 hours and are kept in memory, so restarting the server logs everyone out.

## Data and backups

All data lives in the `data/` folder, which is created on the first run and is not committed to Git:

- `data/data.json`: users, players, match records, the ranking and the streak rules.
- `data/drink_data.json`: shops, menus and orders.

To back up, stop the server and copy the `data/` folder. To restore, stop the server and copy it back. Don't edit these files while the server is running. `data/data.json` contains password hashes, so don't share it.

If an admin forgets their password and has no backup password, reset it from the server's terminal:

```bash
python run.py --reset-admin-password <ADMIN_USERNAME>
```

## Project structure

```text
power_ranking/   Python backend: HTTP routes, auth, ranking, drinks, storage
static/          Frontend: index.html, app.js (shared state, helpers, styles), js/ (one file per tab)
tests/           Node tests for the bill-splitting logic
data/            App data, created at runtime (not in Git)
run.py           Starts the server
```

## Running the tests

```bash
node --test tests/*.test.js
```

## Troubleshooting

- **The page does not open.** Check that the server is still running and that you are using the address and port printed in the terminal.
- **The port is already in use.** Start the app with another `PORT`.
- **No data loads.** Open the app through the server address, not by opening `static/index.html` directly.
- **Encrypted ranking export is unavailable.** Browsers only allow encryption on `https://` or `http://localhost`. Open the app that way, or export without encryption.
- **An account is pending or locked.** Ask an admin to approve or unlock it.
