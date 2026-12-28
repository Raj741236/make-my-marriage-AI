# Make My Marriage — Project status

## Current progress

The scaffold, public landing page and development and test databases are ready. Visitors can explore the product at `/` using sample wedding data.

**In progress** — Registration at `/register` is a frontend preview. Use synthetic details. The form checks inputs in the browser and simulates submission without creating an account.

**Next step** — Implement the user model and registration API, verify against `mmm_test`, then replace simulated submission. Login is still a placeholder. The sample terms and privacy copy must be finalized before accepting real registrations.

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

### 4. Registration frontend preview — Complete

Verified on 2026-12-28.

- Built the responsive [registration form](../src/modules/auth/components/register-form.tsx) using the existing rings logo and local ceremony photograph. Added draft Terms of Service and Privacy Policy pages.
- Added React Hook Form and Zod validation, independent password visibility controls, a 12–128 character password rule and loading and preview completion states.
- Checked layouts from 320px to 1440px and exercised validation, password matching, draft links, submission and reset on mobile and desktop. No registration request was sent.
