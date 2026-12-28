// Run: node --test source/tests/
const test = require('node:test'), assert = require('node:assert');
const R = require('../../website/assets/rules.js');
const now = new Date('2026-12-28T12:00:00Z');
const ago = n => new Date(now - n * 864e5).toISOString(), ahead = n => ago(-n);
function facts(reg = {}, dns = {}, web = {}) {
  return { domain: 'example.com', tld: 'com',
    reg: { state: 'ok', registrar: 'GoDaddy.com, LLC', status: ['client transfer prohibited'], created: ago(2000), expires: ahead(200), ns: ['ns1.domaincontrol.com'], dnssec: false, ...reg },
    dns: { state: 'ok', ns: ['ns1.domaincontrol.com'], a: ['93.184.216.34'], aaaa: [], www: ['93.184.216.34'], mx: [{ pri: 1, host: 'smtp.google.com', resolves: true }], txt: ['v=spf1 include:_spf.google.com ~all'], dmarc: ['v=DMARC1; p=none'], dkim: ['google'], spfLookups: 4, spfDomains: ['_spf.google.com'], ...dns }, web };
}
const ids = (f, p) => R.diagnose(f, p, now).answers.map(a => a.id);
const none = { state: 'nxdomain', ns: [], a: [], www: [], mx: [], txt: [], dmarc: [], dkim: [] };

test('reads what people type', () => {
  const d = s => R.parseDomain(s).domain;
  assert.equal(d('https://www.Example.com/page?x=1'), 'example.com');
  assert.equal(d('me@shop.example.co.uk'), 'example.co.uk');
  assert.equal(d(' example.com. '), 'example.com');
  assert.equal(d('www.id.me'), 'id.me');
  assert.equal(d('münchen.de'), 'xn--mnchen-3ya.de');
  assert.equal(d('help.domains'), 'help.domains');
  assert.equal(d('example.com:8080/a'), 'example.com');
  for (const bad of ['', 'hello', '1.2.3.4', 'a b', 'foo..com', '<script>']) assert.ok(R.parseDomain(bad).error, bad);
});
test('blockers win over everything', () => {
  for (const p of ['website', 'noemail', 'spam', 'expired', 'transfer', 'all']) {
    assert.equal(ids(facts({ state: 'notfound' }, none), p)[0], 'not-registered');
    assert.equal(ids(facts({ status: ['redemption period', 'pending delete'], expires: ago(50) }, none), p)[0], 'redemption');
    assert.equal(ids(facts({ status: ['pending delete'] }, none), p)[0], 'pending-delete');
    assert.equal(ids(facts({ status: ['client hold'] }, none), p)[0], 'hold');
  }
  assert.equal(ids(facts({ expires: ago(6) }), 'website')[0], 'expired');
});
test('does not trust the year a registry adds by itself', () => {
  const f = facts({ status: ['auto renew period'], expires: '2027-12-20T00:00:00Z' });
  for (const p of ['expired', 'all']) assert.equal(ids(f, p)[0], 'autorenew');
  assert.match(R.diagnose(f, 'expired', now).answers[0].title, /9 days ago|8 days ago/);
  assert.ok(!ids(f, 'expired').includes('not-expired'));
});
test('DNS failures', () => {
  assert.equal(ids(facts({}, { ...none, state: 'servfail', dnssecFail: true }), 'website')[0], 'dnssec');
  assert.equal(ids(facts({}, { ...none, state: 'servfail' }), 'website')[0], 'servfail');
  assert.equal(ids(facts({}, none), 'noemail')[0], 'no-ns');
  assert.equal(ids({ ...facts({}, { ...none, state: 'error' }), reg: { state: 'error' } }, 'website')[0], 'lookup-failed');
});
test('website', () => {
  const s = (https, http = {}, www = { status: 200 }) => ({ browser: 'fail', server: { ok: true, https, http, www } });
  assert.equal(ids(facts({}, { a: [], www: [] }), 'website')[0], 'no-a');
  assert.equal(ids(facts({}, { a: [] }), 'website')[0], 'no-root');
  assert.equal(ids(facts({}, { a: ['192.168.1.5'] }), 'website')[0], 'private-ip');
  assert.equal(ids(facts({}, {}, s({ status: 200 })), 'website')[0], 'site-up');
  assert.equal(ids(facts({}, {}, s({ status: 500 })), 'website')[0], 'http-5xx');
  assert.equal(ids(facts({}, {}, s({ status: 404 })), 'website')[0], 'http-404');
  assert.equal(ids(facts({}, {}, s({ status: 403 })), 'website')[0], 'http-403');
  assert.equal(ids(facts({}, {}, s({ error: 'cert', certExpired: true, certExpires: ago(3) }, { status: 200 })), 'website')[0], 'cert');
  assert.equal(ids(facts({}, {}, s({ error: 'connect' }, { status: 200 })), 'website')[0], 'no-https');
  assert.equal(ids(facts({}, {}, s({ error: 'timeout' }, { error: 'timeout' })), 'website')[0], 'server-down');
  assert.equal(ids(facts({}, {}, s({ status: 200, flag: 'parked' })), 'website')[0], 'parked');
  assert.deepEqual(ids(facts({}, {}, s({ status: 200 }, {}, { error: 'dns' })), 'website'), ['site-up', 'www-broken']);
  assert.equal(ids(facts({}, {}, { browser: 'ok' }), 'website')[0], 'site-up');
  assert.equal(ids(facts({}, {}, { browser: 'fail' }), 'website')[0], 'browser-fail');
});
test('incoming email', () => {
  assert.equal(ids(facts({}, { mx: [] }), 'noemail')[0], 'no-mx');
  assert.equal(ids(facts({}, { mx: [{ pri: 0, host: '' }] }), 'noemail')[0], 'null-mx');
  assert.equal(ids(facts({}, { mx: [{ pri: 0, host: '1.2.3.4' }] }), 'noemail')[0], 'mx-ip');
  assert.equal(ids(facts({}, { mx: [{ pri: 0, host: 'mail.gone.com', resolves: false }] }), 'noemail')[0], 'mx-dead');
  assert.equal(ids(facts({}, { mx: [{ pri: 1, host: 'smtp.google.com' }, { pri: 5, host: 'mail.example.com' }] }), 'noemail')[0], 'mx-mixed');
  assert.equal(ids(facts(), 'noemail')[0], 'mx-ok');
});
test('spam', () => {
  assert.equal(ids(facts(), 'spam')[0], 'auth-ok');
  assert.equal(ids(facts({}, { txt: [] }), 'spam')[0], 'spf-none');
  assert.equal(ids(facts({}, { txt: ['v=spf1 a ~all', 'v=spf1 mx ~all'] }), 'spam')[0], 'spf-two');
  assert.equal(ids(facts({}, { txt: ['v=spf1 include:_spf.google.com +all'] }), 'spam')[0], 'spf-plusall');
  assert.equal(ids(facts({}, { spfLookups: 13 }), 'spam')[0], 'spf-lookups');
  assert.equal(ids(facts({}, { txt: ['v=spf1 a ~all'], spfDomains: [] }), 'spam')[0], 'spf-missing-provider');
  assert.ok(!ids(facts({}, { txt: ['v=spf1 include:spf.vendor.com ~all'], spfDomains: ['spf.vendor.com', '_spf.google.com'] }), 'spam').includes('spf-missing-provider'));
  assert.equal(ids(facts({}, { dmarc: [] }), 'spam')[0], 'dmarc-none');
  assert.equal(ids(facts({}, { dkim: [] }), 'spam')[0], 'dkim-none');
});
test('transfer', () => {
  assert.equal(ids(facts(), 'transfer')[0], 'transfer-locked');
  assert.equal(R.diagnose(facts(), 'transfer', now).answers[0].guide, 'transfer-domain-from-godaddy');
  assert.equal(ids(facts({ status: ['active'] }), 'transfer')[0], 'transfer-ready');
  assert.equal(ids(facts({ created: ago(10) }), 'transfer')[0], 'transfer-60');
  assert.equal(ids(facts({ transferred: ago(20) }), 'transfer')[0], 'transfer-60');
  assert.equal(ids(facts({ status: ['server transfer prohibited'] }), 'transfer')[0], 'transfer-server');
  assert.equal(ids(facts({ status: ['pending transfer'] }), 'transfer')[0], 'transfer-pending');
  assert.equal(ids(facts({ state: 'unsupported' }), 'transfer')[0], 'transfer-unknown');
  assert.deepEqual(ids(facts({ expires: ahead(5) }), 'transfer').slice(0, 2), ['transfer-late', 'transfer-locked']);
});
test('expiry', () => {
  assert.equal(ids(facts(), 'expired')[0], 'not-expired');
  assert.equal(ids(facts({ expires: ahead(12) }), 'expired')[0], 'expires-soon');
  assert.equal(ids(facts({ expires: undefined }), 'expired')[0], 'expiry-unknown');
});
test('a healthy domain says so', () => assert.equal(ids(facts({}, {}, { browser: 'ok', server: { ok: true, https: { status: 200 }, http: {}, www: { status: 200 } } }), 'all')[0], 'all-good'));
test('spots the service', () => assert.equal(R.guessService('set up Gmail'), 'google'));
const run = (f, p, o) => R.diagnose(f, p, now, o).answers[0];
test('did my change work', () => {
  const sv = (...v) => v.map((x, i) => ({ name: 'S' + i, ok: x !== null, values: x || [], ttl: 600 }));
  const f = (type, ...v) => ({ ...facts(), spread: { type, name: 'example.com', services: sv(...v) } });
  assert.equal(run(f('A', ['1.1.1.1'], ['1.1.1.1']), 'change', { want: '1.1.1.1' }).id, 'change-done');
  assert.equal(run(f('A', ['1.1.1.1'], ['2.2.2.2']), 'change', { want: '1.1.1.1' }).id, 'change-partly');
  assert.match(run(f('A', ['1.1.1.1'], ['2.2.2.2']), 'change', { want: '1.1.1.1' }).body.join(), /about 10 minutes/);
  assert.equal(run(f('A', ['2.2.2.2'], ['2.2.2.2']), 'change', { want: '1.1.1.1' }).id, 'change-notyet');
  assert.equal(run(f('A', ['2.2.2.2'], null), 'change', {}).id, 'change-same');
  assert.equal(run(f('A', [], []), 'change', {}).id, 'change-none');
  assert.equal(run(f('A', ['1.1.1.1'], ['2.2.2.2']), 'change', {}).id, 'change-mixed');
  assert.equal(run(f('A', null, null), 'change', {}).id, 'change-failed');
  assert.equal(run(f('MX', ['1 smtp.google.com.']), 'change', { want: '1 SMTP.google.com' }).id, 'change-done');
  assert.equal(run(f('TXT', ['v=spf1 a ~all', 'x=y']), 'change', { want: '"v=spf1 a ~all"' }).id, 'change-done');
  assert.equal(run(f('NS', ['a.ns.com', 'b.ns.com']), 'change', { want: 'b.ns.com, a.ns.com' }).id, 'change-done');
  assert.match(run(f('NS', ['old.com']), 'change', { want: 'ns1.domaincontrol.com' }).body.join(), /registry already has/);
});
test('connect to a service', () => {
  const st = (dns, svc) => Object.fromEntries(run(facts({}, dns), 'connect', { svc }).records.map(r => [r.type + r.name, r.state]));
  assert.deepEqual(st({ a: ['23.227.38.65'], aaaa: ['2620:127:f00f:5::'], wwwCname: 'shops.myshopify.com', www: ['x'] }, 'shopify'), { 'A@': 'right', 'AAAA@': 'right', CNAMEwww: 'right' });
  assert.deepEqual(st({ a: ['1.2.3.4'], www: [] }, 'shopify'), { 'A@': 'wrong', 'AAAA@': 'missing', CNAMEwww: 'missing' });
  assert.deepEqual(st({ wwwCname: 'ghs.googlehosted.com', www: ['x'], txt: ['google-site-verification=abc'] }, 'sites'), { CNAMEwww: 'right', 'TXT@': 'right' });
  assert.deepEqual(st({}, 'sites'), { CNAMEwww: 'wrong', 'TXT@': 'unknown' });
  assert.equal(R.guessService('connect my domain to Google Sites'), 'sites'); assert.equal(R.guessService('set up google workspace'), 'google');
  assert.equal(st({ ns: ['a.ns.cloudflare.com'], a: ['104.21.1.1'], www: ['104.21.1.1'] }, 'shopify')['A@'], 'hidden');
  assert.equal(st({ ns: ['ns1.wixdns.net'] }, 'wix')['Nameserversexample.com'], 'right');
  assert.equal(st({ a: ['198.185.159.144', '9.9.9.9'] }, 'squarespace')['A@'], 'wrong');
  assert.equal(run(facts(), 'connect', { svc: 'google' }).level, 'good');
  assert.equal(st({}, 'microsoft')['MX@'], 'wrong');
  assert.equal(run(facts(), 'connect', { svc: 'microsoft' }).records.find(r => r.want.startsWith('v=spf1')).want, 'v=spf1 include:_spf.google.com include:spf.protection.outlook.com ~all');
});
test('writes corrected email records', () => {
  assert.equal(R.fixSpf(['v=spf1 a ~all', 'v=spf1 mx a include:x.com -all']), 'v=spf1 a mx include:x.com ~all');
  assert.equal(R.fixSpf(['v=spf1 mx +all']), 'v=spf1 mx ~all');
  assert.equal(R.fixSpf(['v=spf1 a -all'], 'microsoft'), 'v=spf1 a include:spf.protection.outlook.com -all');
  assert.equal(R.fixSpf([], null, false), null);
  assert.equal(R.fixDmarc('v=DMARC1; rua=mailto:a@b.c', 'b.c'), 'v=DMARC1; p=none; rua=mailto:a@b.c');
  assert.equal(R.fixDmarc('v=DMARC1; p=reject; pct=50', 'b.c'), 'v=DMARC1; p=reject; pct=50');
});
test('renewal letters', () => {
  assert.equal(run(facts(), 'letter', { company: 'Domain Registry of America' }).id, 'letter-scam');
  assert.equal(run(facts(), 'letter', { company: 'GoDaddy' }).id, 'letter-match');
  assert.equal(run(facts(), 'letter', { company: 'GoDaddy', date: '2026-12-30' }).id, 'letter-scam');
  assert.equal(run(facts({ registrar: 'eNom, LLC' }), 'letter', { company: 'Superhero Domains' }).id, 'letter-check');
  assert.equal(run(facts(), 'letter', {}).id, 'letter-facts');
  assert.equal(run(facts({ state: 'unsupported' }), 'letter', {}).id, 'letter-unknown');
});
test('reaching an owner', () => {
  const l = reg => run(facts(reg), 'owner');
  assert.equal(l({ registrar: 'eNom, LLC', contact: { url: 'https://tieredaccess.com/contact/abc' } }).links[0].href, 'https://tieredaccess.com/contact/abc');
  assert.match(l({ registrar: 'Tucows Domains Inc.' }).steps[0], /tieredaccess\.com\/contact/);
  assert.match(l({}).links[0].href, /godaddy\.com\/whois\/results\.aspx\?domain=example\.com/);
  assert.equal(l({ registrar: 'NameCheap, Inc.', contact: { email: 'x.protect@withheldforprivacy.com' } }).links[0].href, 'mailto:x.protect@withheldforprivacy.com');
  const promo = (reg, p, dns) => (R.diagnose(facts(reg, dns), p, now).promo || { links: [] }).links.map(x => x.href);
  assert.deepEqual(promo({}, 'owner'), ['https://superherodomains.com/domain-watch-invite.php?domain=example.com', 'https://superherodomains.com/advanced-search.php?q=example.com']);
  assert.match(promo({ state: 'notfound' }, 'owner', none)[0], /advanced-search/);
  for (const p of ['website', 'spam', 'transfer', 'noemail', 'connect', 'letter', 'login', 'hacked']) assert.deepEqual(promo({}, p), [], p);
});
test('trusts the registrar’s own expiry date', () => {
  const f = facts({ status: ['auto renew period'], expires: '2027-12-20T00:00:00Z', registrarExpires: '2026-12-20T00:00:00Z' });
  assert.match(run(f, 'expired').title, /expired 9 days ago|expired 8 days ago/);
  assert.equal(run(facts({ status: ['auto renew period'], expires: '2027-12-20T00:00:00Z', registrarExpires: '2027-12-20T00:00:00Z' }), 'expired').id, 'not-expired');
});
test('transfer traps from real support cases', () => {
  const t = reg => R.diagnose(facts(reg), 'transfer', now).answers;
  assert.equal(t({ expires: ahead(25) })[0].id, 'transfer-late');
  assert.match(t({ expires: ahead(25) })[0].body.join(), /cancel the transfer/);
  const late = t({ status: ['auto renew period'], expires: '2027-12-08T00:00:00Z', registrarExpires: '2027-12-08T00:00:00Z' });
  assert.equal(late[0].id, 'transfer-lose-year'); assert.match(late[0].title, /January 23, 2027/);
  assert.ok(!t({ status: ['auto renew period'], expires: '2027-11-01T00:00:00Z' }).some(a => a.id === 'transfer-lose-year'));
  assert.ok(!t({}).some(a => a.id === 'transfer-lose-year'));
});
test('a forwarded domain without https', () => {
  const f = (https, http) => facts({}, {}, { browser: 'fail', server: { ok: true, https, http, www: { status: 200 } } });
  for (const p of ['secure', 'website']) assert.equal(ids(f({ error: 'connect' }, { status: 200, host: 'new-name.com' }), p)[0], 'forward-no-https');
  assert.equal(ids(f({ error: 'connect' }, { status: 200, host: 'www.example.com' }), 'secure')[0], 'no-https');
  assert.match(R.diagnose(f({ error: 'cert' }, { status: 200, host: 'new-name.com' }), 'secure', now).promo.text, /Superhero/);
});
test('not secure, www, hacked, lost login', () => {
  const s = (https, http = { toHttps: true }, www = { status: 200 }) => ({ browser: 'ok', server: { ok: true, https, http, www } });
  assert.equal(run(facts({}, {}, s({ status: 200 }, { status: 200, toHttps: false })), 'secure').id, 'no-redirect');
  assert.equal(run(facts({}, {}, s({ status: 200 })), 'secure').id, 'secure-ok');
  assert.equal(run(facts({}, {}, s({ error: 'cert', certNames: ['other.com'] }, { status: 200 })), 'secure').id, 'cert');
  assert.equal(run(facts({}, { www: [] }), 'www').id, 'www-none');
  assert.equal(run(facts({}, {}, s({ status: 200 }, {}, { error: 'cert' })), 'www').id, 'www-bad');
  assert.equal(run(facts({}, {}, s({ status: 200 })), 'www').id, 'www-ok');
  assert.equal(run(facts({}, {}, s({ status: 200, host: 'evil.com' })), 'hacked').id, 'hacked-away');
  assert.equal(run(facts({}, {}, s({ status: 200, host: 'www.example.com' })), 'hacked').id, 'hacked-none');
  assert.equal(run(facts({}, {}, s({ status: 200, flag: 'hacked' })), 'hacked').id, 'hacked-page');
  assert.equal(run(facts(), 'login').id, 'login-known');
});
test('every linked guide exists', () => {
  const fs = require('node:fs'), root = __dirname + '/../../website/', src = fs.readFileSync(root + 'assets/rules.js', 'utf8');
  const guides = fs.readdirSync(root + 'guides').map(f => f.replace('.html', ''));
  const linked = [...src.matchAll(/guide: ([^}]+?)\s*\}/g)].flatMap(m => [...m[1].matchAll(/'([a-z0-9-]{8,})'/g)].map(x => x[1])).filter(s => !['microsoft', 'squarespace'].includes(s))
    .concat([...src.matchAll(/return '(transfer-domain-from-[a-z]+)'/g)].map(m => m[1]));
  assert.ok(linked.length > 30);
  for (const slug of linked) assert.ok(guides.includes(slug), slug);
});
test('where do I log in', () => {
  const w = (reg, dns) => Object.fromEntries(R.diagnose(facts(reg, dns), 'where', now).answers[0].rows.map(r => [r.part, r]));
  let r = w({}, { ptr: '', network: 'A2HOSTING - A2 Hosting, Inc., US' });
  assert.equal(r['Domain name'].links[0].href, 'https://sso.godaddy.com/'); assert.equal(r['DNS settings'].name, 'GoDaddy');
  assert.match(r.Website.name, /^hosting\.com/); assert.equal(r.Website.sure, 'Most likely'); assert.equal(r.Email.name, 'Google Workspace');
  // A resold server must not send another company's customers to A2 as if it were their host.
  assert.ok(!r.Website.links[0].main); assert.equal(R.dnsHost(['ns1.supercp.com']), 'hosting.com (formerly A2 Hosting) or one of its resellers');
  assert.equal(w({}, { ptr: 'myshopify.com', a: ['104.18.1.1'] }).Website.name, 'Hidden behind Cloudflare');
  assert.equal(w({}, { wwwCname: 'shops.myshopify.com', a: ['104.18.1.1'] }).Website.name, 'Shopify');
  assert.equal(w({}, { a: ['23.227.38.65'], ptr: 'myshopify.com' }).Website.name, 'Shopify');
  assert.equal(w({}, { network: 'FASTLY - Fastly, Inc., US' }).Website.name, 'Hidden behind Fastly');
  assert.equal(w({}, { network: 'SMALLHOST - Small Host LLC, US' }).Website.name, 'Small Host');
  assert.equal(w({}, { ptr: '', network: '' }).Website.name, 'We can’t tell');
  assert.equal(w({}, { a: [], www: [] }).Website.name, 'No website set up');
  assert.equal(w({}, { mx: [{ pri: 0, host: 'mail.example.com', ips: ['93.184.216.34'] }] }).Email.name, 'Your web hosting');
  assert.equal(w({}, { mx: [{ pri: 0, host: 'a.mimecast.com' }], txt: ['v=spf1 include:spf.protection.outlook.com -all'] }).Email.name, 'Microsoft 365');
  assert.equal(w({}, { mx: [] }).Email.name, 'No email set up');
  r = w({ registrar: 'Tucows Domains Inc.' }); assert.match(r['Domain name'].links[0].href, /provider-search/); assert.match(r['Domain name'].text[0], /through others/);
  assert.equal(w({ registrar: 'Tucows Domains Inc.', reseller: 'Shopify Inc.' })['Domain name'].name, 'Shopify');
  assert.equal(w({ registrar: 'Wild West Domains, LLC' })['Domain name'].links.length, 0);
  assert.match(R.diagnose(facts({}, { a: ['23.227.38.65'], ns: ['a.ns.cloudflare.com'] }), 'where', now).answers[0].body[0], /different companies/);
  assert.match(R.diagnose(facts({}, { mx: [{ pri: 0, host: 'mx.secureserver.net' }] }), 'where', now).answers[0].body[0], /domain name, DNS settings and email: GoDaddy/);
  assert.equal(ids(facts({ state: 'notfound' }, none), 'where')[0], 'not-registered');
  assert.equal(R.diagnose(facts({}, none), 'where', now).answers[0].rows.length, 2);
});
test('WHOIS lookup', () => {
  const w = (reg, dns) => R.diagnose(facts(reg, dns), 'whois', now).answers[0], v = (a, n) => a.seen.filter(x => x.name === n).map(x => x.value);
  let a = w({ registrarId: '146', org: 'Example Co', owner: { place: 'VA, US' }, contact: { url: 'https://x.test/c' }, status: ['client transfer prohibited', 'odd code'], abuseEmail: 'abuse@x.test', raw: { a: 1 } });
  assert.match(v(a, 'Registrar')[0], /IANA ID 146/); assert.deepEqual(v(a, 'Owner'), ['Example Co']); assert.deepEqual(v(a, 'Owner’s location'), ['VA, US']);
  assert.match(v(a, 'Status')[0], /^Locked so nobody/); assert.match(v(a, 'Status')[1], /odd code/); assert.equal(a.raw.length, 1); assert.deepEqual(v(a, 'Report abuse to'), ['abuse@x.test']);
  assert.deepEqual(v(w(), 'Owner'), ['Private, or not published']);
  assert.match(w({ registrar: 'eNom, LLC' }).steps.join(), /smaller companies/);
  assert.equal(w({ state: 'unsupported' }).id, 'whois-none');
  assert.equal(w({ state: 'notfound' }, none).id, 'not-registered');
  assert.equal(w({}, none).id, 'whois');
});

test('every check named in an answer is one we can link to', () => {
  const src = ['rules', 'ask'].map(n => require('node:fs').readFileSync(__dirname + '/../../website/assets/' + n + '.js', 'utf8')).join('');
  const names = [...src.matchAll(/(?:[Pp]ick|try|[Oo]pen(?: the)?) “([^”]+)”(?: or “([^”]+)”)?/g)].flatMap(m => [m[1], m[2]].filter(Boolean));
  assert.ok(names.length > 8); for (const n of names) assert.ok(R.NAMED[n], n);
  assert.deepEqual(R.diagnose(facts(), 'whois', now).answers[0].go, [{ text: 'How to contact the owner', problem: 'owner' }]);
});
