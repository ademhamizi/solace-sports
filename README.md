# SOLACE SPORTS

Online store and back office for a sports retailer in Lebanon. CSC 490 Software Engineering, Phase IV.

Customers browse, build kits and order gear. Employees process orders and stock. Managers run the catalogue, the staff and the audit log. Everyone signs in through the same door and sees only what their role allows.

**Live site:** https://solace-sports.vercel.app/

## Team

| Member | Module | Built |
| ------ | ------ | ----- |
| Doha Sanaknaki | Customer (M1) | Shop, search and filters, cart, checkout (cash, card, Whish), my orders and cancelling, profile and saved addresses, wishlist, Build Your Sports Kit |
| Talia Itani | Employee (M2) | Order list and status updates, cancellations, stock list and adjustments, refunds, low-stock alerts, employee dashboard |
| Sarah Ghanawi | Manager (M3) | Products, prices, sizes and colours, sports and categories, thresholds, employees and permission grants, low-stock alerts on the manager dashboard |
| Adem Hamizi | System (M4) | Project setup and CI, database schema and migrations, sign-in, sessions, lockout, password rules and reset, access checks, audit log, close account, test data |
| Nouran AbdelRahman | Gear Finder, reports (M5) | Gear Finder for customers and its rules page, sales reports |

## Features

- **Customers:** register and sign in, browse by sport, search and filter, wishlist, build and save sports kits, cart, checkout with cash on delivery or a simulated card or Whish payment, follow and cancel orders, close their account.
- **Employees:** process orders (Pending, Processing, Shipped, Delivered), cancel with a reason, refund card payments, adjust stock, handle low-stock alerts.
- **Managers:** products, sizes and colours, sports and categories, staff accounts, permission grants, Gear Finder rules, sales and low-stock reports, the audit log.
- **Gear Finder:** recommends gear from the sport, level, budget and preference a customer gives.

## Quick start

You need Node.js 22. No database server is needed: development uses [PGlite](https://pglite.dev), a full PostgreSQL that runs inside Node and stores its files in `.data/`.

```bash
npm install
npm run db:setup     # create the tables and load demo data
npm run dev          # http://localhost:3000
```

Stop `npm run dev` before running any `db:` script. PGlite allows one process at a time.

### Two data sets

| Command                   | Loads                                                                                                                 | Use it for                        |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `npm run db:reset`        | Demo store: 20 products with brands, 6 orders, Gear Finder rules, alerts, a week of audit history                     | Building and the presentation     |
| `npm run db:reset:phase3` | Phase III Appendix F (Table 14), word for word: Running Shoe X1, SO-2001 to SO-2007, order 1001, every listed account | Running the Chapter IX test cases |

Both wipe the local database first. Appendix F leaves a few passwords blank. Those accounts use `Solace-Test-2026` (customers) or `Solace-Test-Staff-2026` (staff).

### Demo accounts

| Role     | Name        | Email                 | Password               |
| -------- | ----------- | --------------------- | ---------------------- |
| Manager  | Adem Hamizi | `manager@solace.test` | `Manager-Solace-2026`  |
| Employee | Rana Saliba | `rana@solace.test`    | `Employee-Solace-2026` |
| Employee | Omar Fares  | `omar@solace.test`    | `Employee-Solace-2026` |
| Customer | Maya Haddad | `maya@solace.test`    | `RunFast2026`          |

Rana holds a granted `ADJUST_STOCK` permission and has one low-stock alert open. Omar has only the employee role. These passwords exist only in the seed data.

## Stack

| Layer              | Choice                                                       |
| ------------------ | ------------------------------------------------------------ |
| Web and app server | Next.js 16 (App Router, Server Components, Server Actions)   |
| Language           | TypeScript                                                   |
| UI                 | React 19, Tailwind CSS 4, Archivo and IBM Plex Mono          |
| Database           | PostgreSQL 17: Supabase when shared, PGlite on a laptop      |
| Data access        | Drizzle ORM with versioned SQL migrations                    |
| Passwords          | Argon2id (`@node-rs/argon2`): 19 MiB, 2 iterations, own salt |
| Validation         | Zod                                                          |
| Tests              | Vitest, against a real in-memory PostgreSQL                  |

## Architecture

The code follows the four layers of Phase III, Section VII.B. Each layer only calls the one below it.

| Layer (Phase III)                      | Folder                      | What lives there                                         |
| -------------------------------------- | --------------------------- | -------------------------------------------------------- |
| User interface                         | `src/app`, `src/components` | Pages, forms and shared UI pieces                        |
| User communications                    | `src/server/auth`           | Sign-in, sessions, lockout, password reset, access check |
| Information retrieval and modification | `src/server/modules/*`      | One folder per sub-system in Table 9                     |
| System database                        | `src/server/db`             | Schema, migrations, triggers, seed data                  |

```
src/
├── app/                      pages (thin: check access, call a module, render)
│   ├── (auth)/               login, register, forgot and reset password        M4
│   ├── account/              customer account and password & security           M1, M4
│   └── office/               back office, menus filtered by permission
│       ├── audit-log/        manager's view of the audit log                    M4
│       ├── orders/  stock/                                                      M2
│       ├── products/  employees/                                                M3
│       └── gear-finder/  reports/                                               M5
├── components/               logo, buttons, fields, notices, idle-timeout warning
├── lib/                      small helpers shared by server and browser
└── server/                   never sent to the browser
    ├── auth/                 user communications layer                         M4
    ├── db/                   schema, migrations, seed                          M4
    └── modules/
        ├── accounts/  audit/                                                   M4
        ├── catalog/  cart/  checkout/                                          M1
        ├── orders/  inventory/                                                 M2 (orders shared with M1)
        └── gear-finder/  reports/                                              M5
tests/                        one file per area, test names carry Phase III test case IDs
```

## Testing

**Automated tests.** 277 tests (`npm test`) run against a real in-memory PostgreSQL database, with 90.55% statement coverage (`npm run test:coverage`; NFR-08 asks for 70%). A test that covers a Phase III test case starts with its ID, for example `TC-EMP-07-01`.

**Chapter IX test cases.** All 219 test cases were executed on the final build on 30 November 2026, with the Table 14 data loaded (`npm run db:reset:phase3`). The results are in the final report, Chapter IX and Appendix G.E.

| Result | Test cases |
| ------ | ---------- |
| Passed | 202 |
| At least one step failed | 7 |
| Partly executed | 3 |
| Not executed (they need production monitoring, a load-test machine, a backup restore, usability participants, screen readers or Safari) | 7 |

## Known issues

Found while executing the test cases, and not yet fixed:

- The staff order list has no payment-method column (TC-EMP-07-01) and no sort option (TC-EMP-08-01).
- When an order changed in the meantime, the message does not show its current status (TC-EMP-21-01).
- The audit log cannot be filtered to stock changes alone (TC-MGR-23-01).
- Signing out opens the sign-in page instead of the home page (TC-CUS-05-01).
- On the cart page the product picture link has no accessible name, and at 320 px the store menu is 26 px wider than the screen (TC-NFR-07-01).
- IP addresses are stored for sign-in sessions and the audit log, beyond the personal data listed in NFR-09 (TC-NFR-09-01).

## Contributing

**Protect every page and server action.** The first line decides who may continue. A refusal answers HTTP 403 and is written to the audit log (FR-SYS-06).

```ts
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";

export default async function StockPage() {
  const viewer = await requirePermission(Permission.ViewStock);
  // ...
}
```

`requireViewer()` asks only for a signed-in account. `requireOwnership(viewer, ownerId)` checks the "Own" permissions, for example a customer opening one of their orders. `getViewer()` returns the account or `null` and never redirects.

**Tag staff changes with who made them.** Prices, thresholds, stock levels, order statuses and grants are audited by database triggers. Run the write inside `withActor` and the entry carries the right name:

```ts
import { withActor } from "@/server/db";

await withActor(viewer, (tx) =>
  tx.update(productVariant).set({ stockQuantity: 14 }).where(eq(productVariant.variantId, id)),
);
```

Checkout should do the same with the customer as the actor. Customer changes are left out of the audit log, since the order history covers them.

**Change the schema through migrations.** Edit `src/server/db/schema/*.ts`, run `npm run db:generate`, then `npm run db:migrate`, and commit the new file in `src/server/db/migrations`. Never edit a migration that is already on `main`.

## Database

The schema follows the ER model in Phase III Appendix C, in the five areas of Appendix B: accounts and access, catalogue, shopping, orders and payments, and stock alerts. Gear Finder rules sit beside the catalogue. Additions to the Phase I schema:

- `session` and `login_attempt` for sign-in (FR-SYS-02, FR-SYS-05)
- `brand` and `gender` on products (FR-CUS-09, FR-CUS-12)
- `phone` on saved addresses and `delivery_phone` on orders (FR-CUS-26)
- `stock_alert` for low-stock alerts (FR-EMP-28 to 30, FR-MGR-26)
- a `REFUNDED` payment status (Member 2's refunds)
- old and new values on `audit_log` (FR-SYS-08)

The database enforces these rules itself, whatever code runs against it:

- stock never falls below zero, and every product variant is unique per size and colour
- one open low-stock alert per variant, closed automatically when a manager updates that variant's stock
- one account per email, stored in lower case
- Delivered and Cancelled orders cannot change
- a grant needs a delegable permission, an active employee and an active manager (FR-SYS-07)
- the audit log is append-only. Updates, deletes and `TRUNCATE` are refused, and rows older than one year may be purged
- row level security is on for every table, so Supabase's public Data API sees nothing (IF-3)

### Using the shared Supabase database

1. Create a project in the Frankfurt region and copy the **Session pooler** connection string.
2. `cp .env.example .env` and set `DATABASE_URL` to that string.
3. `npm run db:setup` once for the whole team. After that, each schema change only needs `npm run db:migrate`.

## Security requirements in code

| Requirement | Where                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------- |
| FR-SYS-01   | `server/auth/sign-in.ts`: one path, one generic error, timing-safe for unknown emails       |
| FR-SYS-02   | `server/auth/lockout.ts`: 5 failures lock the address for 15 minutes                        |
| FR-SYS-03   | `server/auth/password.ts`: 8 or 15 characters, breached list, no composition rules          |
| FR-SYS-04   | `server/auth/recovery.ts`: single-use link, 30 minutes, only the SHA-256 is stored          |
| FR-SYS-05   | `server/auth/sessions.ts`: 128-bit token, idle 15 or 30 minutes, 12 hours at most           |
| FR-SYS-06   | `server/auth/current.ts`: `requirePermission`, 403 plus an audit entry                      |
| FR-SYS-07   | migration `0002`: grant trigger                                                             |
| FR-SYS-08   | migration `0002` triggers, `server/modules/audit`, `/office/audit-log`                      |
| FR-SYS-10   | `server/modules/accounts/security.ts`: `closeAccount`                                       |
| NFR-04      | `server/auth/policy.ts`, cookie flags in `current.ts`, security headers in `next.config.ts` |
| IF-1        | `components/session-timeout.tsx`: 60-second warning before an idle sign-out                 |

All the limits live in one file, `src/server/auth/policy.ts`.

## Scripts

| Command                   | What it does                                               |
| ------------------------- | ---------------------------------------------------------- |
| `npm run dev`             | Start the app on port 3000                                 |
| `npm test`                | Run every test against a fresh in-memory database          |
| `npm run test:coverage`   | Same, with a coverage report (NFR-08 asks for 70% or more) |
| `npm run lint`            | ESLint                                                     |
| `npm run typecheck`       | TypeScript, including route types                          |
| `npm run db:generate`     | Write a migration from schema changes                      |
| `npm run db:migrate`      | Apply pending migrations                                   |
| `npm run db:seed`         | Load demo data into an empty database                      |
| `npm run db:reset`        | Delete the local database and set it up again              |
| `npm run db:reset:phase3` | Same, with the Phase III Appendix F test data              |

## Working together

- Branch from `main` as `feature/<module>-<topic>`, for example `feature/orders-status-update`.
- Open a pull request. CI runs lint, types, tests and a production build, and it must pass before merging.
- Link the issue and list the Phase III requirement IDs in the pull request.
- Name tests after the Phase III test cases they cover (`TC-EMP-07-01 ...`) so the report can point at them.
