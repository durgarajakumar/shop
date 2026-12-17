# Glorry Bibbles — Shop Management System

Centralized Admin Dashboard, Smart POS Billing, Inventory Control & Auditor Reporting Platform built with **Next.js (App Router)**, **NestJS**, **MongoDB Atlas**, and **Cloudinary**.

## Project Structure

- `backend/` — NestJS + TypeScript REST API, Passport JWT + RBAC (`ADMIN`, `STAFF`, `AUDITOR`), Mongoose ODM, MongoDB ACID transactions, PDFKit & ExcelJS exports, Cloudinary media uploads.
- `frontend/` — Next.js + TypeScript + Tailwind CSS + Recharts + QRCode POS UI using the 3-color design system (`#FFFFFF` / `#F8FAFC`, `#0F172A`, `#0D9488`).

## Environment Variables

### `backend/.env`
- `MONGODB_URI` — Already configured to MongoDB Atlas cluster `glorry-bibbles-db`.
- `CLOUDINARY_API_KEY=164114226585422` — Pre-configured.
- Fill in your `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_API_SECRET` in `backend/.env` to activate direct Cloudinary Cloud uploads (until then, uploads fall back to local `backend/uploads/`).

### `frontend/.env.local`
- `NEXT_PUBLIC_API_URL=http://localhost:4000/api`

## Running Locally

```bash
# 1. Seed MongoDB Atlas with sample shop data (already run once)
cd backend
npm run seed

# 2. Start NestJS Backend (Port 4000)
npm run start:dev

# 3. Start Next.js Frontend (Port 3000)
cd ../frontend
npm run dev
```

## Demo Login Accounts

- **Admin / Owner:** `admin@glorrybibbles.com` / `Admin@123`
- **Staff / Billing Clerk:** `staff@glorrybibbles.com` / `Staff@123`
- **Auditor (Read-Only):** `auditor@glorrybibbles.com` / `Auditor@123`

## Deployment

- **Frontend:** Deploy `frontend/` to **Vercel** with `NEXT_PUBLIC_API_URL` pointing to your deployed backend URL.
- **Backend:** Deploy `backend/` to **Render** or **Railway** with `MONGODB_URI`, `JWT_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
