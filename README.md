# Abdul Raheman Gaffar — 3D Atrium Portfolio

Interactive 3D WebGL portfolio built from the **3D Atrium template**. A brutalist concrete atrium with particle-morphing project showcases, spatial camera transitions, and an integrated About/Contact view. **Zero build step** — it's a static site.

**Live demo:** https://abdul-raheman-gaffar-portfolio.vercel.app

**Final smooth mode:** https://abdul-raheman-gaffar-portfolio.vercel.app/?tier=1&dpr=0.75&gov=off

## About

- **Name:** Shaikh Abdul Raheman Gaffar
- **Role:** Full-Stack & Frontend Developer · available for work
- **Location:** Latur, Maharashtra, IN
- **Email:** shaikhraheman295ltr@gmail.com
- **GitHub:** https://github.com/shaikhraheman295ltr-ui
- **LinkedIn:** https://www.linkedin.com/in/shaikh-a-raheman-6015193a2
- **Instagram:** https://instagram.com/yolcu__raheman

## Featured projects (8 projects — 4 original 3D slots + 4 SVG-logo 3D forms)

| Slot | Project | Kind | Live site |
|---|---|---|---|
| `btq` | TEMPUS | E-commerce | https://tempus-gold.vercel.app |
| `shield-tower` | NEXUS | Dashboard | https://nexus-dashboard-tr52.vercel.app |
| `bynar` | KICKFORGE | Web app | https://kickforge-xi.vercel.app |
| `map` | AUREON | Productivity | https://aureon-hafz4jrou-luffy6.vercel.app |
| `satellite` | SATELLITE | E-commerce | https://satellite-storefront.vercel.app |
| `zeus` | ZEUS | Gym Website | https://zeus-iron-gym.vercel.app |
| `nokia` | NOKIA CLOTH CO. | Streetwear | https://nokia-cloth-co.vercel.app |
| `keyforge` | KEYFORGE | E-commerce | https://keyboard-gules-sigma.vercel.app |

## Run locally

```sh
python serve.py            # http://127.0.0.1:8779
```

No `npm install`, no build. (Or any static server with SPA fallback to `index.html`.)

## Personalize

Edit **`portfolio.config.json`** (single source of truth for identity, About, and the projects), then:

```sh
node scripts/apply-config.mjs
```

This applies your data to the JS bundles, `index.html`, `favicon.svg`, `sitemap.xml`, and `robots.txt`. The 3D scene, animations, layout, fonts, and media are untouched.

**Showcase videos** are per slot in `media/<slot>/` (`s1.*`, `s2.*` as `mp4` / `webm` / `sm.mp4` / `sm.webm` / `sm.webp`). Replace with your own product demos if desired; currently the template's demo clips are included.

**Update the domain** in `portfolio.config.json` → `identity.domain` when you deploy (used for `sitemap.xml`, `robots.txt`, canonical, and OG URLs).

## Deploy on Vercel

This repo includes `vercel.json` with SPA fallback (`/(.*)` → `/index.html`).

- **CLI:** `npx vercel` (production: `npx vercel --prod`)
- **Git:** import this repo in Vercel; no build command, output directory `.`
- `@vercel/analytics` works automatically on Vercel (it 404s locally, harmlessly).

## Tech

React + TanStack Router + **Three.js r186** (WebGPU with WebGL fallback) + Lenis smooth scrolling + custom animation controller. Baked lightmaps, light-probe volume, instanced vegetation, point clouds, adaptive quality governor, `prefers-reduced-motion` and `saveData` support. No build step; MIT-licensed.

## Credits & License

- Personalized portfolio; template tooling MIT.
- Original 3D atrium design, WebGL scene, and 3D assets by **Brice Deguigne (bricelab.dev)** under the template's [MIT License](./LICENSE).
