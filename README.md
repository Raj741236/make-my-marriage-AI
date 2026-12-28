# Make My Marriage

Make My Marriage is a portfolio project for Indian couples and families planning a wedding together. The planned platform covers shared planning, invitations, RSVPs, expenses and private media.

See [Project status](docs/Project%20Status.md) for completed milestones, current limitations and the next planned feature.

## Local setup

Use Node.js 24 (tested with 24.20.0) and npm 12 (tested with 12.0.2). From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the URL printed by Next.js. Check the navigation, product preview tabs and FAQ. Stop the server with Ctrl+C. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

The public landing page and registration preview run without database credentials. At `/register`, use fictional details to try validation and simulated submission. No account is created. The terms and privacy pages contain sample copy.

## Local MongoDB Atlas setup

The Make My Marriage project uses the free `mmm-cluster` in AWS Mumbai. Allow only your current public IP in Atlas Network Access. If your IP changes, replace the old entry. Keep credentials in the ignored files below. See [.env.example](.env.example) for the URI format.

| Environment | Local file        | Database   | Database user   |
| ----------- | ----------------- | ---------- | --------------- |
| Development | `.env.local`      | `mmm_dev`  | `mmm_dev_user`  |
| Test        | `.env.test.local` | `mmm_test` | `mmm_test_user` |

Each file defines `MONGODB_URI`. Leave it unset in the shell to avoid overriding the selected file. Next.js loads the development file during `npm run dev`. Standalone test scripts must set `NODE_ENV=test` and load `.env.test.local` before connecting.

Use `await connectDatabase()` from [src/lib/db.ts](src/lib/db.ts) in server code. Register models on the returned Mongoose connection. The helper rejects mismatched database names and production access. Use synthetic data in both environments.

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

Before review, run `npm run format:check` and `npm run check`. Start the production server, reload the home page at desktop and mobile widths, and check for console errors. Run `npm run test:auth` for offline user model and credential tests. These use Node’s test runner and a mocked MongoDB driver.

Use [the credential service](src/modules/auth/services/credentials.ts) for registration and authorized password changes. Profile queries support direct assignments, `$set` and `$unset`. Avoid raw collection writes, which bypass model middleware. The model accepts the current node-argon2 encoding profile only. Update the format check and tests before changing the hashing parameters.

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
