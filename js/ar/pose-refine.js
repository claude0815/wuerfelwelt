// Robuste Lageschätzung (Levenberg-Marquardt) für bekannte 3D-Punkte und ihre Bildpositionen.
//
// Ersetzt MindARs „refineEstimate“ beim Verfolgen: Dessen Verfahren hört in flachen
// Fehlertälern zu früh auf (bei kleinen, fast frontalen Seiten bleibt die Lage dann bis zu
// 10° daneben stehen) und nimmt im letzten Schritt fast jede Lage an, zu der wenige Punkte
// passen. Diese Fassung rechnet direkt im Hauptthread (wenige Dutzend Punkte → unter 1 ms),
// kann daher mehrere Startlagen vergleichen und auch räumliche Punkte (ganzer Würfel) einpassen.
//
// Lage = Modelview-Transform im Format von MindAR: 3×4-Matrix [R | t], die Markerkoordinaten
// (x nach rechts, y nach unten, in Pixeln des Bildziels) in Kamerakoordinaten abbildet
// (z zeigt von der Kamera weg). Projektion: u = fx·X/Z + cx, v = fy·Y/Z + cy.

const HUBER = 2.0; // Pixel: bis hierhin quadratischer, darüber linearer Fehler (Ausreißer zählen weniger)

function rodrigues(wx, wy, wz) {
  const th = Math.hypot(wx, wy, wz);
  if (th < 1e-12) return [[1, -wz, wy], [wz, 1, -wx], [-wy, wx, 1]];
  const kx = wx / th, ky = wy / th, kz = wz / th;
  const c = Math.cos(th), s = Math.sin(th), v = 1 - c;
  return [
    [c + kx * kx * v, kx * ky * v - kz * s, kx * kz * v + ky * s],
    [ky * kx * v + kz * s, c + ky * ky * v, ky * kz * v - kx * s],
    [kz * kx * v - ky * s, kz * ky * v + kx * s, c + kz * kz * v],
  ];
}

function mul3(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
  return C;
}

/** Löst das 6×6-Gleichungssystem A·x = b (Gauß mit Pivotsuche); A und b werden verändert. */
function loese6(A, b) {
  const n = 6;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-15) return null;
    if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; [b[p], b[c]] = [b[c], b[p]]; }
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

/**
 * Passt die Lage an die Punktpaare an.
 * @param {number[][]} K   Kameramatrix 3×3
 * @param {number[][]} mvt Startlage (3×4)
 * @param {{x:number,y:number,z?:number}[]} welt  Markerkoordinaten
 * @param {{x:number,y:number}[]} bild             Bildkoordinaten (Pixel)
 * @returns {{mvt:number[][], kosten:number}|null} kosten = mittlerer robuster Fehler
 */
export function verfeinereLage(K, mvt, welt, bild, { iterationen = 12 } = {}) {
  const n = welt.length;
  if (n < 4) return null;
  const fx = K[0][0], fy = K[1][1], cx = K[0][2], cy = K[1][2];

  // Gedreht wird um den Schwerpunkt der Punkte (gute Kondition): P = R·(X − S) + T
  let sx = 0, sy = 0, sz = 0;
  for (const w of welt) { sx += w.x; sy += w.y; sz += w.z || 0; }
  sx /= n; sy /= n; sz /= n;
  const Xs = welt.map((w) => [w.x - sx, w.y - sy, (w.z || 0) - sz]);

  let R = [mvt[0].slice(0, 3), mvt[1].slice(0, 3), mvt[2].slice(0, 3)];
  let T = [0, 1, 2].map((r) => R[r][0] * sx + R[r][1] * sy + R[r][2] * sz + mvt[r][3]);

  const kostenVon = (R, T) => {
    let k = 0;
    for (let i = 0; i < n; i++) {
      const X = Xs[i];
      const Pz = R[2][0] * X[0] + R[2][1] * X[1] + R[2][2] * X[2] + T[2];
      if (Pz <= 1e-6) return Infinity;
      const Px = R[0][0] * X[0] + R[0][1] * X[1] + R[0][2] * X[2] + T[0];
      const Py = R[1][0] * X[0] + R[1][1] * X[1] + R[1][2] * X[2] + T[1];
      const e = Math.hypot(fx * Px / Pz + cx - bild[i].x, fy * Py / Pz + cy - bild[i].y);
      k += e < HUBER ? 0.5 * e * e : HUBER * (e - 0.5 * HUBER);
    }
    return k / n;
  };

  let kosten = kostenVon(R, T);
  if (!Number.isFinite(kosten)) return null;
  let lambda = 1e-3;
  const H = Array.from({ length: 6 }, () => new Array(6).fill(0));
  const g = new Array(6).fill(0);
  const J = [new Array(6), new Array(6)];

  for (let it = 0; it < iterationen; it++) {
    for (let a = 0; a < 6; a++) { g[a] = 0; for (let b = 0; b < 6; b++) H[a][b] = 0; }
    for (let i = 0; i < n; i++) {
      const X = Xs[i];
      const ax = R[0][0] * X[0] + R[0][1] * X[1] + R[0][2] * X[2];
      const ay = R[1][0] * X[0] + R[1][1] * X[1] + R[1][2] * X[2];
      const az = R[2][0] * X[0] + R[2][1] * X[1] + R[2][2] * X[2];
      const Px = ax + T[0], Py = ay + T[1], Pz = az + T[2];
      const iz = 1 / Pz;
      const ex = fx * Px * iz + cx - bild[i].x;
      const ey = fy * Py * iz + cy - bild[i].y;
      const e = Math.hypot(ex, ey);
      const w = e < HUBER ? 1 : HUBER / e;
      // d(u,v)/dP
      const u0 = fx * iz, u2 = -fx * Px * iz * iz;
      const v1 = fy * iz, v2 = -fy * Py * iz * iz;
      // dP/dω = −[a]× ,  dP/dT = I
      // Zeile u: [u0, 0, u2] · [[0, az, −ay], [−az, 0, ax], [ay, −ax, 0]]
      J[0][0] = u2 * ay; J[0][1] = u0 * az - u2 * ax; J[0][2] = -u0 * ay;
      J[0][3] = u0; J[0][4] = 0; J[0][5] = u2;
      J[1][0] = -v1 * az + v2 * ay; J[1][1] = -v2 * ax; J[1][2] = v1 * ax;
      J[1][3] = 0; J[1][4] = v1; J[1][5] = v2;
      for (let a = 0; a < 6; a++) {
        g[a] += w * (J[0][a] * ex + J[1][a] * ey);
        for (let b = a; b < 6; b++) H[a][b] += w * (J[0][a] * J[0][b] + J[1][a] * J[1][b]);
      }
    }
    for (let a = 0; a < 6; a++) for (let b = 0; b < a; b++) H[a][b] = H[b][a];

    let verbessert = false;
    for (let versuch = 0; versuch < 6; versuch++) {
      const A = H.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-9 : v)));
      const d = loese6(A, g.map((v) => -v));
      if (!d) { lambda *= 10; continue; }
      const R2 = mul3(rodrigues(d[0], d[1], d[2]), R);
      const T2 = [T[0] + d[3], T[1] + d[4], T[2] + d[5]];
      const k2 = kostenVon(R2, T2);
      if (k2 < kosten) {
        const rel = (kosten - k2) / Math.max(kosten, 1e-12);
        R = R2; T = T2; kosten = k2;
        lambda = Math.max(1e-7, lambda / 10);
        verbessert = rel > 1e-6;
        break;
      }
      lambda *= 10;
    }
    if (!verbessert) break;
  }

  // Drehung sauber orthonormal halten (Rundungsfehler)
  const r0 = R[0], r1 = R[1];
  const l0 = Math.hypot(...r0);
  const a0 = r0.map((v) => v / l0);
  const d01 = a0[0] * r1[0] + a0[1] * r1[1] + a0[2] * r1[2];
  let a1 = r1.map((v, k) => v - d01 * a0[k]);
  const l1 = Math.hypot(...a1);
  a1 = a1.map((v) => v / l1);
  const a2 = [a0[1] * a1[2] - a0[2] * a1[1], a0[2] * a1[0] - a0[0] * a1[2], a0[0] * a1[1] - a0[1] * a1[0]];
  R = [a0, a1, a2];

  const t = [0, 1, 2].map((r) => T[r] - (R[r][0] * sx + R[r][1] * sy + R[r][2] * sz));
  return {
    mvt: [0, 1, 2].map((r) => [R[r][0], R[r][1], R[r][2], t[r]]),
    kosten,
  };
}
