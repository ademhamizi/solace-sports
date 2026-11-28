## What this changes

<!-- One or two sentences. -->

## Requirements

<!-- The Phase III IDs this covers, e.g. FR-EMP-07, FR-EMP-08 -->

## How it was tested

<!-- Test files or Phase III test cases (TC-...) that now pass, plus anything checked by hand. -->

## Checklist

- [ ] Every new page and server action starts with `requirePermission(...)` or `requireViewer()`
- [ ] Staff writes to prices, stock or order status run inside `withActor(...)`
- [ ] Schema changes come with a generated migration (`npm run db:generate`)
- [ ] `npm run lint`, `npm run typecheck` and `npm test` pass locally
- [ ] Screenshots added for UI changes
