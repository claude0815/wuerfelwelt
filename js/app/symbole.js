// Einfache Strichsymbole (24 × 24), eigene Zeichnungen. Farbe kommt aus der Schriftfarbe.

const pfade = {
  alle: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  biologie: '<path d="M5 19.5C4.5 11 9.5 5 20 4c-.6 10.5-6.5 15.6-15 15.5Z"/><path d="M5 19.5 14 10.5"/>',
  erdkunde: '<path d="M2.5 19.5 9 8.5l4 6.5 2.5-3.5 6 8Z"/><circle cx="17" cy="5.5" r="2"/>',
  physik: '<circle cx="12" cy="12" r="5.5"/><ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-22 12 12)"/>',
  geschichte: '<path d="M3 9.5 12 4l9 5.5Z"/><path d="M5.5 9.5v8.5M10 9.5v8.5M14 9.5v8.5M18.5 9.5v8.5M3 20.5h18"/>',
  wuerfel: '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7Z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>',
  raum: '<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><path d="M12 7.5 16 9.7v4.6L12 16.5l-4-2.2V9.7Z"/>',
  herunterladen: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  zurueck: '<path d="M15 5l-7 7 7 7"/>',
  suche: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  weiter: '<path d="M9 5l7 7-7 7"/>',
  schliessen: '<path d="M6 6l12 12M18 6 6 18"/>',
  kamera: '<path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h2.5l1.5-2.5h6L16.5 7H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5Z"/><circle cx="12" cy="12.5" r="3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  teilen: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M8.5 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5h-2"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 18.5v2M18.5 14h2"/>',
  drucken: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="7.5" rx="1.5"/><path d="M7 14h10v6.5H7Z"/>',
  einstellungen: '<path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="2.5"/><circle cx="10" cy="17" r="2.5"/>',
  offline: '<path d="M7 18.5A4.5 4.5 0 0 1 6.5 9.6 6 6 0 0 1 18 8.5a4.5 4.5 0 0 1-.5 10Z"/><path d="M12 10.5v6M9.5 14l2.5 2.5 2.5-2.5"/>',
  haken: '<path d="M5 12.5 10 17.5 19 7"/>',
  schichten: '<path d="M12 3.5 21 8l-9 4.5L3 8Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16 9 4.5 9-4.5"/>',
  bild: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.75"/><path d="m4 17.5 5-5 3.5 3.5 2.5-2.5 5 4.5"/>',
  'bild-aus': '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m4 17.5 5-5 3.5 3.5 2.5-2.5 5 4.5"/><path d="M3 3.5 21 20.5"/>',
  datei: '<path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5Z"/><path d="M13.5 3.5v5h5M12 17v-5.5M9.5 14 12 11.5l2.5 2.5"/>',
};

/** SVG-Symbol als HTML-Text. Dekorativ (aria-hidden), die Bedeutung steht immer auch als Text daneben. */
export function symbol(name, klasse = 'symbol') {
  return `<svg class="${klasse}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${pfade[name] || ''}</svg>`;
}
