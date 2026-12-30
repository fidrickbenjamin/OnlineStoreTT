# Tactical Trends Marketplace — Auction Hub V2
**Release: 30 December 2026** | Incremental upgrade from Auction Hub V1

## Installation
1. Back up/commit your current OnlineStore project. End any active auctions before deploying. This patch assumes the previous Auction Hub V1 update is already installed.
2. Extract the ZIP; merge its backend and frontend directories into OnlineStore and replace the listed existing files. Keep the documentation separately if desired. UPDATE-MANIFEST.json lists source additions/replacements and checksums.
3. In Windows PowerShell:

    cd "E:\Web Projects\OnlineStore\frontend"
    npm run build
    cd ..
    git status
    git add .
    git commit -m "Add separate secure and open auction bidding"
    git push origin -u main

Review git status and do not commit secrets. If your deployment tracks frontend/build, follow your existing process to commit the newly generated build. No root build, new npm package or extra environment variables are needed. Restart the backend when testing locally; Render auto-deploy should redeploy both source changes after the push if configured. Check its logs. The existing MongoDB Atlas replica set/sharded deployment is needed for transactions. New collections and indexes are created automatically; existing documents missing category are treated as Secure. No manual migration or change to existing wallet balances is required.

Protected exclusions: backend/app.js (including CORS), all .env/config secret files, PaymentMethod.jsx, frontend/build, node_modules, package manifests, tests and unrelated source files.

## What changed
Two public categories appear in Auction Hub: Secure Auction (original verified deposits) and Open Auction (unsecured/pay on winning). A third private Practice category is restricted to approved test accounts. The existing Secure enable setting, bank details, original wallet, existing lots and purchase records are retained. Open and Practice are initially disabled. Existing approved sellers retain Secure permission; Open and Practice permissions require explicit admin grant.

### Secure
Existing workflow stays intact. A bank transfer plus approved screenshot credits the verified wallet. A leading bidder reserves the configured refundable deposit; lost bids release it. Winners apply a verified deposit to the balance or get it back after verified full payment, per the original auction setting.

### Open
On room entry, logged-in users with an auction username are prompted if they need a budget or must accept updated terms. They choose an amount or a custom amount and accept the responsible bidding agreement. If already funded with an adequate current non-cash budget, they may bid without another load. The budget is an absolute spending limit, not a payment or additive top-up. Each accepted leading bid reserves its full price; a self-increase reserves only the difference; an outbid/unsold/cancelled lot releases its reservation. A winning bid becomes an outstanding commitment. When a purchase is verified paid, that commitment becomes spent budget; when cancelled unpaid, it releases. After existing leading bids and unpaid commitments are resolved, a new declared budget can be set. Secure funds are never accessed. The full item price plus confirmed delivery is payable using the existing MoBanking, COD or external arrangement; credits cannot be cashed out, converted, transferred or deducted from a purchase.

### Practice
Practice is not a financial or purchase environment. Only approved practice users and full admins can view private rooms; sellers require both the Practice seller permission and practice user access. A practice seller can start without an external video URL. Practice rooms use authenticated polling; public rooms retain SSE + polling. Practice budgets, winning confirmations and simulated checkout are separate and labeled. Customer selects Simulate checkout; admin selects Simulate payment received then Simulate collection. No transfer verification, real delivery, bank reference, commissions, seller payout or real email is created. Practice results are excluded from financial totals and real payment/settlement actions are rejected by the server. Do not test real transfers in a Practice Auction.

## Configure Open Auctions
1. Go to /admin/auctions > Settings. Keep Secure settings as currently configured. Under Open Auctions, paste your reviewed terms (a draft is supplied in this ZIP). Confirm terms, enable Open Auctions, and save. If MoBanking is offered, retain your actual receiving bank account. Payment deadline/commission/payment arrangements are shared settings, with the existing seller commission override.
2. Suggested rollout: cap EC$500, maximum 3 combined active leading bids and outstanding wins, suspension after 2 reviewed non-payment cancellations. These are configurable; no minimum deposit applies to Open. Overdue due/review wins restrict new Open bids even below the cap. A reminder is queued for overdue unpaid purchases; SMTP delivery depends on existing email setup.
3. Sellers: select an approved seller in the Sellers tab, tick the Open Auction permission and save. Existing seller approval is still required. Seller Studio > Create an auction > choose Open Auction. Category is immutable after creation; select a different category by creating a new event. Existing livestream and lot controls remain in place.
4. Customer: sign in, create an auction username at /me/auctions, explore Open Auctions, open a room, set a responsible budget and agree before bidding. Use the Wallet & Inbox page to view both balances, declared budget history and wins categorized by type.
5. Admin: in Purchases & payouts, verify real receipts and fulfilment as before. For an unpaid Open win after the deadline, choose cancel, verify no payment was received, enter the reason, and tick the non-payment incident checkbox only if applicable. Repeated incidents suspend Open access. Under Bidder access, restore access after review (clears the incident counter; does not remove outstanding obligations), or restrict access manually. Separate secure and open verified revenue/unpaid amounts appear in Overview. Noncash credits are never revenue or wallet liabilities.

## Private practice walkthrough (recommended first)
- Keep both public participation modes disabled if you are only testing. If the existing Secure mode is live and used, do not disrupt it; test in an isolated staging database.
- In Settings enable Private Practice Auctions. Create test seller and two test buyer accounts via the ordinary registration system. Each chooses an auction username under /me/auctions.
- Admin > Bidder access: enter each test username, select Approve practice user, and enter a reason; save. Admin > Sellers: approve seller application, tick Practice Auction and save.
- Seller opens /auction-hub/studio, selects Practice Auction, creates one lot (start EC$20, increment EC$5, 30 seconds), goes live and starts lot; video optional.
- Test buyers choose Private practice in Auction Hub and set a 100-coin practice budget. Buyer A bids 20, Buyer B bids 25; Buyer A returns to 100 available. Buyer B wins at 25 and has 75 available / 25 committed.
- Winner opens inbox and selects Simulate checkout. Admin uses Purchases & payouts to simulate payment then collection. Winning card states Practice Only. Verify Secure and Open balances, financial totals, receipts and real payouts are unaffected.
- Test with unapproved account: private rooms should be absent and direct public/API access rejected. Revoke test access after practice if no longer needed.
- Practice validates workflows, not full live banking or real SMS/YouTube streaming.

## Release validation and remaining launch checks
Frontend production build completed with pre-existing project lint warnings. 61 targeted frontend tests passed (including four new budget tests) and 23 backend checks passed (including four new V2 tests and expanded engine fixtures). Visually checked the 390px mobile category directory and budget modal with simulated data. Router import passed. Backend tests exercise real logic with isolated persistence doubles; real simultaneous transactions on a replica set were not tested in this environment because no local replica-set binary was available. No production deployment or real payments took place.
Before public launch: use an isolated Atlas staging DB to verify concurrent bid/hold updates, repeated loads, outbid, multiple rooms, deadline expiry/recovery, secure purchases, open full-payment verification and cash reconciliation, cancellations, refunds, seller/category permissions, practice route isolation, email reminder delivery, and mobile livestream playback. Keep open and practice disabled until the applicable setup is complete. Use an always-on service for reliable scheduled public live auctions. Review customer terms and operating arrangements before enabling live money.
