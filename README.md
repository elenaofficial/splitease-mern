# SplitEase: an expense-sharing app built with MERN

SplitEase is a full-stack **MongoDB · Express · React · Node.js** app for sharing expenses with friends, inspired by Splitwise. It follows the backend design in GeeksforGeeks' article [*System Design of Backend for Expense Sharing Apps like Splitwise*](https://www.geeksforgeeks.org/system-design/system-design-of-backend-for-expense-sharing-apps-like-splitwise/).

**The problem:** when friends travel, share a flat or eat out, it's hard to track who paid and who owes whom. SplitEase records each expense, splits it fairly (equally, by exact amounts or by percentage), keeps running balances and works out the **fewest payments** needed to settle up.

![Dashboard](docs/screenshots/dashboard.jpg)

---

## Features

| Area | What you can do |
| --- | --- |
| **People** | Add people (name, email, phone). Switch the "acting as" user from the top bar. |
| **Groups** | Create groups, add members, and remove members once their balance is zero. |
| **Expenses** | Add, edit, delete, and mark an expense as settled. Expenses can belong to a group or be shared one-off between friends. |
| **Split types** | `EQUAL`, `EXACT` and `PERCENTAGE`, with a live preview and a "left to assign" indicator. Shares always add up to the total, with no lost paise. |
| **Balances** | A dashboard of what you owe, what you're owed and your net balance; balances with each friend across all groups; net balances per group member. |
| **Simplify debts** | Each group's *payment graph* is reduced to the fewest transfers with a greedy two-heap algorithm, and each suggested payment can be recorded in one click. |
| **Settle up** | Record cash/UPI payments between two people, inside or outside a group, and undo them if needed. |
| **Friend view** | See every expense shared with one friend, plus your running balance with them. |
| **Notifications** | Everyone involved is notified when an expense is created, edited, deleted or settled, when a payment is recorded, or when they're added to a group. |
| **Validation & errors** | Requests are validated with zod on the server and checked in the forms on the client. Every error has the same JSON shape and is shown inline in the UI. |
| **Concurrency safety** | Expense edits use optimistic locking. If someone else changed the expense first, you get `409 Conflict` instead of silently losing their edit. |

## Screenshots

| Group balances and simplified payments | Adding an expense |
| --- | --- |
| ![Group balances](docs/screenshots/group-balances.jpg) | ![Add expense](docs/screenshots/add-expense.jpg) |

| All expenses (as Rahul) | Notifications |
| --- | --- |
| ![All expenses](docs/screenshots/all-expenses.jpg) | ![Notifications](docs/screenshots/notifications.jpg) |

## Technologies

- **Frontend:** React 19, React Router 7 and Vite 6. Styling is plain CSS with no UI framework.
- **Backend:** Node.js 20+, Express 5 (native async error handling), Mongoose 8 and zod 3.
- **Database:** MongoDB. For a zero-setup demo it can also run on `mongodb-memory-server`.
- **Testing:** Vitest with Supertest. API tests run against a real in-memory MongoDB; the client uses Vitest with jsdom.
- **Tooling:** npm scripts and `concurrently`. AI assistants: Claude Code (built the app) and the Code0 VS Code extension (two review and feature tasks); see [AI development experience](#ai-development-experience-code0).

## Architecture

```
┌────────────────────────┐   /api (Vite proxy)  ┌──────────────────────────────────────────┐
│  React client (Vite)   │ ───────────────────▶ │  Express API                             │
│  pages/  components/   │   JSON + X-User-Id   │  routes → validate(zod) → controllers    │
│  api/client.js         │ ◀─────────────────── │            │                             │
│  context/AppContext    │                      │            ▼                             │
└────────────────────────┘                      │  services: splitService, ledger,         │
                                                │  simplifyDebts, balanceService,          │
                                                │  notificationService                     │
                                                │            │                             │
                                                │            ▼  Mongoose models            │
                                                └────────────┼─────────────────────────────┘
                                                             ▼
                                                     MongoDB collections:
                                     users · groups · expenses · settlements · notifications
```

### Project structure

```
splitwise-mern/
├── server/
│   ├── src/
│   │   ├── config/        env + MongoDB connection (real or in-memory)
│   │   ├── models/        User, Group, Expense, Settlement, Notification (+ toJSON plugin)
│   │   ├── validators/    zod schemas for every request
│   │   ├── middleware/    validate, currentUser (X-User-Id), errorHandler
│   │   ├── services/      splitService, ledger, simplifyDebts, balanceService, notificationService
│   │   ├── controllers/   users, groups, expenses, settlements, notifications
│   │   ├── routes/        single API router
│   │   ├── seed/          demo dataset
│   │   ├── app.js         Express app factory (used by tests)
│   │   └── server.js      entry point
│   ├── scripts/seed.js
│   └── tests/             unit/ (pure logic) + integration/ (HTTP + MongoDB)
├── client/
│   └── src/
│       ├── api/           fetch wrapper + endpoint functions
│       ├── context/       acting user, refresh signal, toasts
│       ├── hooks/         useApi (loading/error/stale-response handling)
│       ├── components/    ExpenseForm, ExpenseList, SettleUpForm, Layout, UI kit
│       ├── pages/         Dashboard, Activity, Groups, GroupDetail, Friends, FriendDetail, Notifications
│       └── utils/         money parsing/formatting, split preview
└── docs/screenshots/
```

### Data model

| Collection | Key fields |
| --- | --- |
| `users` | `name`, `email` (unique), `phone`, `bio`, `imageUri` |
| `groups` | `title`, `description`, `imageUri`, `members[] → users`, `createdBy` |
| `expenses` | `title`, `amount`, `currency`, `paidBy`, `splitType`, `splits[{user, amount, percent?}]`, `group?`, `isSettled`, `date`, `notes`, `__v` (version) |
| `settlements` | `from`, `to`, `amount`, `currency`, `group?`, `note`, `date` |
| `notifications` | `user`, `type`, `message`, `expense?`, `group?`, `read` |

### Key design decisions

1. **Money is stored as integers in minor units** (paise): `12050` means ₹120.50. Floating-point rounding can never create or lose money. The UI parses decimal input as a string, not with float multiplication.
2. **Splits always add up to the total.** Equal splits hand leftover paise to the first participants, and percentage splits use the largest-remainder method. A Mongoose `pre('validate')` hook enforces this rule a second time.
3. **Balances are derived, not stored.** Each expense becomes "debt edges" (`from` owes `to` an amount), and each payment becomes a reverse edge. Balances are summed from these edges when they're read. This avoids the lost updates on shared balance counters that the article warns about, because there is no mutable counter to race on.
4. **Optimistic concurrency on edits.** `PUT /expenses/:id` must include the `version` the client last read. The update is an atomic compare-and-swap on `__v`.
5. **Debt simplification** (from the article): creditors and debtors go into two max-heaps. The largest debtor pays the largest creditor `min(debt, credit)`, and any leftover goes back on its heap. The result has at most *n−1* payments, and every user's net balance stays the same.
6. **Single currency, no auth.** The article scopes both out. Each deployment uses one currency (`CURRENCY`, default `INR`), and the acting user is chosen in the UI and sent as an `X-User-Id` header.

### REST API

All endpoints are under `/api`. Errors always have the shape `{ "error": { "message": "...", "details": ... } }`.

| Method | Endpoint | Article name | Notes |
| --- | --- | --- | --- |
| GET | `/health` | | API and DB status |
| GET/POST | `/users` | | list (`?search=`), create |
| GET/PATCH | `/users/:id` | `getUser` | |
| GET | `/users/:id/balances` | | pairwise balances and a summary |
| GET | `/users/:id/expenses` | | `?with=<friendId>` lists expenses shared with one friend |
| GET | `/users/:id/groups` | | |
| GET | `/users/:id/notifications` | | includes the `unread` count |
| POST | `/users/:id/notifications/read-all` | | |
| GET/POST | `/groups` | `makeGroup` | `?member=` filter |
| GET/PATCH | `/groups/:id` | `getGroup` | |
| GET | `/groups/:id/users` | `getUsersInGroup` | |
| POST | `/groups/:id/members` | | add members |
| DELETE | `/groups/:id/members/:userId` | | returns 409 if the member's balance isn't zero |
| GET | `/groups/:id/expenses` | `getGroupExpenses` | `?page=&limit=` |
| GET | `/groups/:id/balances` | | net per member and suggested payments |
| GET | `/groups/:id/payment-graph` | `getGroupPaymentGraph` | simplified payments |
| GET | `/groups/:id/summary` | | total spend, expense count and top payer (generated with Code0) |
| GET | `/groups/:id/settlements` | | |
| POST | `/expenses` | `addExpense` | |
| GET | `/expenses/:id` | `getExpense` | |
| PUT | `/expenses/:id` | `editExpense` | needs `version`; returns 409 if stale |
| DELETE | `/expenses/:id` | | |
| POST | `/expenses/:id/settle` | `settleExpense` | |
| GET/POST | `/settlements` | | record or list payments (`?user=`, `?group=`) |
| DELETE | `/settlements/:id` | | undo a payment |
| PATCH | `/notifications/:id/read` | | |

Example: create an expense of ₹1,200 that Asha paid and that is split 50/50 between Rahul and Priya:

```http
POST /api/expenses
X-User-Id: <asha-id>
Content-Type: application/json

{
  "title": "Fuel",
  "amount": 120000,
  "paidBy": "<asha-id>",
  "splitType": "PERCENTAGE",
  "participants": [{ "user": "<rahul-id>", "percent": 50 }, { "user": "<priya-id>", "percent": 50 }],
  "group": "<group-id>"
}
```

## Setup and installation

**Prerequisites:** Node.js 20 or later and npm. MongoDB 6+ is optional, because the in-memory mode below needs no install.

```bash
git clone <this-repo-url>
cd <repo-folder>
npm run install:all          # installs root, server and client dependencies
cp server/.env.example server/.env   # optional: edit MONGODB_URI, PORT, CURRENCY
```

## Running the app

**Option A: zero setup.** This starts an in-memory MongoDB preloaded with demo data. The data is lost when the server stops.

```bash
npm run dev:memory
```

**Option B: with your own MongoDB** (local `mongod`, Docker or Atlas, set through `MONGODB_URI`):

```bash
# e.g. docker run -d -p 27017:27017 mongo:7
npm run seed     # optional: load demo data (replaces existing data)
npm run dev
```

Then open **http://localhost:5173**. The API runs on http://localhost:5000/api, and Vite proxies `/api` to it. The demo data has four people (Asha, Rahul, Priya and Vikram) in two groups. Switch between them with the selector at the top right to see each person's balances and notifications.

To create a production build of the client: `npm run build` (output goes to `client/dist`).

## Testing

```bash
npm test            # server (unit + API integration) and client tests
```

- **Server: 40 tests.**
  - *Unit tests* cover every split type and its rounding, invalid splits, ledger netting, pairwise balances, and debt simplification (chain collapsing, at most n−1 payments, net balances preserved).
  - *Integration tests* send real HTTP requests to a real (in-memory) MongoDB. They cover validation (400), unknown or malformed ids (400/404), duplicate emails (409), malformed JSON, group membership rules, balances after expenses and payments, payment-graph simplification, optimistic-locking conflicts (409), settling, notifications (the actor is excluded), the friend-filtered expense list, currency rejection, partial payments and overpayments, and the group summary.
- **Client: 7 tests** for money parsing and formatting and for the split preview.
- **Manual end-to-end check in the browser:** the dashboard totals were checked by hand against the seed data. I then added an exact-split expense (the form blocked a mismatched split), recorded a suggested payment, checked the notifications as another user, and edited an expense to a percentage split.

Bug found and fixed during testing: on the expense form, clicking empty space in a participant row toggled that person's checkbox, because the `<label>` stretched across the whole grid column. It is now sized to its text (`justify-self: start`).

> **Windows note:** `mongodb-memory-server` keeps its MongoDB binary under `node_modules/.cache`. If the project sits in a very deep folder (path longer than 260 characters), the binary fails to start with `spawn … ENOENT`. Move the project to a shorter path, or point `MONGOMS_SYSTEM_BINARY` at a copy of the binary in a short path such as `C:\mongo\mongod.exe`.

## Known limitations

- **No authentication or authorization.** The article scopes auth out. Anyone can act as any user (via `X-User-Id`) and edit or delete any expense. A real deployment would add JWT/OAuth and check that the caller is involved in an expense.
- **One currency per deployment.** There is no currency conversion, and the API rejects any other currency with a 400.
- **Payments aren't linked to expenses.** "Mark settled" removes an expense's debts, and "Settle up" records a payment between two people. Doing both for the same money cancels it twice. The UI warns about this before marking an expense settled.
- **In-app notifications only.** There is no email or push, and the UI refreshes them on navigation or after an action rather than through websockets.
- **Balances are computed when read.** This is O(number of expenses) per request: fine for friend groups, but at large scale it would need cached or materialized balances updated by events (the article also mentions caching).
- **Hard deletes and no activity log.** The article treats an activity log as out of scope. Deleting an expense or payment removes it permanently.
- **Pagination.** The API paginates, but the UI loads up to 200 expenses per list.
- **No group deletion and no image upload.** `imageUri` fields exist, but the UI doesn't use them.

## AI development experience (Code0)

**Tools:** most of SplitEase was built with an AI coding assistant (Claude Code). The [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (v2.3.2, Code-Zero agent, OpenRouter "Auto (free)" model) was then used on the finished codebase for the two tasks below. Neither assistant's output was accepted without checking. Every claim was tested against the code, and every change was run through the test suite.

**How Code0 was used:** each task was given to Code0 as a prompt in VS Code. Code0 explored the repository by itself (reading files, searching, running commands) and then answered or edited code. Its output was reviewed in three ways: comparing its claims with the source, writing tests that reproduce or disprove them, and keeping only what held up.

**Why only two tasks:** Code0's free OpenRouter tier allows 50 model requests a day. A single agent task with tools used about 20–40 requests, so the two tasks below used up the day's quota (47 of 50). More tasks can be added once the quota resets.

| # | Task | How Code0 helped | What was verified independently | Outcome |
| --- | --- | --- | --- | --- |
| 1 | **Understanding the code and auditing the balance logic.** Prompt: *"Explain how `ledger.js` and `balanceService.js` turn expenses and settlements into per-user balances. Are there any edge cases where balances could be wrong?"* | Code0 read the services, models and controllers itself (21 tool calls) and gave a correct account of the debt-edge model: who owes whom from each expense split, reversed edges for payments, netting, the pairwise view and the two-heap simplification. While reasoning, it noticed that the ledger ignores each record's `currency`. | Each claim was checked against the code and with tests. **Confirmed:** a request with `currency: "USD"` was accepted (201), and the amount would have been added to INR balances. **Refuted:** "deleted users" (there's no endpoint that deletes users), "payments are all-or-nothing" (a new test shows partial payments and overpayments work), and "settlements are created in balanceService" (they're in `settlementController`). **Reframed:** Code0 called the double-counting risk a race condition. A probe test showed it happens one step after another: recording a payment and then marking the same expense settled cancels the debt twice (balance 0 → −₹5). | Added `server/src/utils/currency.js`, so expenses and payments in any other currency now get a 400. Added 2 integration tests (currency rejection; partial payments and overpayments). Added a confirmation warning to "Mark settled" and documented the double-count as a known limitation. |
| 2 | **API creation.** Prompt: *"Add a `GET /api/groups/:id/summary` endpoint that returns total group spend, number of expenses, and the top payer. Follow the existing route → validate → controller pattern."* | Code0 read the router, controllers, `validate` middleware and zod schemas, then followed the existing conventions: it reused the `byId` validator, `findGroupOr404` and `.lean()` queries, and put the handler in `groupController.js`. It handled an empty group (`topPayer: null`) and a missing payer ("Unknown user", as `balanceService` does). It ran `npm test` afterwards. | **Its edit tool failed 7 times** with "old_string was not found", probably because Git on Windows had checked the files out with CRLF line endings. It fell back to rewriting the whole 182-line controller. The rewrite was compared with the original: only the import line and the new function differ. **It wrote no tests for the endpoint**, and its "all 37 tests pass" referred only to the tests that already existed. **It worked in a separate clone of the repo**, so its change had to be applied to this project. **Review notes:** it loads every group expense into memory and runs a separate `countDocuments` query (a MongoDB `$group` aggregation would do both in one query), and when two payers tie, the first one found wins. Both are acceptable for group-sized data. | The endpoint was kept as Code0 generated it, and a test was added for it: an empty group, totals across three expenses, the top payer, a non-group expense correctly left out, and 404 for an unknown group. All 40 server tests pass. |
