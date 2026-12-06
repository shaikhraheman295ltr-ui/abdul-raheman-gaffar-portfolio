// Applies portfolio.config.json to the 3D Atrium portfolio bundle, HTML, SVG, and SEO files.
// Usage: node scripts/apply-config.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// fileURLToPath keeps Windows drive letters intact (`/C:/...` would break path.resolve).
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "portfolio.config.json"), "utf8"));

const SLOT_SHAPE = {
  btq: "btq",
  "shield-tower": "shieldTower",
  bynar: "bynar",
  map: "map",
};

function findAsset(prefix) {
  const dir = path.join(ROOT, "assets");
  const hit = fs.readdirSync(dir).find((f) => f.startsWith(prefix) && f.endsWith(".js"));
  if (!hit) throw new Error(`Could not find assets/${prefix}*.js`);
  return path.join(dir, hit);
}

function replaceBalanced(str, prefix, replacement) {
  const start = str.indexOf(prefix);
  if (start === -1) throw new Error(`Prefix not found: ${prefix}`);
  const openPos = start + prefix.length - 1;
  const openCh = str[openPos];
  const closeCh = openCh === "{" ? "}" : openCh === "[" ? "]" : null;
  if (!closeCh) throw new Error(`Expected { or [ at end of ${prefix}, got ${openCh}`);
  let depth = 0;
  let quote = null;
  let esc = false;
  for (let i = openPos; i < str.length; i++) {
    const ch = str[i];
    if (esc) { esc = false; continue; }
    if (quote) {
      if (ch === "\\") esc = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) {
        return str.slice(0, openPos) + replacement + str.slice(i + 1);
      }
    }
  }
  throw new Error(`Unbalanced ${prefix}`);
}

// 1. Update assets/index-*.js
const indexJsPath = findAsset("index-");
let indexJs = fs.readFileSync(indexJsPath, "utf8");

const listing = cfg.projects.map((p) => ({
  id: p.slot,
  title: p.title,
  kind: p.kind,
  shape: SLOT_SHAPE[p.slot] || p.slot,
}));

const details = {};
for (const p of cfg.projects) {
  details[p.slot] = {
    headline: p.headline,
    line: p.desc,
    tags: p.tags || [],
    captions: p.captions || ["Overview", "Details"],
    role: p.role || "Creator",
    year: p.kind,
    client: p.kind,
    what: "Project",
    live: p.url,
  };
}

indexJs = indexJs.replace(/Io=(?:`[^`]*`|"[^"]*")/, () => `Io=${JSON.stringify(cfg.identity.name)}`);
indexJs = replaceBalanced(indexJs, "Lo=[", JSON.stringify(listing));
indexJs = replaceBalanced(indexJs, "mf={", JSON.stringify(details));

indexJs = indexJs
  .replace(/timeZone:(?:`[^`]*`|"[^"]*")/g, `timeZone:${JSON.stringify(cfg.identity.timezone)}`)
  .replace(/children:(?:`India`|"India"|`San Francisco, US`|"San Francisco, US")/g, `children:${JSON.stringify(cfg.identity.location)}`)
  .replace(/(e\.kind===(?:`home`|"home")\?`\$\{Io\} - )[^`]*(`)/g, `$1${cfg.identity.roleTitle}$2`)
  .replace(/Software Engineer/g, cfg.identity.roleTitle);

fs.writeFileSync(indexJsPath, indexJs);
console.log("updated", path.basename(indexJsPath));

// 2. Update assets/About-*.js
const aboutJsPath = findAsset("About-");
let aboutJs = fs.readFileSync(aboutJsPath, "utf8");

const aboutObj = {
  headline: cfg.about.headline,
  intro: cfg.about.intro,
  bio: cfg.about.bio,
  availability: cfg.about.availability,
  email: cfg.about.contactValue,
  links: cfg.about.links,
  scope: cfg.about.scope,
  budget: [],
  blocks: cfg.about.blocks,
};

// Replace the data object only. Never blanket-replace link labels: the template's
// About component hard-codes an "X" block that reads links[0], so a global
// "GitHub" -> "Email" swap silently mislabels the social link.
aboutJs = replaceBalanced(aboutJs, "var h={", JSON.stringify(aboutObj));

const primaryLabel = cfg.about.links?.[0]?.[0] ?? "GitHub";
const primaryUrl = cfg.about.links?.[0]?.[1] ?? "";
const isTwitter = /(^|\.)x\.com|twitter\.com/i.test(primaryUrl);
aboutJs = aboutJs.replace(/label:`X`/g, () => `label:${JSON.stringify(primaryLabel)}`);
aboutJs = aboutJs.replace(/Send a DM ↗/g, isTwitter ? "Send a DM ↗" : "View profile ↗");

fs.writeFileSync(aboutJsPath, aboutJs);
console.log("updated", path.basename(aboutJsPath));

// 3. Update index.html
let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
html = html.replace(/<title>[^<]*<\/title>/, `<title>${cfg.identity.name} — ${cfg.identity.roleTitle}</title>`);
html = html.replace(/<meta name="robots" content="noindex,nofollow">\s*/g, "");
html = html.replace(/<div style="position:fixed;left:50%;bottom:4px;.*?PRIVATE STUDY COPY.*?<\/div>\s*/gs, "");
fs.writeFileSync(path.join(ROOT, "index.html"), html);
console.log("updated index.html");

// 4. Update favicon.svg & projects/Bynar logo.svg
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -4 88 88"><title>${cfg.identity.domain}</title><style>path{fill:#0c0b0d}@media (prefers-color-scheme:dark){path{fill:#d8d1cc}}</style><path d="M8 16L36 40L8 64L18 74L54 40L18 6Z"/><path d="M52 62H84V74H52Z"/></svg>\n`;
const bynarLogoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 80" width="88" height="80"><path fill="#fff" d="M8 16L36 40L8 64L18 74L54 40L18 6Z"/><path fill="#fff" d="M52 62H84V74H52Z"/></svg>\n`;
fs.writeFileSync(path.join(ROOT, "favicon.svg"), logoSvg);
fs.writeFileSync(path.join(ROOT, "projects/Bynar logo.svg"), bynarLogoSvg);
console.log("updated favicon.svg & projects/Bynar logo.svg");

// 5. Update sitemap.xml & robots.txt
const origin = `https://${cfg.identity.domain}`;
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${origin}/</loc></url>
  <url><loc>${origin}/about</loc></url>
${cfg.projects.map((p) => `  <url><loc>${origin}/work/${p.slot}</loc></url>`).join("\n")}
</urlset>
`;
const robots = `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap);
fs.writeFileSync(path.join(ROOT, "robots.txt"), robots);
console.log("updated sitemap.xml & robots.txt");
