# =============================================================
# blender/make_pieces.py — DỰNG MÔ HÌNH 7 LOẠI QUÂN CỜ TƯỚNG BẰNG BLENDER (bản 2, theo ảnh mẫu)
# Người phụ trách: Lê Hữu Nhân
# Jira: CTG-33 (mô hình dữ liệu bàn cờ và quân cờ)
#
# Chạy (cần Blender 4.x/5.x):
#   blender -b -P blender/make_pieces.py               → xuất client/models/pieces.glb
#   blender -b -P blender/make_pieces.py -- --render   → thêm ảnh xem trước blender/preview.png
#
# Mỗi quân: đế trống tròn + bệ mây + tượng. Object tên K, A, E, R, H, C, P ở gốc tọa độ.
# Mặt trước tượng quay về -Y (Blender) = +Z trong Three.js; game tự xoay để tượng nhìn về phía đối thủ.
# Vật liệu: body (màu phe), base (đế, màu phe), gold, cream, skin, dark, steel —
# game thay body/base theo phe Đỏ / Đen.
# =============================================================
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.join(HERE, '..', 'client', 'models', 'pieces.glb')
OUT_PNG = os.path.join(HERE, 'preview.png')
RENDER = '--render' in sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- Vật liệu ----------
def make_mat(name, color, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    return m

M = {
    'body':  make_mat('body',  (0.30, 0.012, 0.016), 0.2, 0.38),
    'base':  make_mat('base',  (0.26, 0.01, 0.014), 0.25, 0.32),
    'gold':  make_mat('gold',  (0.86, 0.6, 0.22), 1.0, 0.28),
    'cream': make_mat('cream', (0.62, 0.50, 0.33), 0.05, 0.42),
    'skin':  make_mat('skin',  (0.62, 0.36, 0.23), 0.0, 0.5),
    'dark':  make_mat('dark',  (0.02, 0.018, 0.018), 0.0, 0.55),
    'steel': make_mat('steel', (0.8, 0.82, 0.85), 1.0, 0.2),
}

# ---------- Công cụ ----------
def link(o, mat, smooth=True):
    scene.collection.objects.link(o)
    if o.type == 'MESH':
        o.data.materials.append(M[mat])
        if smooth:
            for p in o.data.polygons: p.use_smooth = True
    return o

def mesh_obj(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return link(bpy.data.objects.new(name, me), mat, smooth)

def bake(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    if o.type != 'MESH':
        n = bpy.data.objects.new(o.name, me); scene.collection.objects.link(n)
        n.matrix_world = o.matrix_world.copy()
        mats = [m for m in me.materials]
        bpy.data.objects.remove(o)
        return n
    o.modifiers.clear(); old = o.data; o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o

def mod(o, kind, **kw):
    m = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(m, k, v)
    return o
subsurf = lambda o, l=2: mod(o, 'SUBSURF', levels=l, render_levels=l)
bevel = lambda o, w=0.01, s=2: mod(o, 'BEVEL', width=w, segments=s, limit_method='ANGLE')
solid = lambda o, t=0.012: mod(o, 'SOLIDIFY', thickness=t)

def lathe(name, prof, mat, segs=48, angle=math.tau, sy=1.0, smooth=True, start=0.0):
    bm = bmesh.new()
    vs = [bm.verts.new((r * math.cos(start), r * math.sin(start), z)) for r, z in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=angle, steps=segs, use_duplicate=False)
    if angle >= math.tau - 1e-6:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm, mat, smooth)
    o.scale = (1, sy, 1)
    return o

def prim(kind, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, **kw):
    bm = bmesh.new()
    if kind == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=kw.get('u', 24), v_segments=kw.get('v', 16), radius=kw.get('r', 0.1))
    elif kind == 'cyl':
        bmesh.ops.create_cone(bm, cap_ends=True, segments=kw.get('segs', 32), radius1=kw.get('r1', 0.1),
                              radius2=kw.get('r2', kw.get('r1', 0.1)), depth=kw.get('h', 0.1))
    elif kind == 'box':
        bmesh.ops.create_cube(bm, size=1)
    elif kind == 'torus':
        R, r, a, b = kw.get('R', 0.2), kw.get('r', 0.02), kw.get('segs', 40), kw.get('minor', 10)
        vv = [[bm.verts.new(((R + r * math.cos(j / b * math.tau)) * math.cos(i / a * math.tau),
                             (R + r * math.cos(j / b * math.tau)) * math.sin(i / a * math.tau),
                             r * math.sin(j / b * math.tau))) for j in range(b)] for i in range(a)]
        for i in range(a):
            for j in range(b):
                bm.faces.new((vv[i][j], vv[(i + 1) % a][j], vv[(i + 1) % a][(j + 1) % b], vv[i][(j + 1) % b]))
    o = mesh_obj(kind, bm, mat, smooth)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    return o

def aim(o, direction):
    """Xoay object để trục Z của nó chỉ theo `direction`."""
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector(direction).normalized().to_track_quat('Z', 'Y')
    return o

def skin(name, nodes, edges, mat, levels=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata([n[:3] for n in nodes], edges, [])
    o = link(bpy.data.objects.new(name, me), mat)
    o.modifiers.new('skin', 'SKIN')
    for i, n in enumerate(nodes):
        r = n[3]
        o.data.skin_vertices[0].data[i].radius = (r * (n[4] if len(n) > 4 else 1), r * (n[5] if len(n) > 5 else 1))
    o.data.skin_vertices[0].data[0].use_root = True
    subsurf(o, levels)
    return o

def tube(name, pts, r, mat, levels=1):
    """Dải/ống mềm theo đường đi (viền áo, dây cương)."""
    nodes = [(*p, r) if len(p) == 3 else p for p in pts]
    return skin(name, nodes, [(i, i + 1) for i in range(len(nodes) - 1)], mat, levels)

def grow(parts, k, center=None):
    """Phóng to một nhóm chi tiết quanh điểm chân tượng (giữ đế nguyên)."""
    c = Vector(center or (0, 0, Z0))
    S = Matrix.Translation(c) @ Matrix.Scale(k, 4) @ Matrix.Translation(-c)
    bpy.context.view_layer.update()
    for o in parts:
        o.matrix_world = S @ o.matrix_world

def turn(parts, deg):
    """Xoay nhóm chi tiết quanh trục đứng (nhìn chéo 3/4 cho có dáng)."""
    R = Matrix.Rotation(math.radians(deg), 4, 'Z')
    bpy.context.view_layer.update()
    for o in parts:
        o.matrix_world = R @ o.matrix_world

def join(name, parts):
    parts = [bake(p) if (p.modifiers or p.type != 'MESH') else p for p in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name; o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o

# ---------- ĐẾ TRỐNG + BỆ MÂY (dùng chung) ----------
Z0 = 0.37   # mặt trên bệ mây, chân tượng đứng ở đây

def base():
    p = []
    drum = lathe('drum', [(0, 0), (0.44, 0), (0.45, 0.012), (0.45, 0.04), (0.425, 0.05), (0.415, 0.08),
                          (0.415, 0.19), (0.425, 0.2), (0.44, 0.215), (0.44, 0.245), (0.4, 0.26), (0, 0.26)], 'base', 64)
    p.append(drum)
    for z, R, r in ((0.025, 0.448, 0.016), (0.07, 0.418, 0.008), (0.2, 0.418, 0.008), (0.232, 0.442, 0.014)):
        p.append(prim('torus', 'gold', loc=(0, 0, z), R=R, r=r, segs=64, minor=8))
    # hoa văn mây vàng chạy quanh thân trống
    for i in range(16):
        a = i / 16 * math.tau
        p.append(prim('torus', 'gold', loc=(math.cos(a) * 0.417, math.sin(a) * 0.417, 0.135),
                      rot=(math.pi / 2, 0, a + math.pi / 2), R=0.025, r=0.004, segs=16, minor=4))
    p.append(cloud())
    return p

def cloud():
    """Bệ mây: ghép nhiều khối cầu rồi voxel-remesh thành một khối mây liền, bồng bềnh."""
    balls = [prim('sphere', 'cream', loc=(0, 0, 0.29), scale=(1.45, 1.45, 0.42), r=0.2, u=32, v=16)]
    for i in range(12):
        a = i / 12 * math.tau + 0.3
        rr = 0.3 + 0.03 * math.sin(i * 2.3)
        r = 0.085 + 0.02 * math.cos(i * 1.3)
        balls.append(prim('sphere', 'cream', loc=(math.cos(a) * rr, math.sin(a) * rr, 0.3 + 0.02 * math.sin(i * 1.7)), scale=(1.25, 1.1, 0.8), r=r))
    for i in range(7):
        a = i / 7 * math.tau + 0.8
        balls.append(prim('sphere', 'cream', loc=(math.cos(a) * 0.2, math.sin(a) * 0.2, 0.34), scale=(1.3, 1.2, 0.7), r=0.075))
    for i in range(9):  # cuộn mây nhô lên mép
        a = i / 9 * math.tau + 0.1
        balls.append(prim('sphere', 'cream', loc=(math.cos(a) * 0.36, math.sin(a) * 0.36, 0.33), scale=(1.0, 1.0, 1.0), r=0.05 + 0.015 * math.sin(i * 2.1)))
    bpy.ops.object.select_all(action='DESELECT')
    for b in balls: b.select_set(True)
    bpy.context.view_layer.objects.active = balls[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mod(o, 'REMESH', mode='VOXEL', voxel_size=0.011)
    mod(o, 'SMOOTH', factor=0.8, iterations=6)
    o = bake(o)
    for f in o.data.polygons: f.use_smooth = True
    # gân xoáy mây (rãnh vàng nhạt) trên mặt mây
    return o


# ---------- NGƯỜI (Tướng, Sĩ, Tượng) ----------
def head(z, beard=None, r=0.075, hair=True):
    p = [prim('sphere', 'skin', loc=(0, 0, z), scale=(0.9, 0.95, 1.1), r=r)]
    p.append(prim('sphere', 'skin', loc=(0, -r * 0.88, z - 0.005), scale=(0.7, 1, 1.2), r=r * 0.17, u=10, v=8))   # mũi
    for sx in (-1, 1):
        p.append(prim('sphere', 'dark', loc=(sx * r * 0.36, -r * 0.82, z + r * 0.15), scale=(1.3, 0.6, 0.8), r=r * 0.1, u=10, v=6))  # mắt
        p.append(prim('box', 'dark', loc=(sx * r * 0.38, -r * 0.84, z + r * 0.38), rot=(0, sx * 0.25, 0), scale=(r * 0.4, r * 0.06, r * 0.07)))  # lông mày
        p.append(prim('sphere', 'skin', loc=(sx * r * 0.88, 0, z), scale=(0.4, 0.7, 1), r=r * 0.25, u=10, v=8))      # tai
    if hair:
        p.append(prim('sphere', 'dark', loc=(0, r * 0.12, z + r * 0.15), scale=(0.95, 0.95, 0.95), r=r))
    if beard:
        col = 'dark'
        p.append(tube('beard', [(0, -r * 0.78, z - r * 0.55, r * 0.32), (0, -r * 0.9, z - r * 1.3, r * 0.25), (0, -r * 0.85, z - r * beard, r * 0.06)], r, col))
        for sx in (-1, 1):
            p.append(tube('mus', [(0, -r * 0.98, z - r * 0.3, r * 0.06), (sx * r * 0.35, -r * 0.9, z - r * 0.45, r * 0.05), (sx * r * 0.45, -r * 0.8, z - r * 0.9, r * 0.02)], r, col))
    return p

def robe_profile(width=1.0):
    z = Z0
    return [(0, z), (0.27 * width, z), (0.275 * width, z + 0.02), (0.245 * width, z + 0.1), (0.205 * width, z + 0.24),
            (0.175 * width, z + 0.38), (0.155, z + 0.46), (0.175, z + 0.55), (0.2, z + 0.62), (0.205, z + 0.67),
            (0.15, z + 0.72), (0.05, z + 0.75), (0, z + 0.75)]

def surface_y(prof, zq, sy):
    """Điểm mặt trước áo (y âm) tại độ cao zq — để đặt viền áo bám sát thân."""
    for (r1, z1), (r2, z2) in zip(prof, prof[1:]):
        if z1 <= zq <= z2 and z2 > z1:
            return -(r1 + (r2 - r1) * (zq - z1) / (z2 - z1)) * sy
    return -0.1

def person(kind):
    """kind: 'K' (Tướng), 'A' (Sĩ), 'E' (Tượng)."""
    p = base()
    sy = 0.7
    width = {'K': 1.2, 'A': 1.0, 'E': 1.1}[kind]
    prof = robe_profile(width)
    inner = subsurf(lathe('robe', prof, 'body', 48, sy=sy), 1)
    p.append(inner)
    # áo khoác ngoài xẻ trước (Tướng, Tượng)
    if kind in ('K', 'E'):
        outer_prof = [(r * 1.07 + 0.008, z) for r, z in prof[1:-2]]
        cape = lathe('cape', outer_prof, 'body', 40, angle=math.radians(290), sy=sy * 1.02, start=math.radians(-55))
        solid(cape, 0.012); subsurf(cape, 1)
        p.append(cape)
        # viền kem dọc 2 mép áo khoác
        for sx in (-1, 1):
            a = math.radians(-55) if sx > 0 else math.radians(-55 + 290)
            pts = []
            for r, z in outer_prof[:-1]:
                pts.append((math.cos(a) * r * 1.0, math.sin(a) * r * sy * 1.02, z))
            p.append(tube('edge', [(*q, 0.03, 0.45, 1.0) for q in pts], 0.03, 'cream', 1))
    # viền gấu áo
    p.append(prim('torus', 'cream', loc=(0, 0, Z0 + 0.025), scale=(1, sy, 1), R=0.272 * width, r=0.018, segs=48))
    p.append(prim('torus', 'gold', loc=(0, 0, Z0 + 0.07), scale=(1, sy, 1), R=0.258 * width, r=0.01, segs=48))
    # dải vàng giữa vạt trước
    pts = [(0, surface_y(prof, z, sy) - 0.006, z) for z in [Z0 + 0.03 + i * 0.07 for i in range(7)]]
    p.append(tube('front', pts, 0.028, 'gold' if kind != 'A' else 'cream', 1))
    # thắt lưng
    p.append(prim('torus', 'gold', loc=(0, 0, Z0 + 0.47), scale=(1, sy * 1.05, 1), R=0.15, r=0.02, segs=40))
    p.append(prim('sphere', 'gold', loc=(0, -0.11, Z0 + 0.47), scale=(1.3, 0.5, 1), r=0.03))
    # cổ áo giao lĩnh (chữ V) màu kem
    zc = Z0 + 0.72
    yc = lambda zz: surface_y(prof, zz, sy) - 0.004
    p.append(tube('collarL', [(-0.075, -0.03, zc + 0.005, 0.016, 1.6, 0.5), (-0.045, yc(zc - 0.05), zc - 0.05, 0.016, 1.6, 0.5), (0.01, yc(zc - 0.11), zc - 0.11, 0.016, 1.6, 0.5)], 0.016, 'cream', 1))
    p.append(tube('collarR', [(0.075, -0.03, zc + 0.005, 0.016, 1.6, 0.5), (0.045, yc(zc - 0.05), zc - 0.05, 0.016, 1.6, 0.5), (0.008, yc(zc - 0.09), zc - 0.09, 0.016, 1.6, 0.5)], 0.016, 'cream', 1))
    # hoa văn mây vàng thêu trên vạt áo
    for i, (ang, zz, rr) in enumerate([(-60, 0.08, 0.035), (-120, 0.08, 0.035), (-45, 0.2, 0.028), (-135, 0.2, 0.028),
                                        (-75, 0.3, 0.025), (-105, 0.3, 0.025), (-20, 0.12, 0.03), (-160, 0.12, 0.03)]):
        a = math.radians(ang); zq = Z0 + zz
        r0 = -surface_y(prof, zq, 1.0)
        c = Vector((math.cos(a) * r0 * 1.0, math.sin(a) * r0 * sy, zq))
        sw = prim('torus', 'gold', loc=c, R=rr, r=0.0055, segs=24, minor=5)
        aim(sw, Vector((math.cos(a) * sy, math.sin(a), 0)))
        p.append(sw)
        sw2 = prim('torus', 'gold', loc=c + Vector((0, 0, rr * 0.9)), R=rr * 0.55, r=0.0045, segs=20, minor=5)
        aim(sw2, Vector((math.cos(a) * sy, math.sin(a), 0)))
        p.append(sw2)
    # tay áo rộng buông xuống, hai tay chắp trước bụng
    for sx in (-1, 1):
        sh = (sx * 0.16, 0.0, Z0 + 0.66); el = (sx * 0.21, -0.03, Z0 + 0.48); cf = (sx * 0.12, -0.13, Z0 + 0.41)
        p.append(skin('sleeve', [(*sh, 0.08), (*el, 0.1), (*cf, 0.12, 1.0, 0.85)], [(0, 1), (1, 2)], 'body', 2))
        d = (Vector(cf) - Vector(el)).normalized()
        c2 = Vector(cf) + d * 0.035
        p.append(skin('cuff', [(*(Vector(cf) - d * 0.005), 0.122, 1.0, 0.85), (*c2, 0.11, 1.0, 0.8)], [(0, 1)], 'cream', 1))
    # hai bàn tay
    if kind == 'E':
        # Tượng cầm thẻ bài / cuộn sớ
        p.append(prim('sphere', 'skin', loc=(-0.03, -0.2, Z0 + 0.43), scale=(1, 0.8, 1), r=0.035))
        p.append(prim('sphere', 'skin', loc=(0.04, -0.2, Z0 + 0.47), scale=(1, 0.8, 1), r=0.035))
        p.append(bevel(prim('box', 'cream', loc=(0.0, -0.22, Z0 + 0.52), rot=(0.25, 0, 0.15), scale=(0.07, 0.016, 0.2), smooth=False), 0.006))
    else:
        p.append(prim('sphere', 'skin', loc=(0, -0.2, Z0 + 0.43), scale=(1.5, 0.85, 1.1), r=0.048))
    if kind == 'K':
        # đai ngọc trước ngực
        p.append(prim('torus', 'gold', loc=(0, -0.13, Z0 + 0.56), rot=(1.3, 0, 0), R=0.035, r=0.008))
    # cổ + đầu
    hz = Z0 + 0.82
    p.append(prim('cyl', 'skin', loc=(0, 0, Z0 + 0.75), r1=0.045, h=0.04))
    beard = {'K': 3.0, 'A': None, 'E': 3.4}[kind]
    p += head(hz, beard, r=0.088)
    # mũ
    if kind == 'K':   # mũ cao viền vàng, chóp vuông
        p.append(prim('cyl', 'body', loc=(0, 0.01, hz + 0.1), r1=0.082, r2=0.092, h=0.13))
        p.append(prim('torus', 'gold', loc=(0, 0.01, hz + 0.045), R=0.086, r=0.012))
        p.append(bevel(prim('box', 'body', loc=(0, 0.01, hz + 0.18), scale=(0.22, 0.15, 0.03), smooth=False), 0.008))
        p.append(bevel(prim('box', 'gold', loc=(0, 0.01, hz + 0.195), scale=(0.23, 0.16, 0.008), smooth=False), 0.003))
        p.append(bevel(prim('box', 'gold', loc=(0, -0.07, hz + 0.1), scale=(0.05, 0.01, 0.06), smooth=False), 0.004))
        for sx in (-1, 1):
            p.append(prim('sphere', 'gold', loc=(sx * 0.1, 0.01, hz + 0.17), r=0.016))
    elif kind == 'A':  # mũ quan cao
        p.append(prim('cyl', 'body', loc=(0, 0.01, hz + 0.1), r1=0.082, r2=0.07, h=0.14))
        p.append(prim('torus', 'gold', loc=(0, 0.01, hz + 0.045), R=0.084, r=0.011))
        p.append(bevel(prim('box', 'body', loc=(0, 0.03, hz + 0.18), scale=(0.07, 0.1, 0.07), smooth=False), 0.01))
        p.append(bevel(prim('box', 'gold', loc=(0, -0.055, hz + 0.12), scale=(0.04, 0.01, 0.04), smooth=False), 0.004))
    else:              # mũ phốc đầu, hai dải buông
        p.append(prim('sphere', 'body', loc=(0, 0.015, hz + 0.06), scale=(1, 1, 0.75), r=0.096))
        p.append(prim('cyl', 'body', loc=(0, 0.03, hz + 0.13), r1=0.05, r2=0.045, h=0.07))
        p.append(prim('torus', 'gold', loc=(0, 0.015, hz + 0.035), R=0.094, r=0.01))
        for sx in (-1, 1):
            p.append(bevel(prim('box', 'body', loc=(sx * 0.14, 0.05, hz + 0.08), rot=(0, sx * 0.15, 0), scale=(0.12, 0.01, 0.03), smooth=False), 0.005))
    return join(kind, p)

# ---------- XE: tháp gạch tròn, mái chùa, cờ ----------
def make_chariot():
    p = base()
    z = Z0 - 0.02
    tower = lathe('tower', [(0, z), (0.24, z), (0.235, z + 0.5), (0, z + 0.5)], 'body', 32, smooth=False)
    p.append(tower)
    # các hàng gạch: vòng vữa + gạch so le
    for i in range(7):
        zz = z + 0.035 + i * 0.07
        p.append(prim('torus', 'cream', loc=(0, 0, zz), R=0.238, r=0.0055, segs=48, minor=4))
        for k in range(12):
            a = (k + 0.5 * (i % 2)) / 12 * math.tau
            if abs(math.atan2(math.sin(a), math.cos(a)) + math.pi / 2) < 0.4 and zz < z + 0.32: continue  # chừa cổng
            p.append(prim('box', 'cream', loc=(math.cos(a) * 0.238, math.sin(a) * 0.238, zz + 0.035), rot=(0, 0, a),
                          scale=(0.008, 0.012, 0.065), smooth=False))
    # cổng vòm: khung kem + cửa tối
    p.append(bevel(prim('box', 'dark', loc=(0, -0.22, z + 0.12), scale=(0.13, 0.06, 0.24), smooth=False), 0.01))
    p.append(prim('cyl', 'dark', loc=(0, -0.22, z + 0.24), rot=(math.pi / 2, 0, 0), r1=0.065, h=0.06))
    arch = prim('torus', 'cream', loc=(0, -0.245, z + 0.24), rot=(math.pi / 2, 0, 0), R=0.085, r=0.022, segs=32)
    p.append(arch)
    for sx in (-1, 1):
        p.append(bevel(prim('box', 'cream', loc=(sx * 0.085, -0.245, z + 0.12), scale=(0.04, 0.04, 0.24), smooth=False), 0.006))
    # đỉnh thành: gờ + lỗ châu mai kem
    zt = z + 0.5
    p.append(bevel(lathe('ledge', [(0, zt), (0.27, zt), (0.27, zt + 0.05), (0, zt + 0.05)], 'cream', 32, smooth=False), 0.006))
    for k in range(10):
        a = k / 10 * math.tau
        p.append(bevel(prim('box', 'cream', loc=(math.cos(a) * 0.245, math.sin(a) * 0.245, zt + 0.1), rot=(0, 0, a),
                            scale=(0.05, 0.08, 0.09), smooth=False), 0.008))
    # lầu nhỏ + mái chùa cong
    p.append(lathe('kiosk', [(0, zt + 0.05), (0.11, zt + 0.05), (0.1, zt + 0.2), (0, zt + 0.2)], 'body', 16, smooth=False))
    for k in range(4):
        a = k / 4 * math.tau + math.pi / 4
        p.append(prim('cyl', 'gold', loc=(math.cos(a) * 0.1, math.sin(a) * 0.1, zt + 0.125), r1=0.012, h=0.15, segs=8))
    roof = lathe('roof', [(0, zt + 0.19), (0.2, zt + 0.19), (0.215, zt + 0.215), (0.14, zt + 0.24), (0.06, zt + 0.3), (0, zt + 0.31)], 'body', 48)
    p.append(roof)
    p.append(prim('torus', 'gold', loc=(0, 0, zt + 0.2), R=0.205, r=0.012, segs=48))
    for k in range(4):  # đầu đao cong vút
        a = k / 4 * math.tau + math.pi / 4
        p.append(tube('eave', [(math.cos(a) * 0.17, math.sin(a) * 0.17, zt + 0.2), (math.cos(a) * 0.24, math.sin(a) * 0.24, zt + 0.23), (math.cos(a) * 0.26, math.sin(a) * 0.26, zt + 0.27, 0.006)], 0.014, 'gold', 1))
    # cột cờ + lá cờ bay
    p.append(prim('cyl', 'gold', loc=(0, 0, zt + 0.42), r1=0.008, h=0.24, segs=8))
    p.append(prim('sphere', 'gold', loc=(0, 0, zt + 0.55), r=0.016))
    bm = bmesh.new()
    W, H, n = 0.2, 0.09, 8
    rows = []
    for i in range(n + 1):
        x = i / n * W
        wave = 0.02 * math.sin(i / n * math.pi * 2)
        rows.append([bm.verts.new((x, wave, zt + 0.52 - j * H)) for j in (0, 1)])
    for i in range(n):
        bm.faces.new((rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]))
    flag = mesh_obj('flag', bm, 'body')
    solid(flag, 0.006)
    p.append(flag)
    return join('R', p)

# ---------- MÃ: ngựa trắng chồm lên ----------
def make_horse():
    p = base(); n0 = len(p)
    z = Z0
    # thân (kem) — xương sống chếch lên ~40°
    N = [
        (0, 0.13, z + 0.30, 0.13, 1, 1.15),   # 0 mông
        (0, 0.04, z + 0.38, 0.14, 1, 1.1),    # 1 bụng
        (0, -0.06, z + 0.48, 0.14, 1, 1.1),   # 2 ngực
        (0, -0.08, z + 0.6, 0.09),            # 3 cổ dưới
        (0, -0.07, z + 0.72, 0.075),          # 4 cổ trên
        (0, -0.1, z + 0.79, 0.07, 1, 1.1),    # 5 gáy/đầu
        (0, -0.2, z + 0.77, 0.058),           # 6 mặt
        (0, -0.28, z + 0.72, 0.048),          # 7 mõm
        # chân sau đứng trên mây
        (0.07, 0.15, z + 0.24, 0.055), (0.07, 0.19, z + 0.12, 0.035), (0.07, 0.13, z + 0.02, 0.03),   # 8-10
        (-0.07, 0.15, z + 0.24, 0.055), (-0.07, 0.1, z + 0.12, 0.035), (-0.07, 0.12, z + 0.02, 0.03), # 11-13
        # chân trước giơ cao, co gối
        (0.065, -0.1, z + 0.44, 0.045), (0.07, -0.2, z + 0.44, 0.032), (0.07, -0.2, z + 0.33, 0.028), # 14-16
        (-0.065, -0.1, z + 0.44, 0.045), (-0.07, -0.18, z + 0.5, 0.032), (-0.07, -0.23, z + 0.42, 0.028),  # 17-19
        # tai
        (0.03, -0.08, z + 0.83, 0.018), (0.035, -0.07, z + 0.88, 0.006),  # 20-21
        (-0.03, -0.08, z + 0.83, 0.018), (-0.035, -0.07, z + 0.88, 0.006),  # 22-23
    ]
    E = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 7),
         (0, 8), (8, 9), (9, 10), (0, 11), (11, 12), (12, 13),
         (2, 14), (14, 15), (15, 16), (2, 17), (17, 18), (18, 19),
         (5, 20), (20, 21), (5, 22), (22, 23)]
    p.append(skin('horse', N, E, 'cream', 2))
    # móng vàng
    for c in ((0.07, 0.13, z + 0.01), (-0.07, 0.12, z + 0.01), (0.07, -0.2, z + 0.31), (-0.07, -0.23, z + 0.4)):
        p.append(prim('cyl', 'gold', loc=c, r1=0.03, r2=0.032, h=0.03, segs=12))
    # bờm màu phe bay phía sau cổ
    p.append(skin('mane', [(0, -0.06, z + 0.82, 0.03, 0.6, 1), (0, -0.02, z + 0.74, 0.05, 0.5, 1), (0, 0.0, z + 0.64, 0.05, 0.5, 1), (0, 0.02, z + 0.54, 0.035, 0.5, 1)],
                  [(0, 1), (1, 2), (2, 3)], 'body', 2))
    for i in range(4):  # các lọn bờm
        p.append(tube('lock', [(0, -0.02 + i * 0.01, z + 0.78 - i * 0.07, 0.025), (0, 0.06 + i * 0.01, z + 0.74 - i * 0.07, 0.015), (0, 0.1, z + 0.68 - i * 0.07, 0.006)], 0.02, 'body', 1))
    # đuôi
    p.append(tube('tail', [(0, 0.2, z + 0.32, 0.035), (0, 0.28, z + 0.22, 0.04), (0, 0.27, z + 0.08, 0.03), (0, 0.22, z + 0.02, 0.012)], 0.03, 'body', 2))
    # yên + tấm phủ lưng màu phe viền vàng
    saddle = subsurf(prim('sphere', 'body', loc=(0, 0.06, z + 0.42), rot=(0.75, 0, 0), scale=(1.12, 0.95, 0.75), r=0.13), 1)
    p.append(saddle)
    p.append(prim('torus', 'gold', loc=(0, 0.06, z + 0.4), rot=(0.75, 0, 0), scale=(1.1, 0.95, 1), R=0.13, r=0.008))
    # giáp ngực + dây cương vàng
    p.append(subsurf(prim('sphere', 'body', loc=(0, -0.13, z + 0.5), rot=(0.7, 0, 0), scale=(1.1, 0.4, 0.8), r=0.1), 1))
    p.append(prim('torus', 'gold', loc=(0, -0.08, z + 0.62), rot=(0.9, 0, 0), R=0.075, r=0.01))
    p.append(prim('torus', 'gold', loc=(0, -0.22, z + 0.75), rot=(1.2, 0, 0), R=0.05, r=0.008))
    p.append(tube('rein', [(0.05, -0.23, z + 0.75), (0.07, -0.12, z + 0.66), (0.06, 0.0, z + 0.55)], 0.006, 'gold', 1))
    p.append(tube('rein2', [(-0.05, -0.23, z + 0.75), (-0.07, -0.12, z + 0.66), (-0.06, 0.0, z + 0.55)], 0.006, 'gold', 1))
    for sx in (-1, 1):
        p.append(prim('sphere', 'dark', loc=(sx * 0.04, -0.17, z + 0.79), r=0.012, u=10, v=6))
    grow(p[n0:], 1.18)
    turn(p[n0:], 35)
    return join('H', p)

# ---------- PHÁO: thần công bánh xe gỗ ----------
def make_cannon():
    p = base(); n0 = len(p)
    z = Z0
    # giá pháo
    for sx in (-1, 1):
        p.append(bevel(prim('box', 'body', loc=(sx * 0.09, 0.06, z + 0.1), rot=(-0.25, 0, 0), scale=(0.05, 0.4, 0.13), smooth=False), 0.015))
    p.append(bevel(prim('box', 'body', loc=(0, 0.2, z + 0.03), scale=(0.2, 0.12, 0.05), smooth=False), 0.01))
    # bánh xe gỗ kem viền vàng
    for sx in (-1, 1):
        wx = sx * 0.17
        p.append(aim(prim('torus', 'cream', loc=(wx, -0.03, z + 0.15), R=0.135, r=0.022, segs=40), (1, 0, 0)))
        p.append(aim(prim('torus', 'gold', loc=(wx + sx * 0.022, -0.03, z + 0.15), R=0.135, r=0.009, segs=40), (1, 0, 0)))
        for k in range(8):
            a = k / 8 * math.pi
            p.append(prim('box', 'cream', loc=(wx, -0.03, z + 0.15), rot=(a, 0, 0), scale=(0.018, 0.018, 0.26)))
        p.append(aim(prim('cyl', 'gold', loc=(wx, -0.03, z + 0.15), r1=0.035, r2=0.025, h=0.05, segs=16), (sx, 0, 0)))
    p.append(aim(prim('cyl', 'dark', loc=(0, -0.03, z + 0.15), r1=0.018, h=0.36, segs=12), (1, 0, 0)))
    # nòng pháo
    barrel = lathe('barrel', [(0, -0.3), (0.045, -0.31), (0.07, -0.28), (0.095, -0.22), (0.1, -0.15), (0.092, 0.05),
                              (0.08, 0.22), (0.095, 0.25), (0.1, 0.3), (0.06, 0.31), (0.055, 0.15), (0, 0.15)], 'body', 40)
    subsurf(barrel, 1)
    bp = [barrel, prim('sphere', 'gold', loc=(0, 0, -0.33), r=0.035)]
    for zz, R in ((-0.2, 0.102), (-0.08, 0.098), (0.06, 0.092), (0.24, 0.1), (0.3, 0.1)):
        bp.append(prim('torus', 'gold', loc=(0, 0, zz), R=R, r=0.014, minor=8))
    bp.append(aim(prim('cyl', 'gold', loc=(0, 0, -0.05), r1=0.022, h=0.24, segs=12), (1, 0, 0)))  # chốt ngang
    T = Matrix.Translation((0, 0.0, z + 0.3)) @ Matrix.Rotation(math.radians(-62), 4, 'X')
    bpy.context.view_layer.update()
    for o in bp: o.matrix_world = T @ o.matrix_world
    p += bp
    grow(p[n0:], 1.3)
    turn(p[n0:], 30)
    return join('C', p)

# ---------- TỐT: lính mặc giáp cầm giáo ----------
def make_soldier():
    p = base()
    z = Z0
    # chân, ủng
    for sx in (-1, 1):
        p.append(skin('leg', [(sx * 0.055, 0, z + 0.3, 0.045), (sx * 0.06, -0.01, z + 0.15, 0.04), (sx * 0.06, -0.02, z + 0.05, 0.042)], [(0, 1), (1, 2)], 'body', 2))
        p.append(skin('boot', [(sx * 0.06, 0.0, z + 0.1, 0.045), (sx * 0.06, -0.02, z + 0.02, 0.045, 1, 0.6), (sx * 0.06, -0.08, z + 0.02, 0.035, 1, 0.5)], [(0, 1), (1, 2)], 'dark', 2))
    # thân giáp
    torso = lathe('torso', [(0, z + 0.3), (0.13, z + 0.3), (0.135, z + 0.38), (0.12, z + 0.48), (0.14, z + 0.6), (0.15, z + 0.66), (0.08, z + 0.72), (0, z + 0.72)], 'body', 32, sy=0.75)
    p.append(subsurf(torso, 1))
    # vảy giáp vàng: các hàng hạt
    for i, zz in enumerate([z + 0.5, z + 0.55, z + 0.6]):
        for k in range(14):
            a = (k + 0.5 * (i % 2)) / 14 * math.tau
            r = 0.128 + i * 0.006
            p.append(prim('sphere', 'gold', loc=(math.cos(a) * r, math.sin(a) * r * 0.77, zz), scale=(1, 1, 0.7), r=0.016, u=8, v=6))
    # váy giáp (các tấm)
    for k in range(10):
        a = k / 10 * math.tau
        pl = bevel(prim('box', 'body', loc=(math.cos(a) * 0.14, math.sin(a) * 0.11, z + 0.3), rot=(0, 0, a + math.pi / 2), scale=(0.08, 0.02, 0.14), smooth=False), 0.006)
        pl.rotation_euler = (math.sin(a) * -0.18, math.cos(a) * 0.18, a + math.pi / 2)
        p.append(pl)
        p.append(prim('box', 'gold', loc=(math.cos(a) * 0.147, math.sin(a) * 0.117, z + 0.24), rot=pl.rotation_euler, scale=(0.08, 0.022, 0.012)))
    p.append(prim('torus', 'gold', loc=(0, 0, z + 0.42), scale=(1, 0.77, 1), R=0.13, r=0.018))
    p.append(prim('sphere', 'gold', loc=(0, -0.1, z + 0.42), scale=(1.2, 0.5, 1), r=0.026))
    # tay: phải cầm giáo, trái nắm hờ
    p.append(skin('armR', [(0.14, 0, z + 0.65, 0.04), (0.19, -0.02, z + 0.52, 0.036), (0.17, -0.1, z + 0.48, 0.034)], [(0, 1), (1, 2)], 'body', 2))
    p.append(skin('armL', [(-0.14, 0, z + 0.65, 0.04), (-0.18, 0.0, z + 0.5, 0.036), (-0.15, -0.04, z + 0.4, 0.034)], [(0, 1), (1, 2)], 'body', 2))
    p.append(prim('sphere', 'skin', loc=(0.17, -0.13, z + 0.48), r=0.03))
    p.append(prim('sphere', 'skin', loc=(-0.15, -0.05, z + 0.37), r=0.03))
    for sx in (-1, 1):  # giáp vai
        p.append(subsurf(prim('sphere', 'body', loc=(sx * 0.14, 0, z + 0.66), scale=(1.2, 1, 0.6), r=0.06), 1))
        p.append(prim('torus', 'gold', loc=(sx * 0.14, 0, z + 0.645), scale=(1.2, 1, 1), R=0.055, r=0.008))
    # đầu + mũ trụ
    hz = z + 0.8
    p.append(prim('cyl', 'skin', loc=(0, 0, z + 0.73), r1=0.035, h=0.05))
    p += head(hz, None, r=0.068, hair=False)
    helm = prim('sphere', 'body', loc=(0, 0.005, hz + 0.01), r=0.078)
    for v in helm.data.vertices:
        if v.co.z < 0.0: v.co.z = 0.0
    p.append(helm)
    p.append(prim('torus', 'gold', loc=(0, 0.005, hz + 0.012), R=0.078, r=0.011))
    p.append(prim('cyl', 'gold', loc=(0, 0.005, hz + 0.1), r1=0.018, r2=0.008, h=0.04, segs=10))
    p.append(prim('sphere', 'body', loc=(0, 0.005, hz + 0.13), scale=(0.8, 0.8, 1.2), r=0.022))
    for sx in (-1, 1):  # che tai
        p.append(bevel(prim('box', 'body', loc=(sx * 0.07, 0.02, hz - 0.03), scale=(0.014, 0.06, 0.07), smooth=False), 0.005))
    # giáo
    sx, sy_ = 0.17, -0.13
    p.append(prim('cyl', 'dark', loc=(sx, sy_, z + 0.55), r1=0.011, h=1.1, segs=10))
    p.append(prim('cyl', 'gold', loc=(sx, sy_, z + 1.1), r1=0.018, h=0.03, segs=10))
    tip = prim('sphere', 'steel', loc=(sx, sy_, z + 1.19), scale=(0.35, 0.12, 1.0), r=0.08)
    p.append(tip)
    p.append(skin('tassel', [(sx, sy_, z + 1.09, 0.012), (sx, sy_ - 0.01, z + 1.03, 0.03), (sx, sy_ - 0.015, z + 0.98, 0.01)], [(0, 1), (1, 2)], 'body', 2))
    return join('P', p)

pieces = [person('K'), person('A'), person('E'), make_chariot(), make_horse(), make_cannon(), make_soldier()]
for o in pieces:
    o.location = (0, 0, 0)
    # giảm số mặt cho game nhẹ (32 quân trên bàn)
    mod(o, 'DECIMATE', ratio=0.5)
    bake(o)
    for f in o.data.polygons: f.use_smooth = True
    print(f'{o.name}: {len(o.data.polygons)} mặt')

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=False, export_apply=True,
                          export_yup=True, export_materials='EXPORT',
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
print('Đã xuất', os.path.abspath(OUT_GLB))

# ---------- Ảnh xem trước: 2 hàng giống ảnh mẫu ----------
if RENDER:
    black = {k: make_mat(k + '_b', c, me, ro) for k, c, me, ro in [
        ('body', (0.03, 0.04, 0.075), 0.15, 0.35), ('base', (0.025, 0.03, 0.055), 0.25, 0.3)]}
    order = ['K', 'A', 'E', 'R', 'H', 'C', 'P', 'P']
    byname = {o.name: o for o in pieces}
    used = set()
    for row, (y, zrow, mats) in enumerate(((0.9, 0.55, None), (-0.6, 0.0, black))):
        for i, n in enumerate(order):
            src = byname[n]
            o = src if (n not in used and mats is None) else src.copy()
            if o is not src: o.data = src.data.copy(); scene.collection.objects.link(o)
            used.add(n)
            o.location = (i * 1.0 - 3.5, y, zrow)
            md = prim('cyl', 'body', loc=(o.location.x, y - 0.418, zrow + 0.135), rot=(math.pi / 2, 0, 0), r1=0.105, h=0.02, segs=32)
            rg = prim('torus', 'gold', loc=(o.location.x, y - 0.43, zrow + 0.135), rot=(math.pi / 2, 0, 0), R=0.105, r=0.01, segs=32)
            if mats: md.material_slots[0].material = mats['body']
            if mats:
                for slot in o.material_slots:
                    if slot.material and slot.material.name in mats: slot.material = mats[slot.material.name]
    # bục gỗ 2 tầng
    wood = make_mat('wood', (0.25, 0.08, 0.03), 0.0, 0.35)
    for loc, sc in (((0, 0.9, 0.27), (9.2, 1.3, 0.56)), ((0, -0.3, -0.1), (9.6, 3.2, 0.2))):
        bpy.ops.mesh.primitive_cube_add(location=loc); c = bpy.context.active_object; c.scale = (sc[0] / 2, sc[1] / 2, sc[2] / 2)
        c.data.materials.append(wood)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam)
    cam.location = (0, -8.4, 2.9); cam.rotation_euler = (math.radians(79), 0, 0); cam.data.lens = 40
    scene.camera = cam
    for loc, e, s in (((3, -6, 6), 800, 4), ((-6, -4, 3), 300, 4), ((0, 5, 6), 600, 5)):
        L = bpy.data.objects.new('L', bpy.data.lights.new('L', 'AREA')); L.data.energy = e; L.data.size = s
        L.location = loc; L.rotation_euler = (Vector((0, 0, 0.8)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(L)
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.6, 0.68, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.3
    scene.render.engine = 'CYCLES'; scene.cycles.samples = int(os.environ.get('SAMPLES', 32)); scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1672, 941
    scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    print('Đã render', OUT_PNG)
