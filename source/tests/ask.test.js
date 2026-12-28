// Real-life questions, typos included. Run: node --test source/tests/ask.test.js
// Each line: what someone types | the direct answer it should get first (- for none) | the check it should run (- for none)
const test = require('node:test'), assert = require('node:assert');
const A = require('../../website/assets/ask.js');
const LINES = `
where do I log in | - | where
i dont know where to log into my domain | - | where
where do i login to my website | - | where
who is my host | webhost | -
who do i call about my website | - | where
who do i call about my domain | - | where
i dont know who hosts my website | webhost | -
which company has my domain and which has my email | - | where
what login do i need to change my dns | - | where
i dont know if my hosting and domain are the same company | - | where
whats the difference between domain and hosting | - | where
where do i log in to renew my domain | - | where
how do i log into my email | - | where
cant log in to my registrar | - | login
where can i sign in to manage my hosting | - | where
who manages my domain | - | where
who runs my website | - | where
i dont know who my web host is | webhost | -
i have no idea where my website is hosted | webhost | -
where is my domain hosted | webhost | -
which account is my domain in | - | where
my web designer left and i dont know where to log in | - | where
who has my domain website and email | - | where
do I have a DKIM record? | dkim | -
do i have dkim | dkim | -
Do I have a DKMI record | dkim | -
is my dkim set up correctly | dkim | -
whats my dkim selector | dkim | -
check selector1 for dkim | dkim | -
is there an spf record on my domain | spf | -
do i have more than one spf record? | spf | -
spf permerror | spf | -
what's wrong with my SPF | spf | -
do I have DMARC? | dmarc | -
dmark record | dmarc | -
dmarc policy not enabled | dmarc | -
do I have spf, dkim and dmarc? | dkim | -
who is my registrar? | registrar | -
whos my registar | registrar | -
where is my domain registered | registrar | -
where did I buy this domain | registrar | -
what company is my domain with | registrar | -
who do I pay for my domain | registrar | -
who did i register my domain with | registrar | -
when does my domain expire? | expiry | -
when does it expier | expiry | -
expiration date | expiry | -
when do I need to renew | expiry | -
is my domain about to expire | expiry | -
how long until my domain runs out | expiry | -
when was my domain registered | created | -
how old is this domain | created | -
where is my email hosted? | mailhost | -
who hosts my email | mailhost | -
who is my email provider | mailhost | -
what are my mx records | mailhost | -
is my email with google or microsoft | mailhost | -
do i have email set up | mailhost | -
who hosts my website? | webhost | -
where is my website hosted | webhost | -
where's my site hosted | webhost | -
who is my web host | webhost | -
what is my ip address | ip | -
what IP does my domain point to | ip | -
where does my domain point | ip | -
what are my nameservers | nameservers | -
what name servers am I using | nameservers | -
where do I edit my DNS records | nameservers | -
where is my dns managed | nameservers | -
how do I add a TXT record | txt | -
do I have a google verification code | txt | -
show me all my dns records | records | -
what are my dns records | records | -
is my domain locked | lock | -
is my domain locked against transfer | lock | transfer
what does clientTransferProhibited mean | lock | -
what is client hold | status | -
is my ssl certificate valid | ssl | -
when does my SSL certificate expire | ssl | -
do I have https | ssl | -
is my site secure | ssl | -
is dnssec on | dnssec | -
is this domain available? | available | -
is this domain taken | available | -
is my personal information public | privacy | -
whois | - | whois
whois lookup | - | whois
look up the whois for this domain | - | whois
show me the registration details | - | whois
can i see the whois record | - | whois
is my address showing in whois | privacy | -
rdap lookup | - | whois
do I have whois privacy | privacy | -
how much is my domain worth | worth | -
how much does it cost to renew | price | -
how do I make a subdomain | subdomain | -
how long does dns take to update | ttl | -
how long does a domain transfer take | transfertime | transfer
am i on a blacklist | blacklist | -
does my domain have ipv6 | ipv6 | -
does www have a cname | cname | -
how do I get my auth code | authcode | transfer
I need the EPP code | authcode | transfer
my emails go to junk | - | spam
why are my emails going to spam? | - | spam
emails i send end up in peoples spam folder | - | spam
my emails are bouncing | - | spam
customers aren't getting my emails they get rejected | - | spam
someone is sending emails pretending to be me | - | spam
I'm not getting any emails | - | noemail
my email stopped working | - | noemail
no email arriving since yesterday | - | noemail
i cant recieve emails | - | noemail
email is down | - | noemail
i can't send emails | sendmail | spam
site is down | - | website
my website isn't working | - | website
my websit wont load | - | website
website is not loading | - | website
DNS_PROBE_FINISHED_NXDOMAIN | - | website
this site can't be reached | - | website
my site shows a parked page | - | website
why does my site say coming soon | - | website
is my website up | - | website
I moved my site and now my email is gone | - | noemail
forgot to renew | - | expired
my domain expired can I get it back | - | expired
my domain has expired | - | expired
how do I get my domain back | - | expired
can I transfer my domain? | - | transfer
I want to move my domain to cloudflare | - | transfer
how do i leave godaddy | - | transfer
can I tranfer my domain away | - | transfer
switch registrars | - | transfer
did my DNS change work | - | change
i changed my nameservers yesterday and nothing happened | - | change
I updated my A record but it still shows the old site | - | change
how do i connect my domain to shopify | - | connect
connect to wix | - | connect
point my domain to squarespace | - | connect
set up google workspace | - | connect
my site says not secure | ssl | secure
certificate error | ssl | secure
www doesn't work | - | www
my site only works with www | - | www
my site was hacked | - | hacked
my website redirects to a strange site | - | hacked
i got a letter saying my domain expires is it a scam | - | letter
is this invoice real, it looks fake | - | letter
I can't log in to my domain account | - | login
i forgot my password | - | login
my web designer registered it and I lost access | - | login
who owns this domain | - | owner
how do I contact the owner | - | owner
I want to buy this domain from the owner | - | owner
is anything wrong with my domain? | - | all
check everything | - | all
is my domain set up correctly | - | all
hello | - | -
what's the weather tomorrow | - | -
asdf qwerty | - | -
can you help me | - | -
who's hosting my emails | mailhost | -
which company handles my mail | mailhost | -
does my domain have an MX record | mailhost | -
is my mail on office 365 | mailhost | -
is there a dmarc policy | dmarc | -
is my email authentication set up | spf | -
do I have a dkim signature for mailchimp | dkim | -
does k2._domainkey exist | dkim | -
what does SPF softfail mean | spf | -
too many dns lookups | spf | -
when is my renewal due | expiry | -
what day does it run out | expiry | -
did my domain auto renew | expiry | -
what registrar am I with | registrar | -
is my domain at godaddy | registrar | -
who sold me this domain | registrar | -
what date was this domain created | created | -
what server is my website on | webhost | -
which hosting company am i using | webhost | -
what is my A record | ip | -
does my domain point to the right server | ip | -
who controls my DNS | nameservers | -
where are my dns settings | nameservers | -
how do I change my nameservers | nameservers | -
are my nameservers correct | nameservers | -
can someone steal my domain | lock | -
is my domain protected | lock | -
is transfer lock on | lock | transfer
do I need an SSL certificate | ssl | -
why is there no padlock | ssl | secure
can I buy example.com | available | -
is anyone using this domain | available | -
can people see my address | privacy | -
what can I sell my domain for | worth | -
why was my domain suspended | status | -
how long does propagation take | ttl | -
how soon can I transfer | transfertime | transfer
email goes to spam in gmail | - | spam
gmail marks my messages as spam | - | spam
people say my emails go to there junk folder | - | spam
clients never get my emails | - | spam
nobody receives my emails | - | spam
my contact form emails dont arrive | - | noemail
mail not coming through | - | noemail
emails to me bounce back | - | spam
inbox is empty and people say they emailed me | - | noemail
my page is blank | - | website
my store is offline | - | website
the domain doesn't open | - | website
nothing loads when I type my domain | - | website
error 502 | - | website
site keeps timing out | - | website
it was working yesterday and now it's not | - | website
renewed my domain but its still down | - | website
i forgot to pay for my domain | - | expired
the domain lapsed last week | - | expired
moving my domain to another company | - | transfer
how to transfer domain from godaddy to namecheap | - | transfer
has my new mx record gone live | - | change
is my change live yet | - | change
i just switched hosting and see the old website | - | change
how to use my domain with squarespace | - | connect
link domain to shopify store | - | connect
browser says connection is not private | ssl | secure
NET::ERR_CERT_DATE_INVALID | ssl | secure
example.com works but www.example.com does not | - | www
google says my site is dangerous | - | hacked
weird pop ups on my website | - | hacked
i received a bill in the mail for my domain | - | letter
is this renewal notice real | - | letter
domain is in my ex employees name | - | login
don't remember where I registered | - | login
who is behind this website | - | owner
how can I make the owner an offer | - | owner
is my domain healthy | - | all
what is wrong with my domain | - | all
why | - | -
how do I bake bread | - | -
what's the best domain registrar | - | -
could you tell me if DKIM is turned on | dkim | -
no dkim found, why? | dkim | -
i need my spf fixed | spf | -
mxtoolbox says dmarc quarantine/reject policy not enabled | dmarc | -
my domain name renewal date please | expiry | -
how many days left on my domain | expiry | -
domain expiry | expiry | -
which registrar | registrar | -
godaddy or namecheap which one do i have | registrar | -
where's my domain name registered at | registrar | -
where do I log in to manage my domain | - | where
registrar? | registrar | -
who is hosting this | webhost | -
website hosting company? | webhost | -
where does my email go | mailhost | -
what email service am i on | mailhost | -
mx | mailhost | -
nameservers | nameservers | -
where can i change dns | nameservers | -
is cloudflare managing my dns | nameservers | -
A record | ip | -
what is my websites IP | ip | -
does the ssl cover www | ssl | -
is my certificate expired | ssl | -
how do i know if a domain is free | available | -
can I still buy it | available | -
is my name showing in whois | privacy | -
is my domain on a blocklist | blacklist | -
the mail i send gets marked as junk | - | spam
my newsletters land in spam | - | spam
gmail is rejecting my email | - | spam
customers say they never got my invoice email | - | spam
haven't gotten an email in days | - | noemail
people cant email me | - | noemail
email broken | - | noemail
website down!!! | - | website
site wont open | - | website
my homepage gives a 404 | - | website
page not found | - | website
why cant i see my website | - | website
its showing a godaddy page instead of my website | - | website
domain ran out how do i get it back | - | expired
card declined and now domain expired | - | expired
want to switch to another registrar | - | transfer
i need to unlock my domain so i can move it | - | transfer
changed dns 3 hours ago still nothing | - | change
updated nameservers how long til it works | - | change
is it propagated yet | ttl | change
I bought a domain and have a wix site how do i put them together | - | connect
add my domain to microsoft 365 | - | connect
chrome says your connection is not private | ssl | secure
says not secure next to my address | ssl | secure
only www works | - | www
site goes to a casino page | - | hacked
clicked my site and it went to some spam page | - | hacked
domain registry of america letter | - | letter
got an email saying i have to pay for my domain or lose it | - | letter
cant get into my account | - | login
previous owner of the business has the login | - | login
someone else has the domain i want | - | owner
how do i get in touch with whoever has this name | - | owner
does everything look ok | - | all
lol | - | -
what time is it | - | -
is dkim enabled for this domain? | dkim | -
Does my domain use DKIM signing | dkim | -
add dkim | dkim | -
which spf should i use | spf | -
v=spf1 is that right | spf | -
what's my dmarc set to | dmarc | -
do i need dmarc | dmarc | -
when will i lose my domain | expiry | -
renewal date? | expiry | -
is it renewed | expiry | -
how long have i owned this domain | created | -
name of registrar | registrar | -
who sells my domain | registrar | -
is my domain with network solutions | registrar | -
where's the site hosted | webhost | -
what host am i using for my website | webhost | -
do i use gmail for business on this domain | mailhost | -
where are the emails going | mailhost | -
which mail server is used | mailhost | -
what dns provider do i have | nameservers | -
list dns | records | -
ip adress | ip | -
is ssl installed | ssl | -
has my certificate run out | ssl | -
is this name taken | available | -
hide my address from whois | privacy | -
what's the price to renew | price | -
what does pendingDelete mean | - | expired
email lands in the junk folder at outlook | - | spam
why is hotmail blocking me | - | spam
im not getting mail from customers | - | noemail
emails not showing up | - | noemail
stopped getting emails after moving website | - | noemail
site offline since this morning | - | website
my wordpress site is broken | - | website
i get an error when i open my website | - | website
the site is really slow | - | -
can i still renew it, it expired 2 weeks ago | - | expired
how do i take my domain to another company | - | transfer
transfer to squarespace | - | transfer
can i move this domain now | - | transfer
i added the txt record is it there yet | - | change
when will my nameserver change finish | ttl | -
hook my domain up to my shopify | - | connect
ssl not working | ssl | secure
site has a red warning about security | - | hacked
www version is not loading | - | www
my wordpress was hacked and shows ads | - | hacked
should i pay this renewal letter | - | letter
the guy who built my website wont give me the domain | dispute | -
lost password for my registrar | - | login
i want to make an offer on a domain | - | owner
contact info for the domain owner | - | owner
run all checks | - | all
is my domain ok | - | all
thanks | - | -
the employee who managed our domain left the company | - | login
account is under a former employee and i need to renew | - | login
the person who used to manage our domain no longer works here | - | login
my redirect says not secure | forward | secure
domain forwarding https not working | forward | secure
why is my website showing not secure | ssl | secure
how do i put ssl on my site | ssl | -
my transfer got cancelled | - | transfer
domain ownership dispute | dispute | -
my old web company is holding my domain hostage | dispute | -
someone registered my trademark as a domain | dispute | -
can i sue for my domain | dispute | -
Is there DKIM on this? | dkim | -
do i hav a dkim recrod | dkim | -
has dkim been setup | dkim | -
can you check spf for me | spf | -
dmarc? | dmarc | -
is my domain still active | - | -
who's the domain provider | registrar | -
what company has my domain | registrar | -
what date does my domain end | expiry | -
which company do we use for email | mailhost | -
which server hosts our site | webhost | -
do we have an ssl cert | ssl | -
email not arriving at outlook | - | noemail
our emails keep getting flagged | - | spam
website gone | - | website
website shows someone else's page | - | website
can't access my website | - | website
domain not resolving | - | website
domain expired yesterday, website is down | - | expired
moving to namecheap from godaddy | - | transfer
get my domain out of wix | - | transfer
is the new ip live | - | change
use my domain for my shopify shop | - | connect
is this email about my domain legit | - | letter
can't remember which account my domain is in | - | where
who does this domain belong to | - | owner
test my domain | - | all
`.trim().split('\n').map(l => l.split('|').map(s => s.trim()));
const miss = LINES.map(([t, ask, prob]) => { const r = A.read(t); return [t, r.asks[0] || '-', r.problem || '-', ask, prob, r]; });
test('understands ' + LINES.length + ' real questions', () => {
  const wrong = miss.filter(m => m[1] !== m[3] || m[2] !== m[4]).map(m => `${m[0]}  got ${m[5].asks.join('+') || '-'} / ${m[2]}, want ${m[3]} / ${m[4]}`);
  assert.deepEqual(wrong, []);
});

const now = new Date('2026-12-28T12:00:00Z'), ago = n => new Date(now - n * 864e5).toISOString();
function facts(reg = {}, dns = {}) {
  return { domain: 'example.com', tld: 'com', web: {}, spread: { type: 'A', name: 'example.com', services: [{ name: 'Google', ok: true, values: ['93.184.216.34'], ttl: 60 }] },
    reg: { state: 'ok', registrar: 'GoDaddy.com, LLC', status: ['client transfer prohibited'], created: ago(2000), expires: ago(-200), ns: ['ns1.domaincontrol.com'], dnssec: false, ...reg },
    dns: { state: 'ok', ns: ['ns1.domaincontrol.com'], a: ['93.184.216.34'], aaaa: [], www: ['93.184.216.34'], mx: [{ pri: 1, host: 'smtp.google.com', resolves: true }], txt: ['v=spf1 include:_spf.google.com ~all'], dmarc: ['v=DMARC1; p=none; rua=mailto:a@example.com'], dkim: ['google'], dkimZone: 'some', spfLookups: 4, spfDomains: ['_spf.google.com'], ...dns } };
}
const reply = (text, f = facts(), picked) => { const q = A.read(text); return A.respond(f, q, picked || q.problem || 'all', !!picked, now, {}); };
const first = (text, f) => reply(text, f).answers[0];
test('a direct question gets its direct answer first', () => {
  assert.match(first('do I have a DKIM record?').title, /^Yes, example.com has a DKIM key: google/);
  assert.match(first('do I have a DKIM record?', facts({}, { dkim: [], dkimZone: 'none' })).title, /don’t have a DKIM key/);
  assert.match(first('who is my registrar').title, /registered at GoDaddy/);
  assert.match(first('when does it expire').title, /^example.com expires on July 16, 2027. That’s 200 days away/);
  assert.match(first('where is my email hosted').title, /goes to Google Workspace/);
  assert.match(first('is it available', facts({ state: 'notfound' }, { state: 'nxdomain', ns: [], a: [], mx: [], txt: [], dmarc: [] })).title, /isn’t registered/);
  assert.equal(reply('who is my registrar').answers.length, 1);
});
test('never says there is no DKIM when it only failed to guess the name', () => {
  for (const dkimZone of ['some', 'unknown', undefined]) for (const mx of [[], [{ pri: 1, host: 'smtp.google.com' }], [{ pri: 1, host: 'mail.other.net' }]]) {
    const a = first('do I have dkim', facts({}, { dkim: [], dkimZone, mx }));
    assert.doesNotMatch(a.title, /don’t have|no DKIM/i); assert.match(a.body.join(' '), /common ones/); assert.ok(a.selector);
  }
});
test('reads a DKIM selector out of the question', () => {
  for (const [t, s] of [['is k2._domainkey there', 'k2'], ['DKIM selector is s1024', 's1024'], ['check selector1 for dkim', 'selector1'], ['whats my dkim selector', null], ['does dkim selector mxvault work', 'mxvault']]) assert.equal(A.read(t).selector, s, t);
});
test('says so when it does not understand, and offers choices it does understand', () => {
  const r = reply('hello there'); assert.ok(r.unsure); assert.equal(r.answers.length, 0);
  assert.ok(!reply('hello there', facts(), 'spam').answers[0].id.startsWith('ask-'));
  for (const t of ['hello', 'email', 'website colour', 'server room', 'money', 'buy shoes', 'dog']) for (const o of A.read(t).options) assert.ok(A.read(o).known, o);
  for (const o of A.usual) assert.ok(A.read(o).known, o);
});
test('every direct answer works on healthy, broken and missing domains', () => {
  const none = { ns: [], a: [], aaaa: [], www: [], mx: [], txt: [], dmarc: [], dkim: [], spfLookups: null, spfDomains: [] };
  const all = [facts(), facts({}, none), facts({ state: 'error', registrar: undefined, status: undefined, created: undefined, expires: undefined }), facts({}, { ...none, state: 'error' }), facts({ state: 'notfound' }, { ...none, state: 'nxdomain' }), facts({}, { ...none, state: 'servfail' }), facts({ state: 'unsupported' }, none), facts({ status: ['redemption period'], expires: ago(40) }, { ...none, state: 'nxdomain' }), facts({ registrar: 'eNom, LLC', expires: ago(20) })];
  for (const f of all) for (const [t] of LINES) { const r = reply(t, f); for (const a of r.answers) { assert.ok(a.title && Array.isArray(a.steps) && Array.isArray(a.body), t); assert.doesNotMatch(JSON.stringify(a), /undefined|\bnull\b(?!})(?!,"text)|NaN|Invalid Date|\[object/, t); } if (A.read(t).known) assert.ok(r.answers.length, t); }
});
