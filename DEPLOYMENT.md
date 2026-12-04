# Axi Trades — Render Deployment Guide

This project is deployed exclusively on **Render** (Docker web service). All other platform configs (Vercel, Fly.io, Railway, Cloud Run) have been removed.

## Architecture

- **Frontend:** React + Vite static build (output: `dist/`)
- **Backend:** Express.js server (`dist/server.cjs`) — serves both the frontend and all `/api/*` endpoints
- **Port:** 8080 (set via `PORT` env var and `EXPOSE 8080` in Dockerfile)
- **Health check:** `GET /api/health` (configured in `render.yaml`)

## Render Setup

1. Go to [https://render.com](https://render.com) and sign in with GitHub.
2. Click **New → Web Service → Deploy an existing repository**.
3. Select `leephil1907-lab/axitradescomplete`.
4. Render auto-detects `render.yaml` — settings are pre-filled:
   - **Runtime:** Docker
   - **Dockerfile path:** `./Dockerfile`
   - **Health check:** `/api/health`
   - **Auto-deploy:** enabled on push to `main`
5. Add environment variables in the Render dashboard (see table below).
6. Click **Create Web Service** — Render builds the Docker image and deploys.

## Environment Variables

Set these in the Render dashboard (**Environment** tab). Variables marked `sync: false` in `render.yaml` must be entered manually.

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Yes | Set to `8080` |
| `APP_URL` | Yes | Your deployment URL (e.g. `https://axitrades.com`) |
| `GEMINI_API_KEY` | Yes | Google Gemini AI API key |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Yes | Firebase Admin SDK service account JSON |
| `RESEND_API_KEY` | Yes | Resend API key for email delivery |
| `RESEND_FROM_EMAIL` | Yes | Verified sender email (e.g. `no-reply@axitrades.com`) |
| `STRIPE_SECRET_KEY` | For payments | Stripe live or test secret key |
| `STRIPE_WEBHOOK_SECRET` | For payments | Stripe webhook signing secret |
| `TELEGRAM_BOT_TOKEN` | Optional | Telegram bot token for admin alerts |
| `TELEGRAM_CHAT_ID` | Optional | Telegram chat ID for admin alerts |
| `GOOGLE_TRANSLATE_API_KEY` | Optional | Google Cloud Translation v2 API key |
| `VITE_FIREBASE_*` | For auth | Firebase client config (7 vars) |
| `VITE_STRIPE_PUBLISHABLE_KEY` | For payments | Stripe publishable key |
| `ADMIN_NOTIFICATION_EMAIL` | Optional | Email for admin notifications |

## Domain (axitrades.com)

1. In Render dashboard → **Settings → Custom Domains**, add `axitrades.com` and `www.axitrades.com`.
2. Update your DNS provider with the CNAME/A records Render provides.
3. Render provisions SSL automatically.
4. Set `APP_URL=https://www.axitrades.com` in environment variables.

## Resend Email Setup

1. Verify the `axitrades.com` domain in your [Resend dashboard](https://resend.com/domains) (add SPF, DKIM, DMARC DNS records).
2. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL=no-reply@axitrades.com` in Render.
3. Email templates are in `server/emailService.ts` (registration, password reset, account status, verification, admin notifications).

## Redeploy

Push to `main` — Render auto-builds and deploys. Or trigger manually from the Render dashboard.

## Health Check

`GET /api/health` returns `{ ok: true, service: "axi-trades", environment: "...", timestamp: "..." }`.

## Notes

- The Express server serves both the frontend (`dist/`) and all API routes from a single process.
- Live market price feeds run in-memory with periodic refresh — the Render instance must stay running (use a paid plan for always-on).
- Free tier spins down after 15 min of inactivity; upgrade to a paid plan ($7/mo) for production use.
