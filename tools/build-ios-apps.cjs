#!/usr/bin/env node
// Generates apps/index.html and apps/catalog.json for zacharyvorsteg.com/apps/
// from the single source of truth data/ios-apps.json.
// Flip an app to live: set "status": "live" and add "appStoreUrl" in data/ios-apps.json, then run this script.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data', 'ios-apps.json');
const OUT_HTML = path.join(ROOT, 'apps', 'index.html');
const OUT_CATALOG = path.join(ROOT, 'apps', 'catalog.json');
const ORIGIN = 'https://zacharyvorsteg.com';
const PAGE = ORIGIN + '/apps/';
const CHECK = process.argv.includes('--check');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const pillars = data.pillars;
const wings = data.wings || [];
const apps = data.apps;
const pillarIds = new Set(pillars.map((p) => p.id));
const wingIds = new Set(wings.map((w) => w.id));
for (const p of pillars) {
  if (!wingIds.has(p.wing)) { console.error(`data/ios-apps.json validation failed:
- pillar ${p.id}: missing or unknown wing`); process.exit(1); }
}
const pillarWing = Object.fromEntries(pillars.map((p) => [p.id, p.wing]));
const appWing = (a) => pillarWing[a.pillar];

const errors = [];
const seenIds = new Set();
for (const a of apps) {
  const where = a.name || a.slug || '(unnamed)';
  if (!a.name || !a.slug || !a.appStoreId) errors.push(`${where}: name, slug and appStoreId are required`);
  if (!/^\d+$/.test(String(a.appStoreId))) errors.push(`${where}: appStoreId must be numeric`);
  if (seenIds.has(a.appStoreId)) errors.push(`${where}: duplicate appStoreId ${a.appStoreId}`);
  seenIds.add(a.appStoreId);
  if (!pillarIds.has(a.pillar)) errors.push(`${where}: unknown pillar ${a.pillar}`);
  if (!['live', 'in_review', 'coming_soon'].includes(a.status)) errors.push(`${where}: status must be "live", "in_review" or "coming_soon"`);
  if (a.status === 'live') {
    if (!a.appStoreUrl || !/^https:\/\/apps\.apple\.com\//.test(a.appStoreUrl) || !a.appStoreUrl.includes('id' + a.appStoreId)) {
      errors.push(`${where}: live apps need an appStoreUrl on apps.apple.com containing id${a.appStoreId}`);
    }
  }
  if (a.supportPath) {
    const rel = a.supportPath.replace(/^\//, '').replace(/\/$/, '');
    if (!fs.existsSync(path.join(ROOT, rel, 'index.html'))) errors.push(`${where}: support page ${a.supportPath} does not exist in the repo`);
  } else if (a.status !== 'live') {
    errors.push(`${where}: apps that are not live need a supportPath`);
  }
  for (const site of a.relatedSites || []) {
    if (/provenplaza/i.test(site)) errors.push(`${where}: provenplaza.com must never be linked from /apps`);
  }
}
if (errors.length) {
  console.error('data/ios-apps.json validation failed:\n- ' + errors.join('\n- '));
  process.exit(1);
}

const live = apps.filter((a) => a.status === 'live');
const inReview = apps.filter((a) => a.status === 'in_review');
const comingSoon = apps.filter((a) => a.status === 'coming_soon');
const counts = { total: apps.length, live: live.length, inReview: inReview.length, comingSoon: comingSoon.length };
const curatedPillars = pillars.filter((p) => p.id !== 'live');
const STATUS_LABEL = { live: 'Live on App Store', in_review: 'In App Review — Coming Soon', coming_soon: 'Coming Soon' };

function monogram(name) {
  const words = name.replace(/[:&+]/g, ' ').split(/\s+/).filter((w) => w && !/^(the|and|of)$/i.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

function priceText(a) {
  const p = a.price;
  if (!p) return '';
  if (p.download) return `Download: ${p.download}`;
  const parts = [];
  if (p.monthly) parts.push(`${p.monthly}/mo`);
  if (p.yearly) parts.push(`${p.yearly}/yr`);
  if (p.lifetime) parts.push(`${p.lifetime} lifetime`);
  if (!parts.length) return '';
  const lead = p.freeTier ? `Free tier · ${p.tier || 'Paid upgrade'} ` : 'Subscription ';
  const joined = parts.length > 2 ? `${parts.slice(0, -1).join(', ')}, or ${parts[parts.length - 1]}` : parts.join(' or ');
  return lead + joined;
}

function supportHref(a) {
  if (a.supportPath) return a.supportPath;
  if (a.supportUrl) return a.supportUrl;
  return null;
}

function card(a, index) {
  const isLive = a.status === 'live';
  const support = supportHref(a);
  const external = support && /^https?:/.test(support);
  const actions = [];
  if (isLive) {
    actions.push(`<a class="btn btn-accent ios-btn" href="${esc(a.appStoreUrl)}" target="_blank" rel="noopener">View on the App Store<span class="sr-only"> — ${esc(a.name)}</span> <span aria-hidden="true">↗</span></a>`);
    if (support) actions.push(`<a class="ios-textlink" href="${esc(support)}"${external ? ' target="_blank" rel="noopener"' : ''}>${esc(a.supportLabel || 'Support')}<span class="sr-only"> — ${esc(a.name)}</span></a>`);
  } else if (support) {
    actions.push(`<a class="btn btn-secondary ios-btn" href="${esc(support)}">Support &amp; details<span class="sr-only"> — ${esc(a.name)}</span> <span aria-hidden="true">→</span></a>`);
  }
  const related = (a.relatedSites || []).length
    ? `<p class="ios-related"><span>Related sites:</span> ${a.relatedSites.map((s) => `<a href="https://${esc(s)}/" target="_blank" rel="noopener">${esc(s)}</a>`).join(' · ')}</p>`
    : '';
  const price = priceText(a);
  return `          <article class="ios-card${isLive ? ' ios-card-live' : ''}" id="app-${esc(a.slug)}" data-status="${esc(a.status)}">
            <div class="ios-card-top">
              <span class="ios-icon" aria-hidden="true">${esc(monogram(a.name))}</span>
              <span class="ios-badge ${isLive ? 'ios-badge-live' : 'ios-badge-review'}">${esc(STATUS_LABEL[a.status])}</span>
            </div>
            <p class="ios-no" aria-hidden="true">No. ${String(index).padStart(2, '0')}</p>
            <h4>${esc(a.name)}</h4>
            <p class="ios-tagline">${esc(a.tagline)}</p>
            <p class="ios-desc">${esc(a.description)}</p>
            ${a.benchmark ? `<p class="ios-benchmark"><span>Reference</span>${esc(a.benchmark)}</p>` : ''}
            <dl class="ios-meta">
              <div><dt>Platform</dt><dd>iOS</dd></div>
              <div><dt>App Store ID</dt><dd>${esc(a.appStoreId)}</dd></div>
              ${a.minimumOS ? `<div><dt>Requires</dt><dd>${esc(a.minimumOS)} or later</dd></div>` : ''}
              ${price ? `<div><dt>Pricing</dt><dd>${esc(price)}</dd></div>` : ''}
            </dl>
            ${related}
            <div class="ios-actions">${actions.join('\n              ')}</div>
          </article>`;
}

function statusTally(list) {
  const n = (st) => list.filter((a) => a.status === st).length;
  return [n('live') ? `${n('live')} live` : '', n('in_review') ? `${n('in_review')} in App Review` : '', n('coming_soon') ? `${n('coming_soon')} coming soon` : ''].filter(Boolean).join(' · ');
}

let counter = 0;
function renderPillar(p) {
  const list = sectionApps(p);
  if (!list.length) return '';
  const cards = list.map((a) => card(a, ++counter)).join('\n');
  const num = p.id === 'live' ? 'Collection' : `Pillar ${String(curatedPillars.indexOf(p) + 1).padStart(2, '0')}`;
  const tally = statusTally(list);
  return `        <section class="ios-pillar" id="${esc(p.id)}" aria-labelledby="${esc(p.id)}-title">
          <div class="ios-pillar-head">
            <p class="ios-eyebrow">${esc(num)} · ${esc(tally)}</p>
            <h3 id="${esc(p.id)}-title">${esc(p.title)}</h3>
            <p>${esc(p.summary)}</p>
          </div>
          <div class="ios-grid">
${cards}
          </div>
        </section>`;
}

// Live section (front of Wing 1) holds live apps from enterprise pillars and the "live" pillar.
// A live app from a consumer pillar stays in its own consumer pillar.
const sectionApps = (p) => {
  if (p.id === 'live') return apps.filter((a) => a.status === 'live' && appWing(a) === 'enterprise');
  if (p.wing === 'consumer') return apps.filter((a) => a.pillar === p.id);
  return apps.filter((a) => a.pillar === p.id && a.status !== 'live');
};
const wingPillars = (w) => pillars.filter((p) => p.wing === w.id);
const wingApps = (w) => apps.filter((a) => appWing(a) === w.id);

// One shared display order: wings in config order, sections in config order, cards in config order.
const displayOrder = [];
const displaySection = new Map();
for (const w of wings) {
  for (const p of wingPillars(w)) {
    for (const a of sectionApps(p)) {
      if (displaySection.has(a.slug)) continue;
      displayOrder.push(a);
      displaySection.set(a.slug, p.id);
    }
  }
}
if (displayOrder.length !== apps.length) {
  console.error(`Display order covers ${displayOrder.length} of ${apps.length} apps`);
  process.exit(1);
}

const sections = wings.map((w, wi) => {
  const inner = wingPillars(w).map(renderPillar).filter(Boolean).join('\n\n');
  if (!inner) return '';
  const wa = wingApps(w);
  const tally = [`${wa.length} apps`, statusTally(wa)].filter(Boolean).join(' · ');
  const infra = w.id === 'enterprise'
    ? `\n        <aside class="ios-infra" aria-label="AI agent infrastructure">\n          <p><strong>AI agent infrastructure:</strong> Zachary Vorsteg's public, read-only MCP server for AI agents and developers: <a href="https://mcp.zachvorsteg.com" target="_blank" rel="noopener">mcp.zachvorsteg.com <span aria-hidden="true">↗</span></a></p>\n        </aside>`
    : '';
  return `      <section class="ios-wing ios-wing-${esc(w.id)}" id="wing-${esc(w.id)}" aria-labelledby="wing-${esc(w.id)}-title">
        <div class="ios-wing-head">
          <p class="ios-eyebrow">${esc(w.label || `Wing ${wi + 1}`)} · ${esc(tally)}</p>
          <h2 id="wing-${esc(w.id)}-title">${esc(w.title)}</h2>
          <p>${esc(w.summary)}</p>
        </div>${infra}

${inner}
      </section>`;
}).filter(Boolean).join('\n\n');

const navLinks = wings.map((w) => {
  const links = wingPillars(w).filter((p) => sectionApps(p).length)
    .map((p) => `<a href="#${esc(p.id)}">${esc(p.label)} <span>${sectionApps(p).length}</span></a>`).join('\n            ');
  return `<span class="ios-nav-wing"><a class="ios-nav-wing-label" href="#wing-${esc(w.id)}">${esc(w.title)}</a>
            ${links}</span>`;
}).join('\n            ');

const person = JSON.parse(fs.readFileSync(path.join(ROOT, 'entity', 'person.jsonld'), 'utf8'));
const personNode = {
  '@type': 'Person',
  '@id': ORIGIN + '/#person',
  name: person.name,
  alternateName: person.alternateName,
  url: ORIGIN + '/',
  sameAs: person.sameAs,
};
function appNode(a) {
  const isLive = a.status === 'live';
  const node = {
    '@type': 'SoftwareApplication',
    '@id': `${PAGE}#app-${a.slug}`,
    name: a.name,
    description: a.description,
    operatingSystem: 'iOS',
    applicationCategory: a.category,
    identifier: { '@type': 'PropertyValue', propertyID: 'App Store ID', value: String(a.appStoreId) },
    url: isLive ? a.appStoreUrl : ORIGIN + a.supportPath,
    author: { '@id': ORIGIN + '/#person' },
    publisher: { '@id': ORIGIN + '/#person' },
    creativeWorkStatus: isLive ? 'Published' : a.status === 'in_review' ? 'In App Review' : 'Coming Soon',
  };
  if (!isLive) node.mainEntityOfPage = ORIGIN + a.supportPath;
  if (a.supportUrl) node.softwareHelp = { '@type': 'CreativeWork', url: a.supportUrl };
  if (a.supportPath && isLive) node.softwareHelp = { '@type': 'CreativeWork', url: ORIGIN + a.supportPath };
  if (a.minimumOS) node.softwareRequirements = `Requires ${a.minimumOS} or later`;
  const p = a.price;
  if (p && p.download === 'Free') {
    node.offers = { '@type': 'Offer', price: '0', priceCurrency: 'USD', availability: 'https://schema.org/InStock', url: a.appStoreUrl };
  } else if (p && p.monthly) {
    // Apps with a free tier (download price 0) per their support page; otherwise the monthly subscription price.
    node.offers = {
      '@type': 'Offer',
      price: p.freeTier ? '0' : p.monthly.replace('$', ''),
      priceCurrency: 'USD',
      priceSpecification: [
        { '@type': 'UnitPriceSpecification', price: p.monthly.replace('$', ''), priceCurrency: 'USD', billingDuration: 'P1M', unitText: 'month' },
        ...(p.yearly ? [{ '@type': 'UnitPriceSpecification', price: p.yearly.replace('$', ''), priceCurrency: 'USD', billingDuration: 'P1Y', unitText: 'year' }] : []),
        ...(p.lifetime ? [{ '@type': 'UnitPriceSpecification', price: p.lifetime.replace('$', ''), priceCurrency: 'USD', unitText: 'lifetime' }] : []),
      ],
    };
  }
  return node;
}
const graph = {
  '@context': 'https://schema.org',
  '@graph': [
    personNode,
    {
      '@type': 'CollectionPage',
      '@id': PAGE + '#webpage',
      url: PAGE,
      name: 'iOS Apps by Zachary Vorsteg',
      description: `A curated showcase of ${counts.total} native iOS apps designed and built by Zachary Vorsteg: ${counts.live} live on the App Store, ${counts.inReview} in App Review${counts.comingSoon ? ` and ${counts.comingSoon} coming soon` : ''}, spanning commercial real estate, aviation and marine intelligence, business utilities, games, and family and care apps.`,
      inLanguage: 'en-US',
      isPartOf: { '@type': 'WebSite', '@id': ORIGIN + '/#website', name: 'Zachary Vorsteg', url: ORIGIN + '/' },
      about: { '@id': ORIGIN + '/#person' },
      author: { '@id': ORIGIN + '/#person' },
      dateModified: data.updatedAt,
      mainEntity: { '@id': PAGE + '#applist' },
      breadcrumb: { '@id': PAGE + '#breadcrumb' },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': PAGE + '#breadcrumb',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: ORIGIN + '/' },
        { '@type': 'ListItem', position: 2, name: 'iOS Apps', item: PAGE },
      ],
    },
    {
      '@type': 'ItemList',
      '@id': PAGE + '#applist',
      name: 'iOS apps by Zachary Vorsteg',
      numberOfItems: counts.total,
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      itemListElement: displayOrder.map((a, i) => ({ '@type': 'ListItem', position: i + 1, item: appNode(a) })),
    },
  ],
};
const jsonLd = JSON.stringify(graph, null, 2).replace(/</g, '\\u003c');

const title = `iOS Apps by Zachary Vorsteg | ${counts.total} Native Apps, Enterprise to Consumer`;
const metaDesc = `${counts.total} native iOS apps by Zachary Vorsteg: ${counts.live} live on the App Store, ${counts.inReview} in App Review${counts.comingSoon ? ` and ${counts.comingSoon} coming soon` : ''}, from commercial real estate, aviation and marine calculators to business tools, games and family apps.`;

const css = fs.readFileSync(path.join(__dirname, 'ios-apps.css'), 'utf8');
const chromeTop = fs.readFileSync(path.join(__dirname, 'ios-apps-chrome-top.html'), 'utf8');
const chromeBottom = fs.readFileSync(path.join(__dirname, 'ios-apps-chrome-bottom.html'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="en-US">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>${esc(title)}</title>
    <meta name="description" content="${esc(metaDesc)}">
    <meta name="author" content="Zachary Vorsteg">
    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">
    <meta name="theme-color" content="#112b38">
    <link rel="icon" href="/favicon.ico" sizes="48x48">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">

    <link rel="canonical" href="${PAGE}">
    <link rel="alternate" type="application/json" href="${ORIGIN}/apps/catalog.json" title="iOS apps catalog (JSON)">

    <!-- Open Graph -->
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(metaDesc)}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${PAGE}">
    <meta property="og:image" content="${ORIGIN}/og-image.jpg">
    <meta property="og:locale" content="en_US">
    <meta property="og:site_name" content="Zachary Vorsteg">

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(metaDesc)}">
    <meta name="twitter:image" content="${ORIGIN}/og-image.jpg">

    <script type="application/ld+json">
${jsonLd}
    </script>

    <link rel="stylesheet" href="/styles.css?v=polish-1">
    <style>
${css}    </style>
    <link rel="stylesheet" href="/site-shell.css?v=polish-1">
    <link rel="stylesheet" href="/editorial.css">
</head>
${chromeTop}<main id="main" tabindex="-1">
      <section class="ios-hero" aria-labelledby="ios-hero-title">
        <div class="container ios-hero-grid">
          <div>
            <p class="ios-eyebrow">iOS App Collection · Zachary Vorsteg</p>
            <h1 id="ios-hero-title">Native iOS apps, <em>enterprise to consumer.</em></h1>
            <p class="ios-lede">A curated display case of ${counts.total} native iOS apps designed and built by Zachary Vorsteg in West Palm Beach, Florida: commercial real estate, aviation and marine planning tools, business and trades utilities, simulation games, and apps for licensing, families, seniors and pets. Every app is built and operated by the same person, from professional-grade calculators to kids' apps.</p>
            <div class="ios-hero-actions">
              <a href="#live" class="btn btn-accent">See the collection</a>
              <a href="https://apps.apple.com/us/developer/zachary-vorsteg/id1847188302" class="btn btn-secondary" target="_blank" rel="noopener">App Store developer page <span aria-hidden="true">↗</span></a>
            </div>
          </div>
          <dl class="ios-stats" aria-label="Collection summary">
            <div class="ios-stat"><dt>iOS apps</dt><dd>${counts.total}</dd></div>
            <div class="ios-stat is-live"><dt>Live on App Store</dt><dd>${counts.live}</dd></div>
            <div class="ios-stat"><dt>In App Review</dt><dd>${counts.inReview}</dd></div>${counts.comingSoon ? `
            <div class="ios-stat"><dt>Coming Soon</dt><dd>${counts.comingSoon}</dd></div>` : ''}
          </dl>
        </div>
      </section>

      <div class="ios-nav-wrap">
        <nav class="container ios-nav" aria-label="App collections">
            ${navLinks}
        </nav>
      </div>

      <div class="container ios-collection">
${sections}

      <section class="ios-cta" aria-labelledby="ios-cta-title">
        <div>
          <p class="ios-eyebrow">Work with the builder</p>
          <h2 id="ios-cta-title">Need an app, portal or AI workflow built?</h2>
          <p>Zachary Vorsteg designs, builds and operates software end to end, from native iOS apps to business systems with a person approving anything that sends, spends or publishes. Start a conversation on zacharyvorsteg.com, or let your AI agent read the public portfolio data.</p>
        </div>
        <div class="ios-cta-actions">
          <a class="primary" href="/#contact">Start a conversation <span aria-hidden="true">↗</span></a>
          <a href="/portfolio/">See the portfolio <span aria-hidden="true">→</span></a>
          <a href="https://customlab.ai/" target="_blank" rel="noopener">Custom software at CustomLab.ai <span aria-hidden="true">↗</span></a>
          <a href="https://mcp.zachvorsteg.com" target="_blank" rel="noopener">mcp.zachvorsteg.com <span aria-hidden="true">↗</span></a>
        </div>
      </section>
      <p class="ios-note">Apps marked “In App Review — Coming Soon” are in App Review with Apple and not yet available for download. Apps marked “Coming Soon” are not yet available for download and are not currently in App Review. Support pages for both are linked above. Calculator results are planning estimates, not financial, tax, legal, aviation, marine or engineering advice. Health and pet apps are record-keeping and general-wellness tools, not medical or veterinary advice, diagnosis, or treatment. Mileage and study apps are independent tools, not affiliated with or endorsed by the IRS, USCIS, FMCSA or any other government agency. BidPro legal pages: <a href="/bidpro/privacy">privacy</a> · <a href="/bidpro/terms">terms</a>.</p>
      </div>
${chromeBottom}`;

const catalog = {
  schemaVersion: data.schemaVersion,
  updatedAt: data.updatedAt,
  page: PAGE,
  counts,
  wings: wings.map((w) => ({ id: w.id, title: w.title, apps: wingApps(w).length, live: wingApps(w).filter((a) => a.status === 'live').length, pillars: wingPillars(w).filter((p) => p.id !== 'live').map((p) => p.id) })),
  sections: pillars.map((p) => ({ id: p.id, title: p.title, wing: p.wing, apps: sectionApps(p).length, members: sectionApps(p).map((a) => a.slug) })),
  pillars: pillars.map((p) => ({ id: p.id, title: p.title, wing: p.wing, apps: apps.filter((a) => a.pillar === p.id).length, members: apps.filter((a) => a.pillar === p.id).map((a) => a.slug) })),
  apps: displayOrder.map((a, i) => ({
    position: i + 1,
    name: a.name,
    slug: a.slug,
    appStoreId: a.appStoreId,
    pillar: a.pillar,
    wing: appWing(a),
    displaySection: displaySection.get(a.slug),
    status: a.status,
    statusLabel: STATUS_LABEL[a.status],
    operatingSystem: 'iOS',
    applicationCategory: a.category,
    description: a.description,
    ...(a.status === 'live' ? { appStoreUrl: a.appStoreUrl } : {}),
    ...(a.supportPath ? { supportUrl: ORIGIN + a.supportPath } : a.supportUrl ? { supportUrl: a.supportUrl } : {}),
    ...(a.minimumOS ? { minimumOS: a.minimumOS } : {}),
    ...(a.price ? { pricing: priceText(a) } : {}),
    ...(a.relatedSites ? { relatedSites: a.relatedSites.map((s) => 'https://' + s + '/') } : {}),
  })),
};
const catalogText = JSON.stringify(catalog, null, 2) + '\n';

function sync(file, content) {
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (current === content) return false;
  if (CHECK) {
    console.error(`${path.relative(ROOT, file)} is out of date with data/ios-apps.json. Run: node tools/build-ios-apps.cjs`);
    process.exitCode = 1;
    return false;
  }
  fs.writeFileSync(file, content);
  return true;
}
const wroteHtml = sync(OUT_HTML, html);
const wroteCatalog = sync(OUT_CATALOG, catalogText);
if (!process.exitCode) console.log(`iOS apps showcase: ${counts.total} apps (${counts.live} live, ${counts.inReview} in review, ${counts.comingSoon} coming soon). ${CHECK ? 'Up to date.' : `Updated: ${[wroteHtml && 'apps/index.html', wroteCatalog && 'apps/catalog.json'].filter(Boolean).join(', ') || 'nothing (already current)'}`}`);
