"""Original exterior interpretation of the Wolverine V4 Pro.

Run: blender -b -t 6 --python tools/model_wolverine_v4.py -- --output artifacts/wolverine-v4-prototype
Reference geometry is approximate; no hidden hardware is depicted.
"""

import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector


def args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default="artifacts/wolverine-v4-prototype")
    parser.add_argument("--only", choices=("front", "rear", "side", "top", "perspective", "macro", "exploded"))
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])


OPTIONS = args()
OUT = Path(OPTIONS.output).resolve()
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def make_micro_normal():
    """Original deterministic fine-grain normal map shared by polymer materials."""
    width = height = 256
    rng = random.Random(4604)
    noise = [[rng.random() for _ in range(width)] for _ in range(height)]
    pixels = []
    for y in range(height):
        for x in range(width):
            dx = (noise[y][(x + 1) % width] - noise[y][(x - 1) % width]) * 0.12
            dy = (noise[(y + 1) % height][x] - noise[(y - 1) % height][x]) * 0.12
            length = math.sqrt(dx * dx + dy * dy + 1)
            pixels.extend((0.5 - dx / (2 * length), 0.5 - dy / (2 * length),
                           0.5 + 1 / (2 * length), 1))
    img = bpy.data.images.new("Original polymer micrograin normal", width, height)
    img.pixels = pixels
    img.colorspace_settings.name = "Non-Color"
    img.filepath_raw = str(OUT / "polymer-micro-normal.png")
    img.file_format = "PNG"
    img.save()
    return img


MICRO_NORMAL = make_micro_normal()


def mat(name, color, metallic=0, roughness=0.5, emissive=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    if roughness >= 0.3:
        tex = m.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = MICRO_NORMAL
        normal = m.node_tree.nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = 0.28 if roughness > 0.7 else 0.15
        m.node_tree.links.new(tex.outputs["Color"], normal.inputs["Color"])
        m.node_tree.links.new(normal.outputs["Normal"], p.inputs["Normal"])
    if emissive:
        p.inputs["Emission Color"].default_value = (*emissive, 1)
        p.inputs["Emission Strength"].default_value = 0.35
    return m


shell = mat("Graphite polymer / satin", (0.010, 0.013, 0.016), 0.04, 0.52)
back = mat("Rear polymer / fine matte", (0.007, 0.009, 0.011), 0.03, 0.71)
face = mat("Magnetic faceplate / charcoal", (0.016, 0.020, 0.024), 0.12, 0.43)
underplate = mat("Smoked molded layer below faceplate", (0.075, 0.086, 0.090), 0.08, 0.27)
underplate.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.67
underplate.surface_render_method = "DITHERED"
grip = mat("Textured grip / dark", (0.006, 0.008, 0.009), 0.01, 0.84)
rubber = mat("Thumbstick rubber", (0.005, 0.006, 0.007), 0.0, 0.90)
button = mat("PBT button / satin", (0.019, 0.022, 0.025), 0.01, 0.57)
ring = mat("Machined dark ring", (0.034, 0.041, 0.048), 0.35, 0.34)
seam = mat("Shadow seams", (0.005, 0.008, 0.007), 0.0, 0.9)
green = mat("Accent green", (0.23, 0.83, 0.04), 0.04, 0.36, (0.05, 0.18, 0.005))
white = mat("Control legends", (0.65, 0.76, 0.68), 0.0, 0.47)


def finish(obj, material, bevel=0, smooth=True):
    obj.data.materials.append(material)
    if smooth and obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if bevel:
        mod = obj.modifiers.new("Machined edge radii", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.affect = "EDGES"
        n = obj.modifiers.new("Weighted surface normals", "WEIGHTED_NORMAL")
        n.keep_sharp = True
    return obj


def uv_sphere(name, loc, scale, material, segments=40, rings=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=(loc[0] * 0.8, loc[1] * 1.3, loc[2]))
    o = bpy.context.object
    o.name = name
    o.scale = (scale[0] * 0.82, scale[1] * 0.82, scale[2])
    return finish(o, material)


def cylinder(name, loc, radius, depth, material, vertices=64, bevel=0.025):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius * 0.82, depth=depth, location=(loc[0] * 0.8, loc[1] * 1.3, loc[2]))
    o = bpy.context.object
    o.name = name
    return finish(o, material, bevel)


def cube(name, loc, scale, material, bevel=0.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(loc[0] * 0.8, loc[1] * 1.3, loc[2]))
    o = bpy.context.object
    o.name = name
    o.dimensions = (scale[0] * 0.82, scale[1] * 0.82, scale[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, material, bevel)


def poly_solid(name, xy, z_low, z_high, material, bevel=0.04):
    n = len(xy)
    silhouette_y = 1.15 if name.startswith(("02_Rear_shell", "06_")) else 1.3
    verts = [
        (x * 0.8, y * silhouette_y, z_low - (0.10 * abs(x) / 2.33 + 0.025 * max(0, -y)) if "chassis" in name.lower() else z_low)
        for x, y in xy
    ] + [
        (x * 0.8, y * silhouette_y, z_high + (0.055 * max(0, 1 - (x / 2.3) ** 2) * max(0, 1 - (y / 1.5) ** 2) if "chassis" in name.lower() else 0))
        for x, y in xy
    ]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new(name="Planar reference UV")
    for loop in mesh.loops:
        vertex = mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (vertex.x / 4.0 + 0.5, vertex.y / 3.0 + 0.5)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return finish(o, material, bevel)


def organic_chassis(name, xy, material):
    """Contoured shell rings; avoids a constant-thickness slab side profile."""
    profile = [(-0.69, 0.86), (-0.64, 0.96), (-0.44, 1.00),
               (-0.16, 1.00), (0.07, 0.97), (0.14, 0.89)]
    n = len(xy)
    verts = []
    for z, radial_scale in profile:
        for x, y in xy:
            verts.append((x * 0.8 * radial_scale,
                          y * 1.15 * radial_scale,
                          z))
    faces = [tuple(reversed(range(n)))]
    for ring_index in range(len(profile) - 1):
        for i in range(n):
            nxt = (i + 1) % n
            a = ring_index * n
            b = (ring_index + 1) * n
            faces.append((a + i, a + nxt, b + nxt, b + i))
    faces.append(tuple((len(profile) - 1) * n + i for i in range(n)))
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new(name="Shell UV")
    for loop in mesh.loops:
        v = mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (v.x / 4 + 0.5, v.y / 3 + 0.5)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, material, 0.035)


def curve_line(name, pts, radius, material, closed=False, rescale=True):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth = radius
    data.bevel_resolution = 3
    s = data.splines.new("POLY")
    s.points.add(len(pts) - 1)
    for p, co in zip(s.points, pts):
        p.co = (co[0] * 0.8, co[1] * 1.3, co[2], 1) if rescale else (*co, 1)
    s.use_cyclic_u = closed
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material)
    return o


def circle_line(name, cx, cy, z, radius, tube, material):
    return curve_line(name, [(cx * 0.8 + radius * 0.82 * math.cos(i * math.tau / 64), cy * 1.3 + radius * 0.82 * math.sin(i * math.tau / 64), z) for i in range(64)], tube, material, True, False)


def legend(name, text, loc, size=0.085, material=white):
    c = bpy.data.curves.new(name, "FONT")
    c.body = text
    c.align_x = "CENTER"
    c.align_y = "CENTER"
    c.size = size * 0.82
    c.extrude = 0.0008
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    o.location = (loc[0] * 0.8, loc[1] * 1.3, loc[2])
    o.data.materials.append(material)
    return o


def smooth_loop(points, steps=4):
    result = []
    for i in range(len(points)):
        p0, p1, p2, p3 = (points[(i + j) % len(points)] for j in (-1, 0, 1, 2))
        for j in range(steps):
            t = j / steps
            t2, t3 = t * t, t * t * t
            result.append(tuple(0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
                (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
                (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3) for k in range(2)))
    return result


# Approximately symmetric silhouette based on Razer's front/rear guide diagrams.
outline = smooth_loop([(-1.25, 0.64), (-1.52, 0.62), (-1.80, 0.51), (-1.96, 0.29), (-2.10, -0.10), (-2.27, -0.55), (-2.33, -0.88), (-2.25, -1.13), (-2.10, -1.28), (-1.89, -1.24), (-1.65, -1.02), (-1.44, -0.84), (-1.10, -0.75), (-0.58, -0.78), (0, -0.80), (0.58, -0.78), (1.10, -0.75), (1.44, -0.84), (1.65, -1.02), (1.89, -1.24), (2.10, -1.28), (2.25, -1.13), (2.33, -0.88), (2.27, -0.55), (2.10, -0.10), (1.96, 0.29), (1.80, 0.51), (1.52, 0.62), (1.25, 0.64), (0.72, 0.58), (0, 0.55), (-0.72, 0.58)])
organic_chassis("01_Main_chassis_visible_exterior", outline, shell)
poly_solid("02_Rear_shell", [(x * 0.985, y * 0.98) for x, y in outline], -0.72, -0.60, back, 0.10)
curve_line("03_Perimeter_parting_seam", [(x * 0.8 * 0.995, y * 1.15 * 0.995, -0.58 - 0.08 * abs(x) / 2.33) for x, y in outline], 0.009, seam, True, False)

# The real magnetic faceplate has several apertures. This independently animated
# central contour avoids depicting unverified latches or internal framing.
face_outline = smooth_loop([(-1.55, 0.52), (-1.01, 0.50), (-0.56, 0.42), (0, 0.39), (0.56, 0.42), (1.01, 0.50), (1.55, 0.52), (1.75, 0.38), (1.82, 0.09), (1.66, -0.38), (1.36, -0.63), (0.96, -0.61), (0.47, -0.68), (0, -0.69), (-0.47, -0.68), (-0.96, -0.61), (-1.36, -0.63), (-1.66, -0.38), (-1.82, 0.09), (-1.75, 0.38)])
faceplate = poly_solid("04_Magnetic_faceplate", face_outline, 0.135, 0.19, face, 0)
clear_layer = poly_solid("04b_Visible_smoked_underplate", face_outline, 0.122, 0.134, underplate, 0)

# Cut real openings through the magnetic faceplate instead of letting buttons
# intersect a solid slab. The cuts reveal only the verified exterior chassis.
apertures = [(-1.13, 0.05, 0.41), (0.79, -0.39, 0.40),
             (-0.83, -0.46, 0.32), (0, 0.225, 0.18)]
apertures += [(x, y, 0.125) for x, y in
              [(1.34, 0.18), (1.62, -0.06), (1.34, -0.31), (1.06, -0.06)]]
apertures += [(x, y, 0.09) for x, y in
              [(-0.31, -0.015), (0.31, -0.015), (0, -0.26), (0, -0.51)]]
for layer in (faceplate, clear_layer):
    for i, (x, y, radius) in enumerate(apertures):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius * 0.82, depth=0.4,
                                            location=(x * 0.8, y * 1.3, 0.17))
        cutter = bpy.context.object
        cutter.name = f"Temporary_aperture_{i:02}"
        mod = layer.modifiers.new(f"Aperture_{i:02}", "BOOLEAN")
        mod.operation = "DIFFERENCE"
        mod.solver = "EXACT"
        mod.object = cutter
        cutter.select_set(False)
        layer.select_set(True)
        bpy.context.view_layer.objects.active = layer
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
    bevel_mod = layer.modifiers.new("Opening edge fillets", "BEVEL")
    bevel_mod.width = 0.013 if layer == clear_layer else 0.018
    bevel_mod.segments = 3
    layer.modifiers.new("Surface normals", "WEIGHTED_NORMAL")
curve_line("05_Faceplate_border", [(x, y, 0.192) for x, y in face_outline], 0.009, ring, True)

for i, (x, y) in enumerate([(-1.56, 0.36), (-0.62, 0.29), (0.62, 0.29),
                            (1.56, 0.36), (-1.46, -0.48), (1.46, -0.48)]):
    cylinder(f"05b_Visible_underplate_fastener_{i:02}", (x, y, 0.146),
             0.026, 0.012, ring, 24, 0.004)

for side, sign in [("L", -1), ("R", 1)]:
    # Molded, rubberized grip islands on the back. Fine lines imply texture without
    # relying on a copyrighted texture map.
    panel = smooth_loop([(sign * x, y) for x, y in
                         [(1.47, -0.39), (1.73, -0.33), (2.02, -0.51),
                          (2.22, -0.91), (2.13, -1.20), (1.91, -1.24),
                          (1.72, -1.02), (1.52, -0.80)]])
    if sign < 0:
        panel.reverse()
    poly_solid(f"06_{side}_grip_overlay", panel, -0.86, -0.81, grip, 0.02)
    for j in range(13):
        y = -1.10 + j * 0.065
        x = sign * (1.92 + 0.12 * math.sin((j / 12) * math.pi))
        curve_line(f"07_{side}_grip_microgroove_{j:02}", [(x * 0.8 - sign * 0.09, y * 1.15, -0.866), (x * 0.8 + sign * 0.10, (y + 0.018) * 1.15, -0.866)], 0.002, ring, False, False)

# Thumbstick sockets and removable caps. Off-axis Xbox layout is intentional.
for name, x, y in [("Left", -1.13, 0.05), ("Right", 0.79, -0.39)]:
    cylinder(f"10_{name}_socket_shadow", (x, y, 0.205), 0.405, 0.032, seam)
    circle_line(f"11_{name}_socket_rim", x, y, 0.238, 0.39, 0.017, ring)
    cylinder(f"12_{name}_stem", (x, y, 0.28), 0.16, 0.16, shell)
    cap = cylinder(f"13_{name}_removable_thumbstick_cap", (x, y, 0.38), 0.285, 0.11, rubber, bevel=0.04)
    circle_line(f"14_{name}_cap_lip", x, y, 0.442, 0.265, 0.014, ring)
    cylinder(f"15_{name}_cap_concave_center", (x, y, 0.439), 0.225, 0.011, grip, bevel=0.006)
    for k in range(24):
        a = k * math.tau / 24
        uv_sphere(f"16_{name}_rim_texture_{k:02}", (x + 0.255 * math.cos(a), y + 0.255 * math.sin(a), 0.448), (0.009, 0.013, 0.005), rubber, 12, 8)

# D-pad: circular housing and raised 8-direction floating cross.
cylinder("20_Dpad_socket", (-0.83, -0.46, 0.213), 0.32, 0.035, seam)
cylinder("21_Dpad_disc", (-0.83, -0.46, 0.253), 0.28, 0.055, ring)
cube("22_Dpad_vertical", (-0.83, -0.46, 0.30), (0.14, 0.47, 0.045), button, 0.019)
cube("23_Dpad_horizontal", (-0.83, -0.46, 0.30), (0.47, 0.14, 0.045), button, 0.019)
circle_line("24_Dpad_outer_bead", -0.83, -0.46, 0.282, 0.286, 0.008, white)

# Individually named PBT ABXY controls.
for name, x, y in [("Y", 1.34, 0.18), ("B", 1.62, -0.06), ("A", 1.34, -0.31), ("X", 1.06, -0.06)]:
    cylinder(f"30_{name}_recess", (x, y, 0.205), 0.126, 0.025, seam)
    cylinder(f"31_{name}_PBT_action_button", (x, y, 0.253), 0.106, 0.065, button, 48, 0.016)
    legend(f"32_{name}_legend", name, (x, y, 0.290), 0.093, seam)

# Central cluster: Xbox, view/menu, share/function. Logos are simplified text.
cylinder("40_Xbox_button_bezel", (0, 0.225, 0.215), 0.17, 0.045, seam)
cylinder("41_Xbox_button", (0, 0.225, 0.255), 0.135, 0.05, button)
legend("42_Xbox_button_legend", "X", (0, 0.225, 0.284), 0.18, white)
legend("42_Brand_wordmark", "RAZER", (0, 0.075, 0.284), 0.07, ring)
for name, x, y, label in [("View", -0.31, -0.015, "▣"), ("Menu", 0.31, -0.015, "≡"), ("Share", 0, -0.26, "•"), ("Function", 0, -0.51, "F")]:
    if name in {"Share", "Function"}:
        cube(f"43_{name}_button", (x, y, 0.275), (0.18, 0.092, 0.034), button, 0.017)
    else:
        cylinder(f"43_{name}_button", (x, y, 0.275), 0.083, 0.034, button, 40, 0.013)
    legend(f"44_{name}_legend", label, (x, y, 0.295), 0.071)

# Shoulder silhouette, dual macro bumpers, adjustable triggers, and top USB-C.
for side, sign in [("L", -1), ("R", 1)]:
    bump = cube(f"50_{side}_shoulder_bumper", (sign * 1.40, 0.62, -0.07), (0.66, 0.22, 0.24), button, 0.09)
    bump.rotation_euler[2] = sign * -0.12
    macro = cube(f"51_{side}_M_macro_bumper", (sign * 0.95, 0.63, -0.08), (0.25, 0.16, 0.15), ring, 0.05)
    macro.rotation_euler[2] = sign * -0.1
    trig = cube(f"52_{side}_Pro_HyperTrigger", (sign * 1.66, 0.69, -0.28), (0.60, 0.27, 0.24), shell, 0.09)
    trig.rotation_euler[2] = sign * -0.18
    cube(f"53_{side}_trigger_stop_switch", (sign * 1.25, 0.40, -0.76), (0.12, 0.15, 0.04), ring, 0.02)

cube("60_USBC_port_recess", (0, 0.645, -0.11), (0.25, 0.06, 0.11), seam, 0.026)
cube("61_USBC_port_inner", (0, 0.679, -0.11), (0.17, 0.012, 0.05), ring, 0.015)
headset_port = cylinder("62_Headset_port_recess", (0, -0.80, -0.23), 0.094, 0.045, seam, 48, 0.012)
headset_port.rotation_euler[0] = math.pi / 2

for side, sign in [("L", -1), ("R", 1)]:
    for j in range(2):
        x = sign * (1.54 + j * 0.27)
        o = cube(f"70_{side}_M{3 + j if sign < 0 else 5 + j}_removable_rear_button", (x, -0.73, -0.91), (0.17, 0.42, 0.11), button, 0.035)
        o.rotation_euler[2] = sign * (0.10 if j == 0 else 0.18)

cube("71_Rear_nameplate", (0, -0.07, -0.76), (1.18, 0.37, 0.018), seam, 0.025)

# Razer's published overall dimensions are approximately 156.7 × 105.7 ×
# 65 mm. The front silhouette is shaped to that width/length ratio without
# turning circular controls into ellipses. Increase only depth for the 65 mm
# envelope; small feature positions remain visually estimated from imagery.
for o in bpy.data.objects:
    if o.type in {"MESH", "CURVE", "FONT"}:
        o.location.z *= 1.09
        o.scale.z *= 1.09

# Render helpers are excluded from GLB export.
def camera(name, location, target=(0, -0.25, 0)):
    bpy.ops.object.camera_add(location=location)
    o = bpy.context.object
    o.name = name
    direction = Vector(target) - o.location
    o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if name.endswith("rear"):
        o.rotation_euler.rotate_axis("Z", math.pi)
    o.data.type = "ORTHO"
    o.data.ortho_scale = 5.9
    return o


def area(name, loc, power, size, color):
    bpy.ops.object.light_add(type="AREA", location=loc)
    o = bpy.context.object
    o.name = name
    o.data.energy = power
    o.data.shape = "DISK"
    o.data.size = size
    o.data.color = color
    o.rotation_euler = (Vector((0, -0.2, 0)) - o.location).to_track_quat("-Z", "Y").to_euler()


area("Studio_key_softbox", (-3, 3, 5), 650, 5, (0.80, 0.95, 0.85))
area("Studio_rim_strip", (3, 0, 2.5), 470, 3, (0.47, 0.75, 0.61))
area("Studio_fill", (0, -4, 4), 300, 4, (0.67, 0.75, 1.0))
area("Studio_rear_softbox", (0, 0.2, -4), 420, 5, (0.82, 0.89, 0.97))
world = bpy.context.scene.world
world.color = (0.065, 0.065, 0.065)
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.12, 0.14, 0.13, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.55

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.render.resolution_x = 800
scene.render.resolution_y = 620
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX"

cameras = {
    "front": ((0, -0.2, 7), (0, -0.2, 0), 5.7),
    "rear": ((0, -0.2, -7), (0, -0.2, 0), 5.7),
    "side": ((7, -0.2, 1.1), (0, -0.2, 0), 4.3),
    "top": ((0, 6.0, 1.7), (0, 0, 0), 5.7),
    "perspective": ((3.8, -3.3, 5.5), (0, -0.2, 0), 5.9),
    "macro": ((1.4, -0.5, 3.2), (1.12, -0.1, 0.2), 2.25),
}

# Save the editable scene before render/export. Component names and materials persist.
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "wolverine-v4-pro.blend"))

render_dir = OUT / "previews"
render_dir.mkdir(exist_ok=True)
for name, (pos, target, scale) in cameras.items():
    if OPTIONS.only and OPTIONS.only != name:
        continue
    cam = camera("Preview_camera_" + name, pos, target)
    cam.data.ortho_scale = scale
    scene.camera = cam
    scene.render.filepath = str(render_dir / (name + ".png"))
    bpy.ops.render.render(write_still=True)

if OPTIONS.only and OPTIONS.only != "exploded":
    raise SystemExit(0)

separatable = [o for o in bpy.data.objects if (
    "Magnetic_faceplate" in o.name or "Faceplate_border" in o.name
    or any(k in o.name for k in ("removable_thumbstick_cap", "cap_lip", "cap_concave_center", "rim_texture"))
    or "removable_rear_button" in o.name
)]
original_locations = {o.name: o.location.copy() for o in separatable}
for o in separatable:
    if "faceplate" in o.name.lower():
        o.location.z += 0.58
    elif any(k in o.name for k in ("thumbstick", "cap_lip", "cap_concave_center", "rim_texture")):
        o.location.z += 0.75
        o.location.x += 0.28 if "Right" in o.name else -0.28
    else:
        o.location.z -= 0.48
        o.location.x *= 1.14
cam = camera("Preview_camera_exploded", (3.7, -3.1, 5.5))
cam.data.ortho_scale = 6.0
scene.camera = cam
scene.render.filepath = str(render_dir / "exploded.png")
bpy.ops.render.render(write_still=True)
for o in separatable:
    o.location = original_locations[o.name]

for o in bpy.data.objects:
    o.select_set(o.type in {"MESH", "CURVE", "FONT"} and not o.name.startswith("Preview_"))
bpy.context.view_layer.objects.active = next(o for o in bpy.data.objects if o.select_get())
bpy.ops.export_scene.gltf(filepath=str(OUT / "wolverine-v4-pro.glb"), export_format="GLB", use_selection=True, export_apply=True)
for o in bpy.data.objects:
    if o.select_get() and any(detail in o.name for detail in
                              ("rim_texture", "grip_microgroove", "Visible_underplate_fastener")):
        o.select_set(False)
bpy.context.view_layer.objects.active = next(o for o in bpy.data.objects if o.select_get())
bpy.ops.export_scene.gltf(filepath=str(OUT / "wolverine-v4-pro-mobile.glb"), export_format="GLB", use_selection=True, export_apply=True)
print("MODEL_OUTPUT", OUT)
