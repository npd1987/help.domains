/* help.domains: looks up public facts from the visitor's browser, then shows the answer.
   DNS comes from Google's public resolver, with Cloudflare as the backup.
   Registration records come straight from each registry (RDAP). */
(function () {
  'use strict';
  var R = window.HDRules, Q = window.HDAsk, BASE = document.documentElement.getAttribute('data-base') || '';
  var ONLINE = /^https?:$/.test(location.protocol);

  // Common endings, so most checks skip a download. The rest come from IANA's list.
  var RDAP = {
    com: 'https://rdap.verisign.com/com/v1/', net: 'https://rdap.verisign.com/net/v1/', org: 'https://rdap.publicinterestregistry.org/rdap/',
    info: 'https://rdap.identitydigital.services/rdap/', domains: 'https://rdap.identitydigital.services/rdap/', ai: 'https://rdap.identitydigital.services/rdap/',
    biz: 'https://rdap.nic.biz/', app: 'https://pubapi.registry.google/rdap/', dev: 'https://pubapi.registry.google/rdap/',
    uk: 'https://rdap.nominet.uk/uk/', ca: 'https://rdap.ca.fury.ca/rdap/', au: 'https://rdap.cctld.au/rdap/', xyz: 'https://rdap.centralnic.com/xyz/',
    online: 'https://rdap.radix.host/rdap/', store: 'https://rdap.radix.host/rdap/', site: 'https://rdap.radix.host/rdap/', tech: 'https://rdap.radix.host/rdap/'
  };
  // Registries that work but aren't in IANA's list. Keep in step with RDAP_EXTRA in api/check.php.
  var RDAP_EXTRA = {
    io: 'https://rdap.identitydigital.services/rdap/', me: 'https://rdap.identitydigital.services/rdap/',
    us: 'https://rdap.nic.us/', co: 'https://rdap.registry.co/co/', ch: 'https://rdap.nic.ch/'
  };
  var DKIM = ['google', 'selector1', 'selector2', 'default', 'k1', 's1', 'mail', 'dkim', 'zoho', 'protonmail', 'fm1', 'sig1', 'k2', 's2', 'dkim1', 'key1', 'mxvault', 'smtp', 'mandrill', 'titan1', 'x'];

  function get(url, opts, ms) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms || 8000);
    opts = opts || {}; opts.signal = c.signal; opts.credentials = 'omit';
    return fetch(url, opts).finally(function () { clearTimeout(t); });
  }

  /* ---------- DNS ---------- */
  var TYPES = { A: 1, NS: 2, CNAME: 5, PTR: 12, MX: 15, TXT: 16, AAAA: 28 };
  function dns(name, type, cd) {
    var q = '?name=' + encodeURIComponent(name) + '&type=' + type + (cd ? '&cd=1' : '');
    function ask(url) {
      return get(url + q, { headers: { accept: 'application/dns-json' } }, 6000).then(function (r) { if (!r.ok) throw new Error('dns ' + r.status); return r.json(); });
    }
    return ask('https://dns.google/resolve').catch(function () { return ask('https://cloudflare-dns.com/dns-query'); });
  }
  // Four independent services, for "did my change work yet?". Each one allows lookups from a web page.
  var SERVERS = [
    { name: 'Google', json: 'https://dns.google/resolve' }, { name: 'Cloudflare', json: 'https://cloudflare-dns.com/dns-query' },
    { name: 'DNS.SB', json: 'https://doh.dns.sb/dns-query' }, { name: 'Control D', wire: 'https://freedns.controld.com/p0' }
  ];
  function wireAsk(name, type) {
    var b = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0];
    name.split('.').forEach(function (l) { b.push(l.length); for (var i = 0; i < l.length; i++) b.push(l.charCodeAt(i)); });
    b.push(0, 0, TYPES[type], 0, 1);
    return btoa(String.fromCharCode.apply(null, b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  // Reads a raw DNS reply into the same shape as the JSON services.
  function wireRead(buf) {
    var a = new Uint8Array(buf), p = 12, out = { Status: a[3] & 15, Answer: [] }, i;
    function u16(o) { return a[o] << 8 | a[o + 1]; }
    function nameAt(o) {
      var l = [], end = -1, hops = 0;
      while (a[o] && hops < 60 && o < a.length) {
        hops++;
        if (a[o] >= 192) { if (end < 0) end = o + 2; o = (a[o] & 63) << 8 | a[o + 1]; } else { l.push(String.fromCharCode.apply(null, a.subarray(o + 1, o + 1 + a[o]))); o += a[o] + 1; }
      }
      return { name: l.join('.') + '.', end: end < 0 ? o + 1 : end };
    }
    for (i = 0; i < u16(4); i++) p = nameAt(p).end + 4;
    for (i = 0; i < u16(6); i++) {
      p = nameAt(p).end;
      var type = u16(p), ttl = u16(p + 4) * 65536 + u16(p + 6), len = u16(p + 8), d = p + 10, s = '', e = d + len;
      if (type === 1) s = Array.prototype.join.call(a.subarray(d, e), '.');
      else if (type === 28) { for (var h = [], k = d; k < e; k += 2) h.push(u16(k).toString(16)); s = h.join(':'); }
      else if (type === 2 || type === 5) s = nameAt(d).name;
      else if (type === 15) s = u16(d) + ' ' + nameAt(d + 2).name;
      else if (type === 16) for (k = d; k < e; k += a[k] + 1) s += String.fromCharCode.apply(null, a.subarray(k + 1, k + 1 + a[k]));
      out.Answer.push({ type: type, TTL: ttl, data: s }); p = e;
    }
    return out;
  }
  function askServer(sv, name, type) {
    var job = sv.json ? get(sv.json + '?name=' + encodeURIComponent(name) + '&type=' + type, { headers: { accept: 'application/dns-json' } }, 7000).then(function (r) { if (!r.ok) throw new Error('dns'); return r.json(); })
      : get(sv.wire + '?dns=' + wireAsk(name, type), { headers: { accept: 'application/dns-message' } }, 7000).then(function (r) { if (!r.ok) throw new Error('dns'); return r.arrayBuffer(); }).then(wireRead);
    return job.then(function (j) {
      var hits = (j.Answer || []).filter(function (x) { return x.type === TYPES[type]; }), v = pick(j, type).map(function (x) { return type === 'AAAA' ? shortV6(x) : x; });
      return { name: sv.name, ok: j.Status === 0 || j.Status === 3, values: v.sort(), ttl: Math.max.apply(null, hits.map(function (x) { return x.TTL || 0; }).concat(0)) };
    }).catch(function () { return { name: sv.name, ok: false, values: [], ttl: 0 }; });
  }
  function shortV6(x) { try { return new URL('http://[' + x + ']').hostname.slice(1, -1); } catch (e) { return x; } }
  function lookSpread(name, type) {
    return Promise.all(SERVERS.map(function (sv) { return askServer(sv, name, type); })).then(function (r) { return { type: type, name: name, services: r }; });
  }
  function pick(j, type) {
    return ((j && j.Answer) || []).filter(function (a) { return a.type === TYPES[type]; }).map(function (a) {
      var s = String(a.data);
      if (type === 'TXT') return s.charAt(0) === '"' ? s.replace(/^"|"$/g, '').replace(/"\s+"/g, '').replace(/\\"/g, '"') : s;
      return type === 'MX' ? s : s.toLowerCase().replace(/\.$/, '');
    });
  }
  function quiet(p) { return p.catch(function () { return null; }); }

  function spfCount(record) {
    var used = 0, fetched = 0, domains = [];
    function walk(rec, depth) {
      var next = [];
      rec.split(/\s+/).slice(1).forEach(function (term) {
        var m = /^[+?~-]?(include|a|mx|ptr|exists)(?=[:/]|$)[:]?([^/\s]*)/i.exec(term), r = /^redirect=(\S+)/i.exec(term);
        if (r) { used++; next.push(r[1]); } else if (m) { used++; if (/include/i.test(m[1]) && m[2]) next.push(m[2]); }
      });
      return next.reduce(function (p, d) {
        return p.then(function () {
          domains.push(d.toLowerCase());
          if (depth > 6 || fetched >= 15 || /%/.test(d)) return;
          fetched++;
          return quiet(dns(d, 'TXT')).then(function (j) { var s = R.parseSpf(pick(j, 'TXT'))[0]; if (s) return walk(s, depth + 1); });
        });
      }, Promise.resolve());
    }
    return walk(record, 0).then(function () { return { used: used, domains: domains }; });
  }

  function hasKey(j) { return pick(j, 'TXT').some(function (t) { return /(^|;)\s*p=[A-Za-z0-9+/]/.test(t); }); }
  function lookSelector(d, name) { return dns(name + '._domainkey.' + d, 'TXT').then(function (j) { if (j.Status !== 0 && j.Status !== 3) throw new Error('dns'); return { name: name, found: hasKey(j) }; }); }
  /* Every DKIM key sits under _domainkey. If DNS says that place doesn't exist, there are no keys at all.
     A domain that answers for any made-up name can't tell us anything, so check for that too. */
  function lookKeyZone(d) {
    return Promise.all([dns('_domainkey.' + d, 'TXT'), dns('hd-made-up-name-7.' + d, 'TXT')]).then(function (r) {
      return r[0].Status === 3 ? 'none' : r[0].Status === 0 && r[1].Status === 3 ? 'some' : 'unknown';
    }).catch(function () { return 'unknown'; });
  }
  // Asks which name goes with an address. It often names the web host.
  function lookName(ip) { return quiet(dns(ip.split('.').reverse().join('.') + '.in-addr.arpa', 'PTR')).then(function (j) { return pick(j, 'PTR')[0] || ''; }); }

  // Who the address is registered to, through DNS (Team Cymru's public lookup).
  function lookNetwork(ip) {
    return quiet(dns(ip.split('.').reverse().join('.') + '.origin.asn.cymru.com', 'TXT')).then(function (j) {
      var n = /^\d+/.exec(pick(j, 'TXT')[0] || ''); if (!n) return '';
      return quiet(dns('AS' + n[0] + '.asn.cymru.com', 'TXT')).then(function (k) { return (pick(k, 'TXT')[0] || '').split('|').slice(4).join('|').trim().slice(0, 120); });
    });
  }

  function lookDns(d, wantDkim, svc, q, wantHost) {
    var www = 'www.' + d;
    return Promise.all([dns(d, 'NS'), quiet(dns(d, 'A')), quiet(dns(d, 'AAAA')), quiet(dns(www, 'A')), quiet(dns(d, 'MX')), quiet(dns(d, 'TXT')), quiet(dns('_dmarc.' + d, 'TXT'))]).then(function (r) {
      var f = { state: r[0].Status === 3 ? 'nxdomain' : r[0].Status === 0 ? 'ok' : 'servfail' };
      f.ns = pick(r[0], 'NS').sort(); f.a = pick(r[1], 'A'); f.aaaa = pick(r[2], 'AAAA');
      f.wwwCname = pick(r[3], 'CNAME')[0] || '';
      f.www = pick(r[3], 'CNAME').slice(0, 1).concat(pick(r[3], 'A'));
      if (!pick(r[3], 'A').length) f.www = []; // a CNAME to nowhere doesn't help anyone
      f.mx = pick(r[4], 'MX').map(function (s) { var p = s.trim().split(/\s+/); return { pri: +p[0], host: (p[1] || '').toLowerCase().replace(/\.$/, '') }; }).sort(function (a, b) { return a.pri - b.pri; });
      f.txt = pick(r[5], 'TXT'); f.dmarc = pick(r[6], 'TXT'); f.dkim = []; f.spfLookups = null; f.spfDomains = [];
      var more = [];
      if (f.state === 'servfail') more.push(quiet(dns(d, 'NS', true)).then(function (j) { f.dnssecFail = !!(j && j.Status === 0 && j.Answer); }));
      if (f.state === 'ok') {
        f.mx.slice(0, 4).forEach(function (m) {
          if (!m.host || /^[\d.]+$/.test(m.host)) return;
          more.push(Promise.all([quiet(dns(m.host, 'A')), quiet(dns(m.host, 'AAAA'))]).then(function (x) {
            m.ips = pick(x[0], 'A');
            if (x[0] && x[1] && (x[0].Status === 0 || x[0].Status === 3)) m.resolves = !!(pick(x[0], 'A').length || pick(x[1], 'AAAA').length);
          }));
        });
        if (svc === 'microsoft') more.push(quiet(dns('autodiscover.' + d, 'CNAME')).then(function (j) { f.autodiscover = pick(j, 'CNAME')[0] || ''; }));
        var spf = R.parseSpf(f.txt);
        if (spf.length === 1) more.push(spfCount(spf[0]).then(function (s) { f.spfLookups = s.used; f.spfDomains = s.domains; }));
        if (q.selector) more.push(quiet(lookSelector(d, q.selector)).then(function (x) { if (x) f.dkimAsked = x; }));
        var ip = f.a[0] || pick(r[3], 'A')[0];
        if ((wantHost || q.asks.indexOf('webhost') > -1) && ip) more.push(lookName(ip).then(function (x) { f.ptr = x; }), lookNetwork(ip).then(function (x) { f.network = x; }));
        if (wantDkim || f.mx.length) more.push(lookKeyZone(d).then(function (z) { f.dkimZone = z; }));
        if (wantDkim || f.mx.length) DKIM.forEach(function (s) {
          more.push(quiet(dns(s + '._domainkey.' + d, 'TXT')).then(function (j) { if (hasKey(j)) f.dkim.push(s); }));
        });
      }
      return Promise.all(more).then(function () { f.dkim.sort(); return f; });
    }).catch(function () { return { state: 'error', ns: [], a: [], aaaa: [], www: [], mx: [], txt: [], dmarc: [], dkim: [], spfLookups: null, spfDomains: [] }; });
  }

  /* ---------- registration record ---------- */
  function rdapBase(tld) {
    var hit = RDAP[tld] || RDAP_EXTRA[tld];
    if (hit) return Promise.resolve(hit);
    var saved; try { saved = JSON.parse(sessionStorage.getItem('hd-rdap')); } catch (e) { /* storage can be off */ }
    if (saved) return Promise.resolve(saved[tld] || null);
    return get('https://data.iana.org/rdap/dns.json').then(function (r) { return r.json(); }).then(function (j) {
      var m = {}; j.services.forEach(function (s) { s[0].forEach(function (t) { m[t] = s[1][0]; }); });
      try { sessionStorage.setItem('hd-rdap', JSON.stringify(m)); } catch (e) { /* fine without it */ }
      return m[tld] || null;
    });
  }
  function readRdap(j) {
    var out = { state: 'ok', status: j.status || [], ns: (j.nameservers || []).map(function (n) { return String(n.ldhName || '').toLowerCase().replace(/\.$/, ''); }).filter(Boolean) };
    (j.events || []).forEach(function (e) {
      var k = { registration: 'created', expiration: 'expires', transfer: 'transferred', 'registrar expiration': 'registrarExpires', 'last changed': 'changed' }[e.eventAction];
      if (k && !isNaN(new Date(e.eventDate))) out[k] = e.eventDate;
    });
    (j.links || []).forEach(function (l) { if (l.rel === 'related' && /rdap/.test(l.type || 'rdap') && /^https:\/\//i.test(l.href || '')) out.more = l.href; });
    (j.entities || []).forEach(function (e) {
      if ((e.roles || []).indexOf('registrant') > -1) readOwner(e, out);
      if ((e.roles || []).indexOf('reseller') > -1) ((e.vcardArray || [])[1] || []).forEach(function (v) { var x = String(v[3] || '').trim(); if (/^(fn|org)$/.test(v[0]) && x && !out.reseller && !/redact|^n\/a$|^none$|not applicable/i.test(x)) out.reseller = x.slice(0, 80); });
      if ((e.roles || []).indexOf('registrar') < 0) return;
      ((e.vcardArray || [])[1] || []).forEach(function (v) { if (v[0] === 'fn' && v[3]) out.registrar = String(v[3]).trim(); });
      (e.publicIds || []).forEach(function (x) { if (/iana/i.test(x.type || '') && /^\d+$/.test(x.identifier)) out.registrarId = x.identifier; });
      (e.entities || []).forEach(function (x) {
        if ((x.roles || []).indexOf('abuse') < 0) return;
        ((x.vcardArray || [])[1] || []).forEach(function (v) { var t = String(v[3] || '').replace(/^(tel|mailto):/i, '').trim(); if (v[0] === 'email' && t) out.abuseEmail = t.toLowerCase(); if (v[0] === 'tel' && t && !out.abusePhone) out.abusePhone = t; });
      });
    });
    out.raw = j;
    if (j.secureDNS) out.dnssec = !!j.secureDNS.delegationSigned;
    return out;
  }
  // What's public about the owner. The name and place are only shown in the WHOIS lookup.
  function readOwner(e, out) {
    var c = out.contact = out.contact || {}, o = out.owner = out.owner || {}, hide = /redact|withheld|privacy|private|proxy|protect|not disclosed|data removed|whoisguard|^c\/o|^n\/a$|^none$/i;
    ((e.vcardArray || [])[1] || []).forEach(function (v) {
      var x = String(v[3] || '').trim();
      if (v[0] === 'contact-uri' && /^https:\/\/[^\s"<>]+$/i.test(x)) c.url = x;
      else if (/^(email|contact-uri)$/.test(v[0]) && /^(mailto:)?[^\s@"<>?&:]+@[^\s@"<>?&]+\.[a-z0-9-]{2,}$/i.test(x)) c.email = x.replace(/^mailto:/i, '');
      else if (v[0] === 'org' && x && !hide.test(x)) out.org = x.slice(0, 120);
      else if (v[0] === 'fn' && x && !hide.test(x)) o.name = x.slice(0, 120);
      else if (v[0] === 'adr') o.place = [].concat(Array.isArray(v[3]) ? [v[3][4], v[3][6] || (v[1] || {}).cc] : [(v[1] || {}).cc]).filter(function (y) { return typeof y === 'string' && y && !hide.test(y); }).join(', ');
    });
  }
  /* The registrar keeps a fuller record than the registry: how to reach the owner, and its own expiry date. */
  function addRegistrar(reg, d) {
    if (reg.state !== 'ok' || !reg.more) return Promise.resolve(reg);
    function take(more) { reg.rawRegistrar = more.raw; ['contact', 'owner', 'org', 'reseller', 'registrarExpires', 'abuseEmail', 'abusePhone'].forEach(function (k) { if (more[k]) reg[k] = more[k]; }); return reg; }
    function ask() { return get(reg.more, { headers: { accept: 'application/rdap+json' } }, 9000).then(function (r) { if (!r.ok) throw new Error('rdap ' + r.status); return r.json(); }).then(readRdap).then(take); }
    return ask().catch(function () {
      if (!ONLINE) return new Promise(function (ok) { setTimeout(ok, 1500); }).then(ask);
      return get(BASE + 'api/check.php?registrar=' + encodeURIComponent(d), {}, 25000).then(function (r) { return r.json(); }).then(function (j) { return j.ok && j.state === 'ok' ? take(readRdap(j.record)) : reg; });
    }).catch(function () { return reg; });
  }
  function viaServer(d) {
    if (!ONLINE) return Promise.resolve({ state: 'error' });
    return get(BASE + 'api/check.php?rdap=' + encodeURIComponent(d), {}, 20000).then(function (r) { return r.json(); }).then(function (j) {
      return j.ok ? (j.state === 'ok' ? readRdap(j.record) : { state: j.state }) : { state: 'error' };
    }).catch(function () { return { state: 'error' }; });
  }
  function lookReg(d, tld) {
    return rdapBase(tld).then(function (base) {
      if (!base) return viaServer(d).then(function (r) { return r.state === 'error' ? { state: 'unsupported' } : r; });
      return get(base + 'domain/' + encodeURIComponent(d), { headers: { accept: 'application/rdap+json' } }).then(function (r) {
        if (r.status === 404) return { state: 'notfound' };
        if (!r.ok) throw new Error('rdap ' + r.status);
        return r.json().then(readRdap);
      });
    }).catch(function () { return viaServer(d); });
  }

  /* ---------- is the website up? ---------- */
  function lookWeb(d, both) {
    var web = {};
    // The page can't read another site's reply, but it can tell that a secure connection worked.
    var a = get('https://' + d + '/', { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer' }).then(function () { web.browser = 'ok'; }, function () { web.browser = 'fail'; });
    var b = ONLINE ? get(BASE + 'api/check.php?site=' + encodeURIComponent(d), {}, 35000).then(function (r) { return r.json(); }).then(function (j) { if (j.ok) web.server = j; }).catch(function () { /* no PHP: the browser test still counts */ }) : null;
    var c = both ? get('https://www.' + d + '/', { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer' }).then(function () { web.www = 'ok'; }, function () { web.www = 'fail'; }) : null;
    return Promise.all([a, b, c]).then(function () { return web; });
  }

  /* ---------- drawing the answer ---------- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var ICON = { good: 'M5 13l5 5L20 7', bad: 'M6 6l12 12M18 6L6 18', warn: 'M12 5v9M12 18.5v.5', info: 'M12 11v8M12 5.5v.5' };
  function icon(level) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[level]); s.appendChild(p);
    var b = el('span', 'mark ' + level); b.appendChild(s); return b;
  }
  function copyBtn(label, text) {
    var b = el('button', 'btn small', label); b.type = 'button';
    b.addEventListener('click', function () {
      function done() { b.textContent = 'Copied'; setTimeout(function () { b.textContent = label; }, 2000); }
      function old() {
        var t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
        try { if (document.execCommand('copy')) done(); else b.textContent = 'Couldn’t copy'; } finally { t.remove(); b.focus(); }
      }
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, old); else old();
    });
    return b;
  }
  // For a DKIM key with a name we'd never guess.
  function selectorForm(d) {
    var w = el('form', 'selector'), l = el('label', 'lab', 'Know your DKIM selector? Check that one'), r = el('div', 'ask'), i = el('input'), b = el('button', 'btn small', 'Check'), out = el('p', 'selector-out');
    i.type = 'text'; i.id = 'selector-' + (++ids); l.htmlFor = i.id; i.maxLength = 120; i.placeholder = 'selector1'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'none'); out.setAttribute('role', 'status');
    b.type = 'submit'; r.appendChild(i); r.appendChild(b); w.appendChild(l); w.appendChild(el('p', 'hint', 'It’s the first part of the record name, before ._domainkey. Your email provider shows it in its DKIM settings.')); w.appendChild(r); w.appendChild(out);
    w.noValidate = true;
    w.addEventListener('submit', function (e) {
      e.preventDefault(); e.stopPropagation();
      var n = i.value.trim().toLowerCase().replace(/\._domainkey.*$/, '');
      if (!/^[a-z0-9_]([a-z0-9_.-]{0,60}[a-z0-9_])?$/.test(n)) { out.textContent = 'Type the selector name, such as selector1.'; i.focus(); return; }
      out.textContent = 'Checking…';
      lookSelector(d, n).then(function (x) { out.textContent = x.found ? 'Found it. The DKIM key “' + n + '” is on ' + d + '.' : 'No DKIM key named “' + n + '” on ' + d + '. Check the spelling, and that the record was saved.'; }, function () { out.textContent = 'The lookup didn’t answer. Try again in a minute.'; });
    });
    return w;
  }
  // A link that opens another check with this domain already filled in.
  var PAGES = { owner: 'contact-domain-owner', whois: 'whois-lookup', where: 'who-hosts-my-domain', change: 'did-my-dns-change-work', www: 'www-not-working' };
  function checkLink(text, problem, d, cls) {
    var n = el('a', cls, text);
    // "Did my change work?" needs to know what changed first, so it fills in the domain and waits.
    n.href = (PAGES[problem] ? BASE + 'guides/' + PAGES[problem] + '.html' : ONLINE ? BASE || './' : BASE + 'index.html') + '#check=' + encodeURIComponent(d) + '&for=' + problem + (problem === 'change' ? '&wait=1' : '');
    return n;
  }
  // Turns the name of a check, such as “WHOIS lookup”, into a link to it.
  function withLinks(tag, text, d) {
    var n = el(tag);
    text.split(/(“[^”]+”)/).forEach(function (t) {
      var name = t.slice(1, -1), k = t.charAt(0) === '“' && Object.prototype.hasOwnProperty.call(R.NAMED, name) ? R.NAMED[name] : null;
      n.appendChild(k ? checkLink(name, k, d) : document.createTextNode(t));
    });
    return n;
  }
  var ids = 0;
  function answer(a, lead, d) {
    var s = el('section', 'answer ' + a.level + (lead ? ' lead' : '')), h = el('div', 'answer-head');
    h.appendChild(icon(a.level)); h.appendChild(el(lead ? 'h2' : 'h3', null, a.title)); s.appendChild(h);
    var b = el('div', 'answer-body');
    a.body.forEach(function (t) {
      if (t.code) { b.appendChild(el('p', 'code-label', t.label)); var w = el('div', 'record' + (t.copy ? ' go' : '')); w.appendChild(el('code', null, t.code)); if (t.copy) w.appendChild(copyBtn('Copy', t.code)); b.appendChild(w); }
      else b.appendChild(el('p', null, t));
    });
    if (a.list && a.list.length) {
      var ck = el('ul', 'ticks'); a.list.forEach(function (x) { var li = el('li'); li.appendChild(icon(x.ok === true ? 'good' : x.ok === false ? 'bad' : 'warn')); li.appendChild(el('span', null, x.text)); ck.appendChild(li); }); b.appendChild(ck);
    }
    if (a.records) b.appendChild(recordList(a.records));
    if (a.rows) b.appendChild(whoList(a.rows));
    if (a.seen) {
      var dl = el('dl', 'seen'); a.seen.forEach(function (x) { var row = el('div'), dt = el('dt'); if (x.state !== undefined) dt.appendChild(icon(x.state === true ? 'good' : x.state === false ? 'warn' : 'info')); dt.appendChild(el('span', null, x.name)); row.appendChild(dt); row.appendChild(el('dd', null, x.value)); dl.appendChild(row); }); b.appendChild(dl);
    }
    if (a.go) { var gp = el('p', 'links'); a.go.forEach(function (x) { gp.appendChild(checkLink(x.text, x.problem, d, 'btn')); }); b.appendChild(gp); }
    if (a.raw && a.raw.length) b.appendChild(rawRecord(a.raw));
    if (a.steps.length) {
      b.appendChild(el('h4', null, /^(ask-|whois$)/.test(a.id) ? 'Good to know' : a.level === 'good' && !/^(transfer|connect)-/.test(a.id) ? 'If something still seems wrong' : 'What to do'));
      var ol = el('ol', 'steps'); a.steps.forEach(function (t) { ol.appendChild(withLinks('li', t, d)); }); b.appendChild(ol);
    }
    if (a.selector) b.appendChild(selectorForm(d));
    if (a.links) { var lk = el('p', 'links'); a.links.forEach(function (x) { if (!/^(https:\/\/|mailto:)/i.test(x.href)) return; var n = el('a', x.main ? 'btn small' : null, x.text); n.href = x.href; if (!/^mailto/i.test(x.href)) { n.target = '_blank'; n.rel = 'noopener noreferrer'; } lk.appendChild(n); }); b.appendChild(lk); }
    var here = location.pathname.split('/').pop().replace('.html', '');
    if (a.guide && a.guide !== here) { var l = el('a', 'more', 'Read the full guide'); l.href = BASE + 'guides/' + a.guide + '.html'; b.appendChild(l); }
    s.appendChild(b); return s;
  }
  var STATE = { right: ['good', 'Right'], wrong: ['bad', 'Wrong'], missing: ['warn', 'Missing'], hidden: ['info', 'Hidden'], unknown: ['info', 'Can’t check'] };
  // One card for each part of a domain: who runs it, and where to log in.
  function whoList(list) {
    var ul = el('ul', 'recs who');
    list.forEach(function (r) {
      var li = el('li'), h = el('div', 'who-head'); h.appendChild(el('span', 'who-part', r.part)); h.appendChild(el('strong', null, r.name)); if (r.sure) h.appendChild(el('span', 'who-sure', r.sure)); li.appendChild(h);
      r.text.forEach(function (t) { li.appendChild(el('p', null, t)); });
      if (r.use) li.appendChild(el('p', 'who-use', 'You need this one to ' + r.use.charAt(0).toLowerCase() + r.use.slice(1) + '.'));
      if (r.links.length) { var p = el('p', 'links'); r.links.forEach(function (x) { var n = el('a', x.main ? 'btn small' : null, x.text); n.href = x.href; n.target = '_blank'; n.rel = 'noopener noreferrer' + (/superherodomains/.test(x.href) ? ' sponsored' : ''); if (/^(Log in|Get help)$/.test(x.text)) n.setAttribute('aria-label', x.text + ': ' + r.name); p.appendChild(n); }); li.appendChild(p); }
      ul.appendChild(li);
    });
    return ul;
  }
  function rawRecord(list) {
    var d = el('details', 'details raw'), t = list.map(function (j) { return JSON.stringify(j, null, 2); });
    d.appendChild(el('summary', null, 'See the raw record'));
    t.forEach(function (x, i) { d.appendChild(el('h3', null, i ? 'From the registrar' : 'From the registry')); var p = el('pre'); p.tabIndex = 0; p.appendChild(el('code', null, x)); d.appendChild(p); d.appendChild(copyBtn('Copy', x)); });
    return d;
  }
  function recordList(list) {
    var ul = el('ul', 'recs');
    list.forEach(function (r) {
      var li = el('li', r.state), h = el('div', 'rec-head'), st = STATE[r.state];
      h.appendChild(icon(st[0])); h.appendChild(el('strong', null, st[1] + ': ')); h.appendChild(el('span', null, r.type + ' record for ' + r.name)); li.appendChild(h);
      var dl = el('dl');
      function row(k, v, copy) { var x = el('div'), dd = el('dd'); x.appendChild(el('dt', null, k)); dd.appendChild(el('code', null, v)); if (copy) dd.appendChild(copyBtn('Copy', v)); x.appendChild(dd); dl.appendChild(x); }
      if (r.state !== 'right') row('Should be', r.want, /^[^\s,]+\.[^\s,]+$|^v=|^[0-9a-f:]+$/i.test(r.want));
      if (r.state !== 'unknown') row('Now', r.have || 'Nothing');
      li.appendChild(dl); if (r.note) li.appendChild(el('p', null, r.note)); ul.appendChild(li);
    });
    return ul;
  }
  function table(list) {
    var d = el('details', 'details'), sum = el('summary', null, 'See everything we checked (' + list.length + ')'); d.appendChild(sum);
    var area = null, dl;
    list.forEach(function (c) {
      if (c.area !== area) { area = c.area; d.appendChild(el('h3', null, area)); dl = el('dl'); d.appendChild(dl); }
      var row = el('div'), dt = el('dt'); dt.appendChild(icon(c.level)); dt.appendChild(el('span', null, c.name)); row.appendChild(dt); row.appendChild(el('dd', null, c.value)); dl.appendChild(row);
    });
    return d;
  }
  function show(box, f, p, problem, q, picked, o, rerun) {
    var question = q.text, res = Q.respond(f, q, problem, picked, new Date(), o);
    box.textContent = '';
    var top = el('p', 'result-for'); top.appendChild(el('strong', null, f.domain)); top.appendChild(el('span', null, question && !picked ? '“' + question + '”' : R.PROBLEMS[problem])); box.appendChild(top);
    if (p.isSub && problem !== 'change') box.appendChild(el('p', 'note', 'You typed ' + p.host + '. We checked its main domain, ' + p.domain + '.'));
    if (res.unsure) {
      var un = el('section', 'unsure'); un.appendChild(el(res.answers.length ? 'p' : 'h2', null, 'Sorry, we couldn’t tell what you’re asking.'));
      un.appendChild(el('p', null, 'There’s no AI here, only answers written ahead of time. Pick the closest one, or try fewer words, like “do I have DKIM”.'));
      var ops = el('div', 'btns'); q.options.forEach(function (t) { var n = el('button', 'btn small', t); n.type = 'button'; n.addEventListener('click', function () { rerun(t); }); ops.appendChild(n); }); un.appendChild(ops); box.appendChild(un);
    }
    if (res.answers.length) box.appendChild(answer(res.answers[0], true, f.domain));
    if (res.answers.length > 1) { box.appendChild(el('h2', 'also', 'Also worth knowing')); res.answers.slice(1).forEach(function (a) { box.appendChild(answer(a, false, f.domain)); }); }
    if (!ONLINE && f.web.browser && !res.unsure) box.appendChild(el('p', 'note', 'Preview copy: the deeper website check starts working once this site is on web hosting.'));
    if (problem === 'change') { var again = el('button', 'btn small again', 'Check again'); again.type = 'button'; again.addEventListener('click', function () { box.dispatchEvent(new CustomEvent('again')); }); box.appendChild(again); }
    if (res.promo) { var pr = el('aside', 'promo'); pr.appendChild(el('p', null, res.promo.text)); var pl = el('p', 'links'); res.promo.links.forEach(function (x) { var n = el('a', null, x.text); n.href = x.href; n.target = '_blank'; n.rel = 'noopener sponsored'; pl.appendChild(n); }); pr.appendChild(pl); box.appendChild(pr); }
    box.appendChild(table(res.checks));
    var ai = el('section', 'ai'); ai.appendChild(el('h2', null, 'Send this to someone'));
    ai.appendChild(el('p', null, 'The link runs this same check again, so your web person or a support team sees the current results. Or copy the results as a ready-made question for ChatGPT, Claude, Gemini or whichever AI you use.'));
    var bs = el('div', 'btns'); bs.appendChild(copyBtn('Copy link to this report', 'https://help.domains/' + hash(p, problem, o, question))); bs.appendChild(copyBtn('Copy for your AI', R.aiText(f, problem, question, res, o))); ai.appendChild(bs);
    box.appendChild(ai);
  }
  // Everything after the # stays in the browser and isn't sent to our server.
  function hash(p, problem, o, question) {
    var h = '#check=' + encodeURIComponent(p.host) + '&for=' + problem;
    if (problem === 'connect') h += '&to=' + o.svc;
    if (problem === 'change') h += '&type=' + o.type + (o.want ? '&new=' + encodeURIComponent(o.want) : '');
    if (question) h += '&ask=' + encodeURIComponent(question);
    return h;
  }

  /* ---------- the form ---------- */
  var run = 0;
  function mount(root) {
    var form = root.querySelector('form'), input = form.querySelector('[name=domain]'), q = form.querySelector('[name=question]'), err = root.querySelector('.error'), box = root.querySelector('.result'), btn = form.querySelector('[type=submit]');
    function problem() { var c = form.querySelector('[name=problem]:checked'); return c ? c.value : root.getAttribute('data-problem') || 'all'; }
    function val(n) { var x = form.querySelector('[name=' + n + ']'); return x ? x.value.trim() : ''; }
    function put(n, v) { var x = form.querySelector('[name=' + n + ']'); if (x && v && (x.tagName !== 'SELECT' || x.querySelector('option[value="' + v.replace(/[^\w]/g, '') + '"]'))) x.value = v; }
    var more = form.querySelector('.more-picks'), moreBtn = form.querySelector('.more-btn');
    function openMore(yes) { if (more) { more.hidden = !yes; moreBtn.setAttribute('aria-expanded', yes); moreBtn.textContent = yes ? 'Fewer problems' : 'More problems'; } }
    if (moreBtn) moreBtn.addEventListener('click', function () { openMore(more.hidden); });
    function sync() { var now = problem(); form.querySelectorAll('.extra').forEach(function (x) { x.hidden = x.getAttribute('data-for') !== now; }); }
    function setProblem(v) { var c = form.querySelector('[name=problem][value="' + v + '"]'); if (c) { c.checked = true; if (more && more.contains(c)) openMore(true); } sync(); }
    var touched = false;
    form.addEventListener('change', function (e) { if (e.target.name === 'problem') { touched = true; sync(); } });
    if (q) q.addEventListener('input', function () { var g = Q.read(q.value), sv = R.guessService(q.value); if (!touched) setProblem(g.problem || 'all'); if (sv) put('svc', sv); if (g.problem === 'change') put('type', Q.changed(q.value)); });
    sync();
    function fail(t) { err.textContent = t; err.hidden = !t; input.setAttribute('aria-invalid', t ? 'true' : 'false'); if (t) input.focus(); }
    function go() {
      var p = R.parseDomain(input.value);
      if (p.error) { fail(p.error); return; }
      fail(''); input.value = p.host;
      var fixed = root.getAttribute('data-ask'), ask = Q.read(q ? q.value.trim().slice(0, 500) : fixed || ''), me = ++run, prob = problem(), picked = touched || !!root.getAttribute('data-problem') && !q && !fixed, d = p.domain, label = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', label);
      var o = { svc: val('svc') || 'shopify', type: val('type') || 'A', want: val('want').slice(0, 600), company: val('company').slice(0, 80), date: val('date') };
      btn.disabled = true; btn.textContent = 'Checking…'; box.hidden = false; box.textContent = '';
      var wait = el('div', 'wait'); wait.appendChild(el('p', null, 'Checking ' + (prob === 'change' ? p.host : d) + '…')); var ul = el('ul'); wait.appendChild(ul); box.appendChild(wait);
      function step(name, job) { var li = el('li', null, name); ul.appendChild(li); return job.then(function (r) { li.className = 'done'; return r; }); }
      try { history.replaceState(null, '', hash(p, prob, o, q ? ask.text : '')); } catch (e) { /* not needed */ }
      var reg = lookReg(d, p.tld).then(function (r) {
        var late = (r.status || []).some(function (x) { return /auto\s*renew/i.test(x); });
        return /^(owner|expired|letter|where|login|whois)$/.test(prob) || late || ask.asks.indexOf('expiry') > -1 || ask.asks.indexOf('registrar') > -1 ? addRegistrar(r, d) : r;
      });
      var jobs = [step('Registration record', reg), step('DNS and email settings', lookDns(d, prob === 'spam' || ask.asks.indexOf('dkim') > -1, prob === 'connect' ? o.svc : '', ask, prob === 'where'))];
      var plain = !picked && !ask.problem && ask.asks.length; // a direct question doesn't need the website loaded, unless it's about that
      jobs.push((plain ? ask.asks.indexOf('ssl') > -1 : /^(website|all|secure|www|hacked)$/.test(prob)) ? step('Website', lookWeb(d, prob === 'www')) : Promise.resolve({}));
      if (prob === 'change') {
        var type = o.type === 'DMARC' ? 'TXT' : o.type, name = type === 'NS' ? d : o.type === 'DMARC' ? '_dmarc.' + d : type === 'CNAME' && p.host === d ? 'www.' + d : p.host;
        jobs.push(step('Four public DNS services', lookSpread(name, type)));
      }
      Promise.all(jobs).then(function (r) {
        if (me !== run) return;
        show(box, { domain: d, tld: p.tld, reg: r[0], dns: r[1], web: r[2], spread: r[3] }, p, prob, ask, picked, o, function (t) { q.value = t; touched = false; setProblem(Q.read(t).problem || 'all'); go(); });
        box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }).catch(function (e) {
        if (window.console) console.error(e);
        if (me === run) { box.textContent = ''; box.appendChild(el('p', 'note', 'Something went wrong on our side. Please try again.')); }
      }).finally(function () { if (me === run) { btn.disabled = false; btn.textContent = label; } });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); go(); });
    box.addEventListener('again', go);
    function fromHash() {
      var h = /^#check=/.test(location.hash) ? new URLSearchParams(location.hash.slice(1)) : null;
      if (!h) return;
      input.value = h.get('check') || ''; if (R.PROBLEMS[h.get('for')]) { touched = true; setProblem(h.get('for')); }
      put('svc', h.get('to')); put('type', h.get('type')); put('want', h.get('new'));
      if (q) q.value = (h.get('ask') || '').slice(0, 500);
      if (q && q.value) touched = h.get('for') !== (Q.read(q.value).problem || 'all');
      if (!h.get('wait')) go(); else input.scrollIntoView({ block: 'center' });
    }
    // Links in an answer can point at this same page, so listen for that too.
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }
  document.querySelectorAll('.checkup').forEach(mount);
})();
