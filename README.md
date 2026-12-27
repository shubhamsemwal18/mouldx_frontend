# MouldX Frontend

Web app for MouldX, a B2B mould rental marketplace in India. Customers find and book moulds, hosts list and manage them, and admins review profiles, listings and bookings.

Built with Next.js 16 (App Router), React 19, TypeScript, CSS Modules and Tailwind CSS 4.

## Setup

You need Node.js 20.9 or later and a running MouldX backend, which is in a separate repository.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local`:

   ```dotenv
   NEXT_PUBLIC_API_BASE_URL=http://localhost:5001/api
   NEXT_PUBLIC_ASSET_BASE_URL=https://your-asset-host
   ```

   | Variable | Purpose |
   | --- | --- |
   | `NEXT_PUBLIC_API_BASE_URL` | Backend URL, including `/api`. Defaults to `http://localhost:5001/api`. |
   | `NEXT_PUBLIC_ASSET_BASE_URL` | Host that serves listing images. Optional when images come directly from S3. |

   These values are visible in the browser, so do not put secrets in them.

3. Start the app and open [http://localhost:3000](http://localhost:3000):

   ```bash
   npm run dev
   ```

When the backend runs with `NODE_ENV=development`, the OTP for signup and login is always `123456`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Check types |

There is no automated test suite.

## Main areas

| Path | Who it is for |
| --- | --- |
| `/`, `/explore` | Everyone. `/` shows the host dashboard to hosts in host mode. |
| `/login`, `/signup`, `/verify-otp` | Signed-out users |
| `/onboarding` | Users completing profile verification |
| `/bookings`, `/inbox`, `/profile` | Signed-in users |
| `/owner/*` | Approved hosts |
| `/admin/*` | Admins |

## Project structure

```text
app/               Routes, grouped by audience
app/components/    UI components, grouped by feature
app/lib/           API clients, authentication, types and shared helpers
public/            Images and video
```

Code conventions, authentication details and API client rules are in [CLAUDE.md](CLAUDE.md).
