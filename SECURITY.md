# Security checklist

What the code already does, and the few things only the account owner can switch on.

## Already in the code
- No secrets in the repo. `.env.local` is gitignored; only blank `.env.local.example` is committed.
- The Firebase web key (`NEXT_PUBLIC_FIREBASE_*`) is public by design. Data is protected by `firestore.rules`.
- Bills are priced from the **menu**, never from the price the customer's phone sent. The cashier sees a note when an order's prices didn't match.
- Paid and cancelled orders are final (rules), so kitchen/cancel staff can't undo a payment.
- Staff passwords need 8+ characters.
- Security headers (no framing, no sniffing) on every page.

## Do these once (about 20 minutes, in this order)
1. **2-step login** on the accounts that run everything: Gmail (sattchit@gmail.com), GitHub, Vercel, Google/Firebase.
2. **Firebase console > Authentication > Settings**
   - *Password policy*: require a minimum length of 8.
   - *User actions*: turn on **Email enumeration protection**.
3. **Restrict the Firebase API key**: Google Cloud console > APIs & Services > Credentials > the "Browser key" for project `pogs-54b62`.
   - Application restrictions: *Websites*, add your site address(es) (`https://table-order-smoky.vercel.app/*` and each client's own domain).
   - API restrictions: keep only *Identity Toolkit API*, *Token Service API*, *Cloud Firestore API*.
4. **Billing alert**: Google Cloud console > Billing > Budgets & alerts. Set a small budget (for example $5) with email alerts. Do this the day you move to the Blaze plan.
5. **Backups**: the free (Spark) plan has none. Before the first paying client, move to Blaze and schedule a weekly export:
   `gcloud firestore export gs://<your-bucket>/backups/$(date +%F)` (a Cloud Scheduler job can run it).
6. **Vercel**: the Hobby plan is for non-commercial use. Move to Pro once you charge clients.

## Optional: bot protection (App Check)
Stops scripts from sending fake orders straight to the database. It adds Google's reCAPTCHA script to every page,
which is extra weight on cheap phones, so turn it on once you have paying clients.
1. Firebase console > App Check > register the web app with **reCAPTCHA v3**; copy the *site key*.
2. In Vercel add the environment variable `NEXT_PUBLIC_APPCHECK_SITE_KEY` = that key, then redeploy.
3. Watch App Check > APIs > Cloud Firestore for a day (it shows how many requests are verified), then press **Enforce**.

## Known limits
- Anyone who has scanned a table QR can place orders for that restaurant. Staff can cancel junk orders; App Check blocks scripts, not a person in the room.
- The sign-up switch in Firebase Auth must stay on so admins can create staff logins from the Staff tab. A new account has no access until an admin links it.
- Before each new client, test the rules in the Firebase Rules Playground: one restaurant's staff must not read another's orders.
