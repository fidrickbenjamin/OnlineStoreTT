# Tactical Trends Marketplace — Compact Catalogue Update
Release: 25 December 2026

## What this update changes
- Food Hub: compact two-column food-photo grid on typical mobile devices, with responsive desktop columns. Each tile displays the item name and price or available variant price range. Tap a tile to view the full description, variants, sides/extras, quantity and live total. Existing menu category swipe and basket remain available.
- Convenience Hub and Hardware Hub: compact single-column product rows with a thumbnail, product name, brief excerpt of its existing description, price or variant price range and an arrow. Tap a row to view the full product details and configure the purchase. Product spotlight uses the same row style. Search and category filtering remain available.
- Existing basket, order, payment, delivery and price calculation paths remain in use. Adding a matching variant with conflicting extras prompts the shopper to review the existing selection; it does not silently replace extras. Marketplace, Property Hub and the other hubs retain their existing presentation.

## Install
This is an incremental source overlay for the current version of the project, including the preceding Restaurant Partner Portal update. Back up or commit local changes before applying it. Extract the ZIP into the project root (the folder containing frontend and backend). Allow the five listed source files to be replaced and the three new files to be added. The manifest identifies every source file and its checksum. The README and manifest are documentation only; they do not need to be copied into the application.

In PowerShell:
```powershell
cd "E:\Web Projects\OnlineStore\frontend"
npm run build
cd ..
git status
git add .
git commit -m "Compact hub catalogue update"
git push origin -u main
```
No new packages, root build, backend changes, environment variable updates, database migration or payment configuration are required. The ZIP intentionally excludes build output, node_modules, tests, configuration files, environment files, payment components, backend/app.js and all backend source. For the existing Render workflow, include the newly generated frontend build in the commit if your service serves the committed build. Ensure the diff contains only the intended changes before pushing.

## Verify after installation
1. Open a restaurant on a phone: see two photo tiles across, tap a dish, select a variant and optional extra, change the quantity and verify the total. Add to the order and check the floating basket and existing checkout.
2. Browse both store hubs: confirm compact rows, search and category tabs, open a variant product and add it to the basket. Check unavailable items cannot be added.
3. Check desktop and narrow screens, confirm Marketplace and Property Hub remain as before, and verify checkout normally.

## Validation performed
Production React build completed with existing unrelated warnings. All 61 targeted tests across eight suites passed, including seven new catalogue interaction tests. Representative mobile and desktop layouts were inspected locally with sample product data. No live deployment was performed.
