# Tactical Trends Marketplace — Auction Hub V2.2
Seller category access and admin navigation contrast correction
30 December 2026

## Prerequisite
Install this incremental update on top of Auction Hub V2.1 and the responsive admin combined release. It replaces just nine source files; do not install earlier auction versions over it.

## What was corrected
- Seller Studio previously disabled auction types according to both the seller's approval and the marketplace live switches. Practice hosting was also incorrectly tied to practice bidder approval. All categories approved for a seller can now be selected and saved, including an Open-only or Practice-only seller (the form defaults to their first permitted category).
- The separate marketplace participation switches remain in effect. If a category or the Auction Hub is paused, a newly scheduled room is saved as a private draft, visible to the owner/authorized room operators and admin, and not discoverable in the public/practice listings or public livestream endpoints. When the category is enabled and the host clicks Go live, the current approved terms, methods, commission and deposit policy are captured, and the room becomes available to its intended audience. A draft's items must still satisfy the approved deposit requirements.
- A seller approved for Practice can control and view their own Practice room without separate practice bidder approval. Other practice viewers and bidders still need their separate access approval; the seller cannot bid in their own room. Assigned practice staff retain their existing access requirements.
- Seller Studio shows a clear notice if live participation is paused, and the Go live action is disabled until enabled. Sellers without category approval cannot create the corresponding room. Existing live auction limits, wallet controls, payment verification and previously scheduled/live auction snapshots remain in place.
- Admin navigation now uses an explicitly light, white menu with dark forest green labels, a dark green active row with white text, a gold menu toggle, larger touch targets, more readable group headings, and single column navigation on phones. The section and sorting dropdowns use explicit dark foreground / white option colours and high contrast focus indicators; both Auction and Hub Operations benefit. All styles are scoped to the admin workspace.

## Install

1. Commit or back up your current project. Prefer a time with no live auctions for this backend restart.
2. Extract this ZIP and merge the backend and frontend folders into your existing OnlineStore project root. Replace only the listed paths; do not replace entire directories. No new environment variables, npm dependencies or root build are required.
3. Build the frontend and commit your changes:

```powershell
cd "E:\Web Projects\OnlineStore\frontend"
npm run build
cd ..
git status
git add backend/auctions frontend/src
# If your Render deployment tracks frontend/build, include the freshly built output:
# git add frontend/build
git commit -m "Fix seller auction permissions and improve admin menu contrast"
git push origin -u main
```

Restart the backend or allow Render to redeploy it. If Render only runs npm install and serves a committed build, include your regenerated frontend/build as usual. The ZIP excludes build output, backend/app.js, CORS, PaymentMethod.jsx, environment files, tests, node_modules and package manifests.

## Recommended checks

1. Go to Admin → Auction Operations → Sellers. Select your Approved seller, tick Secure, Open and Practice Auction permissions, and save. No reapproval is necessary if the three permissions are already saved.
2. In Seller Studio, refresh room status, then Create an auction. All three types should be available. An approved individual type can be saved even if marketplace live participation for that type is paused.
3. Go to Admin → Auction Operations → Settings. Enable Open Auctions, confirm the approved responsible bidding terms and configured payment arrangements, and save. Enable Private Practice Auctions if you want sellers to conduct practice sessions. Keep Secure Auctions enabled only when the bank and wallet terms are configured. If these settings are already enabled there is no need to change them.
4. Return to Seller Studio and refresh. Creating and starting an approved type should work subject to the existing video, live-slot and payment configuration requirements. Open and Secure require a distinct livestream video when live; Practice video is optional. A room saved while paused stays private until it is started, at which point the current launch terms are captured.
5. Test Practice with the approved seller and a separately approved practice bidder. Confirm the seller can host without separate bidder approval; other users cannot see the private draft or bid on the host's own room.
6. On iPhone/Android, open the admin Menu and verify the white rows, readable dark text, gold Menu/Close button and active green row. In Auction Operations and Hub Operations, test the native section dropdown. Check desktop menu and restricted staff navigation as well.

## Verification
16 backend regression tests passed (transaction/persistence doubles, no live Atlas changes); 32 targeted frontend tests passed across 5 suites. Production frontend build completed with existing lint warnings. Calculated colour contrast: menu 12.01:1, active page 10.00:1, section dropdown 12.84:1, toggle 8.75:1, group headings 8.24:1. Physical device/browser and production deployment validation are still required. No live site or real payments were modified.
