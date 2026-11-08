# Table Order — project handoff

Everything an agent needs to keep working on this project. Last updated 9 Nov 2026 (latest commit `c489b88`).

## 1. The business

- **Product:** Table Order, a QR table-ordering system for restaurants in **Myanmar**. Customers scan a QR on the table, see the menu in Burmese or English, and order from their phone. Orders go to a kitchen screen, and the cashier closes the bill and prints a numbered receipt. The owner sees sales on a dashboard.
- **Company:** **Nocturnal Tech**, co-founded by **Ti Tant Aung ("N1ckel", Nicholas)** and **Thiha ("Wan")**. Not registered anywhere yet, and its website is "coming soon". The company also does digital products, custom software, website building and game development.
- **Sales route:** a friend connects the founders with restaurant owners. The plan is to demo the live prototype, then negotiate.
- **Nicholas:** a 4th-year computer science student in Thailand with a sales background, who is new to the restaurant business. The product is sold "back in Myanmar".

### Pricing (decided by the founders, kyat)
| Plan | First 6 months (contract, maintenance included) | After 6 months |
|---|---|---|
| **Starter** (sometimes called "Standard") | 2,500,000 Ks (25 lakhs) | 450,000 Ks / month maintenance |
| **Lite** (everything except the sales dashboard) | 1,800,000 Ks (18 lakhs) | 300,000 Ks / month maintenance |

- **Add-ons:** custom features built on request for an extra fee. More plans are "coming soon".
- **Refund:** still being worked out. The draft is a 60% refund in the first week if the system crashes or there is strong evidence it isn't working.
- **Market context, from research done in Oct 2026:**
  - Yangon POS plans cost 30,000–50,000 Ks a month, and their top tier includes QR ordering and a kitchen screen.
  - eMenuTH in Thailand costs about ฿1,583 a month.
  - Global QR-ordering tools charge $30–300 a month.
  - Myanmar inflation is about 25% in 2026.
  - Claude flagged that the prices are high against local POS, so expect objections. Some restaurants already use QR systems.

### Sales material (claude.ai artifacts, owned by Nicholas)
- **Current pitch deck:** "Nocturnal Tech – Table Order Sales Pitch", https://claude.ai/artifact/JMqR4zNLnp3hjg8kT1HrH6. It has 13 slides in English and Burmese:
  - company intro, founders, problem, how it works, features, owner dashboard, why us
  - pricing, website building services, getting started, refund promise, contact
  - The founder cards still contain "[Add a one-line background]" placeholders.
- **Older pitch deck (superseded):** https://claude.ai/artifact/6sZPwNamYqdogyxUggKLn5
- **Business plan doc (older prices, English):** https://claude.ai/artifact/52XqR7WkY1owbKyq5PgWFS
- **Contacts used on the deck:**
  - Phone/Viber: 0932348930, 0653325337
  - Email: wannnthe1@gmail.com, sattchit@gmail.com

## 2. How Nicholas likes to work
- Concise, direct answers, with step-by-step guidance and confirmation before big decisions.
- Honest "this won't work" calls, said early.
- Prompt him with the next action; don't front-load everything.
- He explores ideas out loud and decides incrementally.
- "Don't over-engineer." Keep changes small.
- **UI language rule:** in Burmese mode, these stay in **English** on every page: page names and headers (Kitchen, Cashier, Admin, the tab names Sales/Menu/Table QR codes/Staff/Settings, "Log out"), the "Table" label, "Your order", "← Back to menu", plus "In kitchen", "Sound on/off", "Screen stays awake", "Open tables", "Ready" and the role name "Admin". Everything else is translated.

## 3. Tech stack and hosting
- **Framework:** Next.js **14.2.35** (App Router, plain JavaScript, `'use client'` pages) and React 18.3.1.
- **Backend:** Firebase JS SDK **10.14.1**, using Firestore and Email/Password Auth.
- **Other packages:** `qrcode` 1.5.4, plus `@fontsource` for Figtree, Bricolage Grotesque and Noto Sans Myanmar. Fonts are self-hosted, with no Google Fonts requests.
- **Repo:** GitHub **`n1-ckel/table-order`** (private), branch `main`.
  - Commit as `n1-ckel <n1-ckel@users.noreply.github.com>`.
- **Hosting:** Vercel auto-deploys from `main`. The live site is **https://table-order-smoky.vercel.app**.
  - Vercel occasionally misses a push. An empty "Redeploy" commit fixes it.
- **Firebase:** project id **`pogs-54b62`**, on the free **Spark** plan.
  - Config lives in `.env.local` (gitignored) as `NEXT_PUBLIC_FIREBASE_*`, mirrored in Vercel env vars. These web keys are public by design.
  - `NEXT_PUBLIC_APPCHECK_SITE_KEY` is optional and unset (see §6).
- **Platform owner account:** `sattchit@gmail.com`. It is the only account that can create restaurants (`lib/platform.js` and the rules). Nicholas also uses nickttagaming@gmail.com.
- **Build check:** `rm -rf .next && NEXT_TELEMETRY_DISABLED=1 npx next build`

## 4. App map
| Route | Who | What |
|---|---|---|
| `/r/[rid]/t/[table]` | Customers (no login) | Menu with dish photos, cart, notes, live order status and running bill. Burmese/English and light/dark switches. |
| `/kitchen` | Staff with `kitchen` permission | New orders appear with a sound and the screen stays awake. Staff mark orders preparing or served, and can cancel with the `cancel` permission. Prices that differ from the menu are flagged, and there is a sold-out panel. |
| `/cashier` | Staff with `cashier` permission | Open tables and bills. The bill is **priced from the current menu**, not the order. Checkout runs in a transaction, giving a receipt numbered `YYYY-000001` per restaurant per year. Receipts can be shown or printed. |
| `/admin` | Owner and admins | Tabs: **Sales** (the first and default tab), Menu (dishes, photos, sold out), Table QR codes, Staff, Settings. |

### Main files
- `lib/i18n.js`: the translation table `STR {en, my}`.
  - `LangProvider` stores the language in localStorage key `lang`, defaulting to Burmese for `my` browsers.
  - Helpers: `t(key, vars)`, `pick(lang, en, my)`.
  - `LangSwitch` renders the EN | မြန်မာ toggle and the theme button.
- **Theme:** `<html data-theme="light|dark">` with localStorage key `theme`, light by default. An inline head script in `app/layout.js` sets it.
- `app/globals.css`: the warm "teahouse" palette.
  - Light: bg `#f5efe7`, surface `#fffbf6`, line `#d9d2c7`, ink `#33251a`, accent `#8a5a35`, button `#c49b74`.
  - The CSS token names `--jade`, `--turmeric` and `--chili` are historical.
- `lib/firebase.js`: `fb()` returns `{ app, db }`.
  - Customer pages use an in-memory cache; staff pages use a persistent multi-tab cache.
  - `createLogin()` creates staff logins through a secondary Firebase app, so the admin stays signed in.
- `lib/staffFirebase.js`: adds Auth for staff pages only, so the customer bundle has no `firebase/auth`.
- `lib/roles.js`: `PERMS = ['kitchen','cancel','cashier','soldout']`, `isAdminRole`, `can(staff, perm)`.
- `lib/useStaff.js`: reads the signed-in staff record. `components/StaffGate.js` guards pages by permission.
- `lib/bill.js`:
  - `billLines(orders, prices)` merges a table's orders and uses menu prices when given. It skips nonsense quantities.
  - `billCorrected`, `billTotal`, `receiptNo`.
- `lib/photo.js` and `components/DishPhoto.js`: dish photos are cropped to 320×320 JPEG and **stored as base64 inside the menu document**, under about 40 KB. Firebase Storage needs a paid plan. With no photo, a letter placeholder shows.
- `components/SalesDashboard.js`: today, 7 days, 30 days, or a picked day or month. Dates show as dd/mm/yyyy. It includes sales by hour and day and best sellers.
- `firestore.rules`: see §5. `SECURITY.md` is the security checklist.

### Performance (the targets are low-end phones)
Local fonts, dynamic imports, `content-visibility`, a rAF scroll handler, `prefers-reduced-motion` support, and the customer bundle kept free of Auth.

## 5. Data model and permissions
- `restaurants/{rid}`: name (nameEn/nameMy), settings, `ownerUid`. Subcollections:
  - `menu` (dishes: names, price, category, `available`, `photo`)
  - `orders` (`table`, `items[{id,nameEn,nameMy,price,qty}]`, `note`, `total`, `status`: new → preparing → served → paid, or cancelled)
  - `receipts`, `costs` (dish cost prices), `counters` (receipt numbers), `roles` (custom staff roles)
- `staff/{uid}` (top level): `{ restaurantId, role: 'owner'|'admin'|'staff', roleId, perms[], email }`.
- **Discord-style roles:**
  - The owner and admins have full authority. Admins define roles (defaults: Kitchen = kitchen+cancel+soldout, Cashier = cashier), and each staff member has exactly one role.
  - For a real client, the restaurant's own email owns its restaurant; for the demo, Nicholas is the owner.
  - Legacy or unknown role values count as admin.
- **Rule highlights:**
  - Anyone can read menus and create orders, which are validated: at most 50 items and a total between 0 and 100,000,000.
  - Staff update order status according to their permissions. **Paid and cancelled orders are final.**
  - Receipts are immutable. Costs are hidden from customers.
  - Only admins manage staff, and nobody can edit or remove the owner.
  - Only `sattchit@gmail.com` can create restaurants.
- **Publishing rules:** done by hand in the Firebase console (Firestore → Rules → paste → Publish). The browser in the Claude app was signed out of Google last time, so Nicholas has to publish them himself.
- **Auth:** "Enable create (sign-up)" must stay **on** so admins can create staff logins from the Staff tab. A new account has no access until an admin links it.

## 6. Status and open items (as of 9 Nov 2026)

**Done:**
- Ordering, kitchen and cashier flows, receipts, sales dashboard, roles, Burmese and English, light and dark mode, dish photos.
- Performance pass.
- Security pass (commit `c489b88`):
  - Bills are priced from the menu.
  - Paid and cancelled orders are final.
  - Security headers are on.
  - Next.js 14.2.35.
  - Staff passwords need 8+ characters.
  - App Check is opt-in.
- No secrets have ever been committed.

**Waiting on Nicholas** (see `SECURITY.md`):
1. **Publish the latest `firestore.rules`.** He hasn't confirmed he did. Until then, kitchen staff can undo a payment.
2. Turn on 2-step login for Gmail, GitHub, Vercel and Google.
3. In Firebase Auth: password policy of at least 8 characters, and email enumeration protection.
4. Restrict the Firebase API key to the site's domains and to these 3 APIs: Identity Toolkit, Token Service, Firestore.
5. **Move Firebase to Blaze before the first paying client**, with a billing budget alert and weekly Firestore exports.
   - The Spark plan's 50,000 reads a day are shared by **all** restaurants. A customer opening a menu costs about as many reads as there are dishes, and a kitchen or cashier screen load can cost up to 300.
   - About 3–5 busy restaurants would hit the limit and stop ordering for everyone until the next day.
6. **Vercel Pro ($20/month)** once they charge clients, since Hobby is non-commercial only.
   - One deploying seat is included; extra seats cost $20 each, and viewer seats are free. Wan can be a free Viewer.
   - Pro includes a free first-year domain, which could host the Nocturnal Tech site.
   - Nicholas noted other restaurants run on Hobby. That is his call.
7. Have a native speaker review all Burmese text, in the app and in the deck.
8. Clean the demo data (about 24 test cancellations and 7 test receipts), or set up a fresh demo restaurant.
   - The demo restaurant has 5 tables; a QR for table 7 shows "invalid".
9. Find a pilot restaurant. This is the most important thing for selling.

**Ideas discussed, not built:**
- **MMQR payment:** Myanmar's national QR, built on the EMVCo standard, the counterpart of Thailand's PromptPay.
  - Plan: in Settings the restaurant pastes its static MMQR. At checkout the app builds a **dynamic** QR (point of initiation 12, tag 54 amount in MMK, tag 62 bill number, CRC recalculated), shows it on the cashier screen and on the receipt, and the cashier taps "Paid by MMQR" after seeing the bank or wallet alert.
  - Risks: whether wallets accept a self-generated QR and lock the amount must be tested with real KBZPay, Wave, AYA and CB accounts in Myanmar. A printed static standee QR can't lock the amount. Automatic confirmation needs each provider's merchant API (AYA Pay appears to have one), so it would be a later add-on.
  - Next step: decode a real restaurant's MMQR image.
- Also not built: a change-password button, a renewal-reminder banner, payment-method tracking at checkout, and section titles that are still undecided between English and Burmese.

## 7. Working rules for agents
- Test on the live site at **375 px mobile and desktop**, checking for no horizontal overflow, before saying something works.
- Keep the customer page light, with no new heavy dependencies.
- Pin exact package versions.
- Every new UI string goes in **both** `en` and `my` in `lib/i18n.js`, following the English-kept list in §2.
- Never commit `.env*` files or put secret values in code. Firebase web config is public and protected by the rules.
- Any rules change must also be published in the console. Tell Nicholas if you can't do it.
- `npm audit` suggests breaking "fixes" (next@16, firebase@9). Do **not** run `npm audit fix --force`.
