<p align="center">
  <img src="./assets/logo.png" width="120" height="120" style="border-radius: 24px;" />
</p>

# SmartCart: Grocery Price Comparison

SmartCart is an Expo React Native app that compares grocery prices across India's quick-commerce apps (**Blinkit, Zepto, Swiggy Instamart and BigBasket**) and tells you the cheapest way to buy your whole cart, including delivery and platform fees.

---

## Features

**Compare**
- Each product shows all four apps' prices side by side for your pincode, with the cheapest one highlighted.
- The Shop screen shows a "cheapest app near you" leaderboard and a carousel of the biggest price gaps.
- Search covers names, brands and categories, with recent and popular searches.

**Optimise the cart**
- The optimiser tries every combination of apps (15 for four stores) and includes delivery fees, platform fees and free-delivery thresholds. It then says whether one app or a split order costs least, and by how much.
- A bar chart compares every app's total, and each store's order shows how far you are from free delivery.

**Order**
- There are no public ordering APIs, so checkout opens each item in the right store's app. You pay there, then mark each order as placed.
- A progress bar tracks multi-store orders. "Order again" re-fills the cart from a past order.

**Account (Supabase)**
- Sign in with email and password. New accounts verify their email with a 6-digit code.
- **Edit profile** covers name, an optional mobile number, email change (confirmed by code), password change (requires the current password) and an **avatar creator**.
- **Order history and savings are kept only for signed-in users**, per account.

**Everyday use**
- Price alerts, saved addresses, GPS pincode detection and onboarding on first launch.
- Light and dark mode.
- Undo for destructive actions, and offline fallback prices.

### Where prices come from

Every price returned by the backend is tagged `source: "live"` or `source: "estimate"`. The app marks estimates with `~`.

| Store | Source |
|---|---|
| Blinkit | Scraped from Blinkit's search results for preset pincodes (560001, 110001, 400001, 600001) every 30 minutes, matched by brand, keywords and exact pack size. **Note:** Blinkit currently returns HTTP 403 to the headless browser, so the scraper stops early and these prices fall back to estimates. |
| Zepto, Instamart, BigBasket | **Estimated** by `priceEngine.js`. Their sites sit behind bot protection (AWS WAF / Akamai), and we don't try to evade it. |

For production-quality data, use official or partner data feeds.

---

## Architecture

```mermaid
graph TD
    A[Expo React Native app] -->|GET /api/products| B(Express backend)
    A -->|Auth, profile, avatar config| C[(Supabase Auth)]
    B -->|Playwright: search JSON| D[Blinkit]
    B -->|priceEngine estimates| B
```

### App structure

```
App.tsx                    Root: fonts, persisted-state hydration, onboarding, tabs, sheets, auth listener
src/screens/               ShopScreen, CartScreen, AccountScreen, ProductSheet, CheckoutSheet,
                           LocationSheet, Onboarding, EditProfileSheet, AvatarBuilder
src/components/            ProductRow, ProductImage, UserAvatar, AuthForm, Otp (code input),
                           AddressForm, Toast (with Undo / actions), ui (Button, Chip, QtyControl…)
src/store/                 zustand stores: catalog (prices + 60 s polling), cart, user (persisted,
                           per-account order history), ui; cartActions (toasts + undo)
src/lib/optimizer.ts       Single-app vs split-order cost optimiser
src/lib/avatar.ts          Avatar creator model (drawn on-device with DiceBear Avataaars)
src/lib/handoff.ts         Links into each store's app
src/theme.ts               Colour tokens (light/dark), spacing, Plus Jakarta Sans typography
src/config.ts              Backend URL resolution + feature switches
assets/products/           Bundled square product images (see CREDITS.md)
backend/services/          scraper.js (Blinkit), priceEngine.js (estimates), historyStore.js
```

**Performance notes**
- Each product row subscribes only to its own cart quantity.
- Prices that didn't change keep the same object, so the 60-second refresh doesn't redraw rows.
- Product images are bundled and cached.
- Animations run on the native thread.

### Tech stack
- **App:** React Native 0.88, Expo SDK 58, TypeScript, zustand, expo-image, expo-linear-gradient, react-native-svg, DiceBear, Lucide icons.
- **Backend:** Node.js, Express, Playwright.
- **Auth:** Supabase.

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

### 3. Start the backend

```bash
cd backend
npm start          # or: npm run dev   (auto-reload)
SCRAPE=0 npm start # run without the browser scraper (estimates only)
```

In development, the app finds the backend on the machine running Metro, so it also works on a physical phone on the same Wi-Fi. If the backend can't be reached, the app shows a banner with a Retry button and uses bundled estimates.

### 4. Run the app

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
4. **Profile data** (name, mobile number, avatar choices, initial colour) is stored in the user's `user_metadata`. No tables are needed.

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

## Credits

- **Product images:** Open Food Facts contributors (CC BY-SA), Wikimedia Commons (CC BY-SA) and Unsplash. See [`assets/products/CREDITS.md`](assets/products/CREDITS.md).
- **Avatars:** [DiceBear](https://www.dicebear.com) "Avataaars" style, based on [Avataaars](https://avataaars.com) by Pablo Stanley (free for personal and commercial use).
- **Font:** Plus Jakarta Sans (SIL Open Font License).
- **Store logos** (`assets/stores/`): the official app icons from each app's App Store listing. They're trademarks of Blinkit, Zepto, Swiggy and BigBasket, used only to identify where a price comes from. Check each brand's guidelines, or get permission, before a commercial release.

Store names are used only to identify where prices come from. SmartCart is not affiliated with Blinkit, Zepto, Swiggy or BigBasket.
