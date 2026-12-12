# Electrical & Plumbing Shop Digital Price Catalogue (MERN Stack)

An **internal-only** full-stack digital product and price catalogue built for Electrical and Plumbing retail shop staff using the MERN Stack (**MongoDB, Express.js, React, Node.js, TypeScript**).

> **Important:** This is an internal shop management application — **not** an e-commerce store. Public customer browsing, customer registration, shopping carts, checkout, and online payments are intentionally excluded. All product, price, inventory, PDF, and Excel APIs require authenticated shop staff access.

---

## Key Features

- **Tamil-First Multilingual Support**: Full Tamil (`தமிழ்`) and English (`EN`) UI switcher with `Noto Sans Tamil` typography, plus **Tanglish** phonetic/alias search support (e.g. searching `காப்பர் வயர்`, `kaapar wire`, `Copper Wire`, `CW-150`, or `1.5 mm`).
- **Built-in Tamil Virtual Keyboard**: Cursor-preserving virtual keyboard supporting Tamil vowels (உயிரெழுத்துக்கள்), consonants (மெய்யெழுத்துக்கள்), Uyirmei vowel-sign combinations (உயிர்மெய்), Tamil/standard digits, symbols, space, backspace, and clear — while still allowing physical or mobile native keyboards (Gboard Tamil, iPhone Tamil, Windows Tamil).
- **Role-Based Access Control (RBAC)**:
  - **Admin**: Full access to Dashboard, Products, Dynamic Categories, Subcategories, Brands, Units, Independent Electrician/Customer Prices, Price History, Inventory, Excel Import/Export, PDF Downloads, Staff Account Management, and Shop Settings.
  - **Staff**: Controlled by backend-enforced granular permissions (`catalogue:view`, `product:create`, `product:edit`, `price:view_electrician`, `price:view_customer`, `stock:adjust`, `pdf:download_*`, `excel:*`). Staff cannot create/delete admin accounts or modify shop/system settings.
- **100% Dynamic Master Data**: Unlimited Categories, Subcategories, Brands, and Units managed from the Admin Dashboard and stored in MongoDB — nothing is hardcoded. Includes safe deletion checks and product reassignment workflows.
- **Independent Dual Pricing (`Decimal128`)**:
  - **Electrician Price** and **Customer Price** are stored independently using `Decimal128` (no floating-point errors, never calculated from each other, and `null` displays as unavailable rather than `0`).
  - Dedicated isolated views & APIs: `/electrician-price-list` (Electrician Price only) and `/customer-price-list` (Customer Price only).
  - Complete **Price History** audit trail recording every change, user, source, and timestamp.
- **Dynamic Product Variations & Inventory**: Unlimited custom sizes/SKUs per product, stock adjustments (`add`, `reduce`, `adjustment`) with idempotency protection, configurable low-stock threshold, and full transaction logs.
- **Tamil Unicode PDF Generation**: Separate Electrician and Customer Price List PDFs embedded with `Noto Sans Tamil` fonts, shop logo/details, category/size/unit, page numbers, and strict price isolation.
- **Excel Import & Export (`ExcelJS`)**: Template download, `.xlsx` import preview with row-level error detection, duplicate SKU checks, missing master-data mapping/creation confirmation, explicit price-overwrite confirmation, and Tamil-safe `.xlsx` exports.
- **Image Management**: Multi-image upload, primary selection, reordering, replacement, and deletion with magic-byte verification (uses **Cloudinary** when configured, or local `server/uploads/` in development).

---

## Project Folder Structure

```text
Billing Software/
├── .gitignore
├── README.md
├── client/                         # React + Vite + TypeScript + Tailwind CSS v4
│   ├── public/fonts/               # Static Noto Sans Tamil TTF fonts
│   ├── src/
│   │   ├── api/                    # Axios client & error helpers
│   │   ├── components/             # Layout, Auth guards, Tamil Virtual Keyboard
│   │   ├── constants/              # Permission keys
│   │   ├── context/                # AuthContext, LanguageContext, TamilKeyboardContext
│   │   ├── i18n/                   # Tamil & English translations
│   │   ├── pages/                  # Dashboard, Catalogue, Forms, Master Data, Price Lists, Excel, PDF, Staff, Settings
│   │   ├── tests/                  # Vitest + React Testing Library tests
│   │   └── types/                  # TypeScript domain interfaces
│   ├── e2e/                        # Playwright end-to-end tests
│   ├── .env.example
│   └── package.json
└── server/                         # Node.js + Express + TypeScript + Mongoose
    ├── assets/fonts/               # NotoSansTamil-Regular.ttf & NotoSansTamil-Bold.ttf
    ├── src/
    │   ├── config/                 # Zod env config, MongoDB connection manager, Cloudinary
    │   ├── constants/              # RBAC permission constants
    │   ├── controllers/            # Lightweight Express route handlers
    │   ├── middleware/             # JWT auth, RBAC, Zod validation, NoSQL sanitizer, Multer, Error handler
    │   ├── models/                 # Mongoose schemas (13 collections)
    │   ├── routes/                 # Protected REST API routes
    │   ├── scripts/                # Safe idempotent seed script (seed.ts)
    │   ├── services/               # Search normalizer, Product/Price/Stock, PDF, Excel, Image storage
    │   ├── utils/                  # Decimal128 helpers, Errors, Slug, Tanglish/Tamil normalizer
    │   └── validators/             # Zod schemas
    ├── tests/                      # Vitest + Supertest integration & security tests
    ├── .env.example
    └── package.json
```

---

## Installation & Local Development Setup

### Prerequisites
- **Node.js LTS** (`v24.x` or `v20+`) and **npm**
- **MongoDB Community Server** running locally on `127.0.0.1:27017` (or a MongoDB Atlas URI)
- **MongoDB Shell (`mongosh`)** & **MongoDB Compass** (optional GUI)

### 1. Configure Environment Variables

Copy the example environment files if `.env` does not already exist:

```powershell
# Backend
Copy-Item server\.env.example server\.env

# Frontend
Copy-Item client\.env.example client\.env
```

Review `server/.env` and ensure `MONGODB_URI` and a strong `JWT_SECRET` are set:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/electrical_plumbing_catalogue_temp
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
COOKIE_SECURE=false
UPLOAD_DIR=uploads
```

> **Note:** `.env` files are excluded from Git by `.gitignore`. Never commit real passwords, secrets, or database credentials.

### 2. Install Dependencies (if cloning fresh)

```powershell
cd server
npm install

cd ..\client
npm install
```

### 3. Initialize Roles, Settings & Admin Account (Safe Seed)

Run the idempotent seed script once to create the initial `admin` and `staff` roles, default shop settings, and initial admin/staff accounts (this script **never** deletes or overwrites existing records):

```powershell
cd server
npm run seed
```

Default development accounts created by `npm run seed` (override via `SEED_ADMIN_*` / `SEED_STAFF_*` in `server/.env` before seeding, and change passwords after first login):
- **Admin**: `admin@shop.local` / `Admin@12345`
- **Staff**: `staff@shop.local` / `Staff@12345`

### 4. Start Backend and Frontend

Open two terminals:

**Terminal 1 — Backend (`http://localhost:5000`)**:
```powershell
cd "c:\Users\ADMIN\Desktop\Billing Software\server"
npm run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`)**:
```powershell
cd "c:\Users\ADMIN\Desktop\Billing Software\client"
npm run dev
```

Open `http://localhost:5173` in your browser and log in as Admin or Staff.

---

## Admin & Staff Account Setup

1. **Initial Admin**: Created automatically by `npm run seed` only if no admin account exists.
2. **Creating Staff Accounts**:
   - Log in as **Admin**.
   - Go to **Staff Management (`பணியாளர் மேலாண்மை`)** in the sidebar.
   - Enter the staff member's Name, Email, Phone, and Password (min 8 chars).
   - Select their permitted capabilities (e.g., view catalogue, add/edit products, view/edit specific prices, adjust stock, download PDFs, export/import Excel).
   - Admin accounts cannot be created or deleted by staff.

---

## Switching from Temporary Local MongoDB to Permanent MongoDB Atlas

The application reads the database location exclusively from the `MONGODB_URI` environment variable in `server/.env`. No database names or connection strings are hardcoded in source code, and switching `MONGODB_URI` will **never** automatically delete existing data.

### Step 1: Create a New MongoDB Atlas Database
1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Create a new Project and deploy a Cluster (e.g., M0 Free Tier or dedicated tier).
3. Under **Database Access**, create a database user with a strong password and `readWrite` permissions on your catalogue database.
4. Under **Network Access**, add your shop/server IP address (or cloud host IP) to the IP Access List.

### Step 2: Obtain the Connection String
1. Click **Connect** on your Atlas cluster → choose **Drivers** (Node.js).
2. Copy the SRV connection string, and append your desired database name before the `?` query parameters, for example:
   ```text
   mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/electrical_plumbing_catalogue?retryWrites=true&w=majority
   ```
   *(URL-encode any special characters in `<password>`.)*

### Step 3: Update `MONGODB_URI`
Open `server/.env` and replace ONLY the `MONGODB_URI` line:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/electrical_plumbing_catalogue?retryWrites=true&w=majority
```

### Step 4: Restart the Backend
Stop the running backend (`Ctrl + C`) and start it again:
```powershell
cd server
npm run dev
```
*(Or `npm run build` followed by `npm start` in production.)*

If your new Atlas database is empty and needs the initial roles, default settings, and admin user, run the safe seed script once:
```powershell
npm run seed
```

### Step 5: Verify the New Database Connection
- Check the backend startup console log for:
  `[MongoDB] Connected to database "electrical_plumbing_catalogue"`
- Check the health endpoint:
  `http://localhost:5000/api/health` → should return `{"ok":true,"status":"healthy","database":{"connected":true,"state":"connected"}}`.

### Step 6: Migrate Existing Records (If Required)
If you already entered products in your temporary local database and want to copy them to MongoDB Atlas:

1. **Export from local MongoDB** using `mongodump` (MongoDB Database Tools) or **MongoDB Compass** (Export Collection as JSON/BSON):
   ```powershell
   mongodump --uri="mongodb://127.0.0.1:27017/electrical_plumbing_catalogue" --out=".\db-backup"
   ```
2. **Restore into MongoDB Atlas**:
   ```powershell
   mongorestore --uri="mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/electrical_plumbing_catalogue" ".\db-backup\electrical_plumbing_catalogue"
   ```

---

## Production & Cloud Image Storage Configuration

1. **Backend Production Build**:
   - Set `NODE_ENV=production`, a strong 32+ char `JWT_SECRET`, `COOKIE_SECURE=true` (when served over HTTPS), and your production `CLIENT_URL` in `server/.env`.
   - Run `npm run build` and `npm start` inside `server/`.
2. **Frontend Production Build**:
   - Set `VITE_API_BASE_URL=https://your-api-domain.com/api` in `client/.env`.
   - Run `npm run build` inside `client/` and serve `client/dist/`.
3. **Cloudinary Image Storage**:
   - Fill `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `server/.env`.
   - When all three are set, uploaded product images, category images, and shop logos automatically store on Cloudinary instead of local `server/uploads/`.

---

## Automated Testing Commands

- **Backend Integration, RBAC, Search, Pricing, PDF & Excel Tests**:
  ```powershell
  cd server
  npm test
  ```
- **Frontend Component & Tamil Virtual Keyboard Tests**:
  ```powershell
  cd client
  npm test
  ```
- **End-to-End Browser Tests (Playwright + Chrome)** *(requires backend & frontend running)*:
  ```powershell
  cd client
  npm run test:e2e
  ```
