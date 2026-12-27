@AGENTS.md

# MouldX frontend

Guidance for Claude Code when working in this repository.

## Project

Next.js web app for MouldX, a B2B mould rental marketplace (India). One app serves three audiences:

- Customers browse moulds, complete KYC, request date-range bookings, chat and review.
- Hosts ("owners" in code and URLs) list moulds and track bookings, earnings and reviews.
- Admins review KYC, listings and bookings, and manage users, categories, support, testimonials and FAQs.

All data comes from the separate Express backend (`mouldx_backend`, checked out next to this folder). Its `docs/*.md` files are the API contracts for bookings, catalogue, listing updates, chat, reviews and admin notifications. Read the relevant one before changing a feature.

## Stack

- Next.js 16 App Router, React 19, TypeScript (strict). Import alias `@/*` points at the repo root, e.g. `@/app/lib/api`.
- `axios` for the API. State is React context and hooks; there is no data-fetching or state library.
- CSS Modules next to each component, plus Tailwind 4 utilities. Bootstrap 5.1 CSS and JS also load from a CDN in `app/layout.tsx`, so generic class names such as `container`, `row` and `btn` pick up Bootstrap styles.
- `lucide-react` for icons, `embla-carousel-react`, `react-easy-crop` and `konva`/`react-konva` for the listing photo editor, `react-select` in the KYC form, `framer-motion` in the search overlay.
- `qrcode.react` is installed but unused.

## Commands

```bash
npm run dev         # http://localhost:3000
npm run build       # next build --webpack
npm start           # serve the build
npm run lint        # eslint
npx tsc --noEmit    # type check
```

There are no automated tests. Run lint and the type check after editing. Linting the whole repo is slow, so lint the files you changed: `npx eslint <paths>`.

## Environment

Set in `.env.local` (git-ignored). `NEXT_PUBLIC_*` values are exposed to the browser, so never put secrets in them.

- `NEXT_PUBLIC_API_BASE_URL`: backend URL including `/api`. Defaults to `http://localhost:5001/api`.
- `NEXT_PUBLIC_ASSET_BASE_URL`: public asset host, added to the allowed image hosts in `next.config.mjs`. Restart after changing it.

The backend must allow the frontend origin (`CORS_ORIGINS`), because requests send the refresh cookie.

## Layout

```text
app/layout.tsx         Fonts, Bootstrap CDN, AuthProvider, ConditionalLayout
app/page.tsx           `/`: customer home or host dashboard, chosen by active role
app/(auth)/            login, signup, verify-otp (signed-out only)
app/(customer)/        bookings, inbox, profile, onboarding (KYC)
app/explore/           Public catalogue; [id] detail, [id]/dates, [id]/confirm (checkout)
app/owner/             Host area: moulds, bookings, inbox, reviews
app/admin/             Admin panel; sidebar items are NAV_SECTIONS in admin/layout.tsx
app/verify-email/      Landing page the backend redirects to from email links
app/components/        UI grouped by feature; shared/ and layout/ are cross-feature
app/lib/               API clients (*-api.ts), auth, types, formatting and hooks
```

Static pages: about, contact, faqs, privacy-policy, terms-and-conditions, data-deletion, coming-soon.

Many pages are thin wrappers around a component, and booking and chat screens are shared by customer, host and admin through a `view` or `admin` prop. Change the component in `app/components/bookings` or `app/components/chat` and check all three areas.

Redirect-only routes kept for old links: `/owner` and `/owner/profile`, `/owner/onboarding/*` (in `next.config.mjs`), `/booking-success`, the `[...legacy]` pages, and `/owner/moulds/[id]/edit`, which opens the listing form at `/owner/moulds/new/product?id=`.

## API client

- Send backend requests through `apiClient` in `app/lib/api.ts`, wrapped in the matching `app/lib/*-api.ts` module. Do not call it directly from components.
- Responses are `{ success, message?, data }`; modules return the unwrapped `data`. Show errors with `getApiErrorMessage(error, fallback)`, or `bookingError` for booking conflicts.
- Pass `skipAuthRefresh: true` on public endpoints so signed-out visitors are never sent to login.
- Direct `fetch` is only for uploading to presigned S3 URLs.

## Auth and roles

- The access token lives in memory only (`auth-storage.ts`); the refresh token is an httpOnly cookie. Never store tokens in web storage. `localStorage` holds only a hint that a session exists.
- On a 401 the client refreshes once through a shared promise and retries. A rejected refresh clears the session and redirects to login; network failures do not log the user out. Requests that change the cookie go through `withSessionLock` to stay in order across tabs.
- Use `useAuth()` for the user and KYC state, and wait for `loading` before redirecting.
- Route protection is client-side, in the layouts: `(auth)`, `(customer)`, `onboarding`, `OwnerArea`, `admin/layout.tsx` and `ConditionalLayout`. The backend is the real access check.
- `approvedRoles` from the backend grants access. The active role (`active-role.ts`, customer or owner mode) is only a display preference and must never be used as permission.
- KYC status decides where users land: `getOnboardingPath` and `getUserLandingPath` in `auth-routing.ts`. Unapproved users can still use `/inbox`. Admins are redirected out of customer and host pages.
- Validate `next` redirect targets with `getSafeNextPath` and `getAuthenticatedEntryPath`.

## Conventions

- Dates for bookings are `YYYY-MM-DD` strings in Asia/Kolkata. Use `booking-dates.ts` and the `today` value the server returns, not the browser clock.
- Blocked ranges from the API already include the 3-day cooldown. Do not add it again.
- Show historical bookings from their `snapshot`, never from current product data or prices.
- Payment is manual. Label it as reported, never as paid or verified.
- Chat has no websockets. Generate one `clientMessageId` per message and reuse it when retrying. General support tickets have `booking: null`.
- Listing media: `uploadListingMedia` (`media-api.ts`) returns a Media ID. KYC documents: `uploadPrivateFile` (`upload-api.ts`) returns a key. Private files are opened through a presigned read URL.
- Photo edits are stored as fractions of the source image and rendered on canvas before upload (`image-edit.ts`).
- Listing edits send the `revisionId` they were opened with; handle the 409 when it is stale.
- Wrap `localStorage` and `sessionStorage` access in `try/catch` and guard for server rendering, as the helpers in `app/lib` do.
- These values are duplicated from the backend; change both sides: `india-states.ts`, `brand-logo.ts`, `FAQ_CATEGORIES` in `faqs-api.ts`, upload limits in `media-api.ts`, and the patterns in `validators.ts`.
- `app/data/moulds.ts` is old sample data that nothing imports. Do not build on it.
- Style: double quotes, semicolons, 2-space indentation. Match the surrounding file.
