# Tactical Trends Marketplace — Auction Hub
Release: 30 December 2026 | Initial release, separate auction operations

## Install the incremental update

This package is an overlay for the existing OnlineStore project, following the restaurant staff portal and compact hub catalogue updates. It contains 26 production files and two informational documents. Back up or commit your current project first. Extract the ZIP, then merge its backend and frontend directories into the corresponding directories in OnlineStore. Permit replacement of the listed existing files. Check the manifest if you have made local changes to any listed file. The two documents can be retained outside the app.

Protected exclusions: backend/app.js (including CORS), all environment and configuration secret files, PaymentMethod.jsx, frontend/build, node_modules, package manifests, tests and unrelated files. No new npm dependency, environment variable or manual database migration is required. Existing MongoDB connectivity, authenticated accounts, mail configuration and optional image storage are reused.

In Windows PowerShell:

    cd "E:\Web Projects\OnlineStore\frontend"
    npm run build
    cd ..
    git status
    git add .
    git commit -m "Add Auction Hub and reusable deposits"
    git push origin -u main

Review git status before staging; do not add local secrets. If your existing deployment tracks frontend/build, commit the newly generated build using your usual workflow. Do not run npm run build at the root. For local testing, restart the existing backend and frontend processes. On Render the Git push should initiate deployment if auto-deploy is enabled; check logs and your live navigation afterwards.

## Configure before opening bidding

Auction Hub appears in the public hub links and welcome screen. The purchase and top-up feature starts disabled. Admin > Auction Operations Centre (/admin/auctions) > Settings:

1. Enter the actual auction bank, account holder, account number and Mobile ID for buyers' transfers. Never enter login credentials or banking PINs.
2. Set the required deposit (default EC$5; one coin represents EC$1 of verified wallet credit). This is a refundable reservation, not a paid bid. There is no fee per bid.
3. Choose Apply to purchase balance (default) or Release after full payment. For an EC$65 item with an EC$5 deposit and EC$10 delivery, the apply method leaves EC$70 due, while release requires EC$75 payment and returns EC$5 to available coins after verification.
4. Set default seller commission (editable, initial 10%) and payment deadline (initial 24 hours). Negotiate commission and payment frequency with each seller and override where needed; settings are captured for each live auction.
5. Enable preferred final payments: NBD MoBanking, cash on delivery, or external arrangement. Bank transfers and proofs are verified manually, and the external arrangement is recorded by admin; this is not a new payment gateway.
6. Enter approved bidding, refund, cancellation and unused balance terms. Confirm the separate banking and wallet arrangements are approved. Only enable live bidding and coin top-ups after completing the pre-launch checklist below. All amounts are XCD.
7. Set hub visibility through the existing Hubs settings and customize the cover through the existing welcome appearance controls, if desired.

### Seller flow

Sign in with an existing account, visit /auction-hub/studio, apply as a seller, and enter seller details. Admin reviews and approves the application, chooses any negotiated commission and settlement frequency (immediately, fortnightly or monthly). Seller supplies their MoBanking payout details in their profile; these are stored encrypted and admin verifies the details before settlement. The seller creates an auction and item lots with starting price, increment, optional reserve, item photo (HTTPS URL or upload with existing image storage), and duration. Default lot duration is 30 seconds; adjustable 10–300 seconds. The host supplies the URL or video ID of their external YouTube livestream and goes live, starts each lot, pauses/resumes or extends bidding, and advances the queue. Admin retains moderation and control. YouTube video must permit embedding; use a low-latency stream where practical. This release does not broadcast video natively.

### Viewer and buyer flow

Guests can watch. Sign in to create an auction username, agree to the auction terms and submit a wallet top-up with the transfer reference and screenshot. Admin verifies the actual bank transfer before approving the credit. See /me/auctions for wallet, ledger, receipts and winning items. A bid reserves the configured deposit if the bidder becomes the leader. Being outbid releases that reservation; the same available coins can be reused in future bids. Only the leading bid's deposit remains held. The server controls accepted bid amounts, closing time and winner; a late accepted bid can extend the countdown briefly. Bids cannot be made by the selling account for its own event.

A win appears in the room with the public username and an inbox message (with a downloadable official result card and queued email confirmation). The result card is generated from the confirmed result, rather than a captured video frame. The buyer chooses pickup or delivery (and recipient address), and MoBanking, COD where delivery is available, or external payment arrangement. The purchase is separate from the ordinary shop checkout. If a delivery route is configured, the fee and driver payout come from the current community route; otherwise admin quotes and the buyer confirms the quote. MoBanking requires evidence, and verified payments are recorded against the separate auction purchase. COD is collected on delivery and reconciled by admin.

### Administration and reconciliation

Use Auction Operations Centre for overview, settings, seller review, live controls and moderation, payment evidence, purchases and payouts, audit and refunds. Wallet credit, reserved liabilities, verified income, commission, delivery contribution and eligible seller settlements are tracked distinctly. Never treat outstanding wallet balances as revenue. Verify actual bank entries and use unique references; screenshots alone do not prove payment. Mark a payment verified only when the balance is received or otherwise reconciled. Assign an existing approved driver for deliveries; drivers can access /auction-hub/driver from the driver centre. Record actual seller and driver payments, with references, after the appropriate fulfilment and payment conditions. This release does not send money automatically. The admin settings and individual seller record retain the negotiated settlement frequency; admin completes payouts manually. Seller studio has purchase history and payout requests.

For unused wallet credits, initiate a refund reservation, make and verify the external bank refund, then record completion. Cancel the refund reservation if no money was sent. This prevents customers spending the credits while the refund is being processed. Cancellation of an unpaid purchase releases the held deposit; paid purchase refunds are supported before driver assignment/fulfilment and require external reconciliation. Later disputes must be handled administratively. No deposit is automatically forfeited.

## Technical and pre-launch checks

MongoDB must support multi-document transactions (Atlas replica set or sharded cluster). The engine verifies topology before mutations and creates its required indexes; it will not fall back to unsafe standalone writes. The server settles timed auctions and recovers expired lots after restart. Live updates use server-sent events with HTTP polling fallback and authenticated HTTP bid requests. The stream and bidding clock are separate; video latency does not determine the accepted bid. A free sleeping web service is unsuitable for a dependable scheduled live auction; an always-on backend is recommended for public events.

Verified locally: production frontend compilation (existing lint warnings), import and syntax checks, 57 frontend tests including guest/terms/bid/wallet/receipt cases and existing checkout/catalogue/welcome regression tests, 19 backend tests using math, engine and isolated persistence checks and welcome rules. Mobile (390px) and desktop design previews used simulated data. Real MongoDB transaction/concurrent bidder integration was not run in this environment because the replica-set test binary was unavailable. Live production, real transfer, external livestream, mail delivery and production SSE were not tested.

Before enabling public deposits, use an isolated test database on a real replica set and test:
- Two buyers bidding at the same time, repeated bid requests, a timer expiring and restart during an active lot; ensure exactly one winning purchase and correct held/available balances.
- A rejected, corrected and approved top-up; duplicate proof/reference; a late bid; outbid deposit release; reserve not met; cancellation; pause/extend.
- Both deposit modes, manual NBD verification, COD settlement, manual quote and recipient confirmation, driver assignment and delivery milestones.
- Refund reservation, cancellation and completion, seller settlement, seller and driver payout records, ledger balance, and account access restrictions.
- YouTube embed on actual mobile and desktop devices, SSE/reconnection through Render, winner inbox, downloadable result and email delivery.
- Approved local terms and accounting arrangements for holding refundable credits, refunds and seller settlements.

Admin activity lists are bounded to recent records; for launch operations retain the database and reconcile with the external bank records. This is the first release; native streaming, automated bank transfers, automatic payouts and long-term reporting/export are candidates for a later iteration. The existing Marketplace's checkout and ordinary payment methods are unchanged.
