"""
Exportiert Organgruppen aus Z-Anatomy als GLB mit einfachen Farben (für WürfelWelt).

Quelle: https://github.com/Z-Anatomy/Models-of-human-anatomy – darin Z-Anatomy.zip mit der Datei
Startup.blend (ca. 300 MB). Lizenz: CC BY-SA 4.0 (Z-Anatomy, auf Grundlage von BodyParts3D).
Die exportierten Modelle sind Bearbeitungen und stehen deshalb ebenfalls unter CC BY-SA 4.0.

Ausführen mit Blender (ohne Oberfläche):
    blender -b -P tools/z-anatomy/organe-exportieren.py -- Startup.blend skelett .tmp/skelett.glb
oder mit dem Python-Modul von Blender (pip install bpy, passende Python-Version nötig):
    python tools/z-anatomy/organe-exportieren.py -- Startup.blend skelett .tmp/skelett.glb

Modelle: skelett, gebiss, verdauung, lunge, kreislauf, muskeln, auge. Danach wie jedes andere Modell mit
`npm run modell -- .tmp/skelett.glb --id skelett --fach biologie --dreiecke 200000` verkleinern
(siehe docs/MODELL-HINZUFUEGEN.md; --dreiecke beim Skelett 200000, bei Kreislauf und Muskeln 300000).
Beim Kreislauf werden die Gefäße (Kurven) gröber berechnet, bei den Muskeln wird jedes Teil
gleichmäßig ausgedünnt – sonst wären es mehrere Millionen Dreiecke.
Das Auge (linkes Auge mit Augenmuskeln, Sehnerv und Tränenapparat) wird danach noch mit
tools/schichten/auge-muskeln.mjs in Schichten aufgeteilt und aufgeschnitten.

Bewusst nicht exportiert: Innenohr und Niere (dort nur nicht kommerzielle Lizenz) und das Gehirn
(Herkunft der Daten unklar) – siehe Lizenzhinweise von Z-Anatomy.
"""
import bpy, sys, json
args = sys.argv[sys.argv.index('--') + 1:]
datei, modell, ziel = args[0], args[1], args[2]
bpy.ops.wm.open_mainfile(filepath=datei)

def lin(c):  # sRGB (0–255) → linear
    return tuple(((v / 255) / 12.92) if v / 255 <= 0.04045 else (((v / 255 + 0.055) / 1.055) ** 2.4) for v in c)

FARBEN = {  # nach Objektname (Teilstring, klein) oder Material
    'knochen': (226, 214, 188), 'knorpel': (190, 212, 220), 'zahn': (246, 243, 232), 'wurzel': (230, 214, 180),
    'zahnfleisch': (226, 120, 130), 'zunge': (214, 104, 118), 'speichel': (240, 196, 140),
    'speiseroehre': (214, 120, 120), 'magen': (226, 128, 128), 'duenndarm': (238, 160, 140),
    'dickdarm': (196, 146, 98), 'blinddarm': (196, 146, 98), 'leber': (140, 52, 40), 'galle': (90, 150, 60),
    'pankreas': (240, 206, 130), 'lunge': (236, 150, 160), 'bronchien': (246, 236, 220), 'kehlkopf': (200, 220, 226),
    'arterie': (200, 30, 30), 'vene': (40, 70, 190),
    'lungenarterie': (60, 90, 205), 'lungenvene': (215, 45, 45), 'herzmuskel': (176, 62, 58),
    'muskel': (182, 68, 60), 'sehne': (236, 228, 208),
    # Auge
    'lederhaut': (243, 239, 230), 'hornhaut': (191, 227, 242), 'vorderkammer': (214, 238, 248), 'iris': (110, 74, 42),
    'linse': (241, 230, 173), 'netzhaut': (239, 159, 92), 'glaskoerper': (220, 236, 243), 'sehnerv': (240, 214, 96),
    'augenmuskel': (182, 68, 60), 'lidheber': (196, 92, 80), 'traenendruese': (247, 196, 150), 'traenenwege': (110, 170, 215),
}
ALPHA = {'hornhaut': 0.3, 'vorderkammer': 0.15, 'glaskoerper': 0.22, 'linse': 0.85}

AUGE = (('sclera', 'lederhaut'), ('cornea', 'hornhaut'), ('anterior chamber', 'vorderkammer'), ('iris', 'iris'),
        ('lens', 'linse'), ('retina', 'netzhaut'), ('vitreous', 'glaskoerper'), ('optic nerve', 'sehnerv'),
        ('lacrimal gland', 'traenendruese'), ('lacrimal', 'traenenwege'), ('trochlea', 'sehne'),
        ('tendinous ring', 'sehne'), ('levator', 'lidheber'), ('muscle', 'augenmuskel'))

def farbe_fuer(o):
    n = o.name.lower()
    m = (o.active_material.name.lower() if o.active_material else '')
    if modell == 'auge':
        return next((v for k, v in AUGE if k in n), None)
    if modell == 'muskeln':
        return 'sehne' if m.startswith(('tendon', 'ligament', 'cartilage')) else 'muskel'
    if modell == 'kreislauf':  # nur nach Material: Gefäßnamen enthalten Organnamen („Cystic artery“)
        if m.startswith('trapezius'): return 'herzmuskel'
        # Lungenarterien führen sauerstoffarmes Blut (blau), Lungenvenen sauerstoffreiches (rot)
        if m.startswith('pulmonary artery'): return 'lungenarterie'
        if m.startswith('pulmonary vein'): return 'lungenvene'
        if m.startswith('artery'): return 'arterie'
        if m.startswith('vein'): return 'vene'
        return None
    if 'gingiva' in n: return 'zahnfleisch'
    if 'tongue' in n or 'uvula' in n: return 'zunge'
    if 'gland' in n and ('parotid' in n or 'lingual' in n or 'mandibular' in n): return 'speichel'
    if 'oesophag' in n: return 'speiseroehre'
    if 'stomach' in n: return 'magen'
    if any(k in n for k in ('duodenum', 'jejunum', 'ileum')): return 'duenndarm'
    if 'appendix' in n: return 'blinddarm'
    if any(k in n for k in ('colon', 'caecum', 'cecum', 'rectum')): return 'dickdarm'
    if 'liver' in n: return 'leber'
    if 'gallbladder' in n or 'bile' in n or 'cystic' in n or 'hepatic duct' in n: return 'galle'
    if 'pancrea' in n: return 'pankreas'
    if 'lobe of' in n and 'lung' in n: return 'lunge'
    if 'bronch' in n or 'trachea' in n: return 'bronchien'
    if m.startswith('teeth'): return 'zahn'
    if m.startswith('cartilage') or 'epiglottis' in n or 'cartilage' in n: return 'knorpel'
    if m.startswith('bone'): return 'knochen'
    if m.startswith('artery'): return 'arterie'
    if m.startswith('vein'): return 'vene'
    return None

def vorfahren(o):
    p = o.parent
    while p:
        yield p.name
        p = p.parent

def sammlung(prefix):
    c = next(c for c in bpy.context.scene.collection.children if c.name.startswith(prefix))
    def alle(c):
        yield from c.objects
        for k in c.children: yield from alle(k)
    return list(alle(c))

def sichtbar(o):
    return not o.hide_get() and not o.hide_viewport and o.type in ('MESH', 'CURVE') \
        and not o.name.endswith(('.j', '.t', '.g')) and (o.type != 'MESH' or len(o.data.vertices) > 2)

def unter(o, gruppen):
    return any(v in gruppen for v in vorfahren(o))

AUSWAHL = {
    'skelett': lambda: [o for o in sammlung('1:') if sichtbar(o)],
    'gebiss': lambda: [o for o in sammlung('1:') if sichtbar(o) and unter(o, {'Anterior teeth.g', 'Posterior teeth.g'})]
              + [o for o in sammlung('8:') if sichtbar(o) and o.name == 'Gingiva'],
    'verdauung': lambda: [o for o in sammlung('8:') if sichtbar(o) and farbe_fuer(o) in
              ('zunge', 'speichel', 'speiseroehre', 'magen', 'duenndarm', 'blinddarm', 'dickdarm', 'leber', 'galle', 'pankreas')
              and unter(o, {'Mouth.g', 'Major salivary glands.g', 'Digestive canal.g', 'Small intestine.g', 'Colon.g', 'Liver',
                            'Digestive system.g', 'Extrahepatic bile ducts.g', 'Pancreas'})
              and o.name not in ('Gingiva',)],
    'lunge': lambda: [o for o in sammlung('8:') if sichtbar(o) and unter(o, {'Tracheobronchial tree.g', 'Bronchi.g', 'Right lung.g', 'Left lung.g'})],
    # Herz und Gefäße; Herzklappen und Papillarmuskeln liegen innen und werden weggelassen
    'kreislauf': lambda: [o for o in sammlung('5:') if sichtbar(o) and not unter(o, {'Valvular complex of heart.g'})
                          and 'papillary' not in o.name.lower()],
    # Muskeln und Sehnen; Faszien (würden die Muskeln verhüllen), Schleimbeutel und Gelenkkapseln nicht
    'muskeln': lambda: [o for o in sammlung('4:') if sichtbar(o) and not any('fasci' in v.lower() for v in vorfahren(o))
                        and not (o.active_material and o.active_material.name.lower().startswith(('bursa', 'articular capsule', 'fascia')))],
    # linkes Auge: Augapfel, Augenmuskeln, Sehnerv, Tränenapparat (ohne Hilfsformen, Lidknorpel und Halteband)
    'auge': lambda: [o for o in bpy.data.objects if sichtbar(o) and o.name.endswith('.l')
                     and (unter(o, {'Eye.g', 'Extra-ocular muscles.g'}) or o.name == 'Optic nerve (II).l')
                     and not any(k in o.name for k in ('segment of eyeball', 'Suspensory ligament', 'tarsus', 'Zonular', '-curve'))],
}
# Gefäße sind Kurven mit runden Röhren (12 Segmente im Querschnitt, 12 Schritte je Kurvenstück):
# gröber berechnen, das genügt für die Übersicht. Muskeln: jedes Teil auf diesen Anteil ausdünnen.
KURVE = {'kreislauf': {'bevel_resolution': 2, 'resolution_u': 3}}
AUSDUENNEN = {'muskeln': 0.12}
obs = AUSWAHL[modell]()
print('AUSWAHL', len(obs), sorted({farbe_fuer(o) or ('?' + (o.active_material.name if o.active_material else '-')) for o in obs}))

mats = {}
def material(key):
    if key in mats: return mats[key]
    m = bpy.data.materials.new(f'ww-{key}')
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*lin(FARBEN[key]), 1)
    b.inputs['Roughness'].default_value = 0.35 if key in ('zahn', 'galle', 'leber', 'magen', 'duenndarm', 'dickdarm', 'zunge') else 0.6
    alpha = ALPHA.get(key) if modell == 'auge' else 0.45 if (modell == 'lunge' and key == 'lunge') \
        else 0.5 if (modell == 'gebiss' and key == 'zahnfleisch') else None
    if alpha:
        b.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'surface_render_method'): m.surface_render_method = 'BLENDED'
        if hasattr(m, 'blend_method'): m.blend_method = 'BLEND'
    mats[key] = m
    return m

if modell in KURVE:
    for o in obs:
        if o.type == 'CURVE':
            for k, v in KURVE[modell].items():
                setattr(o.data, k, min(getattr(o.data, k), v))
            for m in o.modifiers:
                if m.type == 'SUBSURF': m.levels = 0
dg = bpy.context.evaluated_depsgraph_get()
neu = bpy.data.collections.new('Export')
bpy.context.scene.collection.children.link(neu)
fehlt = {}
for o in obs:
    key = farbe_fuer(o)
    if not key:
        fehlt[o.name] = o.active_material.name if o.active_material else '-'
        key = 'knochen' if modell in ('skelett',) else 'knorpel'
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=False, depsgraph=dg)
    if len(me.polygons) == 0:
        continue
    me.materials.clear()
    me.materials.append(material(key))
    k = bpy.data.objects.new(o.name, me)
    k.matrix_world = o.matrix_world.copy()
    neu.objects.link(k)
    if modell in AUSDUENNEN and len(me.polygons) > 200:
        d = k.modifiers.new('Ausduennen', 'DECIMATE')
        d.ratio = AUSDUENNEN[modell]
print('OHNE FARBE', json.dumps(fehlt)[:1500])
for o in bpy.context.view_layer.objects: o.select_set(False)
for o in neu.objects: o.select_set(True)
print('EXPORT', len(neu.objects), 'Objekte,', sum(len(o.data.polygons) for o in neu.objects), 'Flächen')
bpy.ops.export_scene.gltf(filepath=ziel, export_format='GLB', use_selection=True, export_apply=modell in AUSDUENNEN,
                          export_yup=True, export_texcoords=False, export_normals=True, export_extras=False,
                          export_cameras=False, export_lights=False, export_animations=False)
