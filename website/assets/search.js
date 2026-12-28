// Search on the guides page. Runs in the browser; what people type isn't sent anywhere.
(function (root) {
  'use strict';

  var STOP = ' a an and are at be can do does for from how i im in is it its me my of on or our so that the this to was we what when where which who why will with you your ';
  // Other words people use for the same thing.
  var SAME = { ssl: ['certificate', 'https'], https: ['ssl', 'secure'], padlock: ['secure'], mail: ['email'], emails: ['email'], junk: ['spam'], renew: ['renewal', 'expired'], expire: ['expired', 'expiration'], expiry: ['expiration', 'expired'], epp: ['authorization code', 'auth code'], buy: ['taken'], redirect: ['forwarding'], redirects: ['forwarding'], office: ['microsoft'], outlook: ['microsoft'], office365: ['microsoft 365'], gmail: ['google workspace'], gsuite: ['google workspace'], nameserver: ['nameservers'], dns: ['nameservers'] };

  // Same length in and out, so a position in the result is also a position in the original.
  function norm(s) {
    return s.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); }).replace(/[^a-z0-9’']/g, function (c) {
      var d = c.normalize ? c.normalize('NFD').charAt(0).toLowerCase() : c;
      return /[a-z0-9]/.test(d) ? d : ' ';
    });
  }
  function words(q) {
    var all = norm(q).replace(/[’']/g, '').replace(/\be mail/g, 'email').split(/\s+/).filter(Boolean);
    var useful = all.filter(function (w, i) { return STOP.indexOf(' ' + w + ' ') < 0 && (w.length > 1 || all.length === 1); });
    return (useful.length ? useful : all).filter(function (w, i, a) { return a.indexOf(w) === i; });
  }
  // Where a word starts in the text, reading past apostrophes. [start, end, whole word?]
  function find(text, w) {
    var re = new RegExp('(^|[^a-z0-9’\'])(' + w.split('').map(function (c) { return c === ' ' ? ' +' : c; }).join('[’\']?') + 's?)(?![a-z0-9’\'])', 'g');
    var start = new RegExp(re.source.replace(/s\?\)\(\?!.*$/, ')'), 'g'), m = re.exec(text), whole = !!m;
    if (!m) m = start.exec(text);
    if (!m) return null;
    var at = m.index + m[1].length, n = 0; start.lastIndex = 0;
    while (n < 20 && start.exec(text)) n++;
    return { at: at, end: at + m[2].length, whole: whole, count: n };
  }
  function prepare(list) {
    return list.map(function (g) { return { g: g, title: norm(g.t), heads: norm(g.h), intro: norm(g.s), body: norm(g.b) }; });
  }
  // How well one word fits one guide. A title match always outranks any number of matches in the text.
  function rate(p, w) {
    var t = find(p.title, w), h = find(p.heads, w), i = find(p.intro, w), b = find(p.body, w);
    if (!t && !h && !i && !b) return null;
    return { title: t ? (t.whole ? 1000 : 800) : 0, rest: (h ? (h.whole ? 60 : 40) : 0) + (i ? (i.whole ? 50 : 35) : 0) + (b ? (b.whole ? 10 : 5) + b.count : 0) };
  }
  function run(pre, ws) {
    var out = [];
    pre.forEach(function (p, n) {
      var score = 0, hit = [], ok = ws.every(function (w) {
        var r = rate(p, w), used = w;
        if (r) score += r.title + r.rest;
        // Synonyms count too, but less than the word that was typed.
        (Object.prototype.hasOwnProperty.call(SAME, w) ? SAME[w] : []).forEach(function (s) {
          var x = rate(p, s); if (!x) return;
          score += r ? 0 : (x.title * .5 + x.rest * .5); if (!r) { r = x; used = s; }
        });
        hit.push(used); return !!r;
      });
      if (ok) out.push({ guide: p.g, score: score, words: hit, n: n });
    });
    return out.sort(function (a, b) { return b.score - a.score || a.n - b.n; });
  }
  function close(a, b) { // one typo apart: a letter added, missing, wrong, or two swapped
    if (Math.abs(a.length - b.length) > 1 || a.charAt(0) !== b.charAt(0)) return false;
    var i = 0; while (i < a.length && a.charAt(i) === b.charAt(i)) i++;
    var x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x.charAt(0) === y.charAt(1) && x.charAt(1) === y.charAt(0) && x.slice(2) === y.slice(2));
  }
  function fix(pre, w) {
    if (w.length < 4) return w;
    var seen = {}, best = w, most = 0;
    pre.forEach(function (p) { (p.title + ' ' + p.heads + ' ' + p.intro + ' ' + p.body).replace(/[’']/g, '').split(/\s+/).forEach(function (x) { if (x) seen[' ' + x] = (seen[' ' + x] || 0) + 1; }); });
    Object.keys(seen).forEach(function (k) { var x = k.slice(1); if (seen[k] > most && close(w, x)) { best = x; most = seen[k]; } });
    return best;
  }
  function search(pre, q) {
    var ws = words(q); if (!ws.length) return { list: [], kind: 'none' };
    var list = run(pre, ws); if (list.length) return { list: list, kind: 'all' };
    var fixed = ws.map(function (w) { return run(pre, [w]).length ? w : fix(pre, w); });
    if (fixed.join() !== ws.join()) { list = run(pre, fixed); if (list.length) return { list: list, kind: 'fixed', words: fixed }; }
    // No guide has every word, so show the ones that have most of them.
    var by = {}; fixed.forEach(function (w) {
      run(pre, [w]).forEach(function (r) { var b = by[' ' + r.n] || (by[' ' + r.n] = { guide: r.guide, score: 0, words: [], n: r.n }); b.score += r.score; b.words = b.words.concat(r.words); });
    });
    list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.words.length - a.words.length || b.score - a.score || a.n - b.n; });
    if (list.length) list = list.filter(function (r) { return r.words.length === list[0].words.length; }).slice(0, 8);
    return { list: list, kind: list.length ? 'some' : 'none' };
  }
  // Pieces of text, with the matching parts marked.
  function mark(text, ws) {
    var low = norm(text), spots = [];
    ws.forEach(function (w) { var from = 0, f; while ((f = find(low.slice(from), w)) && spots.length < 40) { spots.push([from + f.at, from + f.end]); from += f.end; } });
    spots.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    var out = [], at = 0;
    spots.forEach(function (s) { if (s[0] < at) return; if (s[0] > at) out.push([text.slice(at, s[0]), false]); out.push([text.slice(s[0], s[1]), true]); at = s[1]; });
    if (at < text.length) out.push([text.slice(at), false]);
    return out;
  }
  // The line shown under a title: the intro, or the part of the guide where the words are.
  function snippet(g, ws) {
    var missing = ws.filter(function (w) { return !find(norm(g.t), w) && !find(norm(g.s), w); });
    if (!missing.length) return g.s;
    var f = find(norm(g.b), missing[0]); if (!f) return g.s;
    var a = Math.max(0, f.at - 60), b = Math.min(g.b.length, f.end + 100);
    if (a) a = g.b.indexOf(' ', a) + 1;
    if (b < g.b.length) b = g.b.lastIndexOf(' ', b);
    return (a ? '… ' : '') + g.b.slice(a, Math.max(b, f.end)) + (b < g.b.length ? ' …' : '');
  }

  var S = { prepare: prepare, search: search, mark: mark, snippet: snippet };
  if (typeof module !== 'undefined' && module.exports) { module.exports = S; return; }

  var form = document.getElementById('guide-search'), input = document.getElementById('q'), all = document.getElementById('all-guides');
  var box = document.getElementById('found'), count = document.getElementById('found-count'), ul = document.getElementById('found-list'), none = document.getElementById('found-none');
  if (!form || !root.GUIDES) return;
  var pre = prepare(root.GUIDES);
  function fill(node, text, ws) {
    mark(text, ws).forEach(function (m) { if (!m[1]) return node.appendChild(document.createTextNode(m[0])); var e = document.createElement('mark'); e.textContent = m[0]; node.appendChild(e); });
    return node;
  }
  function show() {
    var q = input.value.trim(), r = search(pre, q);
    all.hidden = !!q; box.hidden = !q; if (!q) { count.textContent = ''; return; }
    var n = r.list.length, guides = n + (n === 1 ? ' guide' : ' guides');
    count.textContent = r.kind === 'none' ? 'No guides match “' + q + '”.' : r.kind === 'some' ? 'No guide has all of those words. These come closest:' : r.kind === 'fixed' ? guides + ' for “' + r.words.join(' ') + '”' : guides + (n === 1 ? ' matches' : ' match') + ' “' + q + '”';
    none.hidden = r.kind !== 'none'; ul.hidden = !n; ul.textContent = '';
    r.list.forEach(function (x) {
      var li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('span');
      a.href = x.guide.u + '.html'; s.appendChild(fill(document.createElement('strong'), x.guide.t, x.words)); s.appendChild(fill(document.createElement('small'), snippet(x.guide, x.words), x.words));
      a.appendChild(s); li.appendChild(a); ul.appendChild(li);
    });
  }
  form.hidden = false;
  input.addEventListener('input', function () { show(); try { history.replaceState({ q: input.value }, ''); } catch (e) { /* only for the Back button */ } });
  form.addEventListener('submit', function (e) { e.preventDefault(); show(); input.blur(); });
  // Coming back from a guide, put the words and their results back.
  if (history.state && typeof history.state.q === 'string') input.value = history.state.q;
  root.addEventListener('pageshow', show);
  show();
})(typeof window !== 'undefined' ? window : this);
