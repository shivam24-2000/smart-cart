<p align="center">
  <img src="./assets/logo.png" width="120" height="120" style="border-radius: 24px;" />
</p>

# SmartCart: Grocery Price Comparison

SmartCart is an Expo React Native app that compares grocery prices across India's quick-commerce apps (**Blinkit, Zepto, Swiggy Instamart and BigBasket**) and tells you the cheapest way to buy your whole cart, including delivery and platform fees. It works in English and seven Indian languages.

**Contents:** [Features](#features) · [Where prices come from](#where-prices-come-from) · [Architecture](#architecture) · [Setup](#setup) · [Supabase setup](#supabase-setup) · [Scripts & checks](#scripts--checks) · [Translations](#translations) · [Backend API](#backend-api) · [Known limitations](#known-limitations) · [Credits](#credits)

---

## Features

**Compare**
- Each product shows all four apps' prices side by side for your pincode, with the cheapest one highlighted.
- The Shop screen shows a "cheapest app near you" leaderboard and a carousel of the biggest price gaps.
- Search covers names, brands and categories, with recent and popular searches.

**Optimise the cart**
- The optimiser tries every combination of apps (15 for four stores), including delivery fees, platform fees and free-delivery thresholds. It then says whether one app or a split order costs least, and by how much.
- A bar chart compares every app's total, and each store's order shows how far you are from free delivery.

**Order**
- There are no public ordering APIs, so checkout opens each item in the right store's app. You pay there, then mark each order as placed.
- A progress bar tracks multi-store orders. "Order again" refills the cart from a past order.

**Account (Supabase)**
- Sign in with email and password. New accounts verify their email with a 6-digit code.
- **Edit profile** covers:
  - name and an optional mobile number;
  - email change, confirmed by code;
  - password change, which requires the current password;
  - an **avatar creator**.
- **Order history and savings are kept only for signed-in users**, per account.
- **Account sync:** saved addresses, price alerts and order history sync to Supabase.
  - **Works offline:** changes queue on the phone and are sent when you're back online.
  - **Multiple phones:** edits and deletions made on another phone arrive on the next sync (sign-in, app foreground, or tapping the sync status).
  - **First sign-in:** anything saved before signing in is merged into the account.
  - **Signing out** removes the account's data from the phone.

**Languages**
- **Available:** English, हिन्दी, বাংলা, मराठी, தமிழ், తెలుగు, ಕನ್ನಡ and ગુજરાતી.
- **Choosing:** the app starts in the phone's language if it's one of these. You can switch any time from the onboarding screen or *Account → Language*.
- **What stays in English:** product and brand names, as they appear in the stores.
- **Fonts:** Indian scripts use the phone's own fonts, so letters and bold text render correctly.

**Everyday use**
- Onboarding on first launch, with a delivery-location step (GPS, pincode or popular areas).
- Price alerts, saved addresses, and light and dark mode.
- Undo for destructive actions.
- Offline fallback prices when the backend can't be reached.

---

## Where prices come from

Every price returned by the backend is tagged `source: "live"` or `source: "estimate"`. The app marks estimates with `~`.

| Store | Source |
|---|---|
| Blinkit | Scraped from Blinkit's search results for preset pincodes (560001, 110001, 400001, 600001) every 30 minutes, matched by brand, keywords and exact pack size. See [Known limitations](#known-limitations). |
| Zepto, Instamart, BigBasket | **Estimated** by `backend/services/priceEngine.js`. Their sites sit behind bot protection (AWS WAF / Akamai), and we don't try to evade it. |

For production-quality data, use official or partner data feeds.

---

## Architecture

```mermaid
graph TD
    A[Expo React Native app] -->|GET /api/products| B(Express backend)
    A -->|Auth, profile, avatar| C[(Supabase Auth)]
    A -->|Addresses, alerts, orders sync| D[(Supabase Postgres + RLS)]
    B -->|Playwright: search JSON| E[Blinkit]
    B -->|priceEngine estimates| B
```

### App structure

```
App.tsx                    Root: fonts, persisted-state hydration, onboarding, tabs, sheets, auth → sync
src/screens/               ShopScreen, CartScreen, AccountScreen, ProductSheet, CheckoutSheet,
                           LocationSheet, Onboarding, EditProfileSheet, AvatarBuilder
src/components/            ProductRow, ProductImage, UserAvatar, AuthForm, Otp (code input), AddressForm,
                           LanguageSheet, Toast (with Undo / actions), ui (Button, Chip, StoreBadge, …)
src/store/                 zustand stores: catalog (prices + 60 s polling), cart, user (persisted), ui;
                           cartActions (toasts + undo)
src/sync/                  Account sync: diff.ts (pure diff/queue/overlay), remote.ts (Supabase rows),
                           engine.ts (offline queue, flush + pull, sign-in merge, sign-out cleanup)
src/i18n/                  tr()/trn() helpers, language list, locales/*.json (one file per language)
src/lib/                   optimizer.ts (cart optimiser), avatar.ts (avatar creator), handoff.ts
                           (links into store apps), format.ts, phone.ts, location.ts, authErrors.ts
src/theme.ts               Colour tokens (light/dark), spacing, typography, script-aware fonts
src/config.ts              Backend URL resolution + feature switches
assets/products/           Bundled square product images (see CREDITS.md)
assets/stores/             Store app icons
supabase/migrations/       SQL for the sync tables and their row-level security
scripts/i18n-check.mjs     Lists every translatable string and reports missing translations
backend/services/          scraper.js (Blinkit), priceEngine.js (estimates), historyStore.js
```

**Performance notes**
- Each product row subscribes only to its own cart quantity.
- Prices that didn't change keep the same object, so the 60-second refresh doesn't redraw rows.
- Product images and store icons are bundled and cached.
- Animations run on the native thread.
- Styles are built once per theme and script.

### Tech stack
- **App:** React Native 0.88, Expo SDK 58, TypeScript, zustand, expo-image, expo-linear-gradient, react-native-svg, DiceBear, Lucide icons.
- **Backend:** Node.js, Express, Playwright.
- **Auth & data:** Supabase (Auth + Postgres with Row Level Security).

---

## Setup

### 1. Install

```bash
npm install                 # app
cd backend && npm install   # backend
```

### 2. Environment

Create `.env` in the project root (it is git-ignored):

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
# Optional: point the app at a deployed backend instead of your dev machine
# EXPO_PUBLIC_API_URL=https://api.example.com
```

### 3. Set up Supabase

Follow [Supabase setup](#supabase-setup). The key step is running the account-sync migration once.

### 4. Start the backend

```bash
cd backend
npm start          # or: npm run dev   (auto-reload)
SCRAPE=0 npm start # run without the browser scraper (estimates only)
```

In development, the app finds the backend on the machine running Metro, so it also works on a physical phone on the same Wi-Fi. If the backend can't be reached, the app shows a banner with a Retry button and uses bundled estimates.

### 5. Run the app

```bash
npx expo start      # press "s" for Expo Go, then scan the QR code (Expo Go must support SDK 58)
npm run ios         # native build (needs Xcode)
npm run android     # native build (needs Android Studio)
npm run web         # browser preview
```

> After pulling changes that add native modules, regenerate the native project:
> `npx expo prebuild --clean --platform ios`.

---

## Supabase setup

1. **Email sign-up:** enable the Email provider. With **Confirm email** on, new users verify with a code.
2. **Show the code in emails:** in *Authentication → Emails*, add `{{ .Token }}` to the **Confirm signup** and **Change email address** templates. The defaults only contain a link.
3. **Secure email change (optional):** when it's on, both the old and the new address must confirm an email change.
4. **Profile data** (name, mobile number, avatar choices, initial colour) is stored in the user's `user_metadata`.
5. **Account sync tables:** run [`supabase/migrations/20261129000000_account_sync.sql`](supabase/migrations/20261129000000_account_sync.sql) once. Either paste it into *SQL Editor → New query → Run*, or use `supabase db push`.
   - It creates `addresses`, `price_alerts` and `orders` with Row Level Security, so each user can only read and change their own rows.
   - Orders can be added but not deleted from the app.
   - It's safe to run more than once.
   - Until it's run, the app keeps working with data saved on the phone, and the Account screen shows "Cloud sync isn't set up yet".

### Feature switches (`src/config.ts`)

```ts
export const FEATURES = {
  phoneAuth: false, // sign in with mobile number + SMS code, and SMS-verified numbers in Edit profile
};
```

To enable phone login:
- Turn on the **Phone** provider in Supabase and configure an SMS provider such as Twilio. Indian numbers usually need DLT registration.
- Then set `phoneAuth: true`.
- For testing, add test numbers with fixed codes in the Phone provider settings.

---

## Scripts & checks

| Command | What it does |
|---|---|
| `npx expo start` | Start Metro (Expo Go / dev client) |
| `npm run ios` / `npm run android` | Native builds |
| `npm run web` | Browser preview |
| `npm run i18n:check` | Report missing translations and mismatched `{placeholders}` (exits non-zero on problems) |
| `npx tsc --noEmit` | Type-check the app |
| `cd backend && npm start` | Start the price API (`SCRAPE=0` to skip scraping) |

---

## Translations

All UI text goes through `tr('English text')`, or `trn(count, 'one', 'many')` for plurals. The English text is the key, and anything untranslated falls back to English.

To add or change a string:
1. Wrap it in `tr()`.
2. Run `npm run i18n:check` to see which languages are missing it.
3. Add the translation to each file in `src/i18n/locales/`.

The current translations were machine-assisted, so have a native speaker review each language before a public release.

---

## Backend API

Served on port `3001` (`http://localhost:3001` or `http://<lan-ip>:3001`).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Server status |
| `GET` | `/api/products?pincode=560001` | Products with per-store `price`, `originalPrice`, `inStock`, `deliveryTime`, `source` (`live` / `estimate`) and `url` (product or search page in the store) |
| `GET` | `/api/products/:id/history?pincode=&store=` | 7-day price history |
| `GET` | `/api/stores` | Store metadata (delivery fees, free-delivery thresholds) |

The scraper is isolated from the API: failures are logged and never take the server down.

---

## Known limitations

- **Most prices are estimates.**
  - Blinkit returns HTTP 403 to the headless browser, so the scraper stops early and Blinkit prices fall back to estimates.
  - Zepto, Instamart and BigBasket block automated access.
- **Small catalogue:** 23 hard-coded products. There's no live product search yet.
- **No direct ordering:** none of these apps offers a public ordering API, so checkout hands off to each app.
- **Backend runs locally:** it isn't deployed, so outside development the app relies on offline estimates.
- **Phone login is built but off.** It needs Supabase's Phone provider and an SMS provider (see [Feature switches](#feature-switches-srcconfigts)).
- **Translations need native review** before a public release.

---

## Credits

- **Product images:** Open Food Facts contributors (CC BY-SA), Wikimedia Commons (CC BY-SA) and Unsplash. See [`assets/products/CREDITS.md`](assets/products/CREDITS.md).
- **Avatars:** [DiceBear](https://www.dicebear.com) "Avataaars" style, based on [Avataaars](https://avataaars.com) by Pablo Stanley (free for personal and commercial use).
- **Font:** Plus Jakarta Sans (SIL Open Font License).
- **Store logos** (`assets/stores/`): the official app icons from each app's App Store listing. They're trademarks of Blinkit, Zepto, Swiggy and BigBasket, used only to identify where a price comes from. Check each brand's guidelines, or get permission, before a commercial release.

Store names are used only to identify where prices come from. SmartCart is not affiliated with Blinkit, Zepto, Swiggy or BigBasket.
