# Tactical Trends Marketplace — Image welcome & admin cover update
Prepared 24 December 2026

## What to install
This is an incremental source update for your CURRENT project after tactical-trends-premium-welcome-update.zip. Keep that previous welcome update installed: its Home, Header, category browser, base welcome CSS, icons and session helper are still required and are not unnecessarily repeated here.

Back up your project first. Extract this ZIP into a temporary folder, then merge its backend and frontend folders into your existing OnlineStore folder. Replace matching files and retain every new file and image. Do not replace entire project folders with these smaller update folders.

Deploy/restart the backend with the updated files, and build the frontend from the frontend folder:

    cd "E:\Web Projects\OnlineStore\frontend"
    npm run build

Deploy the generated frontend build using your existing hosting process. If the backend serves frontend/build, ensure the rebuilt frontend reaches that deployment. Generated build output is intentionally not in this ZIP. This package does not deploy to your live site by itself.

No new dependencies, configuration files or environment variables are required. Your existing Cloudinary configuration is used only for optional custom uploads. Bundled default artwork works without image-storage credentials.

## What customers receive
- Seven photographic welcome choices: Marketplace, Food, Convenience, Hardware, Service, Ride and Delivery.
- Coordinated Caribbean-inspired original artwork, with titles added by the app rather than embedded in the images.
- A featured Marketplace banner, three hub columns on desktop and two on phones; the body scrolls independently on shorter screens.
- Dark gradient overlays, white labels, small icons and a restrained seasonal badge.
- Automatic responsive selection of bundled 320, 640 and 960 pixel WebP assets. Images reserve their layout space and hub images load lazily.
- An icon fallback if a cover is unavailable; a broken image never removes the navigation link.

Existing once-per-tab welcome behaviour, direct-link bypass, Explore hubs navigation, separate Marketplace categories and paused-hub handling are retained. Property Hub remains in existing navigation and is not added to this chooser.

## Find the new admin controls
Open Admin → Hub Operations → Hub settings. Scroll below Hub visibility & announcements to Welcome screen appearance. This requires full administrator access or Hub settings permission.

1. Choose the destination using its button.
2. Choose a cover style:
   - Included default artwork: uses the ready-made cover shipped in this update.
   - My uploaded image or image link: choose a file or paste a public HTTPS image URL.
   - Icon fallback: intentionally use the simpler icon presentation.
3. For custom artwork, wait for the upload to finish. Uploading does not publish it.
4. Adjust Horizontal focus and Vertical focus to keep the main subject visible in a cropped card. 50% / 50% centres it.
5. Review the desktop and phone card previews.
6. Click Save welcome appearance. This saves the entire set of seven cover choices in one revision-checked update.

Restore default cover resets the selected destination to its bundled artwork and centres it. Centre image only resets its focal point. Restoring defaults does not delete prior uploaded files from Cloudinary.

The separate Save hub settings button above continues to control labels, order and availability. Saving covers does not change those operational settings, delivery rates or payment settings. A conflict message means settings changed elsewhere: refresh, review the latest settings and reapply your intended edits.

## Your separate image ZIP
The companion tactical-trends-hub-cover-images.zip contains seven ready-to-upload WebP images, each exactly 1200 × 800 pixels:
- marketplace-cover.webp
- food-cover.webp
- convenience-cover.webp
- hardware-cover.webp
- services-cover.webp
- ride-cover.webp
- delivery-cover.webp

You do not need to upload these to get the new design: smaller responsive versions are already included as defaults. Keep the companion ZIP for future uploads, replacement artwork or other designs. To upload one, select its matching destination and choose My uploaded image or image link.

## Artwork guidance
Recommended size: 1200 × 800 pixels, landscape 3:2. Put key subjects near the centre, keep some breathing room and avoid adding names, prices or small print to the image. Phone cards crop more tightly than desktop cards; check both previews.

Accepted uploads: JPG, PNG or WebP up to 8 MB before browser preparation. HEIC must be exported to JPEG first. Existing browser preparation reduces the image to 450 KB or less before upload. The server validates format and size, sends the image to the existing Cloudinary account and limits its stored dimensions. Cloudinary images receive responsive delivery URLs when the URL is compatible; arbitrary external image hosts keep their original URL and do not receive automatic Cloudinary compression.

The supplied images are generated promotional illustrations/photographs inspired by Dominica. They do not document actual listed businesses, actual meals for sale, particular staff, taxi fleets or verified locations.

## Server behaviour
New settings-only endpoints:
- PUT /api/v2/hubs/admin/welcome-covers
- POST /api/v2/hubs/admin/welcome-covers/image

Both use the existing authenticated admin middleware and settings permission. Uploads are rate limited. Seven known destination keys, cover modes, HTTPS URLs and focal points are validated on the server. Revision conflicts protect against stale overwrites. New fields are stored on the existing HubSettings document; no manual database migration is needed.

The existing public /api/v2/hubs/config response now includes normalized welcome cover settings. Old settings without this field use the included defaults. Existing hub visibility/order remain authoritative.

Uploaded covers use the existing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET already used for catalogue images. Keep these on the backend. No credentials are included here. If custom uploads fail, check that existing image storage is configured; you can continue using the included defaults.

## Validation and practical limits
- 49 frontend tests passed across welcome navigation, session behaviour, image cards, admin draft controls, PayPal results and Mobanking UI.
- 12 backend checks passed for defaults, validation, schema serialization, settings permissions, revision conflicts, limited updates and upload handling. Database writes and Cloudinary upload calls were mocked for these backend checks; live persistence and a real Cloudinary upload were not exercised.
- Production frontend build passed with existing warnings in unrelated files; no new build warnings in these feature files.
- Browser review: complete artwork layout at desktop width and in a 390 × 844 phone-sized iframe, including scrolling to the final cards. Review used a static export of the real rendered chooser with test hub configuration, not a live database.
- The real admin component was reviewed in a local Redux-backed preview with sample settings: destination selection, desktop/phone previews, custom mode, disabled save for an empty custom image, and restoration to default. This was not a production login or real upload/save.
- No deployment, real payments, physical phone tests or traffic-capacity certification were performed.
- The previously documented unrelated ProductItem.test.jsx expectation failure is outside this update. ProductItem and its test were not changed or packaged.

## Exclusions and payment preservation
This ZIP contains only the 12 changed/new source files and 21 responsive default images, plus this README and a checksum manifest. It excludes backend/app.js, CORS configuration, all environment/config.env files, generated build output, node_modules, lockfiles, tests and QA previews. PaymentMethod.jsx is excluded.

Existing payment implementations were preserved. Shared Hub models and controllers have only the cover schema and public-config additions; no financial fields or order/payment handlers were changed. The routing and permissions changes add only the new cover endpoints and their settings scope.

## Check after deploying
1. Open Explore hubs and confirm all seven images (or only enabled hubs) appear. Your own ?skipSplash=true links still bypass automatic welcome.
2. Check phone scrolling, labels, close button and each destination.
3. In Hub settings, choose Food Hub, change to a custom cover, upload a supplied image, adjust focus and save. Refresh and verify persistence and the public chooser.
4. Try Restore default cover, save and confirm the built-in food cover returns.
5. Pause a hub using the existing visibility controls and confirm it disappears from the chooser; restore it if this was only a test.
6. Confirm your existing Marketplace categories, PayPal and Mobanking paths still work.

To roll back, restore the seven replaced source files from your backup, remove the five new source files and the welcome image folder, rebuild the frontend and restart/redeploy the backend. Old application code ignores the additive welcomeCovers field retained in the database.
