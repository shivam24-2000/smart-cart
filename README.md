<p align="center">
  <img src="./assets/logo.png" width="120" height="120" style="border-radius: 24px;" />
</p>

# SmartCart: Real-Time Grocery Price Comparison App

SmartCart is a modern Expo React Native mobile application that allows users to compare grocery prices in real-time across major quick-commerce platforms in India: **Swiggy Instamart, Blinkit, Zepto, and BigBasket**. 

---

## 🌟 Key Features

*   **Pincode-Based Price Engine**: Dynamic pricing adjustments and stock status computed based on user location and selected pincode.
*   **Soft-Gated Experience**: Users can search, filter, view prices, compare deals, and build carts without signing in.
*   **Supabase Authentication**: Integrated secure user signup, login, and session persistence using Supabase Auth.
*   **Refined User Interaction (UX)**:
    *   Dynamic pill-shaped header login trigger for guests, switching to initials-based avatar badges when authenticated.
    *   Animated floating Welcome Toast notifications post-login.
    *   Haptic feedback integrations for field changes, screen transitions, and validations.
*   **Dual-Store Optimization**: Built-in split cart capability to suggest which subset of items should be ordered from Swiggy Instamart vs. Zepto vs. Blinkit vs. BigBasket to maximize savings.
*   **Playwright Scraper**: Backend services featuring background web scraping utilities for real-time quick-commerce pricing updates.

---

## 🏗️ Project Architecture

```mermaid
graph TD
    A[React Native Expo App] -->|Fetches Products & Deals| B(Express Node.js Backend)
    A -->|User Auth & Sessions| C[(Supabase Cloud Auth)]
    B -->|Playwright Automation| D[Quick Commerce Platforms]
    B -->|Serves JSON APIs| A
```

### Tech Stack
*   **Frontend**: React Native, Expo, TypeScript, Lucide React Native, AsyncStorage.
*   **Backend**: Node.js, Express, Playwright.
*   **Database & Auth**: Supabase.

---

## 🚀 Setup & Installation

### 1. Clone the repository and install dependencies

**Frontend:**
```bash
npm install
```

**Backend:**
```bash
cd backend
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in the root directory and add your Supabase credentials:

```env
# Root directory `.env`
EXPO_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. Start the Backend Server
Run the local backend on port `3001`:

```bash
cd backend
npm start
```
*For development auto-reload, run:* `npm run dev`

### 4. Start the Mobile Client
Start the Metro bundler to run the app on iOS/Android:

```bash
# Run on iOS Simulator
npm run ios

# Run on Android Emulator
npm run android

# Standard Metro launcher
npm start
```

---

## 🔌 API Endpoints (Backend)

The Node backend hosts local APIs at `http://localhost:3001` or `http://<your-lan-ip>:3001`:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Server status check |
| `GET` | `/api/products?pincode=560001` | Retrieve products & prices for pincode |
| `GET` | `/api/products/:id/history` | Price history graph points for a product |
| `GET` | `/api/stores` | Available platforms metadata (delivery fees, thresholds) |
| `GET` | `/api/flash-deals` | Flash deals and active countdown times |

---

## 🔒 Supabase Authentication Setup
SmartCart uses Supabase's Go-based Auth. If you want to customize auth logic:
1. Ensure **Email Sign-Up** is enabled on the [Supabase Dashboard](https://supabase.com).
2. For testing without real emails, turn off **Confirm Email** under `Authentication -> Provider Settings -> Email`.
3. Auto-sign-in will occur upon sign up, and AsyncStorage maintains sessions across app boots.
