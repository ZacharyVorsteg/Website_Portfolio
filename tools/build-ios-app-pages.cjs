#!/usr/bin/env node
// Build consumer landing pages for live iOS apps that resolve on apps.apple.com.
// Does not write data/ios-apps.json, apps/index.html, or apps/catalog.json.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PAGES = path.join(ROOT, 'data', 'ios-app-landings.json');
const CATALOG = path.join(ROOT, 'data', 'ios-apps.json');
const UA = 'Mozilla/5.0 (compatible; zacharyvorsteg-build/1.0)';
const ORIGIN = 'https://zacharyvorsteg.com';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function resolves(id) {
  const url = `https://apps.apple.com/us/app/id${id}`;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': UA, Accept: 'text/html' },
    });
    if (response.status === 429 || response.status >= 500) {
      await sleep(1500 * attempt);
      continue;
    }
    if (response.status === 404) return false;
    if (!response.ok) throw new Error(`apps.apple.com returned ${response.status} for id ${id}`);
    const html = await response.text();
    return /apps\.apple\.com\//.test(response.url) && /App Store/i.test(html);
  }
  throw new Error(`apps.apple.com kept rate-limiting id ${id}`);
}

function pageHtml(page, catalogApp) {
  const url = `${ORIGIN}/apps/${page.slug}/`;
  const store = `https://apps.apple.com/app/id${page.appStoreId}`;
  const faqs = page.faqs.map((faq) => ({
    q: faq.q,
    a: faq.a,
  }));
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  };
  const appSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: page.name,
    operatingSystem: 'iOS',
    applicationCategory: catalogApp.category,
    url,
    installUrl: store,
    description: page.answer,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      description: page.pricing,
      url: store,
    },
  };
  const features = page.features.map((item) => `                    <li>${escapeHtml(item)}</li>`).join('\n');
  const faqHtml = faqs.map((faq) => `                    <div class="faq-item">
                        <h3>${escapeHtml(faq.q)}</h3>
                        <p>${escapeHtml(faq.a)}</p>
                    </div>`).join('\n');

  return `<!DOCTYPE html>
<html lang="en-US">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(page.title)}</title>
    <meta name="description" content="${escapeHtml(page.meta)}">
    <meta name="author" content="Zachary Vorsteg">
    <meta name="theme-color" content="#000000">
    <link rel="canonical" href="${url}">
    <link rel="icon" href="/favicon.ico" sizes="48x48">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <meta property="og:title" content="${escapeHtml(page.title)}">
    <meta property="og:description" content="${escapeHtml(page.meta)}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${ORIGIN}/og-image.jpg">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(page.title)}">
    <meta name="twitter:description" content="${escapeHtml(page.meta)}">
    <link rel="stylesheet" href="/styles.css?v=polish-1">
    <script type="application/ld+json">
${JSON.stringify(appSchema, null, 2)}
    </script>
    <script type="application/ld+json">
${JSON.stringify(faqSchema, null, 2)}
    </script>
    <style>
        .svc-hero { padding: 56px 0 48px; margin-top: 80px; }
        .svc-hero h1 { font-size: clamp(32px, 4vw, 48px); line-height: 1.16; margin-bottom: 16px; }
        .svc-hero p.lead { font-size: 20px; color: var(--gray-600); line-height: 1.7; max-width: 760px; }
        .svc-section { padding: 48px 0; border-top: 1px solid var(--gray-200); }
        .svc-section h2 { font-size: 28px; margin-bottom: 14px; }
        .svc-section p, .svc-section li { font-size: 17px; color: var(--gray-700); line-height: 1.75; }
        .svc-section p { max-width: 760px; margin-bottom: 14px; }
        .svc-list { max-width: 760px; padding-left: 22px; }
        .store-badge { display: inline-block; margin: 8px 12px 8px 0; line-height: 0; }
        .store-badge img { display: block; width: 120px; height: 40px; }
        .faq-item { border-bottom: 1px solid var(--gray-200); padding: 20px 0; max-width: 760px; }
        .faq-item h3 { font-size: 19px; margin: 0 0 8px; }
        .faq-item p { margin: 0; }
    </style>
    <link rel="stylesheet" href="/site-shell.css?v=ios-nav-1">
    <link rel="stylesheet" href="/editorial.css?v=ios-nav-1">
</head>
<body class="secondary-page">
    <a href="#main" class="skip-link">Skip to main content</a>
    <header class="site-header">
        <div class="container header-container">
            <a class="logo" href="/">Zachary Vorsteg<span class="logo-subline">Founder &amp; builder · West Palm Beach</span></a>
            <nav class="desktop-nav" aria-label="Main navigation">
                <a href="/#disciplines">How I help</a><a href="/#work">Selected work</a><a href="/apps/">iOS apps</a><a href="/about/">About</a><a href="/zach-vorsteg-ai-consultant-west-palm-beach/">AI consultant</a><a href="/blog/">Insights</a>
                <a href="/?topic=app#contact" class="btn btn-accent">Let's talk <span aria-hidden="true">↗</span></a>
            </nav>
            <a class="header-phone" href="tel:+15617186725" aria-label="Call Zachary Vorsteg at 561-718-6725"><span class="hp-long">561-718-6725</span><span class="hp-short" aria-hidden="true">Call</span></a>
            <button class="mobile-menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobileMenu"><span></span><span></span><span></span></button>
        </div>
    </header>
    <div class="mobile-menu site-menu" id="mobileMenu" hidden>
        <div class="mobile-menu-content">
            <button class="mobile-menu-close" type="button" aria-label="Close menu">×</button>
            <nav aria-label="Mobile navigation">
                <a href="/#disciplines">How I help</a><a href="/#work">Selected work</a><a href="/apps/">iOS apps</a><a href="/about/">About</a><a href="/zach-vorsteg-ai-consultant-west-palm-beach/">AI consultant</a><a href="/blog/">Insights</a>
                <a href="/?topic=app#contact" class="btn btn-accent">Let's talk</a><a href="tel:5617186725">Call (561) 718-6725</a>
            </nav>
        </div>
    </div>
    <main id="main" tabindex="-1">
        <section class="svc-hero">
            <div class="container">
                <div class="hero-eyebrow">${escapeHtml(page.query)}</div>
                <h1>${escapeHtml(page.h1)}</h1>
                <p class="lead">${escapeHtml(page.answer)}</p>
                <p>
                    <a class="store-badge" href="${store}" target="_blank" rel="noopener"><img src="/apps/download-on-the-app-store.svg" width="120" height="40" alt="Download on the App Store"></a>
                    <a href="${escapeHtml(page.privacyUrl)}">Privacy</a>
                    ·
                    <a href="${escapeHtml(page.supportUrl)}">Support</a>
                </p>
            </div>
        </section>
        <section class="svc-section">
            <div class="container">
                <h2>Who it is for</h2>
                <p>${escapeHtml(page.who)}</p>
            </div>
        </section>
        <section class="svc-section">
            <div class="container">
                <h2>Key features</h2>
                <ul class="svc-list">
${features}
                </ul>
            </div>
        </section>
        <section class="svc-section">
            <div class="container">
                <h2>Pricing</h2>
                <p>${escapeHtml(page.pricing)}</p>
            </div>
        </section>
        <section class="svc-section">
            <div class="container">
                <h2>Questions</h2>
${faqHtml}
                <p style="margin-top:24px">${escapeHtml(page.ownerLead)} <a href="/ios-app-developer/">iOS app developer page</a>.</p>
            </div>
        </section>
    </main>
    <footer class="home-footer"><div class="container"><div class="home-footer-top"><div><a class="logo" href="/">Zachary Vorsteg</a><p>West Palm Beach, Florida.</p></div><nav aria-label="Footer navigation"><a href="/apps/">iOS apps</a><a href="/about/">About</a><a href="/privacy/">Privacy Policy</a></nav></div></div></footer>
    <script src="/app.js?v=conversion-1" defer></script>
</body>
</html>
`;
}

function replaceMarked(source, start, end, inner) {
  const pattern = new RegExp(`${start}[\\s\\S]*?${end}`);
  if (!pattern.test(source)) throw new Error(`Missing markers ${start}`);
  return source.replace(pattern, `${start}\n${inner}\n${end}`);
}

async function main() {
  const pages = JSON.parse(fs.readFileSync(PAGES, 'utf8')).pages;
  const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
  const byId = new Map(catalog.apps.map((app) => [String(app.appStoreId), app]));
  const published = [];

  for (const page of pages) {
    if (page.title.length > 60) throw new Error(`Title too long: ${page.slug} (${page.title.length})`);
    if (page.meta.length > 160) throw new Error(`Meta too long: ${page.slug} (${page.meta.length})`);
    const catalogApp = byId.get(String(page.appStoreId));
    if (!catalogApp) throw new Error(`No catalog app for ${page.appStoreId}`);
    const live = await resolves(page.appStoreId);
    await sleep(350);
    const dir = path.join(ROOT, 'apps', page.slug);
    if (!live) {
      if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
      console.log(`skip ${page.slug}: App Store ID ${page.appStoreId} did not resolve`);
      continue;
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), pageHtml(page, catalogApp));
    published.push(page);
  }

  const sitemapPath = path.join(ROOT, 'sitemap.xml');
  const sitemapInner = published.map((page) => `  <url>\n    <loc>${ORIGIN}/apps/${page.slug}/</loc>\n    <lastmod>2026-12-31</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>`).join('\n');
  fs.writeFileSync(sitemapPath, replaceMarked(fs.readFileSync(sitemapPath, 'utf8'), '<!--ios-app-pages-->', '<!--/ios-app-pages-->', sitemapInner));

  const llmsPath = path.join(ROOT, 'llms.txt');
  const llmsInner = [
    ...published.map((page) => `- [${page.name}](${ORIGIN}/apps/${page.slug}/): ${page.query}. ${page.answer}`),
    '- [Trusenda](https://trusenda.com/): Trusenda queries are owned by trusenda.com. This site links out and does not publish a competing Trusenda page.',
  ].join('\n');
  fs.writeFileSync(llmsPath, replaceMarked(fs.readFileSync(llmsPath, 'utf8'), '<!--ios-app-pages-->', '<!--/ios-app-pages-->', llmsInner));

  const factsPath = path.join(ROOT, 'facts.json');
  const pagesJson = JSON.stringify(published.map((page) => ({
    name: page.name,
    url: `${ORIGIN}/apps/${page.slug}/`,
    query: page.query,
    appStoreId: page.appStoreId,
  })), null, 2).replace(/\n/g, '\n  ');
  let facts = fs.readFileSync(factsPath, 'utf8');
  if (/"iosAppPages": \[/.test(facts)) {
    facts = facts.replace(/"iosAppPages": \[[\s\S]*?\n  \]/, `"iosAppPages": ${pagesJson}`);
  } else {
    facts = facts.replace(/\n\}\s*$/, `,\n  "iosAppPages": ${pagesJson}\n}\n`);
  }
  JSON.parse(facts);
  fs.writeFileSync(factsPath, facts);

  console.log(`iOS app pages: ${published.length} published`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
