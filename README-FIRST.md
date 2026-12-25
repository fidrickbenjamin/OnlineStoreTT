# Tactical Trends Marketplace — Premium welcome update
Prepared 24 December 2026

## Install this update
This is a SOURCE UPDATE for your existing project, not a complete project or a built website. It assumes your latest hubs, seasonal appearance, PayPal and Mobanking upgrades are already installed.

1. Back up your current project or commit it to Git.
2. Extract this ZIP into a temporary folder. Copy its frontend folder into your existing OnlineStore folder, merging matching folders and replacing the four matching source files. Keep all three new source files too. Do not replace your entire frontend folder with this smaller update folder.
3. In PowerShell, go into your project's frontend folder and build:

   cd "E:\Web Projects\OnlineStore\frontend"
   npm run build

4. Deploy the rebuilt frontend using your existing hosting process. If your backend serves frontend/build, ensure that generated folder reaches the deployment. If your hosting builds the frontend automatically, keep its existing build step. This ZIP intentionally does not contain build output.
5. Follow the acceptance checks below. To roll back, restore the four replaced files from your backup, remove the three new files, rebuild frontend and redeploy.

No new packages, backend changes, database migrations or environment variables are required. Keep your existing packages, project settings and credentials.

## What changed
- A focused welcome chooser with a featured Marketplace card plus Food, Convenience, Hardware, Service, Ride and Delivery hub cards.
- Brand colours, gentle individual hub accents, inline vector icons, a restrained seasonal badge and a readable hierarchy.
- Desktop: three hub columns. Mobile: two columns, with an independently scrolling body so all choices remain accessible while the heading, close control and footer stay available.
- Removed product categories, deals and business-listing shortcuts from this welcome chooser.
- Product categories now open in a separate Marketplace shopping dialog, with category/subcategory search, popular categories and a View all control.
- Property Hub stays in the existing navigation. It is deliberately omitted from the seven-choice welcome screen.
- Existing Shop categories navigation and homepage Browse categories button open the retail dialog. New Explore hubs navigation reopens the chooser.

## When customers see it
- Automatically on the first ordinary home-page visit in a tab session.
- It does not automatically interrupt direct hub links, product pages, search/filter URLs, payment/order/checkout routes, anchors or URLs containing skipSplash=true.
- Reloading the same tab after seeing it does not show it again. This uses sessionStorage key tt:welcome:seen:v2 and stores no personal information. Browser session restoration/duplicated tabs follow normal browser sessionStorage behaviour.
- If sessionStorage is denied, an in-memory fallback prevents repeated display during the current app runtime; it cannot persist through a complete reload.
- Customers can reopen it any time through Explore hubs.
- Your own link containing ?skipSplash=true still intentionally bypasses the automatic welcome. For a first-visit check, use a fresh tab session with the plain home URL.

## Admin and seasonal behaviour
The welcome chooser uses the existing /api/v2/hubs/config response. It respects enabled hubs, their labels and the order provided by the existing backend. Paused hubs are omitted. Routes remain fixed to the known internal hub routes.

While availability loads, customers can still enter Marketplace. If loading fails, a Try again option is shown and Marketplace remains accessible. Unverified fallback hub links are not presented by this chooser. Existing navigation and HubGate behaviour elsewhere were retained.

The seasonal label uses the existing seasonal context, with no extra theme request, timer or new holiday schedule. This update does not change your seasonal admin configuration.

## Files included
Four replacements:
- frontend/src/components/CategorySplash.jsx
- frontend/src/components/CategorySplash.css
- frontend/src/components/Home.jsx
- frontend/src/components/layout/Header.jsx

Three additions:
- frontend/src/components/MarketplaceCategories.jsx
- frontend/src/components/shared/welcomeSession.js
- frontend/src/components/shared/HubIcon.jsx

Also included: this README and UPDATE-MANIFEST.json with source checksums.

## Exclusions and payment protection
No backend/app.js, CORS configuration, .env/.env.production/.env.development/.evn.production, config.env, build folder, node_modules, lockfiles, tests or preview fixtures are included. PaymentMethod.jsx and all other payment files are excluded.

All 15 source files in the latest Mobanking update were compared byte for byte with this working copy and are unchanged. The PayPal result and Mobanking interface regression tests pass. This is a navigation/presentation update, not another payment change.

## Validation and known limits
- 37 targeted automated tests passed across welcome navigation, session behaviour, Mobanking interface and PayPal result handling.
- Production npm run build passed, with existing warnings in unrelated source files.
- Browser review at desktop width and in a 390 x 844 CSS-pixel mobile iframe: complete seven-card layout, seasonal badge, internal scrolling and final hub-card accessibility. Full-card visual review used a static fixture exported from the real rendered components with test hub configuration; the local static preview had no working backend API. The real app's loading-error fallback and separate category search-to-filter navigation were also reviewed in-browser.
- Physical iOS/Android devices, live admin configuration, real payments and production deployment were not tested here.
- A full frontend test run also found an existing ProductItem.test.jsx failure: its old test expects the retail card container click to invoke useNavigate, while the current component uses link navigation. That ProductItem source matches the earlier Service Hub audit update byte for byte and was not edited or packaged here. This unrelated failure has not been silently removed or repaired in this welcome-only update.
- This change does not certify traffic capacity. Backend response times, hosting capacity, checkout reliability and production monitoring remain separate operational checks.

## Acceptance checks after deployment
1. In a fresh tab session, visit the plain homepage and confirm Marketplace plus your enabled hubs appear.
2. Choose each enabled hub and verify its destination. Confirm Property Hub remains available in navigation.
3. Close the welcome, reload and confirm it stays closed. Reopen with Explore hubs.
4. Open a direct food/product/payment/order URL and a skipSplash=true link; confirm no automatic welcome interrupts it.
5. Open Shop categories, search Fasteners, choose Hardware and verify the category filter. Confirm closing either dialog restores access to the page.
6. On phone and desktop, check readable labels, scrolling, close button, keyboard Tab/Shift+Tab and Escape. Check a long custom hub label and the current seasonal badge.
7. Pause a hub in your existing admin settings, allow the existing configuration refresh or reload, and confirm the card is omitted. Restore it afterward if it was only a test.
8. Confirm existing cart and payment journeys remain available. This ZIP has not changed their implementation.
