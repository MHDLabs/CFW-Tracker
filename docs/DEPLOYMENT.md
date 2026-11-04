# Deployment Guide

## Cloudflare Production Deployment
MHDLabs GPS deploys entirely as a single Cloudflare Worker serving both API endpoints and React static assets.

1. **Database Migration:**
   ```bash
   npx wrangler d1 migrations apply mhdlabs-gps-db --remote
   ```
2. **Secrets Configuration:**
   ```bash
   npx wrangler secret put SETUP_TOKEN
   ```
3. **Deployment Command:**
   ```bash
   cd apps/web && npm run build && cd ../..
   npx wrangler deploy
   ```
