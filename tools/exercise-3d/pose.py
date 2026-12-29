"""Posing: a small forward chain for the torso, two-bone IK for arms and legs.

Only the left side is posed; the right is its mirror image, unless a second
pose supplies it.
"""
import numpy as np

from figure import BONES, FINGERS, MIDDLE, MIRROR, unit

BAR_R = 0.014
X, Y, Z = np.eye(3)
FLIP = np.diag(MIRROR)


def rot(axis, deg):
    a, t = unit(axis), np.radians(deg)
    k = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k


def basis(d, n):
    d = unit(d)
    n = unit(n - (n @ d) * d)
    return np.stack([d, n, np.cross(d, n)], 1)


def turn(d0, n0, d1, n1):
    """Rotation that takes the rest direction and normal to the posed ones."""
    return basis(d1, n1) @ basis(d0, n0).T


def ik(a, c, l1, l2, pole):
    """Middle joint of a two-bone chain from a to c, bent towards pole."""
    v = c - a
    dist = np.linalg.norm(v)
    if dist > (l1 + l2) * 0.9995:
        raise ValueError(f"uden for rækkevidde: {dist:.3f} m af {l1 + l2:.3f} m")
    along = (l1**2 - l2**2 + dist**2) / (2 * dist)
    p = pole - (pole @ v) * v / dist**2
    return a + v / dist * along + unit(p) * np.sqrt(max(l1**2 - along**2, 0))


def angle(a, b, c):
    """Angle at b in degrees."""
    return np.degrees(np.arccos(np.clip(unit(a - b) @ unit(c - b), -1, 1)))


class Pose:
    def __init__(self, fig):
        self.fig, self.j = fig, fig.j
        self.moves, self.at, self.props = {}, {}, {}
        self.toes = {}

    def _set(self, bone, r, rest, now):
        self.moves[bone] = (r, now - r @ rest)

    def torso(self, pelvis, pitch, lumbar, chest, neck, head):
        """Pitches are absolute: 0 upright, 90 bent forward, -90 on the back."""
        j, at = self.j, pelvis
        chain = [("pelvis", pitch, "lumbar"), ("lumbar", lumbar, "chest"), ("chest", chest, "neck"), ("neck", neck, "head"), ("head", head, None)]
        for bone, deg, following in chain:
            r = rot(X, deg)
            self._set(bone, r, j[bone], at)
            self.at[bone] = at
            if following:
                at = at + r @ (j[following] - j[bone])
        self.at["hip"] = self.on("pelvis", j["hip"])
        self.at["shoulder"] = self.on("chest", j["shoulder"])

    def torso_at(self, bone, rest_point, target, *angles):
        """Torso placed so that `rest_point` on `bone` lands on `target`."""
        self.torso(np.zeros(3), *angles)
        self.torso(target - self.on(bone, rest_point), *angles)

    def on(self, bone, rest_point):
        r, t = self.moves[bone]
        return r @ rest_point + t

    # --- foot: `pitch` lifts the heel, `flat` keeps the toes on the ground
    def _foot(self, yaw, pitch):
        j = self.j
        toe = rot(Z, yaw) @ unit((j["toe"] - j["ankle"]) * [1, 1, 0])
        return rot(np.cross(-toe, Z), pitch) @ rot(Z, yaw), toe

    def ankle_over(self, ball, yaw=0.0, pitch=0.0):
        """Ankle position when the ball of the foot stands at `ball`."""
        return ball - self._foot(yaw, pitch)[0] @ (self.fig.ball - self.j["ankle"])

    def leg(self, ankle, yaw=0.0, pole=None, pitch=0.0, flat=True):
        j = self.j
        r, toe = self._foot(yaw, pitch)
        toe0 = unit((j["toe"] - j["ankle"]) * [1, 1, 0])
        hip = self.at["hip"]
        pole = toe if pole is None else pole
        knee = ik(hip, ankle, THIGH(j), SHIN(j), pole)
        n0 = np.cross(j["ankle"] - j["hip"], toe0)
        n1 = np.cross(ankle - hip, pole)
        self._set("thigh.L", turn(j["knee"] - j["hip"], n0, knee - hip, n1), j["hip"], hip)
        self._set("shin.L", turn(j["ankle"] - j["knee"], n0, ankle - knee, n1), j["knee"], knee)
        self._set("foot.L", r, j["ankle"], ankle)
        self.toes["L"] = pitch if flat else 0.0
        self.at |= {"knee": knee, "ankle": ankle, "toe": self.on("foot.L", j["toe"]), "toedir": toe}

    def free_leg(self, swing, bend, out=0.03, point=35):
        """Hanging leg: thigh `swing` degrees forward of straight down, knee bent `bend`."""
        def way(deg):
            return unit(rot(X, -deg) @ -Z + [out, 0, 0])

        hip = self.at["hip"]
        thigh = way(swing)
        ankle = hip + thigh * THIGH(self.j) + way(swing - max(bend, 4)) * SHIN(self.j)
        self.leg(ankle, yaw=-14, pole=way(swing + 90), pitch=point - (swing - bend), flat=False)

    # --- hand: rest frame and the point in the palm where a bar lies
    def _hand0(self):
        j = self.j
        d = unit((j["middle1"] + j["ring1"]) / 2 - j["wristj"])
        a = j["index1"] - j["pinky1"]
        a = unit(a - (a @ d) * d)
        return d, a, np.cross(d, a)

    def grip_wrist(self, grip, hand, across, depth=0.082):
        """Wrist position that puts a bar at `grip` into the palm."""
        d, a, p = self._hand0()
        r = turn(d, a, hand, across)
        self.hand_r = r
        return grip - r @ (d * depth + p * (0.013 + BAR_R))

    def palm(self, depth=0.075):
        """Where a bar lies in the posed hand."""
        d, _, q = self._hand0()
        return self.at["wrist"] + self.hand_r @ (d * depth + q * (0.013 + BAR_R))

    def reach(self, grip, hand, across, pole, depth=0.075, shoulder=np.zeros(3), curl=(62, 88, 52)):
        """Hand on a bar at `grip`, elbow by IK."""
        self.arm(self.grip_wrist(grip, hand, across, depth), pole=pole, shoulder=np.asarray(shoulder, float), curl=curl)

    def arm(self, wrist, pole=None, elbow=None, shoulder=np.zeros(3), curl=(62, 88, 52)):
        j = self.j
        s = self.at["shoulder"] = self.at["shoulder"] + shoulder
        l1, l2 = np.linalg.norm(j["elbow"] - j["shoulder"]), np.linalg.norm(j["wristj"] - j["elbow"])
        n0 = np.cross(j["wristj"] - j["shoulder"], j["elbow"] - j["shoulder"])
        if elbow is None:
            elbow = ik(s, wrist, l1, l2, pole)
            n1 = np.cross(wrist - s, pole)
        else:
            # hinge axis given directly, or read from the bend itself
            n1 = np.cross(wrist - s, elbow - s) if pole is None else pole
        ru = turn(j["elbow"] - j["shoulder"], n0, elbow - s, n1)
        rf = turn(j["wristj"] - j["elbow"], n0, wrist - elbow, n1)
        # Turn of the hand about the forearm, shared out along the forearm.
        rel, d = self.hand_r @ rf.T, unit(wrist - elbow)
        twist = self._turn(rel, d)
        self.at["twist"] = twist
        # The shoulder follows the arm's direction but only part of its turn.
        rc, u0, u1 = self.moves["chest"][0], unit(j["elbow"] - j["shoulder"]), unit(elbow - s)
        v = np.cross(rc @ u0, u1)
        swing = rot(v, np.degrees(np.arctan2(np.linalg.norm(v), (rc @ u0) @ u1))) @ rc
        part_turn = 0.25 * self._turn(ru @ swing.T, u1)
        self._set("armtop.L", rot(u1, part_turn) @ swing, j["shoulder"], s)
        self._set("upperarm.L", ru, j["shoulder"], s)
        self._set("forearm.L", rot(d, 0.3 * twist) @ rf, j["elbow"], elbow)
        self._set("wrist.L", rot(d, 0.9 * twist) @ rf, j["wristj"], wrist)
        self._set("hand.L", self.hand_r, j["wristj"], wrist)
        self.at |= {"elbow": elbow, "wrist": wrist}
        self._fingers(curl)

    @staticmethod
    def _turn(r, d):
        """Degrees that the rotation r turns about the axis d."""
        q = np.array([r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1]])
        return np.degrees(2 * np.arctan2(q @ d, 1 + np.trace(r)))

    def _fingers(self, curl):
        j = self.j
        d, a, p = self._hand0()
        rh = self.hand_r
        for f in FINGERS:
            at, r = self.on("hand.L", j[f"{f}1"]), rh
            for i in range(3):
                if curl is None:
                    pass  # open, flat hand
                elif f == "thumb":
                    step = [rot(d, 58) @ rot(a, 12), rot(rot(d, 58) @ d, 8) @ rot(p, -28), rot(p, -38)][i]
                    r = r @ step
                else:
                    r = r @ rot(-a, curl[i])
                bone = f"{f}{i + 1}"
                self._set(f"{bone}.L", r, j[bone], at)
                at = at + r @ (j[f"{f}{i + 2}"] - j[bone])

    def done(self, right=None):
        """Mirror the left side to the right; `right` is a pose whose left
        limbs become the right ones."""
        src = right or self
        for b in BONES:
            if b.endswith(".R"):
                r, t = src.moves[b[:-1] + "L"]
                self.moves[b] = (FLIP @ r @ FLIP, MIRROR * t)
        self.toes["R"] = src.toes["L"]
        return self

    def mirrored(self):
        q = Pose(self.fig)
        for b, (r, t) in self.moves.items():
            other = b[:-1] + {"L": "R", "R": "L"}[b[-1]] if b[-2:] in (".L", ".R") else b
            q.moves[other] = (FLIP @ r @ FLIP, MIRROR * t)
        q.toes = {"L": self.toes["R"], "R": self.toes["L"]}
        q.at, q.props = self.at, self.props
        return q

    def vertices(self):
        v = self.fig.skin(self.moves)
        for s, bend in self.toes.items():
            if abs(bend) > 0.1:
                self._bend_toes(v, s, bend)
        return v

    def _bend_toes(self, v, side, bend):
        """The skeleton has no toe bone: bend the forefoot about the ball."""
        r, t = self.moves[f"foot.{side}"]
        m = np.ones(3) if side == "L" else MIRROR
        ball = self.fig.ball * m
        toe = unit((self.j["toe"] - self.j["ankle"]) * [1, 1, 0]) * m
        axis = np.cross(-toe, Z)
        idx = np.where(self.fig.wd[:, BONES.index(f"foot.{side}")] > 0.5)[0]
        q = (v[idx] - t) @ r - ball
        s = np.clip((q @ toe + 0.012) / 0.024, 0, 1)
        a = np.radians(-bend) * s * s * (3 - 2 * s)
        c, k = np.cos(a)[:, None], np.sin(a)[:, None]
        q = q * c + np.cross(axis, q) * k + axis * (q @ axis)[:, None] * (1 - c)
        v[idx] = (q + ball) @ r.T + t


def THIGH(j):
    return np.linalg.norm(j["knee"] - j["hip"])


def SHIN(j):
    return np.linalg.norm(j["ankle"] - j["knee"])


def part(fig, bone, least=0.6):
    """Vertices that belong clearly to one bone."""
    return fig.wd[:, BONES.index(bone)] > least


def solve(f, lo, hi, rounds=40):
    """Root of a function that changes sign between lo and hi."""
    up = f(hi) > 0
    for _ in range(rounds):
        mid = (lo + hi) / 2
        lo, hi = (lo, mid) if (f(mid) > 0) == up else (mid, hi)
    return (lo + hi) / 2


def smooth(x, a=0.0, b=1.0):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def front(fig, z, x0=0.0, x1=0.10, dz=0.012):
    """Foremost point (y) of the resting body at height z."""
    c = fig.co
    return c[(np.abs(c[:, 2] - z) < dz) & (np.abs(c[:, 0]) >= x0) & (np.abs(c[:, 0]) <= x1)][:, 1].min()
