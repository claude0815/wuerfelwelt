// Lokaler HTTPS-Server zum Testen auf dem iPad im selben WLAN.
//
//   npm run serve            (Port 8443)
//   PORT=9000 npm run serve
//
// Safari erlaubt die Kamera nur über HTTPS. Dafür braucht der Server ein Zertifikat:
//   – Ist „mkcert“ installiert, wird damit ein Zertifikat erzeugt, dem das iPad vertraut,
//     sobald das mkcert-Stammzertifikat auf dem iPad installiert ist (siehe
//     docs/TESTEN-AUF-DEM-IPAD.md). Das ist der empfohlene Weg.
//   – Sonst wird mit openssl ein selbst signiertes Zertifikat erzeugt. Safari warnt dann
//     einmal („Diese Verbindung ist nicht privat“); über „Details einblenden → Website
//     besuchen“ geht es weiter.
// Die Zertifikate liegen in tools/certs/ (nicht im Repository).
//
// Ausgeliefert wird nur, was die App braucht: private/, node_modules/, tools/certs/ und
// versteckte Dateien sind gesperrt.

import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, staticHandler } from './lib/browser.mjs';

const PORT = Number(process.env.PORT || 8443);
const CERT_DIR = join(ROOT, 'tools', 'certs');
const CERT = join(CERT_DIR, 'cert.pem');
const KEY = join(CERT_DIR, 'key.pem');
const NAMEN = join(CERT_DIR, 'namen.txt');

function lanAdressen() {
  const ips = [];
  for (const liste of Object.values(networkInterfaces())) {
    for (const a of liste || []) {
      if (a.family === 'IPv4' && !a.internal) ips.push(a.address);
    }
  }
  return ips;
}

function hat(befehl) {
  try {
    execFileSync(befehl, ['-version'], { stdio: 'ignore' });
    return true;
  } catch (e) {
    return e.code !== 'ENOENT';
  }
}

function zertifikat(ips) {
  const namen = ['localhost', '127.0.0.1', ...ips];
  const schluessel = namen.join(' ');
  // Neu erzeugen, wenn sich die IP-Adresse geändert hat (anderes WLAN)
  if (existsSync(CERT) && existsSync(KEY) && existsSync(NAMEN) && readFileSync(NAMEN, 'utf8') === schluessel) {
    return { art: 'vorhanden' };
  }
  mkdirSync(CERT_DIR, { recursive: true });
  if (hat('mkcert')) {
    execFileSync('mkcert', ['-cert-file', CERT, '-key-file', KEY, ...namen], { stdio: 'inherit' });
    writeFileSync(NAMEN, schluessel);
    return { art: 'mkcert' };
  }
  if (hat('openssl')) {
    const san = namen.map((n) => (/^\d+\.\d+\.\d+\.\d+$/.test(n) ? `IP:${n}` : `DNS:${n}`)).join(',');
    try {
      execFileSync('openssl', [
        'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '365',
        '-keyout', KEY, '-out', CERT, '-subj', '/CN=WuerfelWelt lokal', '-addext', `subjectAltName=${san}`,
      ], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (e) {
      console.error('openssl konnte kein Zertifikat erzeugen:\n' + (e.stderr?.toString() || e.message));
      console.error('Bitte mkcert installieren (siehe docs/TESTEN-AUF-DEM-IPAD.md).');
      process.exit(1);
    }
    writeFileSync(NAMEN, schluessel);
    return { art: 'selbst signiert' };
  }
  console.error('Weder mkcert noch openssl gefunden. Bitte mkcert installieren (siehe docs/TESTEN-AUF-DEM-IPAD.md).');
  process.exit(1);
}

const ips = lanAdressen();
const { art } = zertifikat(ips);
const handler = staticHandler(ROOT, {
  sperren: ['/private/', '/node_modules/', '/tools/certs/'],
  onRequest: (req, status) => { if (status !== 200) console.log(`  ${status} ${req.url}`); },
});
const server = createServer({ cert: readFileSync(CERT), key: readFileSync(KEY) }, handler);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`WürfelWelt läuft (Zertifikat: ${art}). Auf dem iPad im selben WLAN öffnen:`);
  for (const ip of ips) console.log(`  https://${ip}:${PORT}/`);
  console.log(`  (am Rechner selbst: https://localhost:${PORT}/)`);
  console.log(`Mit Debug-Anzeige: Adresse + ?debug   ·   Beenden: Strg+C`);
});
