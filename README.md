# MHDLabs GPS

A lightweight, self-hosted GPS tracking platform built entirely on Cloudflare Workers, D1, Durable Objects, and React. Inspired by Traccar, designed for the Traccar Client Android application using the OsmAnd protocol.

## Features
- **Cloudflare-Native Architecture:** Workers, D1 (SQLite), Durable Objects (WebSocket real-time broadcasting).
- **OpenStreetMap Integration:** Fully open-source Leaflet maps with Roadmap and Topographic layers — zero Google Maps dependencies or billing required.
- **Traccar Client Compatibility:** Native ingestion endpoint for the official Android Traccar Client app (`/api/osmand/`).
- **Secure Authentication & Account Isolation:** HttpOnly cookies, SHA-256 secure token hashing, and bootstrap protection.

## Deployment & Development Guide

### Prerequisites
- Node.js & npm
- Wrangler CLI (`npm install -g wrangler`)

### Local Development
1. Install dependencies:
   ```bash
   npm install
   cd apps/web && npm install
   ```
2. Run local Wrangler dev server:
   ```bash
   npx wrangler dev
   ```

### Production Deployment to Cloudflare
1. Apply remote D1 migrations:
   ```bash
   npx wrangler d1 migrations apply mhdlabs-gps-db --remote
   ```
2. Configure setup secret:
   ```bash
   npx wrangler secret put SETUP_TOKEN
   ```
3. Build frontend and deploy Worker:
   ```bash
   cd apps/web && npm run build
   cd ../..
   npx wrangler deploy
   ```
