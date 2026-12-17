# Arunodaya Pharmacy — Official Website & Inventory Console

Official information portal and live medicine stock management system for **Arunodaya Pharmacy** (Arunodaya Hospital Campus, Kalichabad, Jaunpur, Uttar Pradesh – 222002), open 24×7.

## Features
- **Public Portal (`index.html`)**
  - **Home**: 24×7 service highlights, copyable Form 20 & Form 21 licence records, registered pharmacist summary, contact card, and pharmacy overview.
  - **Licence Details**: Full Form 20 (`RLF20UP2025012518`) & Form 21 (`RLF21UP2025012456`) details, validity (`05 Jun 2030`), licensing authority, file number, and site ID.
  - **Registered Pharmacists**: Proprietor & licence holder (**Vipin Rajesh Singh**) and registered pharmacist in charge (**Mr. Anupam Gautam**).
  - **Medicines**: Live searchable, filterable stock directory with Rx indicators and availability badges.
  - **Contact**: One-tap call, WhatsApp, copyable address/phone, and Google Maps link.
- **Owner Console (`/#admin`)**
  - Passcode-protected login (`POST /api/auth`) with signed HTTP-only cookie sessions and in-console passcode rotation.
  - **Draft & Live Isolation**: Add, edit, adjust stock (`-` / `+` / inline numeric edit), filter (`In stock`, `Few left`, `Out of stock`, `Rx only`), and delete items in draft before publishing.
  - **Excel & CSV Import/Export**: Multi-sheet `.xlsx` / `.xls` / `.csv` import with worksheet picker, diff summary, replace-or-merge mode, live preview, `.xlsx` / `.csv` export, and downloadable `.xlsx` template via SheetJS (`xlsx.core.min.js`).
  - **Published Revisions**: Automatic numbered snapshots stored in private Vercel Blob (`api/inventory.js`), with preview, `.xlsx` export, and one-click restore.

## Environment Variables (Vercel)
- `BLOB_READ_WRITE_TOKEN`: Private Vercel Blob token for persistent `arunodaya/store.json` storage.
- `ADMIN_PASSCODE`: Initial owner passcode for `/#admin` (can also be rotated inside the Owner Console).
- `SESSION_SECRET`: HMAC signing key for owner session cookies.
