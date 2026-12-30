# Tactical Trends Marketplace — Auction Hub V2.1 & Responsive Admin Workspace
30 December 2026 | Combined incremental release

## What this release contains

**Multi-auction hosting**
- Each existing/new seller defaults to one simultaneous live auction. Admin can approve 1–10 rooms per seller under Auction Operations → Sellers. The seller may choose single-room mode or use their approved allowance in Seller Studio.
- Marketplace-wide capacity defaults to three live rooms, adjustable from 1–20 under Auction Operations → Settings → Live hosting capacity. Secure, Open and private Practice all consume slots. Three is a conservative starting configuration, not a guarantee of Render performance. Start with one seller / one live room, then test two before increasing the cap.
- Scheduled auctions do not consume a live slot. Overlapping estimated sessions show an advisory warning at creation; sessions do not automatically begin/end according to the estimate. Ending or cancelling a room frees its slot. Lowering limits below the current live count is rejected.
- Each live room has a separate product queue, one active product, server countdown, chat, winner and purchase records. A video ID cannot be reused across simultaneously live rooms. It may be reused after the first room ends.
- Seller Studio shows status counters, room cards, live capacity, filters and per-room sales. Room summaries refresh every 30 seconds; the selected room uses the existing real-time stream. Open room controls in a new tab or assign each room to a different staff member.
- Room-specific operator and chat moderator access. Assign a registered auction username from the Room team section. Operators can set the video, start a room, open a queued item, pause/resume/extend a timer, end the room, and moderate chat. Chat moderators can moderate chat only. Neither can manage seller bank details, payouts, the queue or room/team assignment, or cancel the room; they cannot bid in a room they have staffed. The owner and admin retain their existing control permissions.
- An operator with a normal customer account can sign in, create an auction username under Wallet & inbox, visit /auction-hub/studio, and select Rooms assigned to you. They do not need an approved seller account. Private Practice staff also need practice access.
- Real bids, verified deposits, unused balance refunds, Open declared budgets, Practice simulated funds, checkout, winner notifications, settlement and payment evidence retain the Auction Hub V2 rules. No new payment gateway or monetary wallet has been introduced.

**Responsive administration**
- Includes the previous complete 25-file responsive admin patch, with the Auction Operations component upgraded for V2.1. The shared mobile menu, section selectors, labelled table cards, responsive forms/modals, and individual Secure/Open finance cards apply across the admin workspace.
- Marketplace orders, dashboard, catalogue/business operations, finance, payment/mail settings, seasonal appearance, property enquiries, products, users, reviews, promotions and delivery administration retain their functionality.
- Desktop keeps the sidebar and table layout. Mobile layouts reorganize financial cards, forms, tables, navigation, and room controls to fit a narrow screen.

## Installation

Prerequisite: the current Marketplace with Auction Hub V2 (Secure/Open/Practice) already installed. This ZIP combines V2.1 and the responsive admin patch; you do not have to install the separate responsive patch first. Do not install older Auction Hub files on top of it.

1. Finish active auctions, arrange a quiet maintenance window, and back up or commit the current source and normal database backup. This update changes the auction live-room index automatically on the first auction transaction.
2. Extract this ZIP. Merge its backend and frontend folders into your existing OnlineStore project root, replacing the files requested. Do not replace entire folders. Copy all new files as well. See UPDATE-MANIFEST.json for exact paths and checksums.
3. Build only the frontend. No root build, npm install, new dependency or new environment variable is required for this update.

```powershell
cd "E:\Web Projects\OnlineStore\frontend"
npm run build
cd ..
git status
```

4. Test locally where possible. Restart the backend after copying, or let Render restart it during deployment. The application requires the existing MongoDB Atlas replica set (as Auction Hub already did). The database user must have normal index-management permissions. On the first auction transaction, the application creates the hosting gate collection/indexes and removes only the old unique partial Live-per-seller index. No manual index drop or data rewrite is required. Do not deploy older auction code while one seller has several live rooms; end the extra rooms first if you need to roll back.
5. If your existing Render build command only runs npm install, include your freshly rebuilt frontend/build output in your Git commit as usual, provided your repository tracks it. The build folder is deliberately not shipped. Review git status and commit only your intended changes.

```powershell
git add backend/auctions frontend/src
# If your current deployment tracks frontend/build, also run:
# git add frontend/build
git commit -m "Add multi-auction hosting and responsive admin workspace"
git push origin -u main
```

No backend/app.js, CORS, config/env, build, node_modules, package manifests, test files, or PaymentMethod.jsx are included.

## First setup and acceptance checks

1. Sign in as full admin. Open Auction Operations → Settings. Confirm the marketplace live limit is 3. Save a different value only if needed.
2. Open Sellers. Choose an approved test seller and set Maximum simultaneous live auctions to 2. Save seller decision. Leave category permissions as intended.
3. For a safe test use two Private Practice rooms, with the seller and test operator approved for practice. In Seller Studio, choose Use my approved live room allowance. Create two rooms with distinct titles; overlap estimated times deliberately to see the advisory if exceeding the allowance. Create another room for capacity testing.
4. Start room A and room B. A third live room from the same seller is rejected. If using real video in a test, reuse the first video ID and verify it is rejected whilst that room is live. Practice video is optional. 
5. Open one product in each room, use separate test bidder accounts, verify countdowns, bids and winner notices stay in the right room. Verify practice creates no real payment or payout. End one room after the active lot finishes; verify a slot becomes available.
6. Assign an operator by their auction username. Sign in as that operator separately, access Seller Studio, and verify only their assigned rooms can be managed. Confirm they cannot edit seller settings, remove products, cancel rooms, read bank/payout data, or bid in the assigned room. Revoke the assignment and confirm controls are denied.
7. Attempt to reduce seller/platform capacity below active room counts; the save should be rejected. Complete active rooms and save successfully.
8. On phones and tablets, check Admin navigation and Auction Operations (Overview, Settings, Sellers, Auctions, Payment evidence, Purchases & payouts), then Hub Operations, Dashboard, Orders, Products, Users, Reviews, Promotions, Property Inquiries, Appearance, and reports. Check labels, full currency amounts, action buttons and form fields. Also check desktop layout and restricted hub staff navigation.

## Verification and limits

Backend: 15 automated tests passed (existing Secure/Open/Practice engine and hosting regression tests with isolated persistence doubles, including serialized concurrent lifecycle attempts, duplicate video IDs, capacity and role checks).
Frontend: see final release verification in UPDATE-MANIFEST.json. A broader suite includes an unrelated older ProductItem test that expects the old programmatic card navigation, although the existing card now uses links; that source is intentionally outside the patch.
Production frontend: compiled successfully with existing warnings. Real MongoDB replica-set concurrency, actual Render capacity and physical-device layout still need the deployment checks above; no production database, site, or real payment was modified during development.
