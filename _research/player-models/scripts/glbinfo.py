import json, struct, sys, os, gzip
def load(path):
    b = open(path,'rb').read()
    if path.endswith('.gz'): b = gzip.decompress(b)
    if b[:4] != b'glTF':
        return json.loads(b), None
    l0, t0 = struct.unpack('<II', b[12:20])
    return json.loads(b[20:20+l0]), b
for p in sys.argv[1:]:
    g, _ = load(p)
    tris = 0
    for m in g.get('meshes', []):
        for pr in m['primitives']:
            if 'indices' in pr: tris += g['accessors'][pr['indices']]['count']//3
            else: tris += g['accessors'][pr['attributes']['POSITION']]['count']//3
    skins = g.get('skins', [])
    joints = [g['nodes'][j].get('name') for j in skins[0]['joints']] if skins else []
    fingers = [j for j in joints if j and any(k in j.lower() for k in ('index','thumb','middle','ring','pinky','finger'))]
    anims = [a.get('name') for a in g.get('animations', [])]
    imgs = [(i.get('name') or i.get('uri') or i.get('mimeType')) for i in g.get('images', [])]
    mats = [m.get('name') for m in g.get('materials', [])]
    print(f"== {os.path.basename(p)} {os.path.getsize(p)/1e6:.1f}MB tris={tris} meshes={len(g.get('meshes',[]))} skins={len(skins)} joints={len(joints)} fingerbones={len(fingers)} anims={len(anims)} images={len(imgs)} ext={g.get('extensionsUsed')}")
    print("  joints:", joints[:70])
    print("  anims:", anims[:60])
    print("  mats:", mats[:20])
    print("  asset:", g.get('asset'))
