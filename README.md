# Make My Marriage

Make My Marriage is a portfolio project for Indian couples and families planning a wedding together. The planned platform covers shared planning, invitations, RSVPs, expenses and private media.

**Current milestone — public landing page.** The dashboard and five interactive previews use sample data. Login, registration, privacy and terms have temporary pages under `app/(pending)`. Replace each pending route when its feature ships. No accounts, API endpoints, database, email, storage or deployment services are configured.

## Local setup

Use Node.js 24 (tested with 24.20.0) and npm 12 (tested with 12.0.2). From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the URL printed by Next.js. Check the navigation, product preview tabs and FAQ. Stop the server with Ctrl+C. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

No environment variables are required. See [.env.example](.env.example). Keep future local secrets in the ignored `.env.local` file.

## Development commands

| Command                | Purpose                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `npm run dev`          | Start Next.js with development reloads                                                 |
| `npm run lint`         | Check Next.js and TypeScript lint rules with zero warnings allowed                     |
| `npm run typecheck`    | Generate route types and check TypeScript without emitting JavaScript                  |
| `npm run format:check` | Check formatting of the scaffold                                                       |
| `npm run format`       | Format source, configuration and this README while leaving docs and the lockfile alone |
| `npm run build`        | Compile the production application                                                     |
| `npm run check`        | Run lint, type checking and the production build in order                              |
| `npm start`            | Serve the production build locally after a successful build                            |

Before review, run `npm run format:check` and `npm run check`. Start the production server, reload the home page at desktop and mobile widths, and check for console errors. Automated tests are deferred for V1.

## Architecture and layout

The planned modular monolith uses Next.js App Router with TypeScript. Future REST handlers belong under `app/api/v1` and feature code under `src/modules`. Introduce those directories as features arrive.

- [app/](app/) contains the routes, local fonts and Tailwind CSS v4 theme.
- [src/modules/landing/](src/modules/landing/) contains the landing page sections and sample data. Photos are in [public/images/landing/](public/images/landing/).
- [src/lib/utils.ts](src/lib/utils.ts) provides the shadcn/ui class name helper. The alias `@/*` resolves to `src/*`.
- [components.json](components.json) configures shadcn/ui. Shared layout, branding and link components live under [src/components/](src/components/).
- [docs/](docs/) contains the approved designs.

Use npm and keep `package-lock.json` in sync with the pinned dependencies. ESLint 9 is pinned for compatibility with the plugins bundled by eslint-config-next. Upgrade when the plugin chain supports ESLint 10.

## Project documentation

- [Product requirements](docs/Product%20Requirements%20Document.md)
- [System architecture](docs/System%20Design%20Architecture.md)
- [Database design](docs/Database%20Design.md)
- [API design](docs/API%20Design.md)
