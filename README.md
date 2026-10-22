# Table Order — QR ordering for restaurants

Customers scan a QR code on their table, order from their own phone, and the order appears
instantly on the kitchen screen. Built with **Next.js** (website), **Firebase Firestore**
(database + real-time updates), **Firebase Authentication** (staff login), hosted on **Vercel**.
Everything here fits in the free plans (Firebase Spark, Vercel Hobby).

## The three pages

| Who | Address | Login |
|---|---|---|
| Customer | `/r/<restaurant-id>/t/<table>` (opened by the QR code) | No |
| Kitchen / staff | `/kitchen` | Yes |
| Owner | `/admin` — menu, table QR codes, settings | Yes |

## Setup (about 20 minutes)

### 1. Create the Firebase project
1. Go to https://console.firebase.google.com and click **Create a project**. Any name works.
2. You can turn off Google Analytics. The project starts on the free **Spark** plan; don't upgrade.

### 2. Turn on the database and login
1. **Build → Firestore Database → Create database.** Choose location **asia-southeast1 (Singapore)**
   (closest to Myanmar; it can't be changed later). Start in **production mode**.
2. **Build → Authentication → Get started → Email/Password → Enable → Save.**
3. Still in Authentication, open **Users → Add user** and create your owner login (email + password).
4. Open **Authentication → Settings → User actions** and untick **Enable create (sign-up)**, so
   strangers can't create accounts. You add staff accounts yourself from the Users tab.

### 3. Get the web keys
1. **Project settings** (gear icon) → **Your apps** → click the **</>** (Web) icon → register an app
   (any nickname, no hosting).
2. Copy `apiKey`, `authDomain`, `projectId` and `appId`.
3. Copy `.env.local.example` to `.env.local` and paste the four values in.
   (These keys are safe to be public; the security rules in step 4 are what protect the data.)

### 4. Publish the security rules
**Firestore Database → Rules**, replace everything with the contents of `firestore.rules`, click **Publish**.

### 5. Run it on your computer
Requires Node.js 18 or newer (https://nodejs.org).
```bash
npm install
npm run dev
```
Open http://localhost:3000/admin, log in, create your restaurant, then click **Add sample menu**.
Open **Table QR codes → Open link** for table 1 in another tab, place an order, and watch it
appear on http://localhost:3000/kitchen.

### 6. Put it online with Vercel
1. Create a GitHub repository and push this folder to it (`.env.local` is ignored on purpose).
2. Go to https://vercel.com, sign in with GitHub, **Add New → Project**, import the repository.
3. Before clicking Deploy, open **Environment Variables** and add the same four
   `NEXT_PUBLIC_FIREBASE_...` values from `.env.local`.
4. Deploy. Your site will be at `https://<project>.vercel.app`.
5. In Firebase, **Authentication → Settings → Authorized domains → Add domain** and add
   `<project>.vercel.app`.
6. Open `/admin` on the live site, go to **Table QR codes** and print them. The codes use the
   address of the site you're on, so print them from the live site, not from localhost.

## Adding kitchen staff
For a first version, the simplest option is to log the kitchen tablet in with the owner account.
To give staff their own login: create the user in **Authentication → Users**, copy their **User UID**,
then in **Firestore → staff** add a document with that UID as the ID and fields
`restaurantId` (your restaurant ID) and `role` = `staff`.

## How it handles Myanmar internet
- The kitchen screen keeps showing the last orders if the connection drops, and shows a notice.
- A customer's order placed during a short outage is queued on their phone and sent when the
  connection returns ("Sending… waiting for internet").
- This does **not** work during a long shutdown: the customer's phone and the kitchen both need
  internet for an order to get through. A local-network mode would be a later version.

## Known limits of this prototype
- **Prices are set by the customer's phone.** Security rules can't check each item against the menu,
  so the kitchen screen flags any order whose prices don't match the current menu
  ("Prices differ from menu"). A later version can move order creation to a server function.
- **Anyone with a table link can send orders.** Staff can cancel fake ones. Firebase App Check
  can be added later to block bots.
- **No online payment.** The bill shows your payment instructions (Settings), e.g. your MMQR.
- **One restaurant per owner account.** Selling to several restaurants means one Firebase project
  for all of them (each gets its own restaurant ID and owner login) — this is already supported.

## Free plan limits (Firebase Spark)
About 50,000 reads and 20,000 writes per day. A restaurant doing a few hundred orders a day uses a
small fraction of that.
