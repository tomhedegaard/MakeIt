"""The studio every clip is shot in: material, equipment, light and camera.

"Kun lyset skifter": the scene is the same in both modes, only LIGHT
changes. The body is rendered on transparency with a shadow catcher and
laid over a flat ground in the card's own colour, so the frame's edge is
exactly the card.
"""
import bpy
import numpy as np
from mathutils import Matrix, Vector

from exercises import BAR_R, BLOCK, HIGH_BAR, LIFTS, PAD, PLATE_R, PULLEY, RAILS, SEAT

AZIMUTH, ELEVATION, LENS = 57, 7, 85  # one camera angle, unless a lift gives its own `view`

LIGHT = {
    #        card, pool behind the figure, pool strength, body, steel, key, fill, rim, shadow
    "grafit": dict(card=(13, 15, 17), pool=(44, 48, 53), body=0.20, steel=0.10, key=150, fill=26, rim=330, shadow=0.9),
    "glas": dict(card=(230, 230, 233), pool=(247, 247, 249), body=0.13, steel=0.09, key=330, fill=190, rim=260, shadow=0.55),
}


def material(name, color, rough, metal=0.0, brushed=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = (color, color * 1.01, color * 1.03, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if brushed:
        b.inputs["Anisotropic"].default_value = 0.6
    return m


def mesh(name, verts, faces, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.materials.append(mat)
    if smooth:
        me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lathe(name, profile, mat, n=96):
    """Turned part around the X axis. profile: (x, radius) pairs."""
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    v = [(x, r * np.cos(a), r * np.sin(a)) for x, r in profile for a in t]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(profile) - 1) for k in range(n)]
    o = mesh(name, v, f, mat)
    o.data.set_sharp_from_angle(angle=np.radians(35))
    return o


def rod(name, a, b, r, mat):
    a, b = Vector(a), Vector(b)
    o = lathe(name, [(0, 0), (0, r), (1, r), (1, 0)], mat, 40)
    place_rod(o, a, b)
    return o


def place_rod(o, a, b):
    a, b = Vector(a), Vector(b)
    d = b - a
    o.matrix_world = Matrix.Translation(a) @ d.to_track_quat("X", "Z").to_matrix().to_4x4() @ Matrix.Diagonal((d.length, 1, 1, 1))


def box(name, size, at, mat, bevel=0.006):
    x, y, z = np.array(size) / 2
    v = [(i, k, l) for i in (-x, x) for k in (-y, y) for l in (-z, z)]
    o = mesh(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    o.location = at
    b = o.modifiers.new("bevel", "BEVEL")
    b.width, b.segments = bevel, 5
    b.harden_normals = True
    return o


class Studio:
    def __init__(self, fig, slug, light="grafit", samples=48):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.L = LIGHT[light]
        self.fig, self.slug = fig, slug
        self.azimuth, self.elevation = LIFTS[slug].get("view", (AZIMUTH, ELEVATION))
        sc = self.scene = bpy.context.scene
        sc.world = bpy.data.worlds.new("w")
        sc.world.use_nodes = True
        sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.85, 1, 1)
        sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.05 if light == "grafit" else 0.5
        sc.render.engine = "CYCLES"
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "METAL"
        sc.cycles.device = "GPU"
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
        sc.cycles.denoising_use_gpu = True  # four times quicker than on the CPU
        sc.cycles.max_bounces = 5
        sc.render.use_persistent_data = True
        sc.render.film_transparent = True
        sc.view_settings.view_transform = "Standard"
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_mode = "RGBA"

        self.body = self._skin()
        self.steel = material("stål", self.L["steel"], 0.34, 0.9, brushed=True)
        self.dark = material("mørk", self.L["steel"] * 0.45, 0.6, 0.2)
        self.man = mesh("figur", fig.co, fig.faces, self.body)
        self.man.data.attributes.new("led", "FLOAT", "POINT").data.foreach_set("value", fig.seam.astype(np.float32))
        floor = mesh("gulv", [(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [(0, 1, 2, 3)], self.dark)
        floor.is_shadow_catcher = True
        self.props = {}
        getattr(self, "_" + LIFTS[slug]["kit"])()
        self._lights()
        cam = bpy.data.cameras.new("kamera")
        cam.lens = LENS
        self.cam = bpy.data.objects.new("kamera", cam)
        sc.collection.objects.link(self.cam)
        sc.camera = self.cam

    def _skin(self):
        """Matte body with a thin darker line where the limbs meet."""
        m = material("krop", self.L["body"], 0.58)
        nodes, links = m.node_tree.nodes, m.node_tree.links
        at = nodes.new("ShaderNodeAttribute")
        at.attribute_name = "led"
        ramp = nodes.new("ShaderNodeMapRange")
        ramp.interpolation_type = "SMOOTHSTEP"
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.72, 0.95
        links.new(at.outputs["Fac"], ramp.inputs["Value"])
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        c = self.L["body"]
        mix.inputs["A"].default_value, mix.inputs["B"].default_value = (c, c * 1.01, c * 1.03, 1), (c * 0.3,) * 3 + (1,)
        links.new(ramp.outputs["Result"], mix.inputs["Factor"])
        links.new(mix.outputs["Result"], nodes["Principled BSDF"].inputs["Base Color"])
        return m

    # --- equipment
    def _big_barbell(self):
        self._barbell(PLATE_R)

    def _barbell(self, R=0.188):
        parts = [lathe("stang", [(-0.66, 0), (-0.66, BAR_R), (0.66, BAR_R), (0.66, 0)], self.steel)]
        for s in (-1, 1):
            parts.append(lathe("bøsning", [(s * x, r) for x, r in [(0.655, 0), (0.655, 0.036), (0.675, 0.036), (0.675, 0.025), (0.83, 0.025), (0.835, 0.021), (0.835, 0)]], self.steel))
            for x in (0.677,):
                t = 0.05
                pr = [(0, 0.025), (0, 0.055), (0.006, 0.06), (0.010, 0.066), (0.010, R - 0.046), (0.004, R - 0.038), (0, R - 0.032), (0, R - 0.006), (0.006, R)]
                pr = pr + [(t - a, b) for a, b in reversed(pr)]
                parts.append(lathe("skive", [(s * (x + a), b) for a, b in pr], self.dark))
        self.props["bar"] = parts

    def _bench(self):
        self._barbell()
        box("pude", (0.27, 1.16, 0.07), (0, 0.32, PAD - 0.035), self.dark, 0.022)
        box("ramme", (0.05, 1.0, 0.04), (0, 0.32, PAD - 0.095), self.steel, 0.005)
        for y in (-0.10, 0.76):
            box("ben", (0.045, 0.045, PAD - 0.13), (0, y, (PAD - 0.10) / 2), self.steel, 0.005)
            box("fod", (0.40, 0.05, 0.03), (0, y, 0.015), self.steel, 0.006)

    def _floor(self):
        pass

    def _rack(self):
        """Pull-up bar on a frame that stands behind the body."""
        z, y = HIGH_BAR[2], 0.42
        lathe("stang", [(-0.60, 0), (-0.60, BAR_R), (0.60, BAR_R), (0.60, 0)], self.steel).location = HIGH_BAR
        for x in (-0.60, 0.60):
            box("søjle", (0.05, 0.05, z + 0.03), (x, y, (z + 0.03) / 2), self.steel, 0.006)
            box("arm", (0.04, y + 0.05, 0.05), (x, y / 2, z), self.steel, 0.006)
            box("fod", (0.06, 0.80, 0.03), (x, y - 0.05, 0.015), self.steel, 0.006)
        box("tvær", (1.20, 0.04, 0.05), (0, y, z), self.steel, 0.006)

    def _rails(self):
        z = RAILS[2]
        for x in (-RAILS[0], RAILS[0]):
            rod("holm", (x, -0.42, z), (x, 0.42, z), BAR_R + 0.003, self.steel)
            for y in (-0.38, 0.38):
                rod("stolpe", (x, y, 0.02), (x, y, z), 0.014, self.steel)
            box("fod", (0.05, 0.96, 0.03), (x, 0, 0.015), self.steel, 0.006)
        box("tvær", (2 * RAILS[0], 0.05, 0.03), (0, 0.40, 0.015), self.steel, 0.006)

    def _thrust(self):
        self._barbell(0.15)  # small plates, or they hide the hips
        self.props["bar"].append(lathe("pude", [(-0.19, 0.014), (-0.19, 0.030), (-0.185, 0.034), (0.185, 0.034), (0.19, 0.030), (0.19, 0.014)], self.dark))
        y = 0.38 + 0.17
        box("pude", (1.05, 0.34, 0.08), (0, y, SEAT - 0.04), self.dark, 0.022)
        box("ramme", (0.90, 0.05, 0.04), (0, y, SEAT - 0.10), self.steel, 0.005)
        for x in (-0.40, 0.40):
            box("ben", (0.045, 0.045, SEAT - 0.12), (x, y, (SEAT - 0.10) / 2), self.steel, 0.005)
            box("fod", (0.05, 0.36, 0.03), (x, y, 0.015), self.steel, 0.006)

    def _dumbbells(self):
        self.props["dumbbell"] = []
        for _ in range(2):
            grip = lathe("greb", [(-0.065, 0), (-0.065, 0.014), (0.065, 0.014), (0.065, 0)], self.steel)
            heads = [lathe("hoved", [(s * x, r) for x, r in [(0.060, 0), (0.060, 0.044), (0.066, 0.050), (0.112, 0.050), (0.118, 0.044), (0.118, 0.018), (0.114, 0)]], self.dark) for s in (-1, 1)]
            self.props["dumbbell"].append([grip, *heads])

    def _calf(self):
        """Block for the forefoot, shoulder pads on a sledge behind the body."""
        y = 0.62
        box("platform", (0.52, 0.30, BLOCK), (0, -0.185, BLOCK / 2), self.dark, 0.012)
        box("skinne", (0.10, 0.62, 0.035), (0, 0.28, 0.018), self.steel, 0.006)
        box("bund", (0.52, 0.10, 0.035), (0, y, 0.018), self.steel, 0.006)
        for x in (-0.09, 0.09):
            box("søjle", (0.045, 0.05, 1.86), (x, y, 0.93), self.steel, 0.006)
        box("top", (0.23, 0.06, 0.05), (0, y, 1.86), self.steel, 0.006)
        # x, y, z relative to the shoulder joints
        parts = [((0.13, 0.05, 0.16), (0, y - 0.01, 0.12), self.dark)]
        parts += [((0.30, 0.045, 0.045), (0, y - 0.06, 0.12), self.steel)]
        for s in (-1, 1):
            parts.append(((0.085, 0.20, 0.055), (s * 0.125, 0.0, 0.092), self.dark))
            parts.append(((0.036, y + 0.13, 0.030), (s * 0.125, y / 2 - 0.12, 0.130), self.steel))
            parts.append(((0.028, 0.028, 0.19), (s * 0.125, -0.185, 0.050), self.steel))
            parts.append(((0.16, 0.026, 0.026), (s * 0.185, -0.185, -0.035), self.steel))
        self.props["pads"] = [(box("slæde", size, (0, 0, 0), mat, 0.008), np.array(at)) for size, at, mat in parts]

    def _cable(self):
        y = PULLEY[1] - 0.20
        for x in (-0.13, 0.13):
            box("søjle", (0.045, 0.06, 1.84), (x, y, 0.92), self.steel, 0.005)
        for x in (-0.055, 0.055):
            rod("styr", (x, y, 0.06), (x, y, 1.80), 0.008, self.steel)
        box("top", (0.305, 0.08, 0.05), (0, y, 1.84), self.steel, 0.006)
        box("arm", (0.04, 0.26, 0.04), (0, y + 0.11, 1.83), self.steel, 0.006)
        box("bund", (0.42, 0.42, 0.035), (0, y, 0.018), self.steel, 0.008)
        self.wheel = lathe("hjul", [(-0.012, 0), (-0.012, 0.045), (-0.006, 0.04), (0.006, 0.04), (0.012, 0.045), (0.012, 0)], self.dark)
        self.wheel.location = PULLEY + [0, -0.04, 0.03]
        for k in range(9):
            box("vægt", (0.20, 0.10, 0.030), (0, y, 0.055 + 0.034 * k), self.dark, 0.003)
        self.stack = [(box("løftet", (0.20, 0.10, 0.030), (0, y, 0), self.dark, 0.003), 0.361 + 0.034 * k) for k in range(5)]
        self.line = rod("kabel", (0, 0, 0), (0, 0, 1), 0.0032, self.steel)
        self.inner = rod("indre", (0, 0, 0), (0, 0, 1), 0.0032, self.steel)
        self.handle = [rod("greb", (0, 0, 0), (1, 0, 0), BAR_R, self.steel) for _ in range(2)]
        self.eye = rod("øje", (0, 0, 0), (0, 0, 1), 0.007, self.steel)

    def _lights(self):
        def area(name, at, to, size, power, color):
            d = bpy.data.lights.new(name, "AREA")
            d.shape, d.size, d.energy, d.color = "DISK", size, power, color
            o = bpy.data.objects.new(name, d)
            o.location = at
            o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
            self.scene.collection.objects.link(o)

        t = np.radians(self.azimuth)
        view = np.array([np.sin(t), -np.cos(t), 0])
        right = np.array([np.cos(t), np.sin(t), 0])
        c = np.array([0, 0, 0.9])
        L = self.L
        area("hoved", c + view * 1.6 - right * 2.2 + [0, 0, 2.6], c, 2.2, L["key"], (1, 0.985, 0.96))
        area("fyld", c + view * 3.2 + right * 2.0 + [0, 0, 0.4], c, 3.0, L["fill"], (0.9, 0.95, 1))
        area("kant", c - view * 2.4 + right * 1.5 + [0, 0, 2.2], c, 1.3, L["rim"], (0.86, 0.93, 1))
        area("kant2", c - view * 2.2 - right * 2.0 + [0, 0, 1.3], c, 1.0, L["rim"] * 0.38, (0.86, 0.93, 1))

    # --- per frame
    def set(self, pose, verts):
        me = self.man.data
        me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
        me.update()
        for o in self.props.get("bar", []):
            o.location = pose.props["bar"]
        for side, parts in enumerate(self.props.get("dumbbell", [])):
            (at, axis), m = pose.props["dumbbell"], np.array([1 - 2 * side, 1, 1])
            for o in parts:
                o.matrix_world = Matrix.Translation(Vector(at * m)) @ Vector(axis * m).to_track_quat("X", "Z").to_matrix().to_4x4()
        for o, at in self.props.get("pads", []):
            o.location = at + pose.props["pads"]
        if self.slug == "tricep-pushdown":
            g, a = pose.props["grip"], pose.props["across"]
            m = np.array([-1, 1, 1])
            inner, outer = g + a * (g[0] / -a[0]), g - a * 0.055
            place_rod(self.handle[0], inner, outer)
            place_rod(self.handle[1], inner * m, outer * m)
            eye = inner + (PULLEY - inner) / np.linalg.norm(PULLEY - inner) * 0.05
            place_rod(self.eye, inner, eye)
            place_rod(self.line, eye, PULLEY)
            length = np.linalg.norm(PULLEY - eye)
            self.start = getattr(self, "start", None) or length
            lift = length - self.start
            for o, z in self.stack:
                o.location.z = z + lift + 0.012
            place_rod(self.inner, (0, PULLEY[1] - 0.20, 0.51 + lift), (0, PULLEY[1] - 0.20, 1.82))

    def extent(self):
        """World points that must stay inside the frame."""
        bpy.context.view_layer.update()
        pts = []
        for o in self.scene.objects:
            if o.type == "MESH" and not o.is_shadow_catcher:
                c = np.empty(len(o.data.vertices) * 3)
                o.data.vertices.foreach_get("co", c)
                c = c.reshape(-1, 3)[:: 40 if o is self.man else 1]
                m = np.array(o.matrix_world)
                pts.append(c @ m[:3, :3].T + m[:3, 3])
        return np.concatenate(pts)

    def frame(self, pts, w, h, margin=0.06, foot=0.0):
        """Fit the fixed angle around `pts`. `foot`: extra share kept free below."""
        r = self.scene.render
        r.resolution_x, r.resolution_y = w, h
        t, e = np.radians(self.azimuth), np.radians(self.elevation)
        view = np.array([np.sin(t) * np.cos(e), -np.cos(t) * np.cos(e), np.sin(e)])
        right = np.array([np.cos(t), np.sin(t), 0])
        up = np.cross(view, right)
        cam = self.cam.data
        cam.sensor_fit, cam.sensor_width = "HORIZONTAL", 36 * w / max(w, h)
        kx = cam.sensor_width / LENS / 2
        ky = kx * h / w
        c = pts.mean(0)
        lo, hi = 2.0, 40.0
        x, y, z = (pts - c) @ right, (pts - c) @ up, (pts - c) @ view
        for _ in range(60):  # shortest distance where both spans fit
            d = (lo + hi) / 2
            sx, sy = x / (d - z), y / (d - z)
            fits = np.ptp(sx) <= 2 * kx * (1 - 2 * margin) and np.ptp(sy) <= 2 * ky * (1 - 2 * margin - foot)
            lo, hi = (lo, d) if fits else (d, hi)
        sx, sy = x / (hi - z), y / (hi - z)
        cx = (sx.max() + sx.min()) / 2 * hi
        cy = ((sy.max() + sy.min()) / 2 - ky * foot) * hi
        # The pool of light sits behind the figure, not in the empty floor below.
        top, bottom = (cy / hi - sy.max()) / ky, (cy / hi - sy.min()) / ky
        self.focus = (top + bottom) / 2, np.clip((bottom - top) / 1.76, 0.42, 1)
        self.cam.location = c + view * hi + right * cx + up * cy
        self.cam.rotation_euler = Vector(-view).to_track_quat("-Z", "Y").to_euler()

    def render(self, path):
        self.scene.render.filepath = path
        bpy.ops.render.render(write_still=True)

    def compose(self, rgba):
        """Lay the render over the ground. The shadow fades out before the
        frame's edge, so the outermost pixels are the card and nothing else."""
        h, w = rgba.shape[:2]
        y, x = np.mgrid[0:h, 0:w]
        edge = np.minimum.reduce([x, w - 1 - x, y, h - 1 - y]) / (0.05 * min(w, h))
        a = rgba[..., 3:] / 255 * np.clip(edge - 0.1, 0, 1)[..., None]
        # Fixed grain of under one level, so the dark gradient does not band.
        grain = np.random.default_rng(1).uniform(-0.5, 0.5, (h, w, 1)) * (edge > 0.2)[..., None]
        return (rgba[..., :3] * a + self.ground(w, h) * (1 - a) + grain).round().clip(0, 255).astype(np.uint8)

    def ground(self, w, h):
        """Card colour at every edge, a calm pool of light behind the figure."""
        y, x = np.mgrid[0:h, 0:w].astype(float)
        dx, dy = (x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1
        g = np.exp(-((dx / 0.55) ** 2) - (((dy - self.focus[0] + 0.05) / (0.62 * self.focus[1])) ** 2))
        edge = np.clip(1 - np.maximum(np.abs(dx), np.abs(dy)), 0, 1)
        g *= np.clip(edge / 0.45, 0, 1) ** 1.5
        card, pool = np.array(self.L["card"], float), np.array(self.L["pool"], float)
        return card + (pool - card) * g[..., None]
