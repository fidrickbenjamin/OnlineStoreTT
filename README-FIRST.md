# Tactical Trends Marketplace — Auction Hub V2.3
Unsold-lot decisions and rerun controls · 30 December 2026

## Prerequisite
Install over the V2.2 Seller Access and Admin Menu update. This incremental release replaces seven auction source files only. Existing payment settings, admin menu, multi-room hosting and approved auction categories are retained.

## How it works
When the server countdown expires with no bids, or with bids below the configured reserve price, the item becomes Unsold and no purchase is created. The existing settlement engine releases any held Open bidding credits, Secure wallet deposit or Practice simulation budget. The seller or assigned room operator can then choose:
- **Rerun unsold lot** — opens another attempt for the same item with its configured opening price, bid increment, reserve, deposit (where applicable), timer and automatic extension rules. Bids start from scratch and the previous attempt remains in history.
- **Start next lot** — starts the first queued product. An earlier unsold product can still be restarted from its individual queue row while the room has no active item.
- **End livestream** — ends the auction if no lot is running; any completed purchases are retained.

The viewer room announces an unsold item and waits for the host. A restarted item displays its new attempt number and countdown. The host does not need to restart the livestream or create another auction account. No automatic rerun is triggered.

Each attempt has its own identifier and bid history, and the old attempt is linked to its successor. The old bid window cannot accept new bids. Sold, cancelled and already-rerun attempts cannot be reopened; the room must be live, the appropriate category must be enabled, and only one lot may be active in each room. Reruns are capped at 200 total lot attempts per room. The original product count is retained in room cards. The existing wallet settlement and verified payment workflows are unchanged. Open bidding credits remain separate from Secure funds; a rerun does not charge bidders or release a hold twice.

## Install
1. Back up/commit your existing project. Finish any active auctions before the backend restart.
2. Extract the ZIP and merge its backend and frontend folders into the OnlineStore project root. Replace the seven named files only. No changes to environment variables, npm dependencies, MongoDB setup or payment gateway configuration are required.
3. Build the frontend (no root build is needed) and commit from the root:

```powershell
cd "E:\Web Projects\OnlineStore\frontend"
npm run build
cd ..
git status
git add backend/auctions/controllers.js backend/auctions/models.js frontend/src/components/auctions/AuctionStudio.jsx frontend/src/components/auctions/AuctionRoom.jsx frontend/src/components/auctions/AuctionHosting.jsx frontend/src/components/auctions/AuctionHub.jsx frontend/src/components/auctions/auction.css
# If Render serves the committed build and only runs npm install:
# git add frontend/build
git commit -m "Add auction unsold lot rerun and next lot controls"
git push origin -u main
```

Let Render redeploy and confirm the service is live. If your Render deployment serves a committed frontend/build directory, commit the regenerated build as usual. Build output is intentionally not included in this ZIP. No backend/app.js, CORS, env files, PaymentMethod.jsx, package manifests, tests, or node_modules are included.

## Test the workflow
1. Use an approved Open auction with at least two items or an approved Practice auction for simulation. Open the viewer room in a separate browser session.
2. Allow the first item to expire without bidding. Verify the host sees Lot closed without sale, Rerun unsold lot, and Start next lot. The viewer sees the unsold notice and cannot place a bid.
3. Rerun the item. Confirm the new attempt displays the original starting price and full configured countdown with no leading bidder. Place a test bid below reserve and allow the timer to close.
4. Verify no purchase is created for the failed attempt and the held bidding balance is available again. Choose Start next lot. After that item finishes, verify an earlier unsold lot can be rerun from its queue row.
5. On a successful test bid that meets reserve, verify that exactly one purchase is created and no rerun option appears for that sold attempt. For Secure auctions, a released deposit is restored to the customer's Secure balance, not sent to their bank. In Practice, no real funds are involved.
6. Check the controls on a phone and desktop. Ensure no second item can be started before the active countdown settles. Verify the other approved categories and multiple simultaneous rooms continue to work as configured.

## Validation
17 targeted backend tests passed (including fresh attempt IDs, unsold reservation release, rejecting stale bids, next lot and a single winning purchase). 36 targeted React tests passed, covering seller controls, viewer states, wallet and admin responsiveness. Production build validated. No production deployment or live financial transactions were performed. Confirm the above smoke checks after deployment.
