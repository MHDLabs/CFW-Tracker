# MHDLabs GPS — Architecture & Engineering Report

## 1. Executive Summary
MHDLabs GPS is a Cloudflare-native GPS tracking platform inspired by Traccar, built entirely on Cloudflare Workers, D1 (SQLite), Durable Objects, and React. It provides real-time location streaming from the official Traccar Client Android application using the OsmAnd protocol.

## 2. Technology Stack
- Backend Runtime: Cloudflare Workers (TypeScript, Hono framework)
- Database: Cloudflare D1 (SQLite with migrations, indexes)
- Real-time: Cloudflare Durable Objects (LiveHub WebSocket Hibernation API)
- Frontend: React, TypeScript, Vite, Google Maps JavaScript API (HYBRID by default)
- Hosting: Cloudflare Workers Static Assets & Wrangler configuration (wrangler.jsonc)
