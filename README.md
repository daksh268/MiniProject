# VTS NGO — NGO Management System

A full-stack **Role-Based Multi-Portal Web Application** built directly against the attached Software Requirements Specification (SRS).

## Roles & Portals

| Role | Route | Demo Email | Demo Password | Access |
|---|---|---|---|---|
| **NGO Administrator** | `/admin` | `admin@sevabridge.org` | `Admin@123` | Full CRUD, immutable donation ledger, volunteer approvals, beneficiaries, expenses, audit CSV export, automated backups |
| **Donor** | `/donor` | `donor@sevabridge.org` | `Donor@123` | Browse active campaigns, one-time/recurring donations, unique Transaction IDs, downloadable 80G tax receipts, impact updates |
| **Volunteer** | `/volunteer` | `volunteer@sevabridge.org` | `Volunteer@123` | Skills profile, event registration, assigned tasks, hour logging, downloadable participation certificates |
| **Coordinator / Staff** | `/staff` | `staff@sevabridge.org` | `Staff@123` | Field distribution logs, campaign-linked beneficiary aid delivery, volunteer attendance & hour verification |

## SRS Requirements Coverage

### Functional Requirements
- **FR-1 (Auth & RBAC)**: Secure email/password registration & login with `bcryptjs`, signed JWT sessions, server-side `authorize(...roles)` middleware, and client-side protected routes across 4 roles.
- **FR-2 (Campaign Management)**: Full CRUD + status lifecycle (`active` / `paused` / `closed`), category tags, deadlines, public progress bars, and impact updates.
- **FR-3 (Donations & Receipts)**: Campaign-specific or General NGO Fund contributions (one-time, monthly, quarterly), unique `TXN-YYYY-XXXXXXXX` Transaction IDs, downloadable/printable 80G receipts, and donor history.
- **FR-4 (Volunteer & Event Management)**: Skills/availability/interest applications, admin approval workflow, field drives, task assignments, attendance marking, hour verification, and downloadable participation certificates.
- **FR-5 (Beneficiaries & Aid Tracking)**: Confidential beneficiary registry (Admin & Staff only) with every aid distribution linked back to its funding campaign for end-to-end traceability.
- **FR-6 (Expenses & Financial Reporting)**: Itemized operational & campaign expenses, analytics dashboard (Total Donations, Active Volunteers, Funds Utilized, Remaining Balance, cashflow & category charts), CSV audit exports, and printable reports.

### Non-Functional Requirements & Constraints
- **Immutable Financial Ledger (Constraint 2.4)**: Enforced at both the database layer (SQLite `BEFORE UPDATE` & `BEFORE DELETE` triggers on `donations`) and API layer (`403 Forbidden`).
- **Security & Privacy (NFR 4.1)**: `bcryptjs` hashing, parameterized SQL queries everywhere, `zod` input validation, XSS stripping, Helmet CSP headers, auth rate-limiting, CSV formula injection protection, strict role isolation (donor payment records blocked from volunteers/staff; beneficiary PII blocked from donors/volunteers), and optional native HTTPS/TLS via `SSL_KEY_PATH` / `SSL_CERT_PATH`.
- **Performance & Reliability (NFR 4.2)**: SQLite WAL mode with indexes for sub-second dashboard queries, plus automated scheduled SQLite snapshot backups (`node:sqlite` `backup()` API) with SHA-256 checksums, retention pruning, and one-click manual backup downloads.
- **Usability & Accessibility (NFR 4.3)**: Mobile-responsive sidebar drawer, semantic HTML, high-contrast warm editorial design, and print-ready CSS for receipts, certificates, and audit reports.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Build frontend & start the full-stack server (serves API + UI on http://localhost:5000)
npm run build
npm start

# Or run dev mode (Vite on :5173 + Express API on :5000 with proxy)
npm run dev
```

A MySQL 8.0+ compatible DDL reference matching the SQLite runtime schema is included at `server/schema-mysql.sql`.
