# FM Luxe

FM Luxe is a four workspace repository. Each application has its own development command and talks to the backend over HTTP; the storefront also receives stock changes over WebSockets.

## Layout

- `desktop/` — FM IMS Electron, React, and Tailwind operations app. Electron exposes a narrow preload IPC bridge, stores pending sale mutations in SQLite, and uses `ADMIN` / `EMPLOYEE` role checks from the API.
- `frontend/` — public React storefront and live stock catalog.
- `backend/` — Express API, PostgreSQL pool, transactional inventory and sales operations, RBAC middleware, and `/ws/stock` broadcaster.
- `backend/packages/` — database and printer workspace packages used by FM IMS.
- `shared/` — TypeScript domain types, Zod schemas, and enums shared by all apps.

## Setup and run

Use Node.js 20+ and PostgreSQL. Run `npm install`, copy `backend/.env.example` to `backend/.env`, and set `DATABASE_URL`. The backend applies PostgreSQL migrations at startup. To configure the local operator accounts, run `npm run seed --workspace @fm-ims/db` (`admin@gmail.com` and `test@gmail.com`, both with password `12345678`).

Run each app in a separate terminal:

```sh
npm run dev:api
npm run dev:desktop
npm run dev:frontend
```

Use `npm run dev` (or `npm run dev:all`) to launch the API and desktop together. The default API origin is `http://127.0.0.1:4100`. Desktop reads `FM_IMS_API_URL`; storefront reads `VITE_PUBLIC_API_URL`. The storefront requests `/api/public/catalog` and listens on `/ws/stock`. Set `CORS_ORIGIN` in the backend environment to the allowed browser origins.

For a UI walkthrough without PostgreSQL, use `npm run dev:demo` and sign in as `admin@gmail.com` with password `12345678`. This local demo mode grants the ADMIN UI session without making an API or database request.

The seeded credentials are `admin@gmail.com` / `12345678` (ADMIN) and `test@gmail.com` / `12345678` (EMPLOYEE). Electron uses context isolation with Node integration disabled. The renderer accesses its native capabilities only through `desktop/src/preload.d.ts`.
