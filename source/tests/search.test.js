const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const S = require('../../website/assets/search.js');
const guides = JSON.parse(fs.readFileSync(__dirname + '/../../website/assets/guide-text.js', 'utf8').replace(/^window\.GUIDES=/, '').replace(/;\s*$/, ''));
const pre = S.prepare(guides), find = q => S.search(pre, q), slugs = q => find(q).list.map(r => r.guide.u);

test('every guide is searchable by its own title, and comes first', () => {
  for (const g of guides) assert.equal(slugs(g.t)[0], g.u, g.t);
});
test('title matches come before guides that only mention the word', () => {
  for (const q of ['godaddy', 'spam', 'spf', 'squarespace', 'expired', 'cloudflare', 'wix', 'transfer']) {
    const inTitle = find(q).list.map(r => r.guide.t.toLowerCase().includes(q));
    assert.ok(inTitle[0], q); assert.ok(inTitle.includes(false), q + ' also finds text');
    assert.equal(inTitle.lastIndexOf(true) < inTitle.indexOf(false), true, q);
  }
});
test('it works while typing, with typos and with everyday words', () => {
  assert.ok(slugs('goda').includes('transfer-domain-from-godaddy'));
  assert.ok(slugs('godady')[0].includes('godaddy'));
  assert.ok(slugs('ssl certificate').includes('site-not-secure'));
  assert.ok(slugs('junk')[0] === 'emails-going-to-spam');
  assert.ok(slugs('cant log in')[0] === 'lost-registrar-login');
  assert.ok(slugs('can’t log in')[0] === 'lost-registrar-login');
  assert.equal(slugs('why are my emails going to spam?')[0], 'emails-going-to-spam');
  assert.equal(find('zzqx').kind, 'none'); assert.equal(find('  ?? ').kind, 'none');
  assert.equal(find('wix zzqx').kind, 'some');
  for (const q of ['(', '[a', '\\', '__proto__', 'constructor', '.*', '’', "'"]) assert.ok(find(q));
});
test('the highlighted text is the original text', () => {
  for (const q of ['dns', 'cant', 'renew domain']) for (const r of find(q).list) for (const t of [r.guide.t, S.snippet(r.guide, r.words)])
    assert.equal(S.mark(t, r.words).map(x => x[0]).join(''), t);
});
