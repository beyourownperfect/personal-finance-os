# Deployment

Personal Finance OS builds to a purely static, offline-capable Progressive Web App in `dist/`. No backend server or API keys are required.

## Build
```bash
npm install
npm run test
npm run build
```

## Hosting Options
Deploy the `dist/` folder over **HTTPS** (required for Service Worker & PWA installation) on any static host:
- **Cloudflare Pages** (build command: `npm run build`, output: `dist`)
- **Vercel** (framework preset: Vite, output: `dist`)
- **Netlify** (publish directory: `dist`)
- **Self-hosted Nginx / Caddy** with SPA fallback to `/index.html`.

## Installing as a PWA
- **Android Chrome**: open the HTTPS URL → menu → *Install app* / *Add to Home screen*.
- **Desktop Chrome / Edge**: click the install icon in the address bar.
