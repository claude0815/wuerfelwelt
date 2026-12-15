// Kamerazugriff mit verständlichen Fehlermeldungen.

export class KameraFehler extends Error {
  /** @param {'unsicher'|'nicht-unterstuetzt'|'verweigert'|'keine-kamera'|'belegt'|'unbekannt'} art */
  constructor(art, nachricht) {
    super(nachricht);
    this.art = art;
  }
}

/**
 * Startet die Rückkamera und verbindet sie mit dem Video-Element.
 * Muss nach einem Tippen aufgerufen werden (Benutzergeste).
 * @param {{fps?: number}} [optionen]  gewünschte Bildrate; 60 halbiert höchstens die Belichtungszeit
 *   (weniger Bewegungsunschärfe). Dafür wird 1280×720 angefordert; kann die Kamera es nicht,
 *   läuft sie wie gewohnt mit 30 Bildern/s.
 * @returns {Promise<MediaStream>}
 */
export async function starteKamera(video, { fps = 30 } = {}) {
  if (!window.isSecureContext) {
    throw new KameraFehler('unsicher', 'Die Kamera funktioniert nur, wenn die Seite über https:// geöffnet ist.');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new KameraFehler('nicht-unterstuetzt', 'Dieser Browser kann nicht auf die Kamera zugreifen.');
  }
  const normal = {
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 960 },
      frameRate: { ideal: Math.min(fps, 30) },
    },
  };
  let stream;
  if (fps > 30) {
    // Mehr als 30 Bilder/s gibt es auf iPad und iPhone meist nur im Breitformat (1280×720).
    // „min“ erzwingt das; kann die Kamera es nicht, geht es mit dem normalen Wunsch weiter.
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { min: Math.round(fps * 0.8), ideal: fps },
        },
      });
    } catch (e) {
      if (e.name !== 'OverconstrainedError' && e.name !== 'NotReadableError' && e.name !== 'AbortError') throw uebersetze(e);
    }
  }
  try {
    stream ??= await navigator.mediaDevices.getUserMedia(normal);
  } catch (e) {
    if (e.name === 'OverconstrainedError') {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }); } catch (e2) { throw uebersetze(e2); }
    } else {
      throw uebersetze(e);
    }
  }
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  if (!video.videoWidth) {
    await new Promise((ok) => video.addEventListener('loadedmetadata', ok, { once: true }));
  }
  return stream;
}

function uebersetze(e) {
  switch (e?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new KameraFehler('verweigert', 'Der Zugriff auf die Kamera wurde nicht erlaubt.');
    case 'NotFoundError':
    case 'OverconstrainedError':
      return new KameraFehler('keine-kamera', 'Es wurde keine Kamera gefunden.');
    case 'NotReadableError':
    case 'AbortError':
      return new KameraFehler('belegt', 'Die Kamera wird gerade von einer anderen App benutzt.');
    default:
      return new KameraFehler('unbekannt', 'Die Kamera konnte nicht gestartet werden. (' + (e?.message || e) + ')');
  }
}

export function stoppeKamera(stream) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function kameraLaeuft(stream) {
  return !!stream && stream.getVideoTracks().some((t) => t.readyState === 'live');
}
