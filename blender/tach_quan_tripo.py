# =============================================================
# blender/tach_quan_tripo.py — TÁCH 14 QUÂN TỪ MÔ HÌNH TRIPO (cả bộ dính liền trên bục gỗ)
# Người phụ trách: Lê Hữu Nhân · Jira: CTG-33
# Đầu vào: tripo.blend (đã import chinese_chess_pieces_3d_model.fbx). Đầu ra: client/models/pieces_tripo.glb
# Cách làm: khớp đường tròn tìm tâm trống đế từng quân → cắt bỏ bục gỗ → đưa về gốc, quay mặt trước về -Y,
# phóng to để bán kính đế = 0.42 → giảm mặt còn ~28% → texture 2048 JPEG → xuất GLB nén Draco.
# =============================================================
# Tách 14 quân (7 loại × 2 phe) từ mô hình Tripo, chuẩn hóa kích thước/hướng, xuất GLB cho game
import bpy, bmesh, numpy as np, math, os
from mathutils import Matrix, Vector
bpy.ops.wm.open_mainfile(filepath='/home/claude/tripo/tripo.blend')
src = [o for o in bpy.data.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = src
src.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.data.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
me = src.data
n = len(me.polygons)
cen = np.zeros(n * 3); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3)

TYPES = ['K', 'A', 'E', 'R', 'H', 'C', 'P', 'P']
ROWS = {'r': dict(xc=-0.49, y0=-1.376, cut=0.9, zb=0.95), 'b': dict(xc=0.6, y0=-1.39, cut=0.1, zb=0.15)}
STEP, HALF = 0.413, 0.2
TARGET_R = 0.42     # bán kính đế trong game
out = []
for color, R in ROWS.items():
    done = set()
    for i, t in enumerate(TYPES):
        if t in done: continue
        done.add(t)
        yc = R['y0'] + i * STEP
        zb = R['zb']
        # tâm + bán kính trống đế: khớp đường tròn vào thành trống (lặp, loại điểm của tượng/ván)
        pts = cen[(np.abs(cen[:, 2] - (zb + 0.09)) < 0.03) & (np.abs(cen[:, 1] - yc) < 0.17) & (np.abs(cen[:, 0] - R['xc']) < 0.3)][:, :2]
        cx, cy, rad = R['xc'], yc, 0.22
        for _ in range(8):
            d = np.hypot(pts[:, 0] - cx, pts[:, 1] - cy)
            q = pts[np.abs(d - rad) < 0.035]
            A = np.c_[2 * q[:, 0], 2 * q[:, 1], np.ones(len(q))]
            sol = np.linalg.lstsq(A, (q ** 2).sum(1), rcond=None)[0]
            cx, cy = sol[0], sol[1]; rad = math.sqrt(sol[2] + cx * cx + cy * cy)
        print(color + t, 'tâm %.3f %.3f r %.3f' % (cx, cy, rad))
        dist = np.hypot(cen[:, 0] - cx, cen[:, 1] - cy)
        low = cen[:, 2] < zb + 0.16
        ring = np.where(cen[:, 2] < zb + 0.05, rad + 0.012, rad + 0.03)
        mask = (cen[:, 2] > zb + 0.008) & np.where(low, dist < ring,
                                                   (np.abs(cen[:, 1] - yc) < 0.206) & (np.abs(cen[:, 0] - cx) < 0.34))
        bm = bmesh.new(); bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        dels = [f for f, m in zip(bm.faces, mask) if not m]
        bmesh.ops.delete(bm, geom=dels, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        # bỏ các mảnh vụn rời (sót lại của bục, cờ của quân bên cạnh...)
        bm.faces.ensure_lookup_table()
        seen, islands = set(), []
        for f in bm.faces:
            if f.index in seen: continue
            stack, isl = [f], []
            seen.add(f.index)
            while stack:
                g = stack.pop(); isl.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index not in seen: seen.add(h.index); stack.append(h)
            islands.append(isl)
        big = max(len(i) for i in islands)
        junk = [f for isl in islands if len(isl) < big * 0.02 for f in isl]
        bmesh.ops.delete(bm, geom=junk, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        nm = bpy.data.meshes.new(color + t); bm.to_mesh(nm); bm.free()
        nm.materials.append(me.materials[0])
        o = bpy.data.objects.new(color + t, nm); bpy.context.scene.collection.objects.link(o)
        co = np.array([v.co[:] for v in nm.vertices])
        zmin = co[:, 2].min()
        k = TARGET_R / 0.22
        # đưa tâm đáy về gốc, mặt trước (+X) → -Y (= +Z trong Three.js), phóng theo bán kính đế
        T = Matrix.Scale(k, 4) @ Matrix.Rotation(math.radians(-90), 4, 'Z') @ Matrix.Translation((-cx, -cy, -zmin))
        nm.transform(T)
        print(color + t, len(nm.polygons), 'faces, r=%.3f k=%.2f h=%.2f' % (rad, k, (co[:, 2].max() - zmin) * k))
        out.append(o)
bpy.data.objects.remove(src)
# giảm mặt
for o in out:
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = 0.28
    bpy.context.view_layer.objects.active = o
    dg = bpy.context.evaluated_depsgraph_get()
    newme = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = newme
    for p in newme.polygons: p.use_smooth = True
    print(o.name, '→', len(newme.polygons))
# texture nhỏ lại cho web
# texture màu: dùng bản đã đệm mép (xem padding trong README) để không lem màu gỗ khi thu nhỏ
PADDED = '/home/claude/tripo/color_padded.png'
for mat in bpy.data.materials:
    if not mat.use_nodes: continue
    for nd in mat.node_tree.nodes:
        if nd.type == 'TEX_IMAGE' and nd.image and nd.image.name.startswith('Color') and os.path.exists(PADDED):
            nd.image = bpy.data.images.load(PADDED); nd.image.pack()
for im in bpy.data.images:
    if im.size[0] >= 4096:
        im.scale(2048, 2048) if 'Color' in im.name else im.scale(1024, 1024)
bpy.ops.wm.save_as_mainfile(filepath='/home/claude/tripo/pieces_split.blend')
bpy.ops.export_scene.gltf(filepath='/home/claude/cotuong3d/client/models/pieces_tripo.glb', export_format='GLB',
    use_selection=False, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=85,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_texcoord_quantization=16, export_draco_position_quantization=16)
print('xong')
