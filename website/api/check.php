<?php
/* help.domains: the two lookups a browser can't do itself.
     check.php?site=example.com   is the website answering, and is its certificate good?
     check.php?rdap=example.shop  registration record, for registries that block browsers
     check.php?registrar=example.com  the registrar's fuller record, when a browser can't get it
   Needs PHP 7.4+ with curl. Without this file the site still works, with less detail. */
declare(strict_types=1);

const PER_WINDOW = 40;        // checks allowed per visitor...
const WINDOW = 600;           // ...in this many seconds
const CACHE_SITE = 60;
const CACHE_RDAP = 600;
const CACHE_IANA = 604800;
const MAX_BODY = 65536;
const AGENT = 'Mozilla/5.0 (compatible; help.domains checkup)';

// Registries that work but aren't in IANA's public list. Keep in step with RDAP_EXTRA in assets/app.js.
const RDAP_EXTRA = [
    'io' => 'https://rdap.identitydigital.services/rdap/',
    'me' => 'https://rdap.identitydigital.services/rdap/',
    'us' => 'https://rdap.nic.us/',
    'co' => 'https://rdap.registry.co/co/',
    'ch' => 'https://rdap.nic.ch/',
    'de' => 'https://rdap.denic.de/',
];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $data): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function store(): string
{
    $dir = sys_get_temp_dir() . '/helpdomains-' . substr(hash('sha256', __DIR__), 0, 10);
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    return $dir;
}

function cached(string $key, int $ttl, callable $make): ?array
{
    $file = store() . '/c-' . hash('sha256', $key);
    if (is_file($file) && time() - filemtime($file) < $ttl) {
        $old = json_decode((string) file_get_contents($file), true);
        if (is_array($old)) return $old;
    }
    $new = $make();
    if ($new !== null) @file_put_contents($file, json_encode($new, JSON_INVALID_UTF8_SUBSTITUTE), LOCK_EX);
    if (random_int(1, 200) === 1) sweep();
    return $new;
}

function sweep(): void
{
    foreach (glob(store() . '/*') ?: [] as $f) {
        if (time() - filemtime($f) > CACHE_IANA) @unlink($f);
    }
}

/* Visitor addresses are hashed with the time window, so the files don't hold them. */
function limit(): void
{
    $slot = intdiv(time(), WINDOW);
    $file = store() . '/r-' . hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . $slot);
    $h = @fopen($file, 'c+');
    if (!$h) return;
    flock($h, LOCK_EX);
    $n = (int) stream_get_contents($h) + 1;
    ftruncate($h, 0);
    rewind($h);
    fwrite($h, (string) $n);
    fclose($h);
    if ($n > PER_WINDOW) out(429, ['ok' => false, 'error' => 'too-many']);
}

function domainArg(string $v): string
{
    $v = strtolower(trim($v));
    if (strlen($v) > 253 || !preg_match('/^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/', $v)) {
        out(400, ['ok' => false, 'error' => 'bad-domain']);
    }
    return $v;
}

/* Only public addresses. This keeps the checker from being used to poke at private servers. */
function publicIp(string $ip): bool
{
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return false;
    if (strpos($ip, ':') !== false) {
        $b = inet_pton($ip);
        return (ord($b[0]) & 0xe0) === 0x20 && substr($b, 0, 2) !== "\x20\x02" && substr($b, 0, 4) !== "\x20\x01\x00\x00";
    }
    $n = ip2long($ip);
    foreach ([['100.64.0.0', 10], ['192.0.0.0', 24], ['198.18.0.0', 15], ['224.0.0.0', 4]] as [$net, $bits]) {
        $mask = -1 << (32 - $bits);
        if (($n & $mask) === (ip2long($net) & $mask)) return false;
    }
    return true;
}

function resolveHost(string $host): array
{
    $ips = gethostbynamel($host) ?: [];
    if (!$ips) {
        foreach (@dns_get_record($host, DNS_AAAA) ?: [] as $r) $ips[] = $r['ipv6'];
    }
    if (!$ips) return ['', 'dns'];
    foreach ($ips as $ip) if (!publicIp($ip)) return ['', 'private'];
    return [$ips[0], ''];
}

/* One request, no redirects followed by curl. The address is pinned to the one we vetted. */
function request(string $url, bool $verify = true): array
{
    $p = parse_url($url);
    $scheme = strtolower($p['scheme'] ?? '');
    $host = strtolower(rtrim($p['host'] ?? '', '.'));
    if (!in_array($scheme, ['http', 'https'], true) || $host === '' || filter_var(trim($host, '[]'), FILTER_VALIDATE_IP) || isset($p['user'])) return ['error' => 'badurl'];
    $port = $scheme === 'https' ? 443 : 80;
    if (isset($p['port']) && $p['port'] !== $port) return ['error' => 'badurl'];
    [$ip, $err] = resolveHost($host);
    if ($err) return ['error' => $err];

    $body = '';
    $location = '';
    $c = curl_init($url);
    curl_setopt_array($c, [
        CURLOPT_RESOLVE => ["$host:$port:" . (strpos($ip, ':') !== false ? "[$ip]" : $ip)],
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_PROXY => '',
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_USERAGENT => AGENT,
        CURLOPT_ENCODING => '',
        CURLOPT_HTTPHEADER => ['Accept: text/html,application/rdap+json;q=0.9,*/*;q=0.8'],
        CURLOPT_CERTINFO => true,
        CURLOPT_SSL_VERIFYPEER => $verify,
        CURLOPT_SSL_VERIFYHOST => $verify ? 2 : 0,
        CURLOPT_HEADERFUNCTION => function ($c, $line) use (&$location) {
            if (stripos($line, 'location:') === 0) $location = trim(substr($line, 9));
            return strlen($line);
        },
        CURLOPT_WRITEFUNCTION => function ($c, $data) use (&$body) {
            $body .= $data;
            return strlen($body) > MAX_BODY ? 0 : strlen($data); // enough read: stop the download
        },
    ]);
    curl_exec($c);
    $no = curl_errno($c);
    $status = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    $info = curl_getinfo($c, CURLINFO_CERTINFO)[0] ?? [];
    $cert = $info['Expire date'] ?? null;
    preg_match_all('/DNS:([a-z0-9*._-]+)/i', $info['X509v3 Subject Alternative Name'] ?? '', $names);
    unset($c);
    $r = ['status' => $status, 'location' => $location, 'body' => $body, 'certExpires' => $cert ? gmdate('c', (int) strtotime($cert)) : null, 'certNames' => array_slice(array_map('strtolower', $names[1]), 0, 4)];
    if ($no && !($no === CURLE_WRITE_ERROR && $status)) {
        $r['error'] = in_array($no, [51, 60], true) ? 'cert' : ($no === 28 ? 'timeout' : ($no === 35 ? 'tls' : 'connect'));
    }
    return $r;
}

function follow(string $url): array
{
    for ($i = 0; $i < 5; $i++) {
        $r = request($url);
        if (!empty($r['error']) || $r['status'] < 300 || $r['status'] >= 400 || $r['location'] === '') break;
        $next = $r['location'];
        if (strpos($next, '//') === 0) $next = parse_url($url, PHP_URL_SCHEME) . ':' . $next;
        elseif (!preg_match('#^https?://#i', $next)) {
            $next = parse_url($url, PHP_URL_SCHEME) . '://' . parse_url($url, PHP_URL_HOST) . '/' . ltrim($next, '/');
        }
        $url = $next;
    }
    return $r + ['url' => $url];
}

function flag(string $body): ?string
{
    $t = strtolower(substr($body, 0, MAX_BODY));
    $spam = 0;
    foreach (['viagra', 'cialis', 'slot gacor', 'judi online', 'situs slot', 'togel', 'online casino', 'payday loans', 'replica watches'] as $w) $spam += strpos($t, $w) !== false ? 1 : 0;
    if ($spam >= 3 || preg_match('/<title>[^<]*(hacked by|defaced by|0wned by)|<h1[^>]*>[^<]*hacked by/', $t)) return 'hacked';
    if (preg_match('/error establishing a database connection/', $t)) return 'database';
    if (preg_match('/<title>[^<]*(account|site|website)[^<]*suspended|this account has been suspended|suspendedpage\.cgi/', $t)) return 'suspended';
    if (preg_match('/<title>[^<]*(parked|coming soon|domain (is )?for sale|default web ?page|welcome to nginx|apache2 [a-z]* ?default|index of \/)|this domain (is|has been) (parked|registered at)|sedoparking|parkingcrew|bodis\.com|buy this domain/', $t)) return 'parked';
    return null;
}

function tidy(array $r): array
{
    $err = $r['error'] ?? null;
    return array_filter([
        'status' => $err ? null : $r['status'],
        'error' => $err,
        'certExpires' => $r['certExpires'] ?? null,
        'flag' => $err ? null : flag($r['body'] ?? ''),
        'host' => $err || empty($r['url']) ? null : strtolower((string) parse_url($r['url'], PHP_URL_HOST)),
    ], fn($v) => $v !== null);
}

function site(string $d): array
{
    $first = request("https://$d/");
    $cert = $first['certExpires'] ?? null;
    if (empty($first['error']) && $first['status'] >= 300 && $first['status'] < 400) {
        $https = follow("https://$d/");
        $https['certExpires'] = $cert;
        // A redirect that lands on a broken certificate is still this site's visitors' problem.
    } else {
        $https = $first;
    }
    $h = tidy($https);
    if (($h['error'] ?? '') === 'cert') {
        $peek = request("https://$d/", false);           // only to read the certificate's date
        $exp = $peek['certExpires'] ?? null;
        if ($exp) $h['certExpires'] = $exp;
        $h['certExpired'] = $exp && strtotime($exp) < time();
        if (!empty($peek['certNames'])) $h['certNames'] = $peek['certNames'];
    }
    $plain = follow("http://$d/");
    $http = tidy($plain);
    if (empty($plain['error'])) $http['toHttps'] = strpos(strtolower($plain['url']), 'https://') === 0;
    $www = tidy(request("https://www.$d/"));
    unset($www['flag']);
    return ['ok' => true, 'https' => $h, 'http' => $http, 'www' => $www];
}

function rdap(string $d, bool $registrar = false): ?array
{
    $tld = substr($d, strrpos($d, '.') + 1);
    $base = RDAP_EXTRA[$tld] ?? null;
    if (!$base) {
        $map = cached('iana', CACHE_IANA, function () {
            $c = curl_init('https://data.iana.org/rdap/dns.json');
            curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_USERAGENT => AGENT]);
            $j = json_decode((string) curl_exec($c), true);
            unset($c);
            if (empty($j['services'])) return null;
            $m = [];
            foreach ($j['services'] as [$tlds, $urls]) foreach ($tlds as $t) $m[$t] = $urls[0];
            return $m;
        });
        $base = $map[$tld] ?? null;
        if ($map === null) return null;
    }
    if (!$base || strpos($base, 'https://') !== 0) return ['ok' => true, 'state' => 'unsupported'];
    $r = follow(rtrim($base, '/') . '/domain/' . $d);
    if (!empty($r['error'])) return null;
    if ($r['status'] === 404) return ['ok' => true, 'state' => 'notfound'];
    $j = json_decode($r['body'], true);
    if ($r['status'] !== 200 || !is_array($j)) return null;
    if ($registrar) {
        // The address comes from the registry's own record, never from the visitor.
        $next = null;
        foreach ($j['links'] ?? [] as $l) {
            if (($l['rel'] ?? '') === 'related' && strpos($l['type'] ?? 'rdap', 'rdap') !== false && stripos($l['href'] ?? '', 'https://') === 0) $next = $l['href'];
        }
        if (!$next) return ['ok' => true, 'state' => 'unsupported'];
        $r = follow($next);
        $j = empty($r['error']) && $r['status'] === 200 ? json_decode($r['body'], true) : null;
        if (!is_array($j)) return null;
    }
    // Pass on only what the checkup uses.
    return ['ok' => true, 'state' => 'ok', 'record' => array_intersect_key($j, array_flip(['status', 'events', 'entities', 'nameservers', 'secureDNS', 'links']))];
}

if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') out(403, ['ok' => false, 'error' => 'other-site']);
if (!function_exists('curl_init')) out(501, ['ok' => false, 'error' => 'no-curl']);

if (isset($_GET['site']) && is_string($_GET['site'])) {
    $d = domainArg($_GET['site']);
    limit();
    out(200, cached("site|$d", CACHE_SITE, fn() => site($d)));
}
if (isset($_GET['rdap']) && is_string($_GET['rdap'])) {
    $d = domainArg($_GET['rdap']);
    limit();
    out(200, cached("rdap|$d", CACHE_RDAP, fn() => rdap($d)) ?? ['ok' => false, 'error' => 'no-answer']);
}
if (isset($_GET['registrar']) && is_string($_GET['registrar'])) {
    $d = domainArg($_GET['registrar']);
    limit();
    out(200, cached("registrar|$d", CACHE_RDAP, fn() => rdap($d, true)) ?? ['ok' => false, 'error' => 'no-answer']);
}
out(400, ['ok' => false, 'error' => 'bad-request']);
