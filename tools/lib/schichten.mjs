// Hilfen für Modelle mit Schichten („Abschalungen“): Teile einfärben, aufschneiden und die Liste der
// Schichten für catalog.json erzeugen. Benutzt von den Bauskripten in tools/schichten/.
//
// Die App blendet Schichten über die Materialnamen ein und aus (js/app/schichten.js). Deshalb bekommt
// jede Gruppe von Teilen ein eigenes Material mit eindeutigem Namen, und aufgeschnittene Kopien
// bekommen ein eigenes Material „<name>-schnitt“.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, clearNodeTransform, prune, weld, simplify } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';

export async function oeffne(pfad) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });
  return { io, doc: await io.read(pfad) };
}

/** Alle Teile direkt unter die Szene hängen und ihre Lage in die Eckpunkte übernehmen (Weltkoordinaten) */
export async function inWeltkoordinaten(doc) {
  await doc.transform(flatten());
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) clearNodeTransform(n);
}

/**
 * Geometrie vereinfachen (Anteil der Dreiecke, die bleiben sollen). Vorher fallen alle Angaben außer der
 * Lage der Eckpunkte weg (die Teile sind einfarbig), sonst trennen Textur- und Normalennähte die Flächen
 * und es lässt sich kaum etwas vereinfachen. Danach bekommen die Teile weiche Normalen.
 */
export async function vereinfache(doc, anteil, fehler = 0.01) {
  await MeshoptSimplifier.ready;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      for (const s of p.listSemantics()) if (s !== 'POSITION') p.setAttribute(s, null);
    }
  }
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: anteil, error: fehler }));
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) weicheNormalen(doc, p);
}

/**
 * Weiche Normalen: je Eckpunkt der Mittelwert der angrenzenden Flächen, nach Fläche gewichtet.
 * (normals() aus gltf-transform rechnet kantige Normalen und trennt dafür alle Eckpunkte, dann
 * sieht ein vereinfachtes Modell facettiert aus und die Datei wird dreimal so groß.)
 */
function weicheNormalen(doc, prim) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  if (!pos || !idx) return;
  const n = new Float32Array(pos.getCount() * 3);
  const a = [], b = [], c = [];
  for (let i = 0; i + 2 < idx.getCount(); i += 3) {
    const ia = idx.getScalar(i), ib = idx.getScalar(i + 1), ic = idx.getScalar(i + 2);
    pos.getElement(ia, a); pos.getElement(ib, b); pos.getElement(ic, c);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [ia, ib, ic]) for (let j = 0; j < 3; j++) n[k * 3 + j] += f[j];
  }
  for (let k = 0; k < n.length; k += 3) {
    const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1;
    n[k] /= l; n[k + 1] /= l; n[k + 2] /= l;
  }
  prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setBuffer(pos.getBuffer()).setArray(n));
}

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const ausHex = (hex) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

/**
 * Neue Materialien vergeben. `gruppen`: { name: { farbe: '#rrggbb', alpha?, rauheit?, teile: (knotenname) => bool } }.
 * Teile, die in keine Gruppe passen, werden entfernt.
 * @returns {Map<string, import('@gltf-transform/core').Material>}
 */
export function faerbe(doc, gruppen) {
  const mats = new Map();
  for (const [name, g] of Object.entries(gruppen)) {
    const a = g.alpha ?? 1;
    mats.set(name, doc.createMaterial(name)
      .setBaseColorFactor([...ausHex(g.farbe), a])
      .setAlphaMode(a < 1 ? 'BLEND' : 'OPAQUE')
      .setRoughnessFactor(g.rauheit ?? 0.55)
      .setMetallicFactor(0)
      .setDoubleSided(a < 1));
  }
  const ohne = [];
  for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const gruppe = Object.entries(gruppen).find(([, g]) => g.teile(n.getName()))?.[0];
    if (!gruppe) { ohne.push(n.getName()); n.dispose(); continue; }
    for (const p of mesh.listPrimitives()) p.setMaterial(mats.get(gruppe));
  }
  for (const m of doc.getRoot().listMaterials()) if (![...mats.values()].includes(m)) m.dispose();
  return { mats, ohne };
}

// ---------- Aufschneiden ----------

/**
 * Schneidet aus allen Teilen einen Keil heraus: entfernt wird, was auf der positiven Seite ALLER Ebenen liegt
 * (Ebenen durch `mitte` mit den Normalen `normalen`). Zwei Ebenen = ein Viertel wird herausgeschnitten.
 * Die Reste kommen als neue Teile mit dem Material „<name>-schnitt“ (beidseitig sichtbar) dazu.
 * Materialien, deren Teile der Keil gar nicht berührt, werden nicht verdoppelt. `nur`: nur Teile mit diesen
 * Materialien schneiden.
 * @returns {{ geschnitten: Set<string>, weg: Set<string> }} Materialien mit aufgeschnittener Kopie und
 *   Materialien, deren Teile ganz im Keil liegen (im Schnitt nicht zu sehen)
 */
export function schneide(doc, { mitte, normalen, nur = null }) {
  const szene = doc.getRoot().listScenes()[0];
  const puffer = doc.getRoot().listBuffers()[0];
  const abstand = (v, i) => (v.p[0] - mitte[0]) * normalen[i][0] + (v.p[1] - mitte[1]) * normalen[i][1] + (v.p[2] - mitte[2]) * normalen[i][2];
  const imKeil = (v) => normalen.every((_, i) => abstand(v, i) > 0);

  // Erst feststellen, welche Materialien der Keil überhaupt berührt: Diese bekommen eine Schnittfassung mit
  // ALLEN ihren Teilen (auch den unberührten), damit im Schnitt kein Stück fehlt.
  const teile = [];
  for (const n of [...doc.getRoot().listNodes()]) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial();
      if (nur && !nur.includes(mat.getName())) continue;
      const tris = dreiecke(p);
      teile.push({ n, mesh, mat, tris, beruehrt: tris.some((t) => t.some(imKeil)) });
    }
  }
  const betroffen = new Set(teile.filter((t) => t.beruehrt).map((t) => t.mat.getName()));

  const geschnitten = new Set();
  const weg = new Set(betroffen);
  const schnittMat = new Map();
  for (const { n, mesh, mat, tris, beruehrt } of teile) {
    const name = mat.getName();
    if (!betroffen.has(name)) continue; // Keil berührt kein Teil dieses Materials
    const aus = [];
    for (const t of tris) {
      if (!beruehrt) { aus.push(...t); continue; }
      // Rest = ∪_k { d_k ≤ 0 und d_j > 0 für alle j < k } (disjunkt)
      for (let k = 0; k < normalen.length; k++) {
        let poly = t;
        for (let j = 0; j < k && poly.length; j++) poly = kappe(poly, (v) => -abstand(v, j));
        if (poly.length) poly = kappe(poly, (v) => abstand(v, k));
        for (let i = 1; i + 1 < poly.length; i++) aus.push(poly[0], poly[i], poly[i + 1]);
      }
    }
    if (!aus.length) continue;
    geschnitten.add(name);
    weg.delete(name);
    if (!schnittMat.has(name)) schnittMat.set(name, mat.clone().setName(`${name}-schnitt`).setDoubleSided(true));
    const pos = doc.createAccessor().setType('VEC3').setBuffer(puffer).setArray(new Float32Array(aus.flatMap((v) => v.p)));
    const nor = doc.createAccessor().setType('VEC3').setBuffer(puffer).setArray(new Float32Array(aus.flatMap((v) => einheit(v.n))));
    const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setMaterial(schnittMat.get(name));
    const neu = doc.createNode(`${n.getName()}-schnitt`).setMesh(doc.createMesh(`${mesh.getName()}-schnitt`).addPrimitive(prim));
    szene.addChild(neu);
  }
  return { geschnitten, weg };
}

function dreiecke(prim) {
  const pos = prim.getAttribute('POSITION');
  const nor = prim.getAttribute('NORMAL');
  const idx = prim.getIndices();
  const anzahl = idx ? idx.getCount() : pos.getCount();
  const ecke = (i) => {
    const k = idx ? idx.getScalar(i) : i;
    return { p: pos.getElement(k, []), n: nor ? nor.getElement(k, []) : [0, 0, 1] };
  };
  const out = [];
  for (let i = 0; i + 2 < anzahl; i += 3) out.push([ecke(i), ecke(i + 1), ecke(i + 2)]);
  return out;
}

/** Vieleck auf den Teil mit f(v) ≤ 0 beschränken (Sutherland-Hodgman) */
function kappe(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const fa = f(a), fb = f(b);
    if (fa <= 0) out.push(a);
    if ((fa <= 0) !== (fb <= 0)) {
      const t = fa / (fa - fb);
      out.push({ p: a.p.map((x, j) => x + (b.p[j] - x) * t), n: a.n.map((x, j) => x + (b.n[j] - x) * t) });
    }
  }
  return out;
}

function einheit(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * Liste der Schichten für catalog.json. `stufen`: [{ name, text?, zeigen: [Gruppen], schnitt?: true }].
 * Bei `schnitt` wird für jede Gruppe die aufgeschnittene Kopie gezeigt, falls es eine gibt; Gruppen, die
 * ganz weggeschnitten sind, fehlen dann. `schnitt`: das Ergebnis von schneide().
 */
export function schichtenListe(stufen, { geschnitten, weg }) {
  return stufen.map(({ name, text, zeigen, schnitt }) => ({
    name,
    ...(text ? { text } : {}),
    zeigen: zeigen
      .filter((g) => !(schnitt && weg.has(g)))
      .map((g) => (schnitt && geschnitten.has(g) ? `${g}-schnitt` : g)),
  }));
}

/**
 * Entfernt alle Teile, deren Material in keiner Schicht vorkommt (z. B. die Pupille im Schnitt
 * oder Teile, die immer verdeckt sind). Gibt die Namen der entfernten Materialien zurück.
 */
export function entferneUngezeigte(doc, schichten) {
  const gezeigt = new Set(schichten.flatMap((s) => s.zeigen));
  const weg = new Set();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const name = prim.getMaterial()?.getName();
      if (!gezeigt.has(name)) { weg.add(name); prim.dispose(); }
    }
    if (mesh.listPrimitives().length === 0) { node.dispose(); mesh.dispose(); }
  }
  return [...weg];
}

export async function speichere(io, doc, pfad) {
  await doc.transform(weld(), prune());
  await io.write(pfad, doc);
}
