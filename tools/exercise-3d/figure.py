"""The one figure: an androgynous, faceless body built from Blender Studio's
Human Base Meshes (CC0), with a small skeleton of our own.

The male and female realistic bodies share the same topology, so the figure
is a blend of the two. The bundle's face sets mark every body part, which
gives both the joints (the borders between parts) and the skin weights.
Skinning is dual quaternions plus delta mush, done in numpy, so a pose is
plain data and the technique checks can measure the posed body itself.

Axes: +X the figure's left, -Y forward, +Z up. Metres.
"""
import glob
import os

import bpy
import numpy as np
import scipy.sparse as sp

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache", "figure.npz")
FEMALE, FEMALE_CHEST = 0.40, 0.06  # share of the female body in the blend
LEVEL = 2  # subdivision level of the sculpt that is used

PARTS = {  # face set (left side or middle) -> bone
    1: "chest", 19: "lumbar", 18: "pelvis", 21: "upperarm", 12: "forearm", 9: "hand",
    24: "thigh", 15: "shin", 14: "foot", 17: "head",
}
FINGERS = {"pinky": 64, "ring": 68, "middle": 72, "index": 76, "thumb": 80}
MIDDLE = ["pelvis", "lumbar", "chest", "neck", "head"]
SIDE = ["armtop", "upperarm", "forearm", "wrist", "hand", "thigh", "shin", "foot"] + [
    f"{f}{i}" for f in FINGERS for i in (1, 2, 3)
]
BONES = MIDDLE + [f"{b}.{s}" for s in "LR" for b in SIDE]
MIRROR = np.array([-1.0, 1.0, 1.0])


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def _edges(me):
    e = np.empty(len(me.edges) * 2, int)
    me.edges.foreach_get("vertices", e)
    return e.reshape(-1, 2)


def _coords(me):
    c = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", c)
    return c.reshape(-1, 3)


def _average(edges, n):
    """Row-normalised neighbour average as a sparse matrix."""
    i, j = np.r_[edges[:, 0], edges[:, 1]], np.r_[edges[:, 1], edges[:, 0]]
    a = sp.csr_matrix((np.ones(len(i)), (i, j)), (n, n))
    return sp.diags(1 / np.maximum(a.sum(1).A1, 1)) @ a


def _share(z):
    """Female share by height: hips and limbs are mixed, the chest stays flat."""
    return FEMALE + (FEMALE_CHEST - FEMALE) * np.exp(-(((z - 1.20) / 0.13) ** 4))[:, None]


def _smooth_head(co, head, mask, centre, sigma=0.30):
    """Replace the face with a calm egg: every head vertex keeps its
    direction from the centre and gets the locally averaged radius. The
    folds of eyes, ears and mouth end up on that surface too, so a clean
    shell is returned that sits half a millimetre outside and covers them."""
    idx = np.where(head > 0)[0]
    rel = co[idx] - centre
    r = np.linalg.norm(rel, axis=1)
    d = rel / r[:, None]
    keep = np.random.default_rng(0).permutation(len(idx))[:4000]
    out = np.empty(len(idx))
    for a in range(0, len(idx), 4000):
        w = np.exp((d[a : a + 4000] @ d[keep].T - 1) / sigma**2)
        out[a : a + 4000] = (w @ r[keep]) / w.sum(1)
    t = head[idx]
    co[idx] = centre + d * (r * (1 - t) + out * t)[:, None]

    nu, nv = 128, 80
    th, ph = np.meshgrid(np.linspace(0, 2 * np.pi, nu, endpoint=False), np.linspace(0.02, 2.95, nv))
    dirs = np.stack([np.sin(ph) * np.cos(th), np.sin(ph) * np.sin(th), np.cos(ph)], -1).reshape(-1, 3)
    w = np.exp((dirs @ d[keep].T - 1) / sigma**2)
    rad = (w @ r[keep]) / w.sum(1)
    pts = centre + dirs * rad[:, None]
    # Outside where the face was, sinking under the skin towards the neck;
    # the old face does the opposite, so exactly one of them shows.
    inside = np.clip((0.9 - mask(pts)) / 0.6, 0, 1)
    co[idx] -= d * (0.05 * r * np.clip((t - 0.9) / 0.1, 0, 1))[:, None]
    pts = centre + dirs * (rad + 0.0006 - 0.012 * inside**2)[:, None]
    k = np.arange((nv - 1) * nu).reshape(nv - 1, nu)
    quads = np.stack([k, k + nu, np.roll(k, -1, 1) + nu, np.roll(k, -1, 1)], -1).reshape(-1, 4)
    cap = [[0, i, i + 1, i + 2] for i in range(1, nu - 2, 2)]
    return pts, np.r_[quads, cap]


def build():
    blend = glob.glob(os.path.join(HERE, ".cache/mesh/*/human_base_meshes_bundle.blend"))
    if not blend:
        raise SystemExit("Kropsmodellen mangler. Se README.md, afsnittet Opsætning.")
    with bpy.data.libraries.load(blend[0]) as (_, dst):
        dst.objects = ["GEO-body_male_realistic", "GEO-body_female_realistic"]
    male, female = dst.objects
    me = male.data
    n = len(me.vertices)
    a, b = _coords(me), _coords(female.data)
    base = a + (b - a) * _share(a[:, 2])

    # --- parts: which body part each base vertex belongs to
    fs = np.empty(len(me.polygons), int)
    me.attributes[".sculpt_face_set"].data.foreach_get("value", fs)
    verts = {s: np.unique([i for f in np.where(fs == s)[0] for i in me.polygons[f].vertices]) for s in np.unique(fs)}
    centre = {s: base[v].mean(0) for s, v in verts.items()}
    left = {}
    for s, v in verts.items():  # right-side sets take the name of their mirror image
        c = centre[s]
        left[s] = s if c[0] > -0.01 else min(
            (k for k in verts if centre[k][0] > 0.01), key=lambda k: np.linalg.norm(centre[k] * MIRROR - c)
        )
    finger = {FINGERS[f] + i: f"{f}{min(i, 2) + 1}" for f in FINGERS for i in range(4)}

    def bone_of(s):
        k = left[s]
        name = finger.get(k) or PARTS.get(k) or ("foot" if k == 25 or 46 <= k <= 63 else "head")
        return name if name in MIDDLE else f"{name}.{'L' if centre[s][0] > 0 else 'R'}"

    names = {s: bone_of(s) for s in verts}
    members = {}
    for s, v in verts.items():
        members.setdefault(names[s], []).append(v)
    members = {b: set(np.concatenate(v)) for b, v in members.items()}

    def border(a, b):
        return base[sorted(members[a] & members[b])].mean(0)

    # --- joints
    j = {}
    j["elbow"], j["wristj"] = border("upperarm.L", "forearm.L"), border("forearm.L", "hand.L")
    j["knee"], j["ankle"] = border("thigh.L", "shin.L"), border("shin.L", "foot.L")
    top = border("chest", "upperarm.L")
    j["shoulder"] = top + np.array([-0.012, 0.004, 0.012])
    height = base[:, 2].max()
    j["hip"] = np.array([0.088, 0.004, 0.523 * height])
    j["pelvis"] = np.array([0, 0.012, 0.545 * height])
    j["lumbar"] = np.array([0, 0.030, 0.590 * height])
    j["chest"] = np.array([0, 0.022, 0.665 * height])
    j["neck"] = np.array([0, 0.030, 0.852 * height])
    j["head"] = np.array([0, -0.005, 0.905 * height])
    for f in FINGERS:
        for i, prev in enumerate(["hand", f"{f}1", f"{f}2"], 1):
            j[f"{f}{i}"] = border(f"{prev}.L", f"{f}{i}.L")
        j[f"{f}4"] = base[sorted(members[f"{f}3.L"])].mean(0) * 2 - j[f"{f}3"]
    toes = np.concatenate([v for s, v in verts.items() if 46 <= left[s] <= 63 and centre[s][0] > 0])
    j["toe"] = base[toes].mean(0)

    # --- weights: hard parts, then diffused along the surface
    w = np.zeros((n, len(BONES)))
    order = {b: i for i, b in enumerate(BONES)}
    for b, v in members.items():
        w[sorted(v), order[b]] = 1
    neck = np.clip((j["head"][2] + 0.01 - base[:, 2]) / 0.05, 0, 1) * w[:, order["head"]]
    w[:, order["neck"]] = neck
    w[:, order["head"]] -= neck
    for s in "LR":  # turning about its own axis is spread along each arm segment
        c = base * (MIRROR if s == "R" else 1)
        for start, end, bone, new, grows in (("elbow", "wristj", "forearm", "wrist", True), ("shoulder", "elbow", "upperarm", "armtop", False)):
            axis = j[end] - j[start]
            t = np.clip(((c - j[start]) @ axis) / (axis @ axis), 0, 1)
            t = (t if grows else 1 - t) * w[:, order[f"{bone}.{s}"]]
            w[:, order[f"{new}.{s}"]] = t
            w[:, order[f"{bone}.{s}"]] -= t
    w /= w.sum(1, keepdims=True)
    avg = _average(_edges(me), n)
    small = w[:, [i for i, b in enumerate(BONES) if any(b.startswith(f) for f in FINGERS)]].sum(1) > 0
    torso = w[:, [order[b] for b in ("pelvis", "lumbar", "chest", "neck")]].sum(1) > 0
    rounds = np.where(small, 1, np.where(torso, 9, 5))
    for k in range(9):
        w = np.where((rounds > k)[:, None], 0.5 * w + 0.5 * (avg @ w), w)

    # --- the sculpted surface at LEVEL, blended, with weights carried along
    def mask(c):  # 1 on the head, 0 on the neck; reaches lower in front, under the chin
        return np.clip((c[:, 2] - 0.8 * (c[:, 1] - j["head"][1]) - (j["head"][2] - 0.065)) / 0.05, 0, 1)

    head = mask(base) * (np.abs(base[:, 0]) < 0.12)
    group = male.vertex_groups
    group.clear()
    seams = [("neck", "chest")] + [
        (f"{a}.{s}", f"{b}.{s}" if b != "chest" and b != "pelvis" else b)
        for s in "LR"
        for a, b in (("upperarm", "chest"), ("upperarm", "forearm"), ("forearm", "hand"), ("thigh", "pelvis"), ("thigh", "shin"), ("shin", "foot"))
    ]
    seam = np.zeros(n)
    for a, b in seams[1:]:
        seam[sorted(members[a] & members[b])] = 1
    seam[sorted(members["head"] & members["chest"])] = 1
    extra = {"_head": head, "_seam": seam}
    for name, col in [(b, w[:, i]) for i, b in enumerate(BONES)] + list(extra.items()):
        g = group.new(name=name)
        for i in np.where(col > 1e-3)[0]:
            g.add([int(i)], float(col[i]), "REPLACE")
    for o in (male, female):
        bpy.context.scene.collection.objects.link(o)
        o.modifiers[0].levels = o.modifiers[0].render_levels = LEVEL
    deps = bpy.context.evaluated_depsgraph_get()
    em, ef = male.evaluated_get(deps).data, female.evaluated_get(deps).data
    a, b = _coords(em), _coords(ef)
    co = a + (b - a) * _share(a[:, 2])
    m = len(co)
    fine = np.zeros((m, len(BONES) + 2))
    for v in em.vertices:
        for g in v.groups:
            fine[v.index, g.group] = g.weight
    head, seam, fine = fine[:, -2], fine[:, -1], fine[:, :-2]
    fine /= fine.sum(1, keepdims=True)
    # Four strongest bones per vertex are enough and keep skinning quick.
    cut = np.sort(fine, 1)[:, -5][:, None]
    fine = np.where(fine > cut, fine, 0)
    fine /= fine.sum(1, keepdims=True)
    faces = np.empty(len(em.polygons) * 4, int)
    em.loops.foreach_get("vertex_index", faces)
    faces = faces.reshape(-1, 4)
    edges = _edges(em)
    avg = _average(edges, m)
    middle = j["head"] + np.array([0, -0.035, 0.055])
    shell, quads = _smooth_head(co, np.clip(head, 0, 1), mask, middle)
    for lam in [0.5, -0.52] * 14:  # calm the sculpt without shrinking it
        co = co + lam * (avg @ co - co)
    faces = np.r_[faces, quads + m]
    co = np.r_[co, shell]
    sw = np.zeros((len(shell), len(BONES)))
    sw[:, order["head"]] = 1
    fine, seam = np.r_[fine, sw], np.r_[seam, np.zeros(len(shell))]
    edges = np.r_[edges, quads[:, [0, 1]] + m, quads[:, [1, 2]] + m]
    co[:, 2] -= co[:, 2].min()

    np.savez_compressed(CACHE, co=co, faces=faces, edges=edges, weights=fine, seam=seam, joints=np.array([j[k] for k in j]), names=list(j))
    for o in (male, female):
        bpy.data.objects.remove(o)


def _quat(r):
    """Unit quaternion (w, x, y, z) of a rotation matrix."""
    k = np.array([
        [r[0, 0] - r[1, 1] - r[2, 2], 0, 0, 0],
        [r[0, 1] + r[1, 0], r[1, 1] - r[0, 0] - r[2, 2], 0, 0],
        [r[0, 2] + r[2, 0], r[1, 2] + r[2, 1], r[2, 2] - r[0, 0] - r[1, 1], 0],
        [r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1], np.trace(r)],
    ]) / 3
    x, y, z, w = np.linalg.eigh(k)[1][:, -1]
    return np.array([w, x, y, z])


def _mul(a, b):
    w = a[..., 0] * b[..., 0] - (a[..., 1:] * b[..., 1:]).sum(-1)
    v = a[..., :1] * b[..., 1:] + b[..., :1] * a[..., 1:] + np.cross(a[..., 1:], b[..., 1:])
    return np.concatenate([w[..., None], v], -1)


class Figure:
    def __init__(self):
        if not os.path.exists(CACHE):
            build()
        d = np.load(CACHE)
        self.co, self.faces, self.edges, w = d["co"], d["faces"], d["edges"], d["weights"]
        self.w = sp.csr_matrix(w)
        self.wd = w
        self.seam = d["seam"]
        self.j = {str(k): v for k, v in zip(d["names"], d["joints"])}
        toe = unit((self.j["toe"] - self.j["ankle"]) * [1, 1, 0])
        self.ball = self.j["ankle"] * [1, 1, 0] + toe * 0.125 + [0, 0, 0.012]
        self.avg = _average(self.edges, len(self.co))
        # Delta mush: detail relative to a smoothed rest body.
        self.frames0 = self._frames(self._mush(self.co))
        self.delta = np.einsum("nij,nj->ni", self.frames0.transpose(0, 2, 1), self.co - self._mush(self.co))
        hands = [i for i, b in enumerate(BONES) if any(b.startswith(f) for f in FINGERS) or b.startswith("hand")]
        self.mush = 1 - np.clip(w[:, hands].sum(1), 0, 1)

    def _mush(self, c, rounds=14):
        for _ in range(rounds):
            c = 0.5 * c + 0.5 * (self.avg @ c)
        return c

    def _frames(self, c):
        f = self.faces
        fn = np.cross(c[f[:, 2]] - c[f[:, 0]], c[f[:, 3]] - c[f[:, 1]])
        n = np.zeros_like(c)
        for k in range(4):
            np.add.at(n, f[:, k], fn)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        if not hasattr(self, "buddy"):
            self.buddy = np.zeros(len(c), int)
            self.buddy[self.edges[:, 0]] = self.edges[:, 1]
            self.buddy[self.edges[:, 1]] = self.edges[:, 0]
        t = c[self.buddy] - c
        t -= (t * n).sum(1, keepdims=True) * n
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
        return np.stack([n, t, np.cross(n, t)], -1)

    def skin(self, moves):
        """Posed vertices. `moves`: bone -> (rotation, translation), world space."""
        q = np.zeros((len(BONES), 4))
        dual = np.zeros((len(BONES), 4))
        for i, b in enumerate(BONES):
            r, t = moves[b]
            q[i] = _quat(r)
            parent = q[0] if i else q[i]
            if q[i] @ parent < 0:
                q[i] *= -1
            dual[i] = 0.5 * _mul(np.r_[0, t], q[i])
        # Keep neighbours in the chain on the same side of the double cover.
        chains = [(a, b) for s in "LR" for a, b in (("chest", f"armtop.{s}"), (f"armtop.{s}", f"upperarm.{s}"))]
        for s in "LR":
            chains += [(f"upperarm.{s}", f"forearm.{s}"), (f"forearm.{s}", f"wrist.{s}"), (f"wrist.{s}", f"hand.{s}")]
            chains += [("pelvis", f"thigh.{s}"), (f"thigh.{s}", f"shin.{s}"), (f"shin.{s}", f"foot.{s}")]
            for f in FINGERS:
                chains += [(f"hand.{s}", f"{f}1.{s}"), (f"{f}1.{s}", f"{f}2.{s}"), (f"{f}2.{s}", f"{f}3.{s}")]
        for a, b in chains:
            ia, ib = BONES.index(a), BONES.index(b)
            if q[ia] @ q[ib] < 0:
                q[ib] *= -1
                dual[ib] *= -1
        qr, qd = self.w @ q, self.w @ dual
        ln = np.linalg.norm(qr, axis=1, keepdims=True)
        qr, qd = qr / ln, qd / ln
        conj = qr * np.array([1, -1, -1, -1])
        p = _mul(_mul(qr, np.c_[np.zeros(len(self.co)), self.co]), conj)[:, 1:]
        c = p + 2 * _mul(qd, conj)[:, 1:]
        smooth = self._mush(c)
        mushed = smooth + np.einsum("nij,nj->ni", self._frames(smooth), self.delta)
        return c + self.mush[:, None] * (mushed - c)


if __name__ == "__main__":
    if os.path.exists(CACHE):
        os.remove(CACHE)
    f = Figure()
    same = {b: (np.eye(3), np.zeros(3)) for b in BONES}
    err = np.abs(f.skin(same) - f.co).max()
    print({k: v.round(3).tolist() for k, v in f.j.items()})
    print(len(f.co), "punkter, hvilefejl", err)
    assert err < 1e-6, "hvilestillingen skal give kroppen selv"
