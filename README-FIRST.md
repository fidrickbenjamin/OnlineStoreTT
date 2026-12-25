# Tactical Trends Marketplace — Mobanking guided payment update

Prepared 24 December 2026. Overlay for the latest marketplace source available in this project, including the PayPal checkout fix. This is for OnlineStoreTT / tactrendsshop.com, not the separate Tactical Trends agency website.

## What customers now do

1. Select Mobanking in marketplace checkout. The server creates or reuses the unpaid order before displaying bank details and its stable payment reference.
2. The premium dialog shows the confirmed XCD total, order/product or business description and existing NBD details. Each relevant row has Copy and Copied feedback; the text remains manually selectable if clipboard access is unavailable.
3. Open the banking app manually, make the transfer and include the order payment reference where supported. No banking password, PIN or OTP is requested by Tactical Trends.
4. Confirm the transfer was completed and continue to the screenshot step. This is a customer report, NOT verification of funds.
5. Choose a JPEG, PNG or WebP screenshot. The browser prepares a compressed image and saves a private draft. Optionally enter the bank transaction reference, then review the submission.
6. Check the final acknowledgement and click Mobanking payment sent. A valid saved screenshot is mandatory. The confirmation says Payment evidence received / awaiting bank verification, NOT Payment successful.
7. View the existing order or hub activity. Customers can resume from My Orders or My Activity, correct evidence after a clarification request, and replace a pending screenshot. A paid/refunded payment cannot be reopened to send another payment.

The same dialog is used for marketplace orders and Food, Convenience, Hardware, Ride and Delivery hub requests. Hub payments remain unavailable until the final quote is accepted. Service Hub subscriptions and Property Hub workflows are not changed.

## Design and accessibility

- Emerald and gold styling, clear three-step indicator, readable copyable rows and order amount.
- Centred desktop dialog and screen-sized mobile layout with a separately scrolling content area and visible action footer; mobile safe areas are accommodated.
- Dialog is portalled to the document body above seasonal decorations, dropdowns and normal page content.
- Background is made inert while open; keyboard focus stays in the dialog, Escape closes when idle, focus/scroll are restored on close, and screen-reader labels/status messages are included.
- No screenshot is written to localStorage, sessionStorage or a public Cloudinary link. A local file stays on the customer's phone; the saved draft is private on the server.

## Admin workflow

### Main marketplace

Open the existing order management screen -> Mobanking verification.

- See the expected XCD amount and order payment reference together.
- View the current screenshot and private receipt submission history.
- Check the actual transfer in your bank account, including amount and reference. A screenshot alone is never proof of received funds.
- Tick the explicit actual-bank-transfer confirmation before Verify payment received.
- If a duplicate screenshot or transaction reference appears on another order, investigate and acknowledge the additional warning before approval. The warning is a review aid, not a fraud determination or automatic rejection.
- Request clarification with a reason if evidence is incomplete. The customer sees the note and can resubmit without creating a new transfer.
- Approval records who reviewed it, their account ID in the private evidence record, when, and the decision. Main orders become Paid/Processing only through receipt review. The generic unpaid-to-Paid dropdown cannot bypass it.

Full administrators retain access. The specific main-order receipt-review action now also accepts finance-scoped staff; unrelated main-order administration remains under its existing restrictions. Evidence downloads/status/history require order ownership or finance authority. Ordinary operations/catalogue staff, restaurant owners and drivers cannot download someone else's receipt.

### Hubs

Open the existing request/activity administration screen. The finance section has evidence checks and receipt history alongside the existing bank receipt link and payment reference input. Confirm the actual bank transfer and acknowledge any duplicate warning before verifying. Rejection is presented as a request for clarification. Approval/rejection applies only to the current receipt version; stale actions require a refresh.

No action in this update transfers money, executes a bank refund or changes supplier agreements, partner balances, driver payouts, PayPal fee profiles or PayPal currency conversion. This remains a manually verified bank transfer, not a Mobanking API integration.

## Safe recovery and data handling

- Uploading a draft does not submit it, mark Paid, start food preparation or dispatch an order.
- Final submission is idempotent for the same screenshot: a retry after a lost response does not create another order or another bank transfer.
- Corrections keep prior submitted screenshots and review decisions for the audit history. Customer upload count and endpoint rates are bounded.
- When a customer reports that the transfer was already sent, the main order's automatic unpaid expiry is suspended to avoid releasing its stock while bank funds/evidence are being reconciled. These orders need staff attention if the screenshot never arrives; the verification panel explains that state.
- Opening instructions alone does not extend an existing reservation indefinitely. Instructions for an expired reservation or an unavailable order are blocked.
- A reported hub bank transfer also protects the request from customer cancellation until staff reconcile the transfer. Main-order cancellation with a bank payment reference requires the existing reconciliation acknowledgement: check the bank for any completed/in-flight transfer and handle any actual refund separately.
- Changed order totals, cancelled orders and unaccepted hub quotes cannot be submitted as valid new payments. If money was already sent for a blocked order, contact the store and reconcile it; never instruct a second transfer merely because an upload failed.
- Pausing Mobanking blocks new instruction sessions; an already-started evidence flow remains available for reconciliation.
- Images are authenticated, limited to PNG/JPEG/WebP, checked for matching binary format signatures and limited to 450 KB on the server. The browser accepts source images up to 10 MB and compresses them. SVG/PDF/HEIC are not accepted; an iPhone screenshot or exported JPEG/PNG works.
- Private image responses use no-store, nosniff and a restrictive content security policy for the new evidence endpoint.
- Drafts expire after approximately 48 hours through a MongoDB TTL index. Submitted evidence is retained for audit. Existing current-receipt fields are retained for compatibility and contain the current image too: monitor database storage and establish an appropriate financial-record retention policy before scaling volume. No submitted evidence is silently auto-deleted by this update.
- Notification messages use the existing queued email system, including existing marketplace order templates. No new email provider is required. Render free-instance sleep can delay background processing; no instant notification or fixed verification-time promise is made.

## Installation

1. Back up source and database and test the overlay in a development/staging copy first.
2. Merge this ZIP's backend and frontend folders into the OnlineStore project root. Replace only matching files and include all new files. If your GitHub version has additional changes you have not shared here, merge those changes rather than blindly replacing them.
3. No new npm dependency is required. New MongoDB collections/indexes: MobankingSession (one payment session per order/request) and MobankingReceipt (private drafts, submitted screenshots and review history). Existing database permissions must allow normal collection/index creation; verify TTL/index readiness during staging.
4. The update keeps your existing bank details: National Bank of Dominica, Fidrick Benjamin, account 600400420, Mobile ID 7672858487. They now come from one backend BANK_DETAILS definition in backend/services/mobanking.js and are snapshotted for each started payment. Check these are still the details you want customers to use before deploying; changing the shared definition affects new sessions, not previous transfer instructions.
5. Build the frontend from your project:

   ```powershell
   cd frontend
   npm run build
   cd ..
   ```

6. Deploy backend and newly built frontend together and restart/redeploy the service. Your existing production app serves frontend/build; npm install alone does not create the new frontend build. Keep your working Render build/deploy process and ensure it includes npm run build for the frontend.
7. Keep Mobanking enabled in the existing admin payment-gateway controls. PayPal remains available and its conversion/capture/result-screen update is preserved. No new environment variable, bank API key or external callback URL is required.

The ZIP excludes backend/app.js (including your CORS choices), all environment files/config.env, generated build folders, node_modules, lockfiles and tests. PaymentMethod.jsx is intentionally included, starting from the latest PayPal update and preserving direct PayPal buttons, retries, USD conversion display and result-screen navigation.

## Validation and staging checklist

Automated verification covers the bank flow, shared hub support, private receipt access, upload formats/limits, draft recovery, mandatory screenshot/acknowledgement, idempotency, stale versions, duplicate-evidence checks, finance permissions, reservation handling and existing PayPal, delivery and pricing regressions. UI component checks cover guided steps, copy fallback, focus handling, pending verification and error/retry behaviour. See UPDATE-MANIFEST.json for final counts and build status.

A real bank transfer and live website deployment were NOT performed. Automated headless visual checks could not run because the workspace's Chromium executable is missing; phone/desktop browser appearance remains part of the staging checks below. React component tests and the production compilation are separate from that visual limitation.

Before publishing:

1. On iPhone/Android and desktop, check copy feedback, scrolling, visible bottom buttons, keyboard/focus and modal layering above seasonal decorations.
2. Test with a synthetic screenshot in staging; close/reopen after upload, refresh, retry a submission, and verify the same order and evidence remain.
3. Confirm another customer, restaurant owner, driver or operations-only staff account cannot access the private receipt URL.
4. Approve a staged transfer only after a matching bank check; request clarification on another and verify customer resubmission/history.
5. Check pending verification does not become Paid or dispatch automatically. Review a reported transfer that has no screenshot yet.
6. Verify PayPal checkout and its USD result screen still work in your sandbox configuration.
7. For live acceptance, use a legitimate controlled Mobanking transfer, verify it in the actual receiving account, then approve it in admin. Confirm customer/admin email and order status. Do not use a real screenshot containing unrelated account activity for public demos.

If a submission times out, reopen the existing order to check its status. Do not send another bank transfer. Bank confirmation and refunds are always handled by the store against actual funds.
