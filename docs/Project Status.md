# Make My Marriage — Project status

## Current progress

The scaffold, public landing page and development and test databases are ready. Visitors can explore the product at `/` using sample wedding data.

**Next planned feature** — Build account registration at `/register`, followed by login and password recovery.

**Still pending** — `/register`, `/login`, `/privacy` and `/terms` display temporary pages. User models, account creation, authentication, live wedding workspaces and production infrastructure are pending.

## Milestone history

### 1. Project scaffold — Complete

Committed on 2026-12-25 in `3626f67`.

- Set up Next.js App Router, TypeScript, Tailwind CSS and shadcn/ui configuration.
- Added local development commands and checks for formatting, linting, types and production builds.
- Added the product requirements, architecture, database and API design documents.

See the [setup and development guide](../README.md) for commands and prerequisites.

### 2. Public landing page — Complete

Committed on 2026-12-25 in `27d93fb`.

- Implemented the responsive [homepage](../app/page.tsx) from Google Stitch, including mobile navigation, a wedding dashboard preview, feature descriptions, planning steps, an FAQ and registration links.
- Added the shared theme, locally hosted Inter and Manrope fonts, wedding photos and reusable branding and navigation components.
- Built five interactive previews covering the dashboard, event calendar, guests and RSVPs, vendor shortlist and photo gallery. These use [sample data](../src/modules/landing/sample.ts). The homepage describes expense tracking without showing sample financial figures.

Formatting, lint, type checks and the production build passed during implementation. Browser checks covered mobile and desktop layouts, navigation, keyboard controls, previews, image loading, FAQs and hover behavior.

### 3. Development and test databases — Complete

Verified on 2026-12-28.

- Created the Make My Marriage Atlas project and a single free cluster in AWS Mumbai. Restricted network access to the current development IP.
- Configured `mmm_dev` and `mmm_test` with separate database-scoped users and local credentials. Added a [Mongoose connection helper](../src/lib/db.ts) that reuses connections.
- Verified read, write, cleanup and connection reuse in both environments. Atlas denied access to the opposite database for each user. Only an empty `_connection_checks` collection remains in each database.
