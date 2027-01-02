# KIRA TOP UP

Static storefront for game top-ups and mobile packages in Mozambique:
[kiratopup.github.io](https://kiratopup.github.io/).

The customer site and admin UI are plain HTML, CSS, and browser JavaScript,
hosted on GitHub Pages. Supabase provides the live catalog, order APIs, admin
data, and storage. There is no build step or server-side code in this
repository.

## Project layout

```text
/
├── index.html                 Customer storefront and checkout shell
├── admin.html                 Admin sign-in and dashboard (noindex)
├── 404.html                   GitHub Pages not-found page
├── css/
│   ├── style.css              Customer-site styles
│   └── admin.css              Admin styles
├── js/
│   ├── app.js                 Catalog sync, navigation, checkout, orders
│   ├── admin.js               Admin auth, order/product tools, exports
│   ├── games-data.js          Local product metadata and fallback catalog
│   ├── epay.js                Optional ePay client flow
│   ├── banner-cedo.js         Early banner request and image prioritization
│   ├── kira-storage.js        Safe JSON storage with memory fallback
│   ├── checkout-validation.js Shared checkout and phone validation
│   ├── megas-dados.js         Static mobile-package catalog
│   ├── megas.js               Mobile-package selection and WhatsApp handoff
│   ├── motion.js              Image loading and checkout-sheet gestures
│   ├── marquee.js             Game-logo strip
│   ├── splash.js              Legacy helper, not loaded by current pages
│   └── supabase-init.js       Customer Supabase client
├── images/, fonts/            Site assets and font license
├── teste/                     Public test copy with write-blocking safeguards
├── dev/index.html             Separate development checkout client
├── manifest.webmanifest       PWA metadata
├── robots.txt, sitemap.xml    Search indexing files
├── supabase-config.js         Unreferenced duplicate public config constants
└── googlecda80d9312091189.html
                                Search Console verification file
```

`teste/` intentionally duplicates much of the production site so changes to
shared behavior must be checked in both locations. Its banner clearly marks it
as a test; a `fetch` guard blocks mutating Supabase requests. It still reads
public catalog/banner data. `dev/index.html` is a separate development client
pointing at a different Supabase project; it is not the production storefront.
It calls that project's `dev-shop` Edge Function and uses signup for a
development session. `noindex` does not restrict access; keep that project
isolated from production data and credentials.

## Runtime and local development

No package install, bundler, or environment file is required for the static
site. Serve the repository root over HTTP, for example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. The `admin.html`, `teste/`, and `dev/`
pages can be opened from the same local server. The development checkout
requires its separate Supabase project and Edge Function to be available.

Node.js 18 or newer is used only for the dependency-free automated checks:

```sh
npm test
npm run check:js
```

These checks do not replace browser, payment-provider, backend, or load tests.

The production page uses classic scripts and shared globals. Keep the
dependency order in `index.html`: early banner request; game metadata and
ePay client; `app.js`; mobile-package data and logic; external Turnstile and
Supabase SDK; `supabase-init.js`; then visual helpers. In particular,
`games-data.js` and `epay.js` must load before `app.js`, and Supabase
initialization must complete before `DOMContentLoaded` handlers use `window.db`.
The admin page loads the Supabase SDK before `js/admin.js`.

## Architecture and data ownership

| Area | Client implementation | Source of truth |
|---|---|---|
| Game/product display | `js/app.js` joins local game metadata to live rows | Supabase `games` and `products` |
| Game art and copy | `js/games-data.js` provides fallback metadata | Local assets; some image paths can be overridden by Supabase |
| Mobile packages | `js/megas-dados.js` and `js/megas.js` | Static catalog in this repository; currently unlinked from customer navigation |
| Checkout | `js/app.js` validates form input and calls the secure order endpoint | Edge Function and database |
| Optional ePay | `js/epay.js` calls the ePay endpoint for config, pay, and status | Edge Function/payment provider |
| Customer order history | `js/app.js` stores the customer's local list and refreshes status | Supabase order-tracking RPCs |
| Admin | `admin.html` and `js/admin.js` | Supabase Auth, RPCs, tables, and Storage |
| Banners | `js/banner-cedo.js` and `js/app.js` | Supabase `banner_images` and `imagens` Storage bucket |

The frontend references these backend objects:

- Tables/views: `games`, `products`, `orders`, `payments`,
  `epay_payments`, and `banner_images`.
- RPCs: `is_admin_member`, `track_order`, `track_order_token`,
  `admin_hide_order`, `admin_set_status`, `admin_update_product`,
  `admin_add_product`, `admin_remove_product`, `admin_move_product`,
  `admin_set_game_cover`, `admin_banner_add`, `admin_banner_set_text`,
  `admin_banner_set_schedule`, `admin_banner_move`, and
  `admin_banner_remove`.
- Edge Functions: `create-order-secure` and `epay-pay`.
- Storage bucket: `imagens`.
- The separate development page calls `dev-shop` in its development project.

These names and fields describe calls made by the checked-in client; they are
not a database schema. SQL migrations, RLS policies, RPC definitions, Edge
Function source, and payment-provider configuration are maintained outside
this repository and were not available for verification here. Keep their
schema and deployment documentation with the backend project.

## Customer order lifecycle

1. The storefront loads game/product rows from Supabase. Local
   `games-data.js` supplies display metadata and a fallback while live prices
   are unavailable; the warning in the UI is intentional.
2. The customer selects a product, enters the game ID/zone or phone number,
   chooses M-Pesa/e-Mola, and completes Cloudflare Turnstile.
3. The client matches the selected product to an active Supabase product and
   sends its product ID, customer fields, payment method, and Turnstile token
   to `create-order-secure`. The backend must revalidate all input and
   determine the authoritative price and order status.
4. On success, the backend returns an order code, price, and (where enabled)
   tracking token. The browser stores a copy in `localStorage`.
5. With ePay enabled, the client uses `epay-pay` to request payment and poll
   status. Otherwise, it opens a WhatsApp message containing the order details
   so the customer can send proof of payment.
6. The customer order screen refreshes status through the tracking RPCs. The
   local history is per-browser/device and can be removed by the customer.

The browser must never be treated as authoritative for payment confirmation.
Only a server-verified payment event should move an order to paid/delivered.
The backend implementation needed to verify that behavior is not in this
repository.

## Admin lifecycle

The admin page signs in with Supabase Auth, checks membership with
`is_admin_member`, and requires an `aal2` MFA session before showing the
dashboard. Admin mutations are requested through RPCs. The page also reads
orders/products, manages banners and covers, and exports order/payment data
as CSV. These client-side checks are usability controls only; database
permissions and every RPC must enforce authorization independently.

The admin page is public as a static file and marked `noindex`; that is not an
access-control mechanism. Access must be enforced by Supabase Auth, MFA, RLS,
and server-side authorization.

## Configuration and security

- `js/supabase-init.js`, `js/admin.js`, `js/banner-cedo.js`, and
  `supabase-config.js` contain the Supabase URL and a `sb_publishable_...`
  key. A publishable key is expected to be visible in browser code; it is not
  a secret and must be constrained by backend RLS and function authorization.
- The Turnstile site key is public. The secret key belongs only in the
  server-side Edge Function configuration.
- Never add a Supabase `service_role` key, database password, payment-provider
  secret, MFA seed, or private access token to this public repository.
- Admin sign-in/MFA, content-security policies, Subresource Integrity for the
  Supabase CDN script, and HTML escaping/text APIs are present in the client.
  Their presence does not establish that backend authorization or payment
  verification is correct.
- Before a production release, inspect the backend repository for RLS on
  every exposed table, `SECURITY DEFINER` RPC search paths/authorization,
  Edge Function input validation, Turnstile verification, idempotency, rate
  limits, and payment-provider signature/status verification.
- GitHub Pages serves static files; response security headers cannot be
  confirmed from the source tree alone. Review live response headers and
  account/deployment settings separately.

## Updating the site

- **Live prices and products:** manage them through the authenticated admin
  panel; the database is the live source. `games-data.js` contains fallback
  metadata and images, not the authoritative price list.
- **Game metadata or fallback art:** edit `js/games-data.js` and keep any
  referenced files under `images/`.
- **Mobile packages:** edit `js/megas-dados.js`; verify package values with
  the operator before publishing.
- **Styles:** edit `css/style.css` or `css/admin.css`.
- **Banners and covers:** use the admin panel; image uploads go to the
  Supabase `imagens` bucket.
- **Test copy:** update relevant `teste/` files deliberately. Keep its
  write-blocking guard and visible test notice intact.
- When changing cached JS/CSS, increment the matching `?v=` query in each
  HTML entry point that loads that asset (`index.html`, `admin.html`, and the
  corresponding files under `teste/`).

The existing Megas screen is intentionally kept out of customer navigation
until its package availability and prices are verified. The current static
data has packages only for Movitel; Vodacom and Tmcel are empty. Do not expose
the screen merely to make the view reachable.

## Testing and scale

There are no backend or browser end-to-end tests in this repository. The
dependency-free Node test suite checks local asset references, catalog
integrity, mobile-payment and game-ID validation, unavailable/corrupt local
storage, script wiring, and initial order status. JavaScript syntax is checked
separately. The suite does not replace browser end-to-end or backend testing.

The stated target of 1,000 orders per minute has not been measured or
validated. The frontend currently performs catalog reads on page load,
individual order-status RPCs for local orders, and periodic admin polling.
Before claiming that capacity, benchmark the deployed Edge Functions,
database transactions, payment-provider limits, and admin queries under
representative load. Add request idempotency, queue/back-pressure where
appropriate, database indexes based on query plans, and monitoring/alerts in
the backend; none can be validated from this static client repository.

## Deployment

GitHub Pages is configured to publish the `main` branch from the repository
root. A push to that branch triggers the Pages build. Check the Pages build
status and smoke-test the live site after publishing; this repository does
not include a separate deployment workflow.

Before pushing, run `npm test` and `npm run check:js`, inspect the complete
diff, and confirm any changed payment/catalog behavior against the Supabase
backend. Do not test real payments against production.
