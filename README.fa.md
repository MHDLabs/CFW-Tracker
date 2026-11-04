# سامانه ردیابی GPS ام‌اتش‌دی‌لبز (MHDLabs GPS)

یک پلتفرم ردیابی GPS سبک و مستقل بر روی زیرساخت ابری کلادفلر (Cloudflare Workers، D1، Durable Objects و React)، الهام‌گرفته از Traccar و سازگار با اپلیکیشن اندروید Traccar Client.

## راهنمای استقرار در کلادفلر

1. اعمال مایگریشن‌های دیتابیس D1:
   ```bash
   npx wrangler d1 migrations apply mhdlabs-gps-db --remote
   ```
2. تنظیم توکن راه‌اندازی اولیه:
   ```bash
   npx wrangler secret put SETUP_TOKEN
   ```
3. بیلد فرانت‌اند و انتشار روی کلادفلر:
   ```bash
   cd apps/web && npm run build
   cd ../..
   npx wrangler deploy
   ```
