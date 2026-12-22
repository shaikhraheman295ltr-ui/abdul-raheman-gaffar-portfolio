// Applies portfolio.config.json to the 3D Atrium portfolio bundle, HTML, SVG, and SEO files.
// Usage: node scripts/apply-config.mjs
// Re-runnable. Writes are atomic; nothing is patched on partial failure.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(ROOT, "portfolio.config.json");
const STATE_PATH = path.join(ROOT, "scripts", ".apply-config.state.json");

const SLOT_SHAPE = { btq: "btq", "shield-tower": "shieldTower", bynar: "bynar", map: "map", satellite: "satellite", zeus: "zeus", nokia: "nokia", keyforge: "keyforge" };
const NEW_SLOTS = ["satellite", "zeus", "nokia", "keyforge"];
const SLOTS = Object.keys(SLOT_SHAPE);
const ORIGINAL_LOCATIONS = ["San Francisco, US", "India"];

function readJson(p, fallback) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; } }
function reqString(v, name) { if (typeof v !== "string" || v.trim() === "") throw new Error(`${name} must be a non-empty string`); return v; }
function reqStringArray(v, name, min = 0) { if (!Array.isArray(v) || v.length < min || v.some((x) => typeof x !== "string")) throw new Error(`${name} must be string[] (min ${min})`); return v; }
function reqHttpsUrl(v, name) { reqString(v, name); let u; try { u = new URL(v); } catch { throw new Error(`${name} invalid URL: ${v}`); } if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error(`${name} must be http(s): ${v}`); return v; }

// safe replacement (no `$` replacement-pattern injection)
function replaceRe(str, re, replacement) { return str.replace(re, () => replacement); }
function replaceLit(str, needle, replacement) { return needle === "" ? str : str.split(needle).join(replacement); }
function countOccurrences(str, needle) { return str.split(needle).length - 1; }

function replaceBalanced(str, prefix, replacement) {
  const start = str.indexOf(prefix);
  if (start === -1) throw new Error(`Prefix not found: ${prefix}`);
  if (countOccurrences(str, prefix) !== 1) throw new Error(`Prefix not unique: ${prefix}`);
  const openPos = start + prefix.length - 1;
  const openCh = str[openPos];
  const closeCh = openCh === "{" ? "}" : openCh === "[" ? "]" : null;
  if (!closeCh) throw new Error(`Expected { or [ at end of ${prefix}, got ${openCh}`);
  let depth = 0, quote = null, esc = false;
  for (let i = openPos; i < str.length; i++) {
    const ch = str[i];
    if (esc) { esc = false; continue; }
    if (quote) { if (ch === "\\") esc = true; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === openCh) depth++;
    else if (ch === closeCh) { depth--; if (depth === 0) return str.slice(0, openPos) + replacement + str.slice(i + 1); }
  }
  throw new Error(`Unbalanced ${prefix}`);
}

function findAsset(prefix) {
  const dir = path.join(ROOT, "assets");
  const hits = fs.readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith(".js"));
  if (hits.length !== 1) throw new Error(`Could not find unique assets/${prefix}*.js (found ${hits.length})`);
  return path.join(dir, hits[0]);
}

function replaceRendered(str, values, replacement) {
  const clean = [...new Set(values.filter((v) => typeof v === "string" && v !== ""))];
  const out = `children:${JSON.stringify(replacement)}`;
  for (const v of clean) {
    str = replaceLit(str, `children:${JSON.stringify(v)}`, out);
    str = replaceLit(str, `children:\`${v}\``, out);
  }
  return str;
}

function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function escapeXml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }

// ---------- atomic writes ----------
const pending = [];
function queueWrite(file, content) { pending.push({ file, content }); }
function flush() {
  const temps = [];
  try {
    for (const w of pending) { const tmp = `${w.file}.tmp-${process.pid}`; fs.writeFileSync(tmp, w.content); temps.push({ tmp, file: w.file }); }
    for (const t of temps) fs.renameSync(t.tmp, t.file);
  } catch (e) { for (const t of temps) { try { fs.unlinkSync(t.tmp); } catch {} } throw e; }
  finally { pending.length = 0; }
}

// ---------- read + validate config ----------
const cfg = readJson(CONFIG_PATH, null);
if (!cfg) throw new Error(`Could not read ${CONFIG_PATH}`);
const prev = (readJson(STATE_PATH, { applied: {} }).applied || {});

const id = cfg.identity || {};
reqString(id.name, "identity.name"); reqString(id.roleTitle, "identity.roleTitle"); reqString(id.domain, "identity.domain");
if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(id.domain)) throw new Error(`identity.domain must be a hostname: ${id.domain}`);
reqString(id.location, "identity.location"); reqString(id.timezone, "identity.timezone");
try { new Intl.DateTimeFormat("en", { timeZone: id.timezone }); } catch { throw new Error(`identity.timezone invalid IANA zone: ${id.timezone}`); }

const about = cfg.about || {};
reqString(about.headline, "about.headline"); reqString(about.intro, "about.intro"); reqStringArray(about.bio, "about.bio", 1);
reqString(about.availability, "about.availability"); reqString(about.contactValue, "about.contactValue"); reqStringArray(about.scope, "about.scope", 1);
if (!about.contactLabel) about.contactLabel = "Email";
if (!Array.isArray(about.links)) throw new Error("about.links must be [[label, url], ...]");
for (const [i, l] of about.links.entries()) { if (!Array.isArray(l) || l.length !== 2) throw new Error(`about.links[${i}] must be [label, url]`); reqString(l[0], `about.links[${i}][0]`); reqHttpsUrl(l[1], `about.links[${i}][1]`); }
if (!Array.isArray(about.blocks)) throw new Error("about.blocks must be [[title, string[]], ...]");
for (const [i, b] of about.blocks.entries()) { if (!Array.isArray(b) || b.length !== 2) throw new Error(`about.blocks[${i}] must be [title, string[]]`); reqString(b[0], `about.blocks[${i}][0]`); reqStringArray(b[1], `about.blocks[${i}][1]`, 1); }

const projects = cfg.projects;
if (!Array.isArray(projects) || projects.length < 4 || projects.length > 8) throw new Error("projects must contain 4 to 8 projects (4 original 3D slots + up to 4 SVG-logo slots)");
const seen = new Set();
for (const [i, p] of projects.entries()) {
  if (!SLOTS.includes(p.slot)) throw new Error(`projects[${i}].slot must be one of ${SLOTS.join(", ")}`);
  if (seen.has(p.slot)) throw new Error(`duplicate slot: ${p.slot}`); seen.add(p.slot);
  reqString(p.title, `projects[${i}].title`); reqString(p.kind, `projects[${i}].kind`); reqString(p.headline, `projects[${i}].headline`); reqString(p.desc, `projects[${i}].desc`); reqHttpsUrl(p.url, `projects[${i}].url`);
  reqStringArray(p.tags, `projects[${i}].tags`, 1); reqStringArray(p.captions, `projects[${i}].captions`, 2); if (p.role !== undefined) reqString(p.role, `projects[${i}].role`);
}
for (const slot of ["btq", "shield-tower", "bynar", "map"]) if (!seen.has(slot)) throw new Error(`missing original slot: ${slot}`);

const origin = `https://${id.domain}`;
const applied = {};

// ---------- 1. assets/index-*.js ----------
const indexJsPath = findAsset("index-");
const indexFileNow = path.basename(indexJsPath);
let indexJs = fs.readFileSync(indexJsPath, "utf8");

// keep About chunk reference in sync with its current filename (cache-busting renames)
const aboutFileNow = path.basename(findAsset("About-"));
indexJs = indexJs.replace(/About-[A-Za-z0-9_-]+\.js/g, () => aboutFileNow);

const listing = projects.map((p) => ({ id: p.slot, title: p.title, kind: p.kind, shape: SLOT_SHAPE[p.slot] || p.slot }));
const details = {};
for (const p of projects) details[p.slot] = { headline: p.headline, line: p.desc, tags: p.tags, captions: p.captions, role: p.role || "Creator", year: p.kind, client: p.kind, what: "Project", live: p.url };

// name in `Io=<quoted>` (safe replacement; match original + previously applied + current)
for (const n of [...new Set(["Alex Rivera", prev.name, id.name].filter((v) => typeof v === "string" && v !== ""))]) {
  indexJs = replaceLit(indexJs, `Io=${JSON.stringify(n)}`, `Io=${JSON.stringify(id.name)}`);
  indexJs = replaceLit(indexJs, `Io=\`${n}\``, `Io=${JSON.stringify(id.name)}`);
}
indexJs = replaceBalanced(indexJs, "Lo=[", JSON.stringify(listing));
indexJs = replaceBalanced(indexJs, "mf={", JSON.stringify(details));

// timezone
indexJs = replaceRe(indexJs, /timeZone:(?:`[^`]*`|"[^"]*")/g, `timeZone:${JSON.stringify(id.timezone)}`);
// home hint `df(\`hint\`),children:...`
indexJs = replaceRe(indexJs, /df\(\`hint\`\),children:(?:`[^`]*`|"[^"]*")/g, `df(\`hint\`),children:${JSON.stringify(id.roleTitle)}`);
// `${Io} - Role` title template + separator normalization to em dash
indexJs = indexJs.replace(/(e\.kind===(?:`home`|"home")\?`\$\{Io\}\s*[—-]\s*)(?:`[^`]*`|[^`]*?)(`)/g, (_m, p1, p2) => `${p1}${id.roleTitle}${p2}`);
indexJs = replaceRe(indexJs, /\$\{Io\}\s-\s/g, `\${Io} — `);
indexJs = replaceRe(indexJs, /\s-\s\$\{Io\}/g, ` — \${Io}`);
// location rendered child + original/previously applied values
indexJs = replaceRendered(indexJs, [...ORIGINAL_LOCATIONS, prev.location, id.location], id.location);

applied.name = id.name; applied.roleTitle = id.roleTitle; applied.location = id.location; applied.timezone = id.timezone; applied.domain = id.domain;
queueWrite(indexJsPath, indexJs);

// ---------- 2. assets/About-*.js ----------
const aboutJsPath = findAsset("About-");
let aboutJs = fs.readFileSync(aboutJsPath, "utf8");
aboutJs = aboutJs.replace(/index-[A-Za-z0-9_-]+\.js/g, () => indexFileNow);

const aboutObj = { headline: about.headline, intro: about.intro, bio: about.bio, availability: about.availability, email: about.contactValue, links: about.links, scope: about.scope, budget: [], blocks: about.blocks };
aboutJs = replaceBalanced(aboutJs, "var h={", JSON.stringify(aboutObj));

// contact label: first contact block only. Match `w,{label:...` + `...jsxs(`button`,`.
const contactLabel = about.contactLabel || "Email";
aboutJs = aboutJs.replace(/(w,\{label:)(?:`[^`]*`|"[^"]*")(,children:\(0,_\.jsxs\)\(`button`,)/g, (_m, p1, p2) => `${p1}${JSON.stringify(contactLabel)}${p2}`);

// social block: `w,{label:...` + `...jsxs(`a`,.
const primaryLabel = about.links[0][0] ?? "GitHub";
const primaryUrl = about.links[0][1] ?? "";
const isTwitter = /(^|\.)x\.com|twitter\.com/i.test(primaryUrl);
aboutJs = aboutJs.replace(/(w,\{label:)(?:`X`|"X"|`GitHub`|"GitHub")(,children:\(0,_\.jsxs\)\(`a`,)/g, (_m, p1, p2) => `${p1}${JSON.stringify(primaryLabel)}${p2}`);
aboutJs = replaceRe(aboutJs, /Send a DM ↗/g, isTwitter ? "Send a DM ↗" : "View profile ↗");
aboutJs = replaceRe(aboutJs, /View profile ↗/g, isTwitter ? "Send a DM ↗" : "View profile ↗");

// guard empty links[0] + trailing slash for @handle
aboutJs = replaceLit(aboutJs, "var[,x]=h.links[0],", "var[,x]=h.links[0]??['',''],");
aboutJs = replaceLit(aboutJs, "S=`@${x.split(`/`).pop()??``}`", "S=`@${x.split(`/`).filter(Boolean).pop()??``}`");

// honest async clipboard
aboutJs = replaceLit(aboutJs,
  "function b(){let[e,t]=(0,g.useState)(!1);return[e,()=>{navigator.clipboard?.writeText(h.email),o.emailCopied(),t(!0),window.setTimeout(()=>t(!1),1600)}]}",
  "function b(){let[e,t]=(0,g.useState)(!1);return[e,async()=>{try{await navigator.clipboard.writeText(h.email);o.emailCopied();t(!0);window.setTimeout(()=>t(!1),1600)}catch{t(!1)}}]}"
);

// long values must not overflow the 2-col contact grid: shrink value font with viewport.
// New Tailwind arbitrary classes are NOT in the prebuilt CSS, so add custom rules to the CSS bundle.
// Also stack the contact grid below 1150px (narrow windows/zoom overlap even with shrunk font).
aboutJs = replaceLit(aboutJs,
  "className:`grid w-full grid-cols-2 gap-x-12 max-md:grid-cols-[auto_auto] max-md:justify-start max-md:gap-x-7`",
  "className:`grid w-full grid-cols-2 gap-x-12 max-md:grid-cols-[auto_auto] max-md:justify-start max-md:gap-x-7 about-contacts`"
);
aboutJs = replaceLit(aboutJs,
  "C=`font-display text-[clamp(16px,1.15vw,28px)] leading-none font-extralight tracking-[-0.03em] underline decoration-white/25 decoration-1 underline-offset-[0.2em] transition-colors group-hover:decoration-white max-md:text-[clamp(12px,3.4vw,20px)] max-w-full`;",
  "C=`font-display text-[28px] leading-none font-extralight tracking-[-0.03em] underline decoration-white/25 decoration-1 underline-offset-[0.2em] transition-colors group-hover:decoration-white max-md:text-[20px] about-value max-w-full`;"
);
aboutJs = replaceLit(aboutJs,
  "C=`font-display text-[28px] leading-none font-extralight tracking-[-0.03em] underline decoration-white/25 decoration-1 underline-offset-[0.2em] transition-colors group-hover:decoration-white max-md:text-[20px]`;",
  "C=`font-display text-[28px] leading-none font-extralight tracking-[-0.03em] underline decoration-white/25 decoration-1 underline-offset-[0.2em] transition-colors group-hover:decoration-white max-md:text-[20px] about-value max-w-full`;"
);

applied.contactLabel = contactLabel;
queueWrite(aboutJsPath, aboutJs);

// CSS bundle: .about-value fluid font-size for long contact values (see above)
const cssHits = fs.readdirSync(path.join(ROOT, "assets")).filter((f) => f.startsWith("index-") && f.endsWith(".css"));
if (cssHits.length !== 1) throw new Error(`Could not find unique assets/index-*.css (found ${cssHits.length})`);
const cssPath = path.join(ROOT, "assets", cssHits[0]);
let css = fs.readFileSync(cssPath, "utf8");
const aboutValueRule = `.about-value{font-size:clamp(16px,1.15vw,28px)!important}@media (max-width:767px){.about-value{font-size:clamp(11px,3vw,20px)!important}}`;
css = replaceLit(css, `.about-value{font-size:clamp(16px,1.15vw,28px)!important}@media (max-width:767px){.about-value{font-size:clamp(12px,3.4vw,20px)!important}}`, aboutValueRule);
if (!css.includes(".about-value")) css += aboutValueRule;
const contactsRule = `@media (max-width:1150px){.about-contacts{grid-template-columns:1fr!important;row-gap:28px!important}}`;
if (!css.includes(".about-contacts")) css += contactsRule;
// rollover duplicate copies rely on clip-path inset(-0.25em), which some browsers drop -> duplicate text shows.
// Force a real clip window (same -0.25em headroom via padding+negative margin) on every rollup container.
const clipRule = `[class*="[clip-path:"]{overflow:hidden!important;padding-top:.25em!important;padding-bottom:.25em!important;margin-top:-.25em!important;margin-bottom:-.25em!important}`;
if (!css.includes("overflow:hidden!important;padding-top:.25em!important")) css += clipRule;
queueWrite(cssPath, css);

// ---------- 2b. assets/Scene-*.js (new SVG-logo shapes) + Project.shell media + logo files ----------
const LOGOS = {
  satellite: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#fff" d="M8 68L24 76L44 80L64 78L82 68L92 54L78 60L60 68L40 68L22 62L12 60Z"/><path fill="#fff" d="M75 32L74.2 36.2L71.8 39.8L68.2 42.2L64 43L59.8 42.2L56.2 39.8L53.8 36.2L53 32L53.8 27.8L56.2 24.2L59.8 21.8L64 21L68.2 21.8L71.8 24.2L74.2 27.8Z"/></svg>\n`,
  zeus: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#fff" d="M56 4L20 54L40 54L28 88L80 38L56 38Z"/><path fill="#fff" d="M14 92H86V97H14Z"/></svg>\n`,
  nokia: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#fff" d="M12 14H32V86H12Z"/><path fill="#fff" d="M68 14H88V86H68Z"/><path fill="#fff" d="M28 14H46L84 72V86H68L28 30Z"/></svg>\n`,
  keyforge: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#fff" d="M14 12H34V88H14Z"/><path fill="#fff" d="M34 46L76 12H96L54 52Z"/><path fill="#fff" d="M52 56L96 88H72L34 56Z"/></svg>\n`,
};
for (const p of projects) if (NEW_SLOTS.includes(p.slot)) queueWrite(path.join(ROOT, "projects", `${p.slot}.svg`), LOGOS[p.slot]);

const sceneJsPath = findAsset("Scene-");
let sceneJs = fs.readFileSync(sceneJsPath, "utf8");
sceneJs = sceneJs.replace(/index-[A-Za-z0-9_-]+\.js/g, () => indexFileNow);
const oyStart = sceneJs.indexOf("var OY=[");
if (oyStart === -1) throw new Error("OY shapes array not found in Scene bundle");
const oyEnd = sceneJs.indexOf("],kY={", oyStart);
if (oyEnd === -1) throw new Error("OY shapes array end not found in Scene bundle");
let sceneInsert = "";
for (const p of projects) {
  if (!NEW_SLOTS.includes(p.slot)) continue;
  if (sceneJs.includes(`id:\`${SLOT_SHAPE[p.slot]}\``) || sceneJs.includes(`"id":"${SLOT_SHAPE[p.slot]}"`)) continue;
  const entry = { id: SLOT_SHAPE[p.slot], label: p.title, source: { kind: "svg", url: `/projects/${p.slot}.svg`, depth: 0.1 }, shading: { shadow: 1, shadowSoftness: 0.61, shadowFrom: 0.12 } };
  sceneInsert += "," + JSON.stringify(entry);
}
if (sceneInsert) sceneJs = sceneJs.slice(0, oyEnd) + sceneInsert + sceneJs.slice(oyEnd);
queueWrite(sceneJsPath, sceneJs);

const shellJsPath = findAsset("Project.shell-");
let shellJs = fs.readFileSync(shellJsPath, "utf8");
shellJs = shellJs.replace(/index-[A-Za-z0-9_-]+\.js/g, () => indexFileNow);
let shellInsert = "";
for (const p of projects) {
  if (!NEW_SLOTS.includes(p.slot)) continue;
  if (shellJs.includes(`"${p.slot}/s1"`)) continue;
  shellInsert += `,"${p.slot}/s1":{"kind":"image","width":1600,"height":832},"${p.slot}/s2":{"kind":"image","width":1600,"height":832}`;
}
if (shellInsert) {
  const shellMarker = "}};function U(e)";
  if (countOccurrences(shellJs, shellMarker) !== 1) throw new Error(`Project.shell media manifest marker not unique/found`);
  shellJs = replaceLit(shellJs, shellMarker, `}${shellInsert}};function U(e)`);
}
queueWrite(shellJsPath, shellJs);

// ---------- 3. index.html ----------
const indexHtmlPath = path.join(ROOT, "index.html");
let html = fs.readFileSync(indexHtmlPath, "utf8");
// keep CSS reference in sync with its current filename (cache-busting renames)
html = replaceRe(html, /\/assets\/index-[^"/]+\.css/g, `/assets/${cssHits[0]}`);
html = replaceRe(html, /\/assets\/index-[^"/]+\.js/g, `/assets/${indexFileNow}`);
const titleText = `${escapeHtml(id.name)} — ${escapeHtml(id.roleTitle)}`;
const siteName = escapeHtml(id.name);
const canonical = `${origin}/`;
const description = escapeHtml(`${about.headline} ${id.name}, ${id.roleTitle}, ${id.location}.`);
const ogImage = `${origin}/og-image.png`;

html = replaceRe(html, /<title>[^<]*<\/title>/, `<title>${titleText}</title>`);
html = replaceRe(html, /<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${description}" />`);
html = replaceRe(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${escapeHtml(canonical)}" />`);
html = replaceRe(html, /<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${titleText}" />`);
html = replaceRe(html, /<meta property="og:site_name" content="[^"]*"\s*\/?>/, `<meta property="og:site_name" content="${siteName}" />`);
html = replaceRe(html, /<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${escapeHtml(canonical)}" />`);
html = replaceRe(html, /<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${description}" />`);
html = replaceRe(html, /<meta property="og:image" content="[^"]*"\s*\/?>/, `<meta property="og:image" content="${escapeHtml(ogImage)}" />`);
html = replaceRe(html, /<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${titleText}" />`);
html = replaceRe(html, /<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${description}" />`);
html = replaceRe(html, /<meta name="twitter:image" content="[^"]*"\s*\/?>/, `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`);
if (!/name="description"/.test(html)) html = html.replace(/(<\/title>)/i, `$1\n    <meta name="description" content="${description}">`);
if (!/rel="canonical"/.test(html)) html = html.replace(/(<\/title>)/i, `$1\n    <link rel="canonical" href="${escapeHtml(canonical)}">`);
if (!/property="og:image"/.test(html)) html = html.replace(/(<meta name="twitter:card"[^>]*>)/, (_m, p1) => `${p1}\n    <meta property="og:image" content="${escapeHtml(ogImage)}" />`);
if (!/name="twitter:image"/.test(html)) html = html.replace(/(<meta name="twitter:card"[^>]*>)/, (_m, p1) => `${p1}\n    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />`);
html = replaceRe(html, /<meta name="robots" content="noindex,nofollow">\s*/g, "");
html = replaceRe(html, /<div style="position:fixed;left:50%;bottom:4px;.*?PRIVATE STUDY COPY.*?<\/div>\s*/gs, "");
if (!/<noscript/i.test(html)) html = html.replace(/(<body[^>]*>)/i, (_m, p1) => `${p1}\n    <noscript><p style="position:fixed;inset:0;display:grid;place-items:center;background:#0c0b0d;color:#d8d1cc;font-family:system-ui,sans-serif;margin:0;padding:2rem;text-align:center">This site requires JavaScript to render the 3D atrium.</p></noscript>`);
queueWrite(indexHtmlPath, html);

// ---------- 4. favicon.svg & projects/Bynar logo.svg ----------
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -4 88 88"><title>${escapeXml(id.domain)}</title><style>path{fill:#0c0b0d}@media (prefers-color-scheme:dark){path{fill:#d8d1cc}}</style><path d="M8 16L36 40L8 64L18 74L54 40L18 6Z"/><path d="M52 62H84V74H52Z"/></svg>\n`;
const bynarLogoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 80" width="88" height="80"><path fill="#fff" d="M8 16L36 40L8 64L18 74L54 40L18 6Z"/><path fill="#fff" d="M52 62H84V74H52Z"/></svg>\n`;
queueWrite(path.join(ROOT, "favicon.svg"), logoSvg);
queueWrite(path.join(ROOT, "projects/Bynar logo.svg"), bynarLogoSvg);

// ---------- 5. sitemap.xml & robots.txt ----------
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${escapeXml(origin)}/</loc></url>\n  <url><loc>${escapeXml(origin)}/about</loc></url>\n${projects.map((p) => `  <url><loc>${escapeXml(origin)}/work/${escapeXml(p.slot)}</loc></url>`).join("\n")}\n</urlset>\n`;
queueWrite(path.join(ROOT, "sitemap.xml"), sitemap);
queueWrite(path.join(ROOT, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);

flush();
fs.writeFileSync(STATE_PATH, JSON.stringify({ applied }, null, 2));
console.log("updated", path.basename(indexJsPath));
console.log("updated", path.basename(aboutJsPath));
console.log("updated", path.basename(sceneJsPath), "&", path.basename(shellJsPath), "(new SVG shapes/media)");
console.log("updated index.html");
console.log("updated favicon.svg & projects/Bynar logo.svg");
console.log("updated sitemap.xml & robots.txt");
