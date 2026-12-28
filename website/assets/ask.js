/* help.domains: reads a question typed in plain words and answers it from the facts already looked up.
   No AI and no network calls: it fixes typos, spots what's being asked, and picks a written answer.
   Tested with real-life questions in source/tests/ask.test.js. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./rules.js'));
  else root.HDAsk = make(root.HDRules);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  var H = R.helpers;

  /* ---------- tidying up what was typed ---------- */

  var KNOWN = ('dkim dmarc spf registrar registered registration register nameserver nameservers domain domains website websites email emails mailbox hosting hosted hosts provider ' +
    'expire expires expired expiration expiry renew renewal renewed transfer transferring transferred certificate certificates secure security record records propagate propagation propagated propagating ' +
    'selector blacklist blacklisted authentication authorization privacy private locked unlock unlocked server servers address owner owns verification verify dnssec subdomain redirect redirects redirecting ' +
    'password account available availability contact connect connected connecting shopify squarespace microsoft google outlook godaddy namecheap cloudflare working receiving receive sending invoice letter hacked spam junk bounce bouncing cname signature status').split(' ');
  // Real words that sit one or two letters away from the ones above.
  var LEAVE = /^(house|hosts?|expert|expect|expected|main|move|moved|state|sight|right|write|email|mails?|owned|over|other|under|order|never|sever|served|serves|service|services|address|addressed|contract|correct|content|contacts|collect|account|accounts|receipt|received|reserve|sender|spending|spend|spam|span|bound|better|later|latter|lettuce|private|primary|provide|provided|provides|recorded|recent|remove|renewing|require|required|resend|sensing|statue|locate|located|location|blocked|looked|clocked|worked|walking|goggle|domestic|please|connections?|created|creates?|content|contents|where|there|their|here)$/;
  var SHORT = { dkmi: 'dkim', dikm: 'dkim', dkin: 'dkim', kdim: 'dkim', dkmim: 'dkim', dkims: 'dkim', dmrac: 'dmarc', dmac: 'dmarc', dmark: 'dmarc', damrc: 'dmarc', dmarcs: 'dmarc', sfp: 'spf', spff: 'spf', dsn: 'dns', dnss: 'dns', sll: 'ssl', emial: 'email', emal: 'email', eamil: 'email', emai: 'email', wesite: 'website', sapm: 'spam', whios: 'whois', whos: 'who is', whats: 'what is', wheres: 'where is', whens: 'when is', hows: 'how is', ns: 'nameservers', cert: 'certificate', url: 'domain', webpage: 'website', homepage: 'website', webiste: 'website', epire: 'expire', exipre: 'expire' };
  function apart(a, b, max) { // letters added, dropped, changed or swapped
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p2, p = [], c, i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      c = [i];
      for (j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[b.length];
  }
  function word(w) {
    if (Object.prototype.hasOwnProperty.call(SHORT, w)) return SHORT[w];
    if (w.length < 5 || LEAVE.test(w) || KNOWN.indexOf(w) > -1) return w;
    var max = w.length > 7 ? 2 : 1, best = w, low = max + 1;
    KNOWN.forEach(function (k) { if (k.length < 5 || k[0] !== w[0] && k[1] !== w[1]) return; var n = apart(w, k, max); if (n < low) { low = n; best = k; } });
    return best;
  }
  function tidy(text) {
    return String(text || '').toLowerCase().replace(/[’‘'`]/g, '').replace(/\be[\s-]mail/g, 'email').replace(/\bweb[\s-]site/g, 'website').replace(/\bname[\s-]servers?/g, 'nameservers').replace(/\bweb[\s-]host/g, 'webhost')
      .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/g, function (d) { return /^www\./.test(d) ? 'www' : ' '; }).replace(/[^a-z0-9\s_]/g, ' ').split(/\s+/).filter(Boolean).map(word).join(' ');
  }

  /* ---------- what's being asked ---------- */

  var OFF = '(not|isnt|arent|wont|cant|cannot|doesnt|dont|didnt|never|stop|stops|stopped|no|nothing|broken|broke|down|wrong|problem|problems|issue|issues|error|errors|fail|fails|failing|failed|trouble|gone|lost|missing|help|fix|disappeared|blank|offline|havent|hasnt|never)';
  function near(a, b) { return new RegExp('\\b' + a + '\\b.*\\b' + b + '\\b|\\b' + b + '\\b.*\\b' + a + '\\b'); }
  // Direct questions. Each one has an answer in FACTS below.
  var ASKS = [
    ['dkim', /\bdkim\b|domainkey|domain keys?\b|\bselector\b/],
    ['spf', /\bspf1?\b|sender policy|softfail|permerror|dns lookups|too many lookups|email (authentication|auth)\b/],
    ['dmarc', /\bdmarc\b/],
    ['bimi', /\bbimi\b/],
    ['dnssec', /\bdnssec\b|\bds record/],
    ['blacklist', /black ?list|block ?list|spamhaus|reputation/],
    ['dispute', /\b(dispute|udrp|trademark|cybersquat\w*|lawsuit|sue|copyright|legally)\b|holding .*(hostage|ransom)|(wont|refuses to|will not) (give|return|transfer|hand)|who (legally|really) owns/],
    ['forward', /(forward|redirect)(ing|ed|s)?\b.*(secure|ssl|https|certificate)|(secure|ssl|https|certificate).*(forward|redirect)/],
    ['ssl', /connection .*(private|secure)|(privacy|security|certificate) (error|warning)|\berr_cert|err cert|\bssl\b|\btls\b|\bhttps\b|certificate|padlock|not secure|\bsecure\b(?!.*(account|password|domain))/],
    ['caa', /\bcaa\b/],
    ['cname', /\bcname\b|\balias\b/],
    ['ipv6', /\bipv6\b|\baaaa\b/],
    ['ip', /\bip\b|\ba records?\b(?! (of|for) (spf|dkim|dmarc))|where (does|is) (it|(my|the|this) (domain|site|website)) point|points? (to|at) (what|which|where)|(domain|site|website) point/],
    ['webhost', /webhost|who(se)? (is )?(hosts?|hosting)\b(?!.*(email|dns))|(where|who|which|what).*(website|site|page).*host|(website|site) host(ing)? (company|provider|name)|hosting (company|provider)|(where|who|what|which) .*host(s|ed|ing)?\b(?!.*(email|mail|dns))|where is (my|the|this) (website|site)\b/],
    ['mailhost', /\bmx\b|(where|who|which|what).*(email|mail|mailbox)\b.*(host|provider|run|go|goes|server|handled|with|service|company|login)|(where|who|which|what).*(host|provider|run|handle|server|service|company).*(email|mail)\b|email (host|provider|with|at|on|through|hosted)\b|(do|does|is|are).*(have|has|set up|setup).*\bemail\b|(google workspace|gmail|microsoft 365|office 365|outlook) (or|for my)/],
    ['txt', /\btxt\b|text records?|verification (code|record)/],
    ['nameservers', /nameservers|who (runs|manages|hosts|controls) .*dns|(manag|host|runn|control)ing .*\bdns\b|where (is|are) .*dns|where .*(dns|records?) .*(managed|hosted|edit|change|live|kept)|where (do|can|should) i (edit|change|add|manage|update|find) .*(dns|records?)|dns (provider|host|manager|company)|how (do|can) i (add|edit|change|update) .*(dns|records?)|manage my dns/],
    ['records', /(all|show|list|see|view|what are|check|my) .*\bdns\b.*(records?|settings|zone)?$|(show|list|see|what).* records|zone file/],
    ['status', /epp status|status codes?|domain status|(client|server) ?(hold|delete|update|renew) ?(prohibited)?|what is (the|my) status|suspend/],
    ['lock', /\b(un)?lock(ed)?\b(?!.*(out|account))|transferprohibited|transfer prohibited|(steal|stolen|hijack|protected|theft|safe from)/],
    ['expiry', /expir|\brenew(al|ed|s)?\b|run(s)? out|how long .*(left|until|have)|when (is|does|do|will) .*(due|end)\b|what (date|day) .*(end|due|out)\b|valid until|good until|days left|(will|could|might) i lose (my|the|this) domain|(time|days|long) .*(left|remaining) (on|for)/],
    ['created', /how old|\bage\b|when (was|did) .*(registered|created|bought|made|register|buy|start)|(registration|creation|created) date|date .*(registered|created|bought)|first registered|how long have i (had|owned)/],
    ['registrar', /registrar\b(?!.*(account|login|password))|who (is|was|did) .*regist(ered|er) (with|at|through|by|from)|(where|who|which|what).*(registered|register|registration)\b|(where|who|which) .*(buy|bought|purchased?|got) (it|this|my|the)|(where|who|which) .*(domain) (from|with|through|at)|who (sold|sells) (me )?(my|the|this)|domain provider|(what|which) company has my|\bwith network solutions|(godaddy|namecheap|enom|tucows|cloudflare) or|\b(domain|registered) (at|with) (godaddy|namecheap|cloudflare|enom|tucows|squarespace|wix|ionos|bluehost)|who do i pay|(what|which) (company|provider)\b(?!.*(email|mail|host|dns|website|site))|who is .*domain (with|through)/],
    ['available', /\bavailable\b|availability|is .*\b(taken|free|for sale)\b|can i (register|buy|get) (it|this|that)|still for sale|(anyone|someone|anybody) (own|us|has|have)|in use|(can|could) i (still )?(buy|register|get)\b(?!.*(certificate|back|code))/],
    ['privacy', /privacy|\bwhois\b|(my|personal) (info|information|details|address|name|phone) .*(public|visible|shown|hidden|private)|hide my|(see|find|look up) my (info|name|address|phone|details|number)/],
    ['worth', /\bworth\b|\bvalue\b|apprais|sell (it|my|this|the) .*for|how much .*(sell|worth|is (it|this|my))/],
    ['price', /how much|\bcosts?\b|\bprice|\bfees?\b|\bcheap/],
    ['subdomain', /sub ?domain/],
    ['ttl', /when will .*(change|update|dns|nameservers).*(finish|work|done|live|show)|\bttl\b|how long .*(dns|change|take|propagat|update|live)|propagat/],
    ['transfertime', /how long .*(transfer|move)|(when|how soon) can i (transfer|move)/],
    ['authcode', /auth(orization)? ?code|\bepp\b(?! status)|transfer (code|key)|\bipstag\b|ips tag/],
    ['sendmail', new RegExp('(cant|cannot|unable|wont|not|doesnt|trouble|problem).*\\bsend(ing)?\\b(?!.*(junk|spam))|\\bsend(ing)?\\b.*(' + OFF + ')')]
  ];
  // Things going wrong. These run the matching check.
  var TROUBLE = [
    ['whois', /\b(whois|rdap)\b(?!.*(privacy|private))(?!.*\b(my|hide) .*(name|address|info|phone|details|email))|who is (lookup|record|search|info)|registration (record|details|info|information)|(domain|registry) record\b/],
    ['all', /(what is|anything|something) (wrong|broken|the matter)(?!.*(email|mail|website|site|ssl|www))|(is|are|does|do) (everything|my domain|all|it all|it|things) (look |seem )?(ok|okay|fine|good|healthy|alright|working|set ?up|correct)|check (everything|my domain|it all)|health|look over|(test|scan) (my|this|the) (domain|site|website)|(run|do) (all|every|the) (the )?(checks?|tests?)|\baudit\b|full (check|report)/],
    ['letter', /\bletter\b|\bscam\b|(this|an?|the|got|real) invoice|fake|(got|get|received|sent) an? (email|message|call) (saying|that says|telling|about) .*(pay|domain|renew|expir)|phish|in the mail\b|by post\b|(got|get|received|sent) .*(bill|notice)|\blegit|(notice|bill|email|mail) .*(real|genuine|true)/],
    ['hacked', /\bhack|malware|\bvirus|deceptive|dangerous|red (warning|screen|page)|redirect(s|ed|ing)? (to|me|people|visitors)|goes to (another|a different|the wrong|some)|strange (page|site)|(went|goes|sent|taken|takes|go) .*(some|spam|random|other|casino|porn|ad|ads|chinese) .*(page|site|website)|weird (page|site|link)|compromised|pop ?ups?\b|spam (pages|links) on|viagra|casino/],
    ['where', /(where|which|what|how).*\b(log|sign) ?in(to)?\b(?!.*(reset|forgot))|(where|which|what|whats) .*\blogin\b|(dont|cant|not sure|no idea|forgot|unsure) .*(where|which|who) .*(log|sign|account|manage|website|hosting|host|domain|company)|who (runs|manages|handles|controls|is running) (my |the |this )?(domain|website|site|everything|stuff)|(who|which company) (do|should|would|can) i (call|contact|talk|ask)|(domain|registrar) .*(hosting|host|website) .*(email|mail)|(same|different) company|(difference|confus|mix) .*(domain|host)|which account .*(domain|website|site|email)|which .*(domain|website).* which .*(email|website|domain)|where is everything/],
    ['login', /cant (log|sign|get in)|(log|sign) ?in(to)?\b|\blogin\b|password|locked out|(wont|refuses to|will not) (give|return|transfer|hand)|lost access|forgot(?! to)|old (designer|developer|employee)|(dont|cant) (know|remember) (where|who|which)|\b(ex|former|old|previous|past) (employees?|partner|husband|wife|boss|staff|manager|owner of the (business|company)|it (guy|person))|no longer works|(left|quit) the company|passed away|used to (manage|run|handle)|(someone|somebody) elses? (name|account)|name of (someone|my old)|get into my (account|domain)/],
    ['owner', /who (is )?own|\bowners?\b|who has (it|this|that)|make an offer|(?<!did i )(buy|purchase) .*(domain|it from|name)|already taken|belongs? to|(someone|somebody|company) (else )?(has|owns|took|got) (the|this) (domain|name)|(in touch|reach|contact|message|email) .*(whoever|person|people) .*(has|owns|with|behind)|who is behind|who runs this/],
    ['spam', /\bspam\b|\bjunk\b|spoof|\bbounc|undeliver|(hotmail|gmail|outlook|yahoo|aol) .*(block|reject|refus)|(reject|block|refus)(ed|s|ing)\b.*(emails?|mail|messages)|(emails?|mail|messages) .*(rejected|blocked|refused)|\brejected\b|(customers|clients|people|recipients?|nobody|no one|everyone|friends).*(not|never|dont|didnt|arent|isnt|cant).*(get|got|getting|receiv|see).*(my|our) ([a-z]+ )?(emails?|mail|messages?)|(nobody|no one) (gets?|receives?|sees?|got|is getting) (my|our)|pretending to be me|(emails?|mail|messages) .*flagged/],
    ['transfer', /\btransfer(s|red|ring)?\b(?! ?prohibited)|auth(orization)? ?code|\bepp code|unlock|mov(e|ing) (it|my|the|this|a|away|domains?|registrars?|to)\b(?!.*(website|site|host|email))|(switch|switching|change|changing) (to )?(a |an |my )?(another |new |different |other )?registrars?|(take|taking|bring) (my|the|this) domain (to|away|elsewhere|with)|(get|take|taking) (my|the) domain (out|off|away)|leav(e|ing) (godaddy|namecheap|squarespace|cloudflare|wix)/],
    ['connect', /\bconnect(ing|ed)?\b|hook(ing)? up|link(ing)? (my|the) domain|point(ing)? (my|the|a) (domain|site)|(set ?up|setup|use|add|put|with|using) .*(google|microsoft|shopify|wix|squarespace|office|gmail|outlook)|\bshopify\b|\bwix\b/],
    ['change', /propagated|did it propagate|(has|have) .*propagat|(changed|updated|switched) .*(how long|how til|when)|did (my|the|it).*(work|change|update|go through)|(changed|updated|edited|added|switched|new) .*(dns|records?|nameservers|\bmx\b|\btxt\b|cname|\bip\b)|still (shows?|showing|see|seeing|pointing).*old|(has|have|is|are) .*(updated|taken effect|gone live|change.* live|gone through)|\b(just |recently )?(switched|changed|moved) (hosts?|hosting|webhost|servers?)\b.*(old|see|same)|\bmy changes?\b/],
    ['expired', /\b(has |is |it |just |my domain )?(expired|lapsed)\b|redempt|lost my domain|get (it|my domain|the domain) back|grace period|pending ?delete|forgot to (renew|pay)|(missed|didnt pay|havent paid).*(renew|domain|payment)|didnt renew|not renewed/],
    ['www', near('www', '(' + OFF.slice(1, -1) + '|without|only|works?)')],
    ['secure', /not secure|err cert|err_cert|(ssl|certificate|https) .*(error|warning|invalid|expired|not|fix|broken|wrong|problem|issue)|(invalid|expired|broken|no|fix|bad) .*(ssl|certificate|https|padlock)|connection .*(not|isnt) (private|secure)|(privacy|security) (error|warning)/],
    ['noemail', near('(emails?|emailed|mail|inbox|mailbox|gmail|outlook|messages?)', '(' + OFF.slice(1, -1) + '|empty|receive|receiving|arrive|arriving|come|coming)')],
    ['website', new RegExp(near('(website|site|page|domain|homepage|web|online shop|store)', '(' + OFF.slice(1, -1) + '|load|loading|open|opening|parked|coming soon|up|live|online)').source + '|dns_probe|nxdomain|cant be reached|\\b404\\b|\\b50[0234]\\b|timed? ?out|\\bis (it|this) (down|up)\\b|coming soon|(website|site|domain) shows? (someone|somebody|another|a different|the wrong)|(shows?|showing|see|get) an? .*(page|site) instead|timing out|(was|were) working .*(now|not|stopped)|nothing (loads|happens|comes up|shows)|still down')]
  ];
  // What to offer when we can't tell. [words that hint at it, label, question to run]
  var OFFER = [
    [/email|mail|inbox|gmail|outlook|messag|newsletter/, 'Where is my email hosted?'], [/email|mail|inbox|gmail|outlook|messag|newsletter/, 'My emails go to spam'], [/email|mail|inbox|gmail|outlook|messag/, 'I’m not receiving email'],
    [/website|site|page|web|wordpress|store|shop|host/, 'My website isn’t working'], [/website|site|page|web|wordpress|host/, 'Who hosts my website?'], [/website|site|page|web|https/, 'Is my SSL certificate OK?'],
    [/dns|record|server|point|zone/, 'What are my DNS records?'], [/dns|record|server|point|change/, 'Where do I edit my DNS?'], [/dns|record|change|updat/, 'Did my change work yet?'],
    [/pay|bill|date|year|money|renew/, 'When does my domain expire?'], [/company|buy|bought|account|domain|pay|godaddy|namecheap|who/, 'Who is my registrar?'], [/domain|move|leave|switch|away/, 'Can I transfer my domain?'],
    [/buy|own|name|sell|contact/, 'How do I reach the owner?']
  ];
  var USUAL = ['Is anything wrong with my domain?', 'Who is my registrar?', 'When does my domain expire?', 'Where is my email hosted?', 'My website isn’t working', 'My emails go to spam'];

  function read(text) {
    var raw = String(text || '').trim(), t = tidy(raw), out = { text: raw, asks: [], problem: null, selector: null, options: [] };
    if (!t) return out;
    ASKS.forEach(function (a) { if (a[1].test(t)) out.asks.push(a[0]); });
    for (var i = 0; i < TROUBLE.length; i++) if (TROUBLE[i][1].test(t)) { out.problem = TROUBLE[i][0]; break; }
    function has(k) { return out.asks.indexOf(k) > -1; }
    function drop() { var l = arguments; out.asks = out.asks.filter(function (k) { return [].indexOf.call(l, k) < 0; }); }
    // A narrower question beats a wider one that shares its words.
    if (has('dkim') || has('spf') || has('dmarc') || has('txt') || has('cname') || has('mailhost') || has('dnssec') || has('caa') || has('ip')) drop('records');
    if (has('dkim') || has('spf') || has('dmarc')) drop('txt', 'nameservers', 'cname', 'ip');
    if (has('mailhost') || has('nameservers')) drop('webhost', 'ip', 'records');
    if (has('webhost')) drop('ip');
    if (has('dispute')) { out.asks = ['dispute']; out.problem = null; }
    if (has('forward')) { drop('ssl'); out.problem = 'secure'; }
    if (has('ssl')) { drop('lock', 'expiry'); if (/^(website|expired|change)$/.test(out.problem)) out.problem = null; }
    if (has('created')) drop('expiry');
    if (has('expiry') || has('created')) drop('registrar');
    if (has('worth') || has('price')) drop('available', 'expiry');
    if (has('transfertime')) drop('ttl', 'price', 'expiry');
    if (has('ttl')) drop('expiry', 'nameservers', 'records');
    if (has('authcode')) drop('status');
    if (has('status')) drop('lock');
    if (has('blacklist') && out.problem === 'noemail') out.problem = 'spam';
    if (has('sendmail')) out.problem = 'spam';
    if (out.problem === 'whois') { if (has('privacy') && /\bmy (name|address|info|phone|details|email)\b|hide|privacy|private/.test(t)) out.problem = null; else out.asks = []; }
    if (out.problem === 'where' && has('webhost') && !/\b(log|login|sign|account|domain|email|same|different)\b/.test(t)) out.problem = null;
    if (out.problem === 'where') drop('expiry', 'registrar', 'webhost', 'mailhost', 'nameservers', 'records', 'ip', 'privacy');
    if (/^(login|letter|owner|hacked)$/.test(out.problem)) drop('registrar', 'price', 'expiry', 'webhost', 'sendmail', 'mailhost', 'ssl', 'lock', 'nameservers', 'privacy', 'available', 'worth');
    if (out.problem === 'transfer' && !/^(is|are|does) /.test(t)) drop('lock');
    if (out.problem === 'transfer') drop('registrar', 'price', 'webhost');
    if (out.problem === 'expired') drop('expiry', 'registrar', 'price', 'available');
    if (out.problem === 'change') drop('mailhost', 'nameservers', 'records', 'ip', 'cname', 'txt', 'webhost');
    if (out.problem === 'connect' && /^(is|does|do) /.test(t) && has('mailhost')) out.problem = null;
    if (out.problem === 'connect') drop('registrar', 'nameservers', 'records', 'mailhost', 'webhost');
    if (out.problem === 'noemail' && !/\bmx\b/.test(t)) drop('mailhost');
    if (has('ssl') && out.problem === 'connect') out.problem = 'secure';
    if (out.problem === 'spam') drop('mailhost', 'webhost', 'records');
    if (out.problem === 'website') drop('webhost', 'ip', 'available', 'subdomain');
    // "I don't have DKIM", "what's wrong with my SPF": the direct answer is the whole answer.
    if (out.asks.length && /^(website|noemail|all)$/.test(out.problem) && !has('sendmail')) { if (/^(dkim|spf|dmarc|bimi|dnssec|caa|ssl|cname|ipv6|txt|blacklist|nameservers|status|privacy|expiry|created|registrar)$/.test(out.asks[0]) && !/\b(website|site|receive|receiving|arriv|down|still)/.test(t)) out.problem = null; }
    if (has('ttl') && out.problem === 'change' && !/\b(my|did|changed|updated|is|has)\b/.test(t)) out.problem = null;
    if (has('expiry') && out.problem === 'website') drop('expiry');
    if (/\b(best|cheapest|recommend|should i (use|choose|pick))\b/.test(t)) drop('registrar', 'webhost', 'mailhost', 'price');
    // Nothing specific, but a question word next to a clear topic is enough to go on.
    if (!out.asks.length && !out.problem && !/\b(best|cheapest|recommend)\b/.test(t)) {
      var q = /\b(who|where|which|what|is|does|do|are)\b/.test(t);
      if (q && /\b(emails?|mail|mailbox)\b/.test(t)) out.asks.push('mailhost');
      else if (q && /\b(website|site|hosting|server)\b/.test(t) && !/\b(slow|fast|speed|design|google|rank|seo|traffic)\b/.test(t)) out.asks.push('webhost');
      else if (/\bdns\b/.test(t)) out.asks.push('nameservers');
    }
    out.asks = out.asks.slice(0, 3);
    if (has('dkim')) {
      var m = /([a-z0-9][a-z0-9_.-]*)\._domainkey/i.exec(raw) || /\b(selector\d+)\b/i.exec(raw) || /\bselector\s*(?:is|=|:|called|named|of)?\s*["“']?([a-z0-9][a-z0-9_-]*)/i.exec(raw) || /["“']([a-z0-9_-]+)["”']\s+selector/i.exec(raw) || /\b(s\d|k\d)\b/i.exec(raw);
      if (m && !/^(for|in|record|on|my|the|and|or|to|name|names)$/i.test(m[1])) out.selector = m[1].toLowerCase();
    }
    out.known = !!(out.asks.length || out.problem);
    if (!out.known) {
      OFFER.forEach(function (o) { if (o[0].test(t) && out.options.indexOf(o[1]) < 0) out.options.push(o[1]); });
      USUAL.forEach(function (o) { if (out.options.length < 5 && out.options.indexOf(o) < 0) out.options.push(o); });
      out.options = out.options.slice(0, 6);
    }
    return out;
  }

  /* ---------- the answers ---------- */

  function a(id, level, title, body, steps, guide) { return { id: 'ask-' + id, level: level, title: title, body: H.clean(body || []), steps: H.clean(steps || []), guide: guide }; }
  function code(t, label, copy) { return { code: t, label: label, copy: copy }; }
  function part(f, now, re) { return R.emailCheck(f).filter(function (x) { return re.test(x.id); }); }
  function join(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }

  var netOf = R.netOf;

  var NEEDS_REG = /^(registrar|expiry|created|lock|status|dnssec)$/;
  var FACTS = {
    dkim: function (f, now, q) {
      var dk = f.dns.dkim || [], tried = f.dns.dkimAsked, g = 'emails-going-to-spam', r;
      if (tried && tried.found) r = a('dkim', 'good', 'Yes. The DKIM key “' + tried.name + '” is there.', ['DKIM signs each email you send, to prove it really came from you.', dk.length ? 'We also found: ' + join(dk) + '.' : null], ['To check that it’s switched on, email a Gmail address, open the message and choose “Show original”. DKIM should say PASS.'], g);
      else if (tried) r = a('dkim', 'bad', 'There’s no DKIM key named “' + tried.name + '” on ' + f.domain + '.', ['We looked for ' + tried.name + '._domainkey.' + f.domain + '. The name has to match exactly.', dk.length ? 'We did find these keys: ' + join(dk) + '.' : null], ['Compare the name with the one your email provider shows.', 'Check that the record was saved at ' + H.dnsWho(f) + '. Some DNS panels add your domain for you, so the name gets doubled.'], g);
      else if (dk.length) r = a('dkim', 'good', 'Yes, ' + f.domain + ' has ' + (dk.length > 1 ? dk.length + ' DKIM keys: ' : 'a DKIM key: ') + join(dk) + '.', ['DKIM signs each email you send, to prove it really came from you.', 'We can see the key, but not whether your email provider is using it.'], ['Email a Gmail address, open the message, and choose “Show original”. DKIM should say PASS.', 'Do you also send through a newsletter, store or billing service? Each one needs its own DKIM key.'], g);
      else { r = part(f, now, /^dkim-/)[0]; r = a('dkim', r.level === 'info' && f.dns.dkimZone === 'none' && (f.dns.mx || []).length ? 'warn' : r.level, r.title, r.body, r.steps, r.guide); }
      r.selector = true; return r;
    },
    spf: function (f, now) {
      var bad = part(f, now, /^spf-/), s = R.parseSpf(f.dns.txt);
      if (bad.length) { bad = bad.map(function (x) { return Object.assign({}, x, { guide: 'fix-spf-record' }); }); if (s.length === 1) bad[0] = Object.assign({}, bad[0], { title: 'You have an SPF record, but it needs fixing. ' + bad[0].title }); return bad; }
      return a('spf', 'good', 'Yes, ' + f.domain + ' has an SPF record, and it looks right.', ['SPF lists who may send email for your domain.', code(s[0], 'Your record'), f.dns.spfLookups != null ? 'It uses ' + f.dns.spfLookups + ' of the 10 lookups it’s allowed.' : null], ['Do you send through a newsletter, store or billing service? Make sure each one is in that line.'], 'fix-spf-record');
    },
    dmarc: function (f, now) {
      var bad = part(f, now, /^dmarc-/); if (bad.length) return bad.map(function (x) { return Object.assign({}, x, { guide: 'dmarc-policy-not-enabled' }); });
      var raw = f.dns.dmarc.filter(function (t) { return /^v=DMARC1/i.test(t.trim()); })[0], p = /(?:^|;)\s*p\s*=\s*(\w+)/i.exec(raw)[1].toLowerCase();
      if (p === 'none') return a('dmarc', 'info', 'Yes, you have a DMARC record, but it only watches. It doesn’t stop fakes yet.', ['Its policy is p=none. If another checker says “DMARC policy not enabled”, this is what it means.', code(raw, 'What you have now'), code(raw.replace(/(^|;)(\s*p\s*=\s*)none/i, '$1$2quarantine'), 'When you’re ready, use this instead', true)], ['First make sure all your real email passes. Read the reports for a few weeks, or send test messages from every service you use.', 'Then replace the _dmarc record at ' + H.dnsWho(f) + '. Quarantine sends fakes to spam.', 'Later, you can change quarantine to reject, which blocks them.'], 'dmarc-policy-not-enabled');
      return a('dmarc', 'good', 'Yes, ' + f.domain + ' has a DMARC record, and it’s turned on.', ['Its policy is ' + p + ', which ' + (p === 'reject' ? 'tells other mail services to block' : 'sends to spam') + ' email that fakes your address.', code(raw, 'Your record')], [], 'dmarc-policy-not-enabled');
    },
    bimi: function (f, now) { var on = /p\s*=\s*(quarantine|reject)/i.test((f.dns.dmarc || []).join(' ')); return a('bimi', 'info', 'BIMI shows your logo next to your emails. We don’t check for it yet.', [on ? 'Your DMARC policy is strong enough for it, which is the first requirement.' : 'It needs a DMARC policy of quarantine or reject first, and yours isn’t there yet.', 'Gmail and some others also want a paid certificate for the logo.'], []); },
    dnssec: function (f) {
      if (f.dns.dnssecFail) return a('dnssec', 'bad', 'DNSSEC is on, but it’s broken, and that can take your whole domain offline.', [], ['Turn it off' + H.at(f) + ', or delete the DS record.', 'Turn it on again later with fresh values from your DNS provider.'], 'nameserver-change');
      if (f.reg.dnssec === undefined) return a('dnssec', 'info', 'The registry doesn’t tell us whether DNSSEC is on.', [], ['Look in your account' + H.at(f) + ', near the nameservers.']);
      return a('dnssec', f.reg.dnssec ? 'good' : 'info', f.reg.dnssec ? 'Yes, DNSSEC is on for ' + f.domain + '.' : 'No, DNSSEC is off for ' + f.domain + '. That’s fine for most sites.', ['DNSSEC signs your DNS, so nobody can swap in fake answers.'], f.reg.dnssec ? ['Turn it off before you change nameservers or move the domain. Otherwise your site can go offline.'] : []);
    },
    blacklist: function (f) { return a('blacklist', 'info', 'We can’t check email blocklists, but we can check the usual causes.', ['Most mail that goes missing or lands in spam comes from missing SPF, DKIM or DMARC, not from a list.'], ['Look at the bounce message. If you’re on a list, it usually names it, with a link to get removed.', 'For Gmail, Google’s free Postmaster Tools shows how it rates your domain.'], 'emails-going-to-spam'); },
    ssl: function (f, now) { var r = R.diagnose(f, 'secure', now).answers; return r.slice(0, 1); },
    dispute: function (f) { return a('dispute', 'info', 'If two people claim ' + f.domain + ', the fastest fix is usually a written agreement between them.', ['The registrar' + (f.reg.registrar ? ', ' + H.shortName(f.reg.registrar) + ',' : '') + ' usually can’t judge who is right. A court can. For trademarks, there’s also a faster process called UDRP.', 'This is general information, not legal advice.'], ['Collect your proof: contracts, invoices, receipts and emails about the domain.', 'Talk to the other side directly, then write down what you agree.', 'If that fails, see a lawyer.'], 'domain-name-dispute'); },
    forward: function (f) { return a('forward', 'info', 'Many registrars’ free forwarding doesn’t work with https, so the address shows “Not secure”.', ['It happens even when the place you forward to is secure, because the first address has no certificate of its own. eNom and Tucows both say theirs works this way.'], ['See if the forwarding settings' + H.at(f) + ' have an SSL or https option.', 'If not, forward it from a service that adds the certificate for you, such as a free Cloudflare account.'], 'domain-forwarding-not-secure'); },
    caa: function (f) { return a('caa', 'info', 'We don’t look at CAA records yet.', ['They limit which companies can issue an SSL certificate for ' + f.domain + '. Most domains don’t have one, and that’s fine.'], ['If your certificate won’t issue, look for a CAA record at ' + H.dnsWho(f) + ', and add your host’s certificate company to it.']); },
    cname: function (f) { var c = f.dns.wwwCname; return a('cname', 'info', c ? 'www.' + f.domain + ' has a CNAME that points to ' + c + '.' : 'www.' + f.domain + ' doesn’t use a CNAME' + ((f.dns.www || []).length ? '. It points straight to ' + f.dns.www.join(', ') + ', which is fine.' : ', and doesn’t point anywhere.'), ['A CNAME says “this name is the same as that one”. We can check www, but not every other name you may have made.', 'The bare domain, ' + f.domain + ', normally can’t have one.'], ['Looking for a different name? Pick “Did my change work yet?”, and type it in full, such as shop.' + f.domain + '.'], 'www-not-working'); },
    ipv6: function (f) { var v = f.dns.aaaa || []; return a('ipv6', 'info', v.length ? 'Yes, ' + f.domain + ' has an IPv6 address: ' + v.join(', ') + '.' : 'No, ' + f.domain + ' has no IPv6 address (AAAA record). That’s fine.', [v.length ? 'If you move hosts, change this one as well as the A record.' : 'Nearly everyone can still reach sites that only have an A record.']); },
    ip: function (f) { var v = f.dns.a || [], n = v[0] && netOf(v[0]); return a('ip', v.length ? 'info' : 'warn', v.length ? f.domain + ' points to ' + v.join(', ') + '.' : f.domain + ' has no A record, so it doesn’t point to a website.', [n === 'cloudflare' ? 'That address belongs to Cloudflare, which sits in front of your real server and hides its address.' : n ? 'That address belongs to ' + n + '.' : null, (f.dns.www || []).length ? 'www.' + f.domain + ' points to ' + f.dns.www.join(', ') + '.' : 'www.' + f.domain + ' doesn’t point anywhere.'], ['To change it, edit the A record at ' + H.dnsWho(f) + '.']); },
    webhost: function (f) {
      var w = R.site(f), g = 'who-hosts-my-domain', r;
      if (w.how === 'none') return a('webhost', 'warn', f.domain + ' isn’t pointed at a web host.', ['It has no A record, so there’s no website at the bare domain.'], ['Ask your web host for the address to use, and add it at ' + H.dnsWho(f) + '.'], g);
      if (w.how === 'hidden') r = a('webhost', 'info', 'The website goes through ' + w.name + ', which hides the real web host.', [], [w.name === 'Cloudflare' ? 'Sign in to Cloudflare and look at the A record. The address there is your web host.' : null, 'Search your email for “hosting” plus “receipt”.'], g);
      else if (w.how === 'unknown') r = a('webhost', 'info', 'The website is on a server at ' + w.ip + ', but it doesn’t say whose.', ['Your web host can be a different company from your registrar.'], ['Search your email for “hosting” plus “receipt” or “invoice”.'], g);
      else if (w.how === 'sure') r = a('webhost', 'good', 'The website is hosted at ' + w.name + '.', ['We can tell from its web address.'], ['Sign in at ' + w.name + ' to change the site.'], g);
      else r = a('webhost', 'info', 'The website is most likely hosted at ' + w.name + '.', [w.by === 'ptr' ? 'Its server calls itself ' + f.dns.ptr + '.' : 'They own the address the website loads from, ' + w.ip + '.', w.rented || /reseller/.test(w.name) ? 'They also rent servers to smaller companies, so your bill may come from someone else.' : null], ['Not sure? Search your email for “hosting” plus “receipt” or “invoice”.'], g);
      if (w.name && R.logins(w.name).length) r.links = R.logins(w.name).map(function (x) { return { text: x.text === 'Log in' ? 'Log in at ' + w.name.replace(/ \(.*/, '') : x.text, href: x.href, main: x.main }; });
      return r;
    },
    mailhost: function (f) {
      var mx = f.dns.mx || [], m = R.mail(f), n = m.name, r;
      if (m.how === 'none') return a('mailhost', 'info', 'No. ' + f.domain + ' isn’t set up to receive email.', ['It has no MX record, which is what tells other mail services where to deliver.'], ['Choose an email service, such as Google Workspace, Microsoft 365, or the one from your web host.', 'Add the MX record it gives you at ' + H.dnsWho(f) + '.']);
      r = a('mailhost', 'info', m.how === 'hosting' ? 'Email for ' + f.domain + ' most likely lives with your web host.' : m.how === 'own' ? 'Email for ' + f.domain + ' goes to ' + m.host + '.' : m.how === 'hidden' ? 'Email for ' + f.domain + ' goes through ' + n + ' first. It’s a filter, not the mailbox.' : 'Email for ' + f.domain + ' goes to ' + n + '.',
        [m.how === 'hosting' ? 'Its mail goes to the same server as the website.' : m.how === 'own' ? 'That’s a server on your own domain, so email probably lives with your web host.' : m.how === 'hidden' ? m.hint ? 'The domain also lets ' + m.hint + ' send its email, so the mailboxes are most likely there.' : 'We can’t see where the mailboxes are.' : 'We can tell from its mail servers: ' + mx.map(function (x) { return x.host; }).join(', ') + '.'],
        [m.how === 'hidden' && !m.hint ? 'Ask whoever manages your email.' : 'To read your email or add a mailbox, sign in ' + (m.how === 'sure' ? 'at ' + n : m.hint ? 'at ' + m.hint : 'there') + '.', 'To move email somewhere else, change the MX records at ' + H.dnsWho(f) + '.'], m.key === 'google' ? 'google-workspace-dns' : m.key === 'microsoft' ? 'microsoft-365-dns' : 'who-hosts-my-domain');
      return r;
    },
    txt: function (f) { var t = f.dns.txt || []; return a('txt', 'info', t.length ? f.domain + ' has ' + H.plural(t.length, 'TXT record') + '.' : f.domain + ' has no TXT records.', t.slice(0, 12).map(function (x, i) { return code(x, i ? '' : 'What’s there now'); }).concat(t.length > 12 ? 'And ' + (t.length - 12) + ' more.' : []), ['Just added one and don’t see it? Pick “Did my change work yet?”, and choose Text record.', 'You can change these at ' + H.dnsWho(f) + '.']); },
    nameservers: function (f) { var n = f.dns.ns || [], h = R.dnsHost(n); return a('nameservers', n.length ? 'info' : 'bad', n.length ? h ? 'Your DNS is managed at ' + h + '. That’s where you add or edit records.' : 'Your DNS is run by ' + n[0].split('.').slice(-2).join('.') + '. That’s where you add or edit records.' : f.domain + ' has no nameservers, so nothing on it can work.', [n.length ? 'Its nameservers are ' + n.join(', ') + '.' : null], [n.length ? 'Sign in ' + (h ? 'at ' + h : 'there') + ' and look for “DNS” or “Zone editor”.' : null, 'To switch to different nameservers, sign in' + H.at(f) + '. Copy your DNS records to the new place first, or your site and email will stop.'], 'nameserver-change'); },
    records: function (f) {
      var d = f.dns, L = [], add = function (t, n, v) { (v || []).forEach(function (x) { L.push([t, n, x]); }); };
      add('A', '@', d.a); add('AAAA', '@', d.aaaa); add(d.wwwCname ? 'CNAME' : 'A', 'www', d.wwwCname ? [d.wwwCname] : d.www); add('MX', '@', (d.mx || []).map(function (m) { return m.pri + ' ' + (m.host || '.'); })); add('TXT', '@', d.txt); add('TXT', '_dmarc', d.dmarc); add('NS', '@', d.ns);
      var r = a('records', 'info', 'Here are the main DNS records for ' + f.domain + '.', ['Nobody can list every record from outside, so other names you’ve made won’t be here.'], ['For the full list, sign in at ' + H.dnsWho(f) + '.']);
      r.seen = L.map(function (x) { return { name: x[0] + ' ' + x[1], value: x[2] }; }); return r;
    },
    status: function (f, now) {
      var s = f.reg.status || [], r = R.diagnose(f, 'all', now).answers.filter(function (x) { return /hold|redemption|pending/.test(x.id); }); if (r.length) return r;
      return a('status', 'good', 'Nothing in the status of ' + f.domain + ' is stopping it from working.', [s.length ? 'The registry lists: ' + s.join(', ') + '.' : 'The registry doesn’t list any status codes.', s.some(function (x) { return /prohibited/i.test(x); }) ? 'The ones that end in “prohibited” are normal locks. They protect the domain from theft or accidents.' : null], [], 'clienttransferprohibited');
    },
    lock: function (f) { var on = H.has(f, /transferprohibited/), sv = H.has(f, /servertransferprohibited/); return a('lock', on ? 'good' : 'info', on ? 'Yes, ' + f.domain + ' is locked against transfers.' : 'No, the transfer lock looks off for ' + f.domain + '.', ['The lock stops anyone from moving your domain away without going through your account.', sv ? 'The registry has added an extra lock, which only your registrar can ask it to lift.' : null], on ? ['Only turn it off when you want to move the domain. You’ll find it' + H.at(f) + '.'] : ['Turn it on' + H.at(f) + ', unless you’re moving the domain right now.'], 'clienttransferprohibited'); },
    expiry: function (f, now) {
      var e = R.expiry(f, now); if (!/^(ok|soon)$/.test(e.state)) return R.diagnose(f, 'expired', now).answers.slice(0, 1);
      return a('expiry', e.state === 'ok' ? 'good' : 'warn', f.domain + ' expires on ' + H.fmt(e.date) + '. That’s ' + (e.left === 0 ? 'today' : H.plural(e.left, 'day') + ' away') + '.', ['If auto-renew is on, it should renew by itself. We can’t see that from outside.'], ['Check that auto-renew is on and your card is current' + H.at(f) + '.', H.resellerNote(f)], 'domain-expiration-checker');
    },
    created: function (f, now) { if (!f.reg.created) return a('created', 'info', 'The registry doesn’t say when ' + f.domain + ' was registered.', []); var n = H.days(f.reg.created, now), y = Math.floor(n / 365.25); return a('created', 'info', f.domain + ' was registered on ' + H.fmt(f.reg.created) + '. That’s ' + (y ? 'about ' + H.plural(y, 'year') : H.plural(n, 'day')) + ' ago.', [f.reg.transferred ? 'It last moved to a different registrar on ' + H.fmt(f.reg.transferred) + '.' : null, 'If it was dropped and registered again, this is the newer date.']); },
    registrar: function (f) {
      var r = H.shortName(f.reg.registrar); if (!r) return R.diagnose(f, 'login').answers.slice(0, 1);
      if (f.reg.reseller) return a('registrar', 'info', f.domain + ' was sold by ' + f.reg.reseller + ', through ' + r + '.', ['Log in at ' + f.reg.reseller + ' to renew or move it, not at ' + r + '.'], [], 'who-hosts-my-domain');
      return a('registrar', 'info', f.domain + ' is registered ' + (H.resellerNote(f) ? 'through ' : 'at ') + r + '.', [H.resellerNote(f), 'That’s the company you renew it with. Your website and email can be with other companies.'], ['Not sure which company does what? Pick “Where do I log in?”'], 'who-hosts-my-domain');
    },
    available: function (f) { return a('available', 'info', 'No, ' + f.domain + ' is already registered.', [f.reg.created ? 'Someone has had it since ' + H.fmt(f.reg.created) + '.' : null, 'It can still be for sale. Only the owner can tell you.'], ['Visit ' + f.domain + ' and look for a “for sale” notice.', 'Pick “Reach a domain’s owner” to send them a message.'], 'contact-domain-owner'); },
    privacy: function (f) { var r = a('privacy', 'info', 'You can see exactly what’s public about ' + f.domain + ' with our WHOIS lookup.', [f.reg.org ? 'The public record we read names this organization: ' + f.reg.org + '.' : 'We didn’t find an organization name in the record we read.', 'Most registrars now hide personal details for free.'], ['Pick “WHOIS lookup” under More problems. If you see your own name, email or phone, turn on privacy' + H.at(f) + '.']); r.links = [{ text: 'Open ICANN Lookup', href: 'https://lookup.icann.org/en/lookup', main: true }]; return r; },
    worth: function () { return a('worth', 'info', 'We can’t tell you what a domain is worth.', ['A name is worth what someone will pay. Free “appraisals” are only guesses, and some are scams that lead to a fee.'], ['Look at NameBio for real past sales of similar names.', 'Never pay for an appraisal because a buyer asks for one. That’s a common scam.']); },
    price: function (f) { return a('price', 'info', 'We can’t see prices. Your registrar sets them' + (f.reg.registrar ? ', and yours is ' + H.shortName(f.reg.registrar) : '') + '.', [H.resellerNote(f), 'When you compare companies, look at the renewal price, not the first-year price.'], ['Sign in' + H.at(f) + ' and look for the renewal price.']); },
    subdomain: function (f) { return a('subdomain', 'info', 'Add a DNS record at ' + H.dnsWho(f) + ' to make a subdomain.', ['A subdomain, such as shop.' + f.domain + ', is free. You don’t register it.'], ['Ask the service you want it to open for a CNAME or an IP address.', 'At ' + H.dnsWho(f) + ', add that record. For the name, type only the first part, such as shop.', 'Pick “Did my change work yet?” and type the full name to see if it’s live.']); },
    ttl: function () { return a('ttl', 'info', 'Most DNS changes show up within a few hours. Nameserver changes can take up to 48.', ['Other services keep the old answer until its timer, called the TTL, runs out.'], ['To see if yours is live, pick “Did my change work yet?”, and choose what you changed.', 'Planning a change? Lower the TTL to 300 seconds a day before.'], 'did-my-dns-change-work'); },
    transfertime: function () { return a('transfertime', 'info', 'A transfer usually takes 5 to 7 days. Approving it at your old registrar can make it much quicker.', ['A domain normally has to be 60 days old, and 60 days past its last move.'], [], 'when-can-i-transfer-domain'); },
    authcode: function (f) { return a('authcode', 'info', 'Only your registrar can give you the transfer code' + (f.reg.registrar ? '. Yours is ' + H.shortName(f.reg.registrar) : '') + '.', [H.resellerNote(f), 'It’s also called an auth code or EPP code. It works like a password, so it’s never public.'], ['Sign in' + H.at(f) + ', unlock the domain, and ask for the code.', 'They have to give it to you within 5 days.'], H.registrarGuide(f.reg.registrar || '') || 'move-domain'); },
    sendmail: function (f) { var m = R.mailHost(f.dns.mx); return a('sendmail', 'info', 'If email won’t send at all, the cause is your mailbox or app, not your domain.', ['Your domain’s settings decide whether sent email is trusted. They don’t stop you from pressing Send.'], ['Try sending from the webmail page' + (m ? ' at ' + m.name : '') + '. If that works, your phone or email app needs its password or settings fixed.', 'If you get an error or a bounce, read it. It usually names the reason.', 'If it sends but nobody gets it, look at the results below.'], 'emails-going-to-spam'); }
  };
  // Answers that don't depend on the domain working.
  var GENERAL = /^(dispute|ttl|transfertime|worth|price|blacklist|bimi)$/;

  function direct(f, q, now) {
    var out = [], seen = {}, gone = f.reg.state === 'notfound' && !(f.dns.ns || []).length;
    q.asks.forEach(function (k) {
      var r;
      if (gone && k === 'available') r = a('available', 'good', f.domain + ' isn’t registered, so it looks available.', ['The registry has no record of it. A few names are held back or cost extra, so the final word comes when you try to register it.'], ['Register it at any registrar. Compare renewal prices, not just the first year.']);
      else if (gone && !GENERAL.test(k)) r = R.diagnose(f, 'all', now).answers.slice(0, 1);
      else if (NEEDS_REG.test(k) && f.reg.state !== 'ok' && k !== 'registrar' && k !== 'expiry') r = a(k, 'info', 'We can’t see the registration record for ' + f.domain + ', so we can’t answer that.', [f.reg.state === 'unsupported' ? 'The .' + f.tld + ' registry doesn’t publish it in a way we can read.' : 'The registry didn’t answer. Try again in a minute.'], ['Your account' + H.at(f) + ' will show it.']);
      else if (!NEEDS_REG.test(k) && !GENERAL.test(k) && !/^(privacy|authcode|available|sendmail)$/.test(k) && f.dns.state !== 'ok') r = f.dns.state === 'error' ? a(k, 'warn', 'The DNS lookup didn’t answer, so we can’t tell you that right now.', ['An ad blocker, work network or VPN can block it.'], ['Try again in a minute, or on your phone with Wi-Fi off.']) : R.diagnose(f, 'website', now).answers.slice(0, 1);
      else r = FACTS[k](f, now, q);
      [].concat(r).forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; out.push(x); } });
    });
    return out;
  }

  /* The whole reply: the direct answer first, then the wider check if one was asked for.
     picked = the visitor chose a problem button themselves. */
  function respond(f, q, problem, picked, now, o) {
    now = now || new Date();
    var res = R.diagnose(f, problem, now, o), first = direct(f, q, now), same = {};
    if (!first.length) { res.unsure = !!q.text && !q.known; if (res.unsure && !picked) res.answers = []; return res; }
    first.forEach(function (x) { same[x.id.replace('ask-', '')] = 1; same[x.id] = 1; same[x.title] = 1; });
    var more = picked || q.problem ? res.answers.filter(function (x) { return !same[x.id] && !same[x.title] && !same[x.id.split('-')[0]]; }) : [];
    res.answers = first.concat(more); res.direct = true;
    return res;
  }
  // Which kind of record a "did my change work" question is about.
  function changed(text) {
    var t = tidy(text), m = [['DMARC', /dmarc/], ['MX', /\bmx\b|email/], ['NS', /nameservers/], ['TXT', /\btxt\b|\bspf\b|verification/], ['CNAME', /cname|\bwww\b/], ['AAAA', /aaaa|ipv6/], ['A', /\ba record|\bip\b|host|website|site/]].filter(function (x) { return x[1].test(t); })[0];
    return m ? m[0] : null;
  }
  return { changed: changed, read: read, respond: respond, tidy: tidy, usual: USUAL };
});
