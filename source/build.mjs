// Builds every page in ../website from content/guides.mjs. Run: node source/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { guides } from './content/guides.mjs';

const OUT = fileURLToPath(new URL('../website/', import.meta.url));
const SITE = 'https://help.domains/';
const OWNER = 'https://superherodomains.com/';
// What the search on the guides page looks through: title, intro, headings and the full text.
const plain = h => h.replace(/<\/(p|li|td|th|tr|h\d|div)>/g, ' ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
writeFileSync(OUT + 'assets/guide-text.js', 'window.GUIDES=' + JSON.stringify(guides.map(x => ({
  u: x.slug, t: plain(x.title), s: plain(x.sub), h: [...x.body.matchAll(/<h[23]>(.*?)<\/h[23]>/g)].map(m => plain(m[1])).join(' · '), b: plain(x.body.replace(/<h[23]>.*?<\/h[23]>/g, ' ').replace(/<\/t[dh]>(?=<t[dh]>)/g, ' · '))
}))).replace(/</g, '\\u003c') + ';\n');
const v = f => createHash('sha256').update(readFileSync(OUT + f)).digest('hex').slice(0, 8);
const ver = Object.fromEntries(['assets/style.css', 'assets/rules.js', 'assets/ask.js', 'assets/app.js', 'assets/search.js', 'assets/guide-text.js'].map(f => [f, v(f)]));
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const nice = d => new Date(d + 'T00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const MARK = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#ffc915"/><path d="M10.5 12.2a5.6 5.6 0 1 1 8.3 4.9c-1.9 1.1-2.8 2-2.8 4" fill="none" stroke="#16181d" stroke-width="4" stroke-linecap="round"/><circle cx="16" cy="26.2" r="2.5" fill="#16181d"/></svg>';
const ICONS = {
  website: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9.5 12.5l5 5M14.5 12.5l-5 5"/>',
  noemail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 7 9-7"/>',
  spam: '<path d="M12 3l9.5 17h-19zM12 10v4.5M12 17.3v.2"/>',
  transfer: '<path d="M3 8h16M15 4l4 4-4 4M21 16H5M9 12l-4 4 4 4"/>',
  expired: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.5l3.5 2"/>',
  change: '<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 20v-5h-5"/>',
  connect: '<path d="M9 15l6-6M10.5 6.5l2-2a4.2 4.2 0 0 1 6 6l-2 2M13.5 17.5l-2 2a4.2 4.2 0 0 1-6-6l2-2"/>',
  owner: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.700 2 7.500 6"/>',
  secure: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.500-2"/>',
  www: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  hacked: '<path d="M12 3l8 3v5.500c0 4.500-3.200 8-8 9.500-4.800-1.500-8-5-8-9.500V6zM12 8v4.500M12 15.800v.2"/>',
  letter: '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/>',
  where: '<rect x="3" y="4" width="18" height="6" rx="1.500"/><rect x="3" y="14" width="18" height="6" rx="1.500"/><path d="M7 7h.01M7 17h.01M12 7h5M12 17h5"/>',
  whois: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21M8 9h5M8 12h3"/>',
  login: '<circle cx="8" cy="15" r="4.500"/><path d="M11.200 11.800L20 3M16 7l3 3"/>',
  all: '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6.5h8M12 12.5h8M12 18.5h8"/>'
};
const LABELS = { website: 'My website isn’t working', noemail: 'I’m not receiving email', spam: 'My emails go to spam', change: 'Did my change work yet?', connect: 'Connect it to Shopify, Google…', transfer: 'Can I move my domain yet?', expired: 'It expired, or is about to', where: 'Where do I log in?', all: 'Just check everything' };
const MORE = { secure: 'My site says “Not secure”', www: 'www doesn’t work', hacked: 'My site looks hacked', letter: 'Is this renewal letter real?', login: 'I can’t get into my account', owner: 'Reach a domain’s owner', whois: 'WHOIS lookup' };

// Opened straight from a folder, "guides/" shows a file list instead of the page, so point at index.html there.
const LOCAL = `<script>if(location.protocol==='file:')addEventListener('DOMContentLoaded',function(){document.querySelectorAll('a[href$="/"]').forEach(function(a){if(a.protocol==='file:')a.href+='index.html'})})</script>`;
const PUBLISHER = { '@type': 'Organization', name: 'Superhero Domains', url: OWNER };
const clean = path => path.replace(/index\.html$/, '');

function page({ path, title, desc, body, base = '', script = false, search = false, ld, index = true }) {
  const url = SITE + clean(path), home = base || './';
  const html = `<!doctype html>
<html lang="en" data-base="${base}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${index ? `<link rel="canonical" href="${url}">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/style.css?v=${ver['assets/style.css']}">
<meta name="theme-color" content="#ffc915">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="${path.startsWith('guides/') && ld ? 'article' : 'website'}">
<meta property="og:site_name" content="help.domains">
<meta property="og:image" content="${SITE}assets/share.png">
<meta name="twitter:card" content="summary_large_image">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n` : ''}${LOCAL}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
<a class="logo" href="${home}">${MARK}help.domains</a>
<a href="${base}guides/whois-lookup.html">WHOIS</a>
<a href="${base}guides/">Guides</a>
<a class="wide" href="${base}about.html">About</a>
<span class="by">Made and sponsored by <a href="${OWNER}" rel="sponsored">Superhero Domains</a></span>
</div></header>
<main id="main">
${body}
</main>
<footer class="foot"><div class="wrap">
<p><strong>help.domains</strong><br>Free help with domain names. No sign-up.</p>
<nav aria-label="Footer"><a href="${home}">Check a domain</a><a href="${base}guides/">Guides</a><a href="${base}about.html">About and privacy</a></nav>
<p>Made and sponsored by <a href="${OWNER}" rel="sponsored">Superhero Domains</a>. The advice here is the same wherever your domain is registered.</p>
</div></footer>
${script ? `<script src="${base}assets/rules.js?v=${ver['assets/rules.js']}"></script>\n<script src="${base}assets/ask.js?v=${ver['assets/ask.js']}"></script>\n<script src="${base}assets/app.js?v=${ver['assets/app.js']}"></script>\n` : ''}${search ? `<script src="${base}assets/guide-text.js?v=${ver['assets/guide-text.js']}"></script>\n<script src="${base}assets/search.js?v=${ver['assets/search.js']}"></script>\n` : ''}</body>
</html>
`;
  writeFileSync(OUT + path, html);
}

const BTN = '<button class="btn" type="submit">Check it</button>';
const EXTRA = {
  change: `<div class="field"><label class="lab" for="type">What did you change?</label><select id="type" name="type"><option value="A">Website address (A record)</option><option value="CNAME">www or another name (CNAME)</option><option value="MX">Email (MX record)</option><option value="TXT">Text record (TXT, SPF)</option><option value="DMARC">DMARC</option><option value="NS">Nameservers</option><option value="AAAA">IPv6 address (AAAA record)</option></select></div>
<div class="field grow"><label class="lab" for="want">New value <span>(optional, gets you a yes or no)</span></label><input id="want" name="want" type="text" maxlength="600" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Paste what you changed it to"></div>`,
  connect: `<div class="field"><label class="lab" for="svc">Connect it to</label><select id="svc" name="svc"><option value="shopify">Shopify</option><option value="wix">Wix</option><option value="squarespace">Squarespace</option><option value="sites">Google Sites</option><option value="google">Google Workspace (Gmail)</option><option value="microsoft">Microsoft 365 (Outlook)</option></select></div>`,
  letter: `<div class="field grow"><label class="lab" for="company">Who is the letter from? <span>(optional)</span></label><input id="company" name="company" type="text" maxlength="80" autocomplete="off" placeholder="Company name on the letter"></div>
<div class="field"><label class="lab" for="date">Expiry date on it <span>(optional)</span></label><input id="date" name="date" type="date"></div>`
};
const extra = (k, hide) => EXTRA[k] ? `<div class="extra" data-for="${k}"${hide ? ' hidden' : ''}>${EXTRA[k]}</div>` : '';
const pick = ([k, t]) => `<label class="pick"><input type="radio" name="problem" value="${k}"${k === 'all' ? ' checked' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg><span>${t}</span></label>`;
const askRow = (btn, label = 'Your domain') => `<label class="lab" for="domain">${label}</label>
<div class="ask"><input id="domain" name="domain" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="example.com" aria-describedby="domain-error" required>${btn}</div>
<p class="error" id="domain-error" role="alert" hidden></p>`;
const noJs = '<noscript><p class="note">The check needs JavaScript. The guides work without it.</p></noscript>';
const resultBox = '<div class="result" tabindex="-1" aria-live="polite" hidden></div>';

// Pages where people usually look up a domain that isn't theirs.
const anyDomain = x => ['owner', 'whois'].includes(x.problem) || x.slug === 'domain-expiration-checker';
// "the check on this page" always links to the check.
const toCheck = html => html.replace(/([Tt]he check on this page)/g, '<a href="#check">$1</a>');
const mini = ({ problem, svc, ask, slug }) => `<section class="try checkup" id="check" data-problem="${problem}"${ask ? ` data-ask="${ask}"` : ''}>
${anyDomain({ problem, slug }) ? '<h2>Look up a domain</h2><p class="intro">Type any domain, yours or someone else’s.</p>' : '<h2>Check your domain</h2><p class="intro">We’ll look up its public settings and tell you what applies to you.</p>'}
<form novalidate>${EXTRA[problem] ? askRow('') + extra(problem).replace(svc ? `value="${svc}"` : '\0', `value="${svc}" selected`) + BTN : askRow(BTN, anyDomain({ problem, slug }) ? 'Domain' : undefined)}</form>${noJs}${resultBox}</section>`;

const groups = [...new Set(guides.map(x => x.group))];
const signs = (list, base) => `<ul class="signs">${list.map(x => `<li><a href="${base}${x.slug}.html">${x.title}</a></li>`).join('')}</ul>`;

page({
  path: 'index.html', script: true,
  ld: { '@context': 'https://schema.org', '@type': 'WebSite', name: 'help.domains', url: SITE, description: 'Free help with domain names: look up what’s wrong and get the steps to fix it.', publisher: PUBLISHER },
  title: 'Domain health check: find out what’s wrong with your domain | help.domains',
  desc: 'Type your domain and say what’s wrong. Get a plain-English answer about your website, email, DNS, transfer or renewal, with the steps to fix it. Free, no sign-up.',
  body: `<section class="hero"><div class="wrap checkup" data-problem="all">
<h1>What’s wrong with your domain?</h1>
<p class="sub">Type it in and pick a problem. We’ll look up its settings and tell you what to do, in plain English.</p>
<form novalidate>${askRow('')}
<fieldset><legend>What’s going on?</legend><div class="picks">${Object.entries(LABELS).map(pick).join('')}</div><div class="picks more-picks" id="more-picks" hidden>${Object.entries(MORE).map(pick).join('')}</div><button class="more-btn" type="button" aria-expanded="false" aria-controls="more-picks">More problems</button></fieldset>
${['change', 'connect', 'letter'].map(k => extra(k, true)).join('\n')}
<div class="own"><label class="lab" for="question">Or ask in your own words <span>(optional)</span></label><input id="question" name="question" type="text" maxlength="500" autocomplete="off" placeholder="Do I have a DKIM record?"></div>
${BTN}
</form>${noJs}${resultBox}
</div></section>
<section class="section"><div class="wrap"><h2>Single checks</h2>${signs(guides.filter(x => x.tool), 'guides/')}</div></section>
<section class="section"><div class="wrap"><h2>Guides for common problems</h2>${signs(guides.filter(x => x.home && !x.tool), 'guides/')}<p class="all"><a href="guides/">See all ${guides.length} guides</a></p></div></section>
<section class="section"><div class="wrap how">
<div><h2>How the check works</h2><p>Every domain has public settings: who it’s registered with, when it runs out, and where its website and email live. We look those up live and match them to answers written ahead of time.</p><p>There’s no chatbot, so nothing is made up on the spot. If your problem is unusual, you can copy the results and paste them into any AI or support chat.</p></div>
<div><h2>What we can’t see</h2><p>We can’t see inside your accounts, your mailbox or your website’s files, and we never ask for a password.</p><p>We don’t keep a list of the domains people check. <a href="about.html">More about privacy</a>.</p></div>
</div></section>`
});

for (const x of guides) {
  const related = guides.filter(y => y !== x && y.group === x.group).slice(0, 4);
  const path = `guides/${x.slug}.html`;
  page({
    path, base: '../', script: true, title: `${x.title} | help.domains`, desc: x.desc,
    ld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Article', headline: x.title, description: x.desc, dateModified: x.checked, mainEntityOfPage: SITE + path, image: SITE + 'assets/share.png', author: { '@type': 'Organization', name: 'help.domains', url: SITE }, publisher: PUBLISHER },
      { '@type': 'BreadcrumbList', itemListElement: [['Home', SITE], ['Guides', SITE + 'guides/'], [x.title, SITE + path]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }] },
    body: `<div class="guide-head"><div class="wrap"><p class="crumb"><a href="./">All guides</a></p><h1>${x.title}</h1><p class="sub">${toCheck(x.sub)}</p></div></div>
<div class="wrap"><article class="prose">${mini(x)}
<p class="guide-mark"><strong>Guide</strong> General help for any domain. After you use the check above, its results show up there.</p>
${toCheck(x.body)}
<div class="sources"><p>Last checked ${nice(x.checked)}. Menus change, so if yours looks different, look for the same words nearby.${x.sources.length ? ` Sources: ${x.sources.map(([t, u]) => `<a href="${u}">${t}</a>`).join(', ')}.` : ''}</p></div></article>
<section class="section"><h2>Related guides</h2>${signs(related, '')}</section></div>`
  });
}

page({
  path: 'guides/index.html', base: '../', search: true, title: 'Domain guides: transfers, email, expiry and errors | help.domains',
  desc: 'Short, plain-English guides to moving a domain, fixing email, getting back an expired domain and sorting out website errors.',
  body: `<div class="guide-head"><div class="wrap"><h1>Guides</h1><p class="sub">Short answers to common domain problems. Each page has the check built in.</p>
<form id="guide-search" class="find" role="search" hidden><label class="lab" for="q">Search the guides</label><input id="q" type="search" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="100" enterkeyhint="search" placeholder="Try “spam” or “GoDaddy”"></form></div></div>
<div class="wrap"><section class="section" id="found" hidden><h2 id="found-count" role="status"></h2><ul class="signs found" id="found-list"></ul><p id="found-none" hidden>Try fewer or different words. Or <a href="../">type your domain on the home page</a> and ask in your own words.</p></section>
<div id="all-guides">${groups.map(n => `<section class="section"><h2>${n}</h2>${signs(guides.filter(x => x.group === n), '')}</section>`).join('')}</div></div>`
});

page({
  path: 'about.html', title: 'About and privacy | help.domains', desc: 'Who makes help.domains, how it stays free, and what happens to the domains you check.',
  body: `<div class="guide-head"><div class="wrap"><h1>About help.domains</h1><p class="sub">A free place to find out what’s wrong with a domain and how to fix it.</p></div></div>
<div class="wrap"><article class="prose">
<h2>Who makes it</h2><p>help.domains is made and paid for by <a href="${OWNER}">Superhero Domains</a>, a company that sells domains. That’s how it stays free. The answers don’t depend on where your domain is registered, and we won’t tell you to switch companies to fix a problem you can fix where you are. In a few places we link to a Superhero Domains tool, or to <a href="https://mywebhostingaccount.com/">mywebhostingaccount.com</a>, a web hosting company with the same owner. We always say so.</p>
<h2>Where the facts come from</h2><ul><li>DNS records come from Google’s public DNS service, or Cloudflare’s if Google’s doesn’t answer. “Did my change work yet?” also asks DNS.SB and Control D.</li><li>Registration details come from the official registry for each domain ending, and sometimes from the registrar’s own public record.</li><li>For some checks, our own server visits the website to see if it answers.</li></ul>
<h2>Privacy</h2><p>We have no accounts, no ads and no tracking cookies, and we don’t keep a list of the domains people check.</p>
<ul><li>What you type about a letter or a problem stays in your browser. We never see it.</li><li>Lookups go from your browser straight to the services above, so they can see your IP address and the domain, as with any website you visit.</li><li>When our server helps with a check, it saves the result for a few minutes so repeats are quick. It also counts checks per visitor to prevent abuse, using a scrambled version of your IP address.</li><li>Like nearly every website, our web host may keep standard access logs for a while. Those can include a domain that our server helped check.</li></ul>
<h2>Limits</h2><p>Some country endings don’t publish registration details, so we can’t show who the domain is registered with or when it expires. We also can’t check email blocklists or see your sending reputation. For anything legal or involving a dispute, talk to your registrar or a lawyer.</p>
</article></div>`
});

page({
  path: '404.html', base: '/', index: false, title: 'Page not found | help.domains', desc: 'This page doesn’t exist.',
  body: `<div class="guide-head"><div class="wrap"><h1>That page isn’t here</h1><p class="sub">The address may have changed. Try <a href="/">checking your domain</a> or <a href="/guides/">looking through the guides</a>.</p></div></div>`
});

const newest = guides.map(x => x.checked).sort().pop();
const urls = [['', newest], ['guides/', newest], ...guides.map(x => [`guides/${x.slug}.html`, x.checked]), ['about.html', newest]];
writeFileSync(OUT + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(OUT + 'robots.txt', `User-agent: *\nDisallow: /api/\n\nSitemap: ${SITE}sitemap.xml\n`);
console.log(`Built ${guides.length} guides and ${urls.length - guides.length + 1} other pages.`);
