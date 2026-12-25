# Tactical Trends Marketplace — Restaurant partner portal

Release date: 25 December 2026
Incremental source update for the latest Marketplace version (including the PayPal and Mobanking payment fixes, commercial pricing/settlement updates and image-based welcome screens).

## Install

1. Commit or back up your current source before applying this archive.
2. Extract this ZIP into a temporary directory. Merge its `backend` and `frontend` folders into the corresponding folders of your existing OnlineStore project. Replace only the files listed in UPDATE-MANIFEST.json. Do not delete or replace entire folders.
3. Build the frontend from PowerShell:

   ```powershell
   cd "E:\Web Projects\OnlineStore\frontend"
   npm run build
   ```

4. Return to the project root. Commit the source changes and deploy through your usual GitHub / Render process. The backend also needs redeployment/restart. If your current Render setup relies on a committed frontend build rather than building React during deployment, commit the newly generated build using your existing deployment procedure. The ZIP itself contains no build output.
5. Verify on local/staging first and run one small controlled pilot restaurant order before enabling staff on all restaurants.

No additional npm packages are required. Existing environment files, backend/app.js, CORS, frontend PaymentMethod.jsx, splash screens, customer payment handlers, build folders, dependency folders, and test fixtures are not included. MongoDB schema additions are applied by the existing Mongoose models; no deletion, seeding or blanket data migration is required.

## Important: bank details encryption

The portal encrypts account numbers and optional Mobanking mobile IDs using AES-256-GCM before storing them, and only returns full details to authorised finance administrators. Owners see masked values; kitchen and manager staff cannot access the banking or financial routes.

The existing stable `JWT_SECRET` is used as the encryption key source by default, so no new environment setting is necessary. For independent key management, set `HUB_BANK_ENCRYPTION_KEY` to a strong randomly generated secret on the backend **before any restaurant enters bank information**. Keep the configured key securely backed up and unchanged. If using the JWT fallback, do not rotate JWT_SECRET without first arranging migration/re-encryption of the bank records. Switching the encryption key source after bank details are saved makes existing encrypted values unreadable until the original key is restored. Never commit keys or bank account numbers to the repository.

## First restaurant: Chewo's Cuisine (example)

1. Ask the restaurant owner and staff to register individual ordinary customer accounts on Tactical Trends Marketplace. They must know their own passwords; do not share an admin account.
2. Sign in as a full Tactical Trends administrator. Open **Hub Operations → Restaurant partners**. Select the restaurant using its name.
3. In Restaurant staff access, enter the verified owner's registered email, choose **Owner**, and select Grant / update access. Confirm the person's identity and exact registered account before granting it.
4. The owner signs in on the normal login page, opens **My account → Business Centre**, or uses **Food Hub → Restaurant partner portal**. A linked restaurant opens the new workspace. Existing restaurant applicant/owner links remain recognised. A user linked to multiple restaurants can switch between them; the API checks membership on every request. The Other business / application centre option retains access to non-restaurant businesses and applications.
5. The owner can grant manager and kitchen roles by existing registered email and revoke linked staff. Full Tactical Trends administrators can grant additional owners. The original owner on a pre-existing business remains recognised; to change that original ownership, review the business account with Tactical Trends rather than attempting to revoke the original owner through the linked-staff list.
6. The owner should add account holder, NBD account number, type and optionally Mobanking mobile ID under **Earnings & payouts**. A finance administrator verifies the details independently in Restaurant partners. Changes require renewed verification.

## Access

| Role | Permitted actions |
|---|---|
| Owner | Kitchen orders, history, menu proposals, availability, contact info, hours, logos/covers, staff (manager/kitchen), earnings, bank profile, statement, settlement requests |
| Manager | Kitchen orders, history, menus, availability and profile settings |
| Kitchen | View restaurant order cards, accept availability, prepare, update estimated ready time, mark ready, confirm customer collection PIN, raise issues and update dish/variant availability or pause orders |
| Tactical Trends | Continues using Dispatch & attention, Restaurants & menus, Commercial centre and Business accounts. New Restaurant partners panel for access (full admin), menu decisions (catalogue), bank checks / payouts (finance). Operations staff can resolve restaurant assistance requests in dispatch. |

The portal is restricted to food restaurants / bars. It does not create global admin privileges. It uses existing authentication and business records. Suspended/archived restaurants cannot perform new operating writes. Team access changes are recorded in private account audit history.

## Order flow

Customer submits food request → restaurant accepts availability → Tactical Trends issues final quote and approves costs as before → customer accepts / pays → restaurant starts preparation and enters ETA → restaurant marks ready → admin dispatch or assigned driver performs pickup and delivery. For customer collection, enter the customer's completion PIN at the handover. Admin may still update existing orders.

Verified NBD, PayPal and ShopDM payments are required before preparing online-paid orders. Accepted cash orders may prepare under your agreed arrangement. Cash verification remains a finance action. The kitchen cannot approve payments, set delivery prices, access customer receipt screenshots or change supplier settlement balances.

A paid order cannot be simply declined. Kitchen can request admin assistance, which is visible in Dispatch & attention and the order timeline. Tactical Trends resolves refunds/cancellations separately.

The kitchen board automatically polls approximately every eight seconds while open. Enable optional sound with a tap on the dashboard. Existing queued email service notifies authorised owners/managers and Tactical Trends; no new mail provider is required. This is not guaranteed background push notification when a browser is closed or Render is asleep.

## Menu and pricing

Owners/managers can edit descriptions, photos, sections, meal sizes/flavours, sides/extras and availability. New items or changes to selling prices, variants, extras or proposed supplier costs are submitted for Tactical Trends approval. Existing live prices remain in effect while changes are pending. Kitchen staff can make items/variants sold out without changing prices.

Admin: **Restaurant partners → pending menu proposals**. Review proposed selling price and negotiated supplier cost, record your agreement note, and approve or return for revision. A new item or changed cost structure is published as sold out when required; record the agreed actual base/variant/extra purchase prices in **Commercial centre → food → selected restaurant**. Then enable availability through the restaurant portal / admin menu. When a proposal includes a new supplier cost, save the actual negotiated costs after approval (even where the final agreement repeats the previous cost) before the partner enables availability. Prices in confirmed orders are preserved. A changed live item invalidates stale proposals; return for revision or resubmit.

The purchasing cost is still controlled by Tactical Trends' existing Commercial centre. A partner suggestion does not automatically change supplier agreements or historical order snapshots.

## Settlement process

The restaurant ledger already records the amount owed when preparation starts; the new portal separates:
- food sales paid by customers (gross food value)
- accrued agreed restaurant entitlement, excluding delivery fees and marketplace margin
- amounts already paid, including historical cash payments
- outstanding but not yet eligible
- eligible cleared balances; reserved payout amount; paid settlement history.

Payout eligibility is deliberately conservative: completed food order, verified payment, recorded supplier cost, due under agreed terms, and not already paid. For Mobanking, verified customer bank funds are required. Cash held by a driver must be reconciled. For PayPal / ShopDM, record actual provider settlement in the existing Commercial centre before that order becomes eligible. Older orders lacking a verified cost/payment record stay available for manual review in Business accounts. Immediate terms allow requests as soon as these conditions are satisfied; fortnightly and monthly use the existing agreed due dates. A restaurant may request its available amount at the end of its trading day.

Owner opens Earnings & payouts → Use available balance (or enter smaller amount) → Request NBD payout. One active payout reserves the account and the allocated orders. Legacy ledger payments/adjustments are blocked until the request resolves, preventing simultaneous duplicate settlement. The owner may cancel a Requested payout before processing begins.

Admin:
1. Open Restaurant partners and select the restaurant showing Requested.
2. Verify the NBD account and eligibility. Review allocations.
3. Confirm checks and click Begin manual transfer. This changes the request to Processing and claims it. Do not send another transfer if a request is already Processing; check bank history for the first attempt.
4. Make the actual payment manually through the NBD app or banking channel. Copy helpers are available on authorised finance screens.
5. After confirming success in bank history, enter the actual transfer reference, confirm and click Record successful transfer. The payout and a negative payment entry in the existing supplier ledger are recorded atomically. Duplicate references cannot be allocated to another restaurant payout.
6. If no transfer occurred, enter a reason and Reject & release. For a Processing request, only reject after checking bank records. If transfer status is uncertain, leave Processing until reconciled. Do not retry a transfer merely because the website response was interrupted.

This portal does not initiate or automate NBD money transfers. A completed payout is not a new customer payment. Confirmed bank transfer entries cannot be reversed using the ordinary cash reversal option; investigate returned funds and record a verified finance correction through Tactical Trends. Never mark a transfer paid before actual funds move.

## Validation performed

- 119 backend tests passed against a disposable MongoDB instance, including 14 restaurant-specific integration tests and prior pricing, Mobanking, PayPal and welcome cover suites.
- 54 targeted React tests passed across restaurant portal, welcome navigation/appearance, PayPal result and Mobanking components.
- Browser inspection of actual restaurant components with sample data at desktop and 390px mobile widths; the preview did not use live customers, orders or bank accounts.
- Frontend production build checked. Existing unrelated lint warnings in the project may still appear.
- No live deployment, real NBD/PayPal transfer, real Cloudinary upload or real notification mail was performed in this development session.

