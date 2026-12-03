# Studio verification

The checks run a production Next build and Chromium against a fresh PostgreSQL 16 database on GitHub Actions. No job deploys the site or writes a customer booking. The CI database accepts only disposable fixtures.

| Area | Coverage |
| --- | --- |
| Build | Locked dependencies on Node 24, ESLint, both database migrations, the production build and strict TypeScript checks. |
| Availability | Service length and cleanup buffers, shorter shifts, holidays, exceptional openings, barber absence and booking lead time. Spring and autumn Belgrade clock changes use actual elapsed time. |
| Conflicts | Competing SQL inserts for the same barber leave one reservation. A follow-up conflicting insert is rejected by the exclusion constraint. Concurrent guest retries return one durable booking. |
| Guest journey | Select a service and real slot, enter contact details, switch languages, review, confirm, revisit the private management link, reschedule and cancel. The tests verify the stored row and released/occupied time. |
| Administrative access | Local Supabase Auth HTTP stand-in, a real database role, missing-session denial, same-origin checks and appointment approval in the normal API. |
| Gallery | Published fixture images open in the real viewer. Arrow and Escape keys navigate and close the dialog. |
| Map and consent | The public city view and Google profile work before location verification. An approved entrance enables directions. A real MapLibre canvas uses a test style. Optional providers are requested only after consent, with interaction controls, explicit routing, provider failure fallback and revocation covered. |
| Notifications | Pending and confirmed states, reminder scheduling, unauthorized worker requests and unconfigured providers. The automated tests send no actual email or SMS. |
| Responsive presentation | Full-page captures at 320, 390, 768, 1024, 1440 and 1920 pixels in Serbian Latin, Hungarian and English, in both themes. Tests check for horizontal overflow, a decodable hero image, working contact links, reduced motion and persisted theme. |

## Measured results

[Reference run](https://github.com/lahosdavid61-blip/grsabarbershop/actions/runs/47076580246) completed the build, type check, lint, seven PostgreSQL test counts including the parent suite and four Playwright scenarios. The run produced 36 full-page images. A simulated mobile Lighthouse run on its local production server measured performance 97, accessibility 100, LCP 2.468 seconds and CLS 0.0012. The complete Lighthouse JSON is included in each successful run's studio-qa artifact. Production network latency and field INP require an actual deployment.

[Desktop](previews/desktop.jpg) · [Mobile](previews/mobile.jpg) · [All 36 first viewports](previews/responsive-matrix.jpg). In the matrix, rows increase from 320 to 1920 pixels. Column pairs are Serbian, Hungarian and English, each in light and dark mode.

## Repeat locally

Use a disposable PostgreSQL database named studio_test on localhost or 127.0.0.1. The fixture helper checks that condition before touching records. Export DATABASE_URL, a test STUDIO_SECRET, SITE_ORIGIN=http://127.0.0.1:3000, CRON_SECRET=disposable-test-worker-token and NEXT_PUBLIC_ROUTING_URL=https://route-fixture.invalid/route/v1/driving/ **before building**. The browser test intercepts that example routing endpoint. Playwright starts the app and local Auth stand-in. Leave their ports 3000 and 54321 free.

~~~sh
npm ci
npm run lint
npm run migrate
npm run test:db
npm run build
npm run typecheck
npx playwright install --with-deps chromium
npm run test:e2e
node scripts/visual-review.mjs
~~~

Actual Supabase project sign-in, verified mail sender, SMS delivery, the chosen routing provider and restoration from production backups require the owner's configured services. The gallery carries no unapproved haircut or client photographs. The authenticated dashboard, slots and book-by-phone mode were tested separately.
