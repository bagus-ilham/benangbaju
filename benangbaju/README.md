# Benangbaju E-Commerce

Benangbaju is a premium modest fashion e-commerce platform built with modern web technologies.

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Database & Auth**: Supabase
- **Payments**: DOKU Jokul (ID & Cross-Border QRIS Malaysia)
- **Storage / CDN**: Cloudflare R2
- **Styling**: Tailwind CSS v4

## Getting Started

### Prerequisites

- Node.js >= 18
- npm or pnpm
- Supabase CLI (for local development)

### Environment Variables

Copy `.env.example` to `.env.local` and populate the following required variables:

```env
# === Supabase ===
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# === DOKU Jokul ===
DOKU_CLIENT_ID=your_doku_client_id
DOKU_SECRET_KEY=your_doku_secret_key
DOKU_API_URL=https://api-sandbox.doku.com
DOKU_ENVIRONMENT=sandbox

# === Cloudflare R2 ===
R2_ENDPOINT=your_r2_endpoint
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET_NAME=benangbaju-assets

# === App ===
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=Benangbaju

# === Server (Do not expose to browser) ===
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
ERP_API_KEY=your_erp_api_key
```

### Installation

```bash
npm ci
```

### Running Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Architecture

This project uses a modular architecture:

- `src/modules/`: Domain-specific business logic (e.g., `products`, `orders`, `cart`) containing components, repositories, and services.
- `src/shared/`: Shared components, hooks, and utilities used across modules.
