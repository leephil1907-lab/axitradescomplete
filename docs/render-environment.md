# Render environment setup

Open **Render → axitrades → Environment**. Keep credentials in Render, not in Git or chat. Keep existing values for services already in use.

| Priority | Variable | Value or source |
|---|---|---|
| Required | `APP_URL` | Canonical HTTPS website origin, e.g. `https://axitrades.com`. No path. |
| Required for Google sign-in | `GOOGLE_CLIENT_ID` | OAuth 2.0 web client ID declared in the Render blueprint. |
| Required for Google sign-in | `GOOGLE_CLIENT_SECRET` | Newly rotated OAuth client secret; set only in Render Environment as a secret. |
| Required for Google sign-in | `GOOGLE_REDIRECT_URI` | `https://axitrades.com/api/auth/google/callback`; must exactly match Google Cloud's authorized redirect URI. |
| Required for email | `RESEND_API_KEY` | Resend server key with send permission. |
| Required for email | `RESEND_FROM_EMAIL` | Sender address on a domain verified in Resend, e.g. `no-reply@axitrades.com`. |
| Optional | `RESEND_FROM_NAME` | `Axi Trades` |
| Optional | `ADMIN_NOTIFICATION_EMAIL` | Private inbox for registration notifications. |
| Required for remote public-copy translation | `GOOGLE_TRANSLATE_API_KEY` | Server-side Google Cloud key restricted to Cloud Translation API, enabled on a billing-enabled project. Curated navigation and English fallback work without it; never expose this key to Vite. |

Translation scope: the in-app translator is enabled only for the signed-out public interface and shared navigation. Authenticated application scopes, form values, transaction details, KYC data, and the language picker are excluded. A missing key or provider failure leaves English copy available; it does not certify live translation.
| Already in blueprint | `NODE_ENV`, `PORT` | `production`, `8080` for this Docker service. |
| If already using the integration | `GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Preserve the applicable existing settings; not required for the display or account emails. |


