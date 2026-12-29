"""The lifts: key positions and the technique each clip must show.

A lift is a function of `u` (0 = start, 1 = the far point) that returns a
Pose. When `u` moves is decided by the phases in the seed, never here.
"""
import numpy as np

from figure import BONES
from pose import BAR_R, SHIN, THIGH, Pose, X, Y, Z, angle, front, part, rot, smooth, solve, turn, unit

def traps(fig):
    """Where a high bar rests on the back."""
    back = fig.co[(np.abs(fig.co[:, 0]) < 0.09) & (np.abs(fig.co[:, 2] - 1.385) < 0.02)][:, 1].max()
    return np.array([0, back + BAR_R - 0.004, 1.385])


def back_bar(p, lean):
    bar = p.on("chest", traps(p.fig))
    follow = rot(X, 0.55 * lean)
    w = p.grip_wrist(bar + [0.335, 0, 0], follow @ np.array([-0.05, 0.25, 1]), -X)
    p.arm(w, pole=follow @ np.array([0.25, 0.45, -1.0]), shoulder=np.array([-0.008, 0.012, 0.004]))
    p.props["bar"] = bar
    return bar


# --- 1. Back squat ----------------------------------------------------------
def back_squat(fig, u):
    j = fig.j
    ankle = j["ankle"] + [0.035, 0, 0]
    midfoot = ankle[1] - 0.062
    bar0 = traps(fig)
    # The hips travel back and down; the lean follows from the bar staying
    # over midfoot, which is what makes the bar path straight.
    top, low = j["pelvis"] + [0, -0.045, -0.006], np.array([0, 0.215, 0.405])

    def pose(lean):
        p = Pose(fig)
        p.torso(top + (low - top) * [0, u**0.85, u], lean, lean, lean - 2, lean * 0.75, lean * 0.35)
        return p

    lean = solve(lambda a: pose(a).on("chest", bar0)[1] - midfoot, -8, 70)
    p = pose(lean)
    p.leg(ankle, yaw=6)
    bar = back_bar(p, lean)
    p.at["lean"], p.at["midfoot"] = lean, midfoot
    return p.done()


def check_squat(poses, far):
    a, top = poses[far].at, poses[0].at
    path = [p.props["bar"][1] for p in poses]
    knee_out = np.degrees(np.arccos(np.clip(unit((a["knee"] - a["ankle"]) * [1, 1, 0]) @ a["toedir"], -1, 1)))
    return {
        "hofteled under knæled (cm)": ((a["knee"][2] - a["hip"][2]) * 100, 0.5, 12),
        "stangens udsving fra lodret (cm)": (np.ptp(path) * 100, 0, 1),
        "knæ væk fra tæernes retning (grader)": (knee_out, 0, 8),
        "overkroppens hældning i bund (grader)": (a["lean"], 20, 50),
        "knævinkel i top (grader)": (angle(top["hip"], top["knee"], top["ankle"]), 165, 180),
        "hofte bag lodret i top (grader)": (top["lean"], -5, 12),
    }


# --- 2. Bench press ---------------------------------------------------------
PAD = 0.43


def bench(fig, u):
    j = fig.j
    p = Pose(fig)
    # Seat and shoulder blades on the pad, a small natural arch between.
    p.torso(np.array([0, 0.0, PAD + 0.100]), -83, -90, -97, -107, -94)
    p.leg(np.array([0.25, -0.40, j["ankle"][2]]), yaw=4, pole=np.array([0.35, -1, 0.9]))
    s = p.at["shoulder"]
    low, top = fig.bench_low, np.array([0, s[1] + 0.005, s[2] + 0.507])
    bar = top + (low - top) * u
    w = p.grip_wrist(bar + [0.365, 0, 0], np.array([0, 0.22, 1]), -X, depth=0.07)
    p.arm(w, pole=np.array([0.75, -0.62, -0.75]), shoulder=np.array([-0.006, -0.004, -0.012]))
    p.props["bar"] = bar
    return p.done()


def prepare_bench(fig):
    """Where the bar meets the chest, measured on the posed body itself."""
    y = 0.285
    fig.bench_low = np.array([0, y, PAD + 0.33])
    v = bench(fig, 0.5).vertices()
    chest = part(fig, "chest", 0.5) & (np.abs(v[:, 0]) < 0.13)
    fig.bench_low = np.array([0, y, v[chest & (np.abs(v[:, 1] - y) < 0.015)][:, 2].max() + BAR_R - 0.002])


def check_bench(poses, far):
    a, top = poses[far].at, poses[0].at
    fig, v = poses[far].fig, poses[far].vertices()
    upper = (a["elbow"] - a["shoulder"]) * [1, 1, 0]
    chest = part(fig, "chest", 0.5) & (np.abs(v[:, 0]) < 0.13)
    bar = poses[far].props["bar"]
    gap = bar[2] - BAR_R - v[chest & (np.abs(v[:, 1] - bar[1]) < 0.015)][:, 2].max()
    low = {b: (v[part(fig, b)][:, 2].min() - PAD) * 100 for b in ("pelvis", "chest", "head")}
    return {
        "afstand stang til bryst (cm)": (gap * 100, -0.8, 0.5),
        "overarm mod krop i bund (grader)": (np.degrees(np.arccos(unit(upper) @ np.array([0, -1, 0]))), 38, 62),
        "underarm fra lodret i bund (grader)": (np.degrees(np.arccos(unit(a["wrist"] - a["elbow"]) @ Z)), 0, 14),
        "albuevinkel i top (grader)": (angle(top["shoulder"], top["elbow"], top["wrist"]), 162, 179),
        **{f"{n} mod bænk (cm)": (low[b], -2.5, 0.8) for b, n in (("pelvis", "sæde"), ("chest", "skulderblade"), ("head", "hoved"))},
    }


# --- 3. Triceps pushdown ----------------------------------------------------
PULLEY = np.array([0, -0.47, 1.74])


def tricep_pushdown(fig, u):
    j = fig.j
    p = Pose(fig)
    p.torso(j["pelvis"] + [0, 0.05, -0.02], 13, 12, 11, 10, 7)
    p.leg(j["ankle"] + [-0.02, 0, 0], yaw=-6)
    move = np.array([-0.004, 0.004, -0.012])
    s = p.at["shoulder"] + move
    l1, l2 = np.linalg.norm(j["elbow"] - j["shoulder"]), np.linalg.norm(j["wristj"] - j["elbow"])
    upper = unit([0.10, -0.20, -1])
    elbow = s + upper * l1
    bend = 88 - (88 - 3) * u  # bend away from straight, in degrees
    fore = rot(-X, bend) @ upper  # swings forwards and up from straight down
    fore = unit(fore * [0, 1, 1] + [-0.18 + 0.12 * u, 0, 0])
    wrist = elbow + fore * l2
    # A V-bar: both grips slope up to the cable, whatever the forearm does.
    across = unit(-0.93 * X + 0.37 * unit((PULLEY - wrist) * [0, 1, 1]))
    d, a, q = p._hand0()
    p.hand_r = turn(a, d, across, fore)
    p.arm(wrist, pole=X, elbow=elbow, shoulder=move)
    grip = wrist + p.hand_r @ (d * 0.082 + q * (0.013 + BAR_R))
    p.props |= {"grip": grip, "across": across}
    return p.done()


def check_pushdown(poses, far):
    a, top = poses[far].at, poses[0].at
    v = poses[far].vertices()
    near = part(poses[far].fig, "thigh.L") & (np.abs(v[:, 2] - poses[far].props["grip"][2]) < 0.03)
    thigh = v[near][:, 1].min()
    elbows = np.array([p.at["elbow"] for p in poses])
    return {
        "albuens vandring (cm)": (np.ptp(elbows, axis=0).max() * 100, 0, 0.5),
        "albuevinkel ved start (grader)": (angle(top["shoulder"], top["elbow"], top["wrist"]), 82, 98),
        "albuevinkel i bund (grader)": (angle(a["shoulder"], a["elbow"], a["wrist"]), 160, 180),
        "håndtag foran låret i bund (cm)": ((thigh - poses[far].props["grip"][1] - BAR_R) * 100, 0.5, 15),
    }


# --- Shared by the standing barbell lifts -----------------------------------
PLATE_R = 0.225  # full-size plate: the bar rests this high above the floor
MIDFOOT = -0.02


def straight_arm(j):
    return np.linalg.norm(j["elbow"] - j["shoulder"]) + np.linalg.norm(j["wristj"] - j["elbow"])


def hinge(fig, lean, dist, shoulder_y, ankle, yaw=0.0):
    """Flat back at `lean`, hip joint `dist` from the ankle, shoulders at `shoulder_y`."""
    p = Pose(fig)
    angles = (lean, lean, lean, lean * 0.86, lean * 0.62)
    p.torso(np.zeros(3), *angles)
    hip, sh = p.at["hip"], p.at["shoulder"]
    y = shoulder_y - sh[1] + hip[1]
    z = ankle[2] + np.sqrt(dist**2 - (y - ankle[1]) ** 2 - (hip[0] - ankle[0]) ** 2)
    p.torso(np.array([0, y - hip[1], z - hip[2]]), *angles)
    p.leg(ankle, yaw=yaw)
    p.at["lean"] = lean
    return p


def hang_bar(p, bar_y, grip_x, across=-X, shoulder=(0, 0, 0), bar=None):
    """Bar in straight hanging arms, or at `bar` with the elbows drawn back."""
    j, s = p.j, p.at["shoulder"] + shoulder
    if bar is None:
        d, a, q = p._hand0()
        way = unit([grip_x - s[0], bar_y - s[1], -0.5])
        for _ in range(12):  # direction of the arm that puts the palm over bar_y
            p.hand_r = turn(d, a, way, across)
            miss = s + way * straight_arm(j) * 0.994 + p.hand_r @ (d * 0.075 + q * (0.013 + BAR_R)) - [grip_x, bar_y, 0]
            way = unit(way - miss * [1, 1, 0] * 1.6)
        p.arm(s + way * straight_arm(j) * 0.994, pole=np.array([0.35, 1, 0]), shoulder=np.asarray(shoulder, float))
    else:
        p.reach(bar + [grip_x, 0, 0], -Z, across, np.array([0.08, 0.75, 0.75]), shoulder=shoulder)
    p.props["bar"] = p.palm() * [0, 1, 1]
    return p


def leg_gap(pose, r=BAR_R):
    """Free space between the bar and the front of the legs, cm."""
    v, bar = pose.vertices(), pose.props["bar"]
    near = (np.abs(v[:, 2] - bar[2]) < 0.02) & (np.abs(v[:, 0]) < 0.24)
    legs = pose.fig.wd[:, [BONES.index(b) for b in ("thigh.L", "shin.L", "thigh.R", "shin.R", "pelvis")]].sum(1) > 0.6
    m = near & legs
    return (v[m][:, 1].min() - bar[1] - r) * 100 if m.any() else 99.0


def every(poses, n=9):
    return [poses[i] for i in np.unique(np.linspace(0, len(poses) - 1, n).astype(int))]


def start(poses):
    """The last pose at the starting position; a clip may open mid-lowering."""
    least = min(p.u for p in poses)
    return [p for p in poses[: int(np.argmax([p.u for p in poses]))] if p.u == least][-1]


def spread(values):
    return float(np.ptp(np.asarray(values), axis=0).max())


def knee_angle(p):
    return angle(p.at["hip"], p.at["knee"], p.at["ankle"])


def elbow_angle(p):
    return angle(p.at["shoulder"], p.at["elbow"], p.at["wrist"])


# --- 4. Front squat ---------------------------------------------------------
def front_squat(fig, u):
    j = fig.j
    ankle = j["ankle"] + [0.025, 0, 0]
    bar0 = np.array([0, front(fig, 1.35, 0.07, 0.15) - BAR_R + 0.004, 1.356])  # on the front delts
    top, low = j["pelvis"] + [0, 0.0, -0.006], np.array([0, 0.150, 0.338])

    def pose(lean):
        p = Pose(fig)
        p.torso(top + (low - top) * [0, u**0.9, u], lean, lean, lean - 1, lean * 0.5, lean * 0.1)
        return p

    lean = solve(lambda a: -pose(a).on("chest", bar0)[1] + (MIDFOOT - 0.045), -12, 60)
    p = pose(lean)
    p.leg(ankle, yaw=4)
    bar = p.on("chest", bar0)
    follow = rot(X, lean)
    p.reach(bar + [0.225, 0, 0], follow @ np.array([0.12, 0.62, 0.62]), -X, follow @ np.array([0.18, -1, 0.10]), depth=0.095, shoulder=(-0.010, -0.018, 0.012), curl=(48, 60, 40))
    p.props["bar"] = bar
    p.at["lean"] = lean
    return p.done()


def check_front_squat(poses, far):
    a = poses[far].at
    return {
        "hofteled under knæled (cm)": ((a["knee"][2] - a["hip"][2]) * 100, 0.5, 12),
        "stangens udsving fra lodret (cm)": (spread([p.props["bar"][1] for p in poses]) * 100, 0, 1),
        "overkroppens hældning i bund (grader)": (a["lean"], 0, 26),
        "albue under skulder, største (cm)": (max(p.at["shoulder"][2] - p.at["elbow"][2] for p in poses) * 100, -20, 7),
        "knævinkel i top (grader)": (knee_angle(poses[0]), 165, 180),
    }


def trace_legs(slug):
    """Shift the body over the feet until the legs just clear the bar's line,
    measured on the posed body itself."""

    def prepare(fig):
        shift = fig.__dict__.setdefault("shift", {})
        shift[slug] = np.zeros(1)
        us = np.linspace(0, 1, 11)
        for _ in range(5):
            now = np.polyval(shift[slug], us)
            gaps = np.array([leg_gap(LIFTS[slug]["pose"](fig, u)) / 100 for u in us])
            shift[slug] = np.polyfit(us, now - np.clip(gaps - 0.007, -0.05, 0.05), 6)

    return prepare


# --- 5. Deadlift ------------------------------------------------------------
def deadlift(fig, u):
    j = fig.j
    ankle = j["ankle"] + [-0.030, 0, 0]
    bar_y = -0.060 - 0.050 * smooth(u, 0.2, 1)
    dist = 0.545 + (0.802 - 0.545) * smooth(u, -0.45, 0.95)
    sy = -0.095 + 0.105 * smooth(u, 0.35, 1) + np.polyval(fig.shift["deadlift"], u)

    def pose(lean):
        return hang_bar(hinge(fig, lean, dist, sy, ankle, -8), bar_y, 0.235, shoulder=(0.004, -0.004, -0.012))

    top = hang_bar(hinge(fig, 1, 0.802, 0.010 + np.polyval(fig.shift["deadlift"], 1), ankle, -8), -0.110, 0.235, shoulder=(0.004, -0.004, -0.012)).props["bar"][2]
    height = PLATE_R + (top - PLATE_R) * u
    return pose(solve(lambda a: pose(a).props["bar"][2] - height, 0, 85, 28)).done()


def check_deadlift(poses, far):
    low, a = start(poses), poses[far]
    up = every(poses[poses.index(low) : far + 1])
    hips, shoulders = [p.at["hip"][2] for p in up], [p.at["shoulder"][2] for p in up]
    half = len(hips) // 3
    return {
        "stangens højde i start (cm)": (low.props["bar"][2] * 100, 22, 23.2),
        "stang foran midtfod i start (cm)": ((MIDFOOT - low.props["bar"][1]) * 100, -1, 8),
        "skulder foran stangen i start (cm)": ((low.props["bar"][1] - low.at["shoulder"][1]) * 100, -0.5, 6),
        "stang til ben, mindst (cm)": (min(leg_gap(p) for p in every(poses)), -0.8, 4),
        "stang til ben, størst (cm)": (max(leg_gap(p) for p in every(poses)), -0.8, 5),
        "stangens vandring frem og tilbage (cm)": (spread([p.props["bar"][1] for p in poses]) * 100, 0, 9),
        "hofte stiger i forhold til skulder": ((hips[half] - hips[0]) / max(shoulders[half] - shoulders[0], 1e-6), 0, 1.45),
        "overstrækning i top (grader)": (-a.at["lean"], -5, 1),
        "knævinkel i top (grader)": (knee_angle(a), 165, 180),
    }


# --- 6. Romanian deadlift ---------------------------------------------------
def rdl(fig, u):
    j = fig.j
    ankle = j["ankle"] + [-0.045, 0, 0]
    lean = 3 + 65 * u
    p = hinge(fig, lean, 0.788, 0.012 - 0.185 * u + np.polyval(fig.shift["rdl"], u), ankle, -10)
    return hang_bar(p, -0.115 + 0.065 * smooth(u), 0.235, shoulder=(0.004, -0.002, -0.010)).done()


def check_rdl(poses, far):
    return {
        "knævinklens ændring (grader)": (spread([knee_angle(p) for p in poses]), 0, 2),
        "knævinkel (grader)": (knee_angle(poses[far]), 145, 170),
        "hofte tilbage (cm)": ((poses[far].at["hip"][1] - poses[0].at["hip"][1]) * 100, 12, 45),
        "stang til ben, mindst (cm)": (min(leg_gap(p) for p in every(poses)), -0.8, 4),
        "stang til ben, størst (cm)": (max(leg_gap(p) for p in every(poses)), -0.8, 6),
        "stang over gulv i bund (cm)": (poses[far].props["bar"][2] * 100 - 22.5, 3, 40),
        "overkroppens hældning i bund (grader)": (poses[far].at["lean"], 55, 80),
    }


# --- 7. Barbell row ---------------------------------------------------------
def row(fig, u):
    j = fig.j
    ankle = j["ankle"] + [-0.030, 0, 0]

    def body():
        return hinge(fig, 58, 0.765, -0.235, ankle, -8)

    low = hang_bar(body(), -0.215, 0.215).props["bar"]
    p = body()
    top = p.on("chest", np.array([0, front(fig, 1.175) - BAR_R + 0.002, 1.175]))
    bar = low + (top - low) * u
    p = hang_bar(p, None, 0.215, bar=bar, shoulder=np.array([0, 0.02, 0.028]) * u) if u > 0 else hang_bar(p, -0.215, 0.215)
    p.props["bar"] = bar
    return p.done()


def check_row(poses, far):
    a = poses[far].at
    upper = a["elbow"] - a["shoulder"]
    v = poses[far].vertices()
    bar = poses[far].props["bar"]
    m = part(poses[far].fig, "chest", 0.4) & (np.abs(v[:, 0]) < 0.10) & (np.abs(v[:, 1] - bar[1]) < 0.012)
    return {
        "hoftens bevægelse (cm)": (spread([p.at["hip"] for p in poses]) * 100, 0, 0.5),
        "overkroppens hældning (grader)": (a["lean"], 45, 75),
        "stang til bryst i top (cm)": ((v[m][:, 2].min() - bar[2] - BAR_R) * 100, -1.0, 2),
        "albuer ud til siden i top (grader)": (np.degrees(np.arctan2(abs(upper[0]), np.linalg.norm(upper[1:]))), 0, 40),
        "albuevinkel i bund (grader)": (elbow_angle(poses[0]), 160, 180),
        "stang til ben, mindst (cm)": (min(leg_gap(p) for p in every(poses)), 0, 40),
    }


# --- 8. and 9. Overhead press and push press --------------------------------
def overhead(fig, press, dip=0.0):
    """`press` 0 = front rack, 1 = lockout; `dip` 0..1 is the knee bend."""
    j = fig.j
    p = Pose(fig)
    away = np.sin(np.pi * np.clip(press / 0.62, 0, 1))  # head out of the bar's way
    p.torso(j["pelvis"] + [0, 0.004 - 0.012 * dip, -0.004 - 0.055 * dip], 0, -1, -3 + 2 * press, -5 - 9 * away + 6 * press, -4 - 13 * away + 8 * press)
    p.leg(j["ankle"] + [-0.01, 0, 0], yaw=-4)
    lift = np.array([-0.022, 0.0, 0.045]) * smooth(press, 0.2, 1)
    s = p.at["shoulder"] + lift
    rack = p.on("chest", np.array([0, front(fig, 1.345, 0.07, 0.15) - BAR_R - 0.004, 1.352]))
    top = np.array([0, MIDFOOT, s[2] + 0.553])
    path = np.array([0, -0.060 * np.sin(np.pi * np.clip(press / 0.80, 0, 1)), 0])  # around the face
    bar = np.array([0, rack[1] + (top[1] - rack[1]) * smooth(press, 0.35, 1), rack[2] + (top[2] - rack[2]) * press]) + path
    hand = np.array([0, 0.30 * (1 - press) + 0.10, 1])
    p.reach(bar + [0.255, 0, 0], hand, -X, np.array([0.55 + 0.5 * press, -0.55 + 0.9 * press, -0.75]), depth=0.068, shoulder=lift)
    p.props["bar"] = bar
    return p.done()


def ohp(fig, u):
    return overhead(fig, u)


def face_gap(p):
    """Free space between the bar and the head and neck, cm. 99 when clear above or below."""
    v, bar = p.vertices(), p.props["bar"]
    m = p.fig.wd[:, [BONES.index("head"), BONES.index("neck")]].sum(1) > 0.6
    m &= (np.abs(v[:, 2] - bar[2]) < 0.016) & (np.abs(v[:, 0]) < 0.12)
    return (v[m][:, 1].min() - bar[1] - BAR_R) * 100 if m.any() else 99.0


def check_overhead(poses, far):
    a, a0 = poses[far], next(p for p in poses if p.u == 0)
    return {
        "stang til ansigt, mindst (cm)": (min(face_gap(p) for p in every(poses, 15)), 0.5, 99),
        "stang fra midtfod i top (cm)": (abs(a.props["bar"][1] - MIDFOOT) * 100, 0, 2),
        "albuevinkel i top (grader)": (elbow_angle(a), 160, 180),
        "albue foran stangen i start (cm)": ((a0.props["bar"][1] - a0.at["elbow"][1]) * 100, -6, 8),
        "overkrop fra lodret, størst (grader)": (max(abs(np.degrees(np.arctan2(*(p.at["shoulder"] - p.at["hip"])[1:]))) for p in poses), 0, 6),
    }


def check_ohp(poses, far):
    return check_overhead(poses, far) | {"knævinkel, mindst (grader)": (min(knee_angle(p) for p in poses), 165, 180)}


def push_press(fig, u):
    """`u` -1 is the dip, 0..1 the press: the legs are straight before the arms lock."""
    return overhead(fig, smooth(u, -0.75, 1.0) if u > -0.75 else 0.0, 1 - smooth(u, -1, -0.35) if u < 0 else 0.0)


def check_push_press(poses, far):
    knees = np.array([knee_angle(p) for p in poses])
    locked = next(i for i, p in enumerate(poses) if i > np.argmin(knees) and knees[i] > 165)
    return check_overhead(poses, far) | {
        "dykkets dybde (cm)": (spread([p.at["hip"][2] for p in poses]) * 100, 5, 10),
        "albuevinkel, når benene er strakt (grader)": (elbow_angle(poses[locked]), 20, 120),
    }


# --- 10. Barbell curl -------------------------------------------------------
def barbell_curl(fig, u):
    j = fig.j
    p = Pose(fig)
    p.torso(j["pelvis"] + [0, 0.004, -0.003], 1, 0, -1, 0, 2)
    p.leg(j["ankle"] + [-0.03, 0, 0], yaw=-8)
    s = p.at["shoulder"]
    upper = unit([0.15, -0.06, -1])
    elbow = s + upper * np.linalg.norm(j["elbow"] - j["shoulder"])
    bend = 20 + (138 - 20) * u
    fore = unit((rot(-X, bend) @ upper) * [0, 1, 1] + [0.10 - 0.04 * u, 0, 0])
    wrist = elbow + fore * np.linalg.norm(j["wristj"] - j["elbow"])
    d, a, q = p._hand0()
    p.hand_r = turn(a, d, X, rot(-X, 8 * u) @ fore)
    p.arm(wrist, pole=X, elbow=elbow)
    p.props["bar"] = p.palm() * [0, 1, 1]
    return p.done()


def check_curl(poses, far):
    return {
        "albuens vandring (cm)": (spread([p.at["elbow"] for p in poses]) * 100, 0, 0.5),
        "kroppens bevægelse (cm)": (spread([p.at["shoulder"] for p in poses]) * 100, 0, 0.5),
        "albuevinkel i bund (grader)": (elbow_angle(poses[0]), 158, 180),
        "stang i forhold til skulder i top (cm)": ((poses[far].props["bar"][2] - poses[far].at["shoulder"][2]) * 100, -6, 12),
        "stang til ben, mindst (cm)": (min(leg_gap(p) for p in every(poses)), -0.5, 40),
    }


# --- 11. Walking lunge ------------------------------------------------------
STEP = 0.80


def lunge(fig, u):
    """0..2 is one step, 2..4 the same with the legs swapped. The camera walks
    along: the hips stay put and the ground passes under them."""
    if u >= 2:
        return lunge(fig, u - 2).mirrored()
    j = fig.j
    p = Pose(fig)
    low = u if u <= 1 else 2 - u
    gone = 0.36 * u if u <= 1 else 0.36 + (STEP - 0.36) * (u - 1)  # how far the hips have walked
    p.torso(np.array([0, 0.012, 0.902 - 0.395 * low]), 3, 3, 2, 1, 0)
    back_bar(p, 3)
    q = Pose(fig)
    q.moves, q.at = dict(p.moves), dict(p.at)
    ball = np.array([0.125, fig.ball[1] - 0.010, fig.ball[2]])
    # Rear leg: planted on the ball of the foot, then swung through.
    swing = smooth(u, 1.22, 2.0)
    planted = p.ankle_over(ball + [0, gone, 0], -18, 64 * smooth(u, 0.10, 0.95))
    passing = np.array([0.105, 0.115, 0.215])
    ankle = planted + (passing - planted) * swing + [0, 0, 0.05 * np.sin(np.pi * swing)]
    p.leg(ankle, yaw=-18, pole=np.array([0.06, -1, 0]), pitch=64 * smooth(u, 0.10, 0.95) * (1 - swing) + 34 * swing, flat=swing == 0)
    # Front leg: swings forward, lands flat, then carries the body over it.
    go = smooth(u, 0.0, 0.66)
    landed = np.array([0.105, j["ankle"][1] - STEP + gone, j["ankle"][2]])
    ankle = passing + (landed - passing) * go + [0, 0, 0.05 * np.sin(np.pi * go)]
    q.leg(ankle, yaw=-18, pole=np.array([0.04, -1, 0]), pitch=34 * (1 - smooth(u, 0, 0.5)), flat=False)
    p.at["front_knee"], p.at["front_ankle"] = q.at["knee"], q.at["ankle"]
    return p.done(right=q)


def check_lunge(poses, far):
    a, v = poses[far].at, poses[far].vertices()
    shin = part(poses[far].fig, "shin.L")
    return {
        "forreste knæ foran ankel i bund (cm)": ((a["front_ankle"][1] - a["front_knee"][1]) * 100, -6, 5),
        "bagerste knæ over gulv (cm)": (v[shin][:, 2].min() * 100, 0.5, 9),
        "overkroppens hældning (grader)": (max(abs(np.degrees(np.arctan2(*(p.at["shoulder"] - p.at["hip"])[1:]))) for p in poses), 0, 8),
        "skridtlængde (cm)": (STEP * 100, 70, 100),
        "laveste punkt mod gulv (cm)": (min(p.vertices()[:, 2].min() for p in every(poses, 13)) * 100, -1.5, 0.5),
    }


# --- 12. and 13. Hanging from a bar -----------------------------------------
HIGH_BAR = np.array([0, 0, 2.14])


def hanging(fig, shoulders, angles, grip_x, lift, pole):
    p = Pose(fig)
    p.torso_at("chest", fig.j["shoulder"] * [0, 1, 1], shoulders, *angles)
    p.reach(HIGH_BAR + [grip_x, 0, 0], np.array([0, 0.10, 1]), -X, np.asarray(pole, float), depth=0.070, shoulder=(-0.022, 0, lift))
    return p


def pull_up(fig, u):
    lean = -16 * smooth(u, 0, 0.8)
    chest = np.array([0, front(fig, 1.285), 1.285])
    r = rot(X, lean)
    top = HIGH_BAR + [0, BAR_R + 0.004, 0] - r @ (chest - fig.j["shoulder"] * [0, 1, 1])
    low = HIGH_BAR + [0, 0.015, -0.596]
    at = low + (top - low) * u + [0, 0.105 * np.sin(np.pi * np.clip(u / 0.95, 0, 1)), 0]
    p = hanging(fig, at, (lean * 0.8, lean * 0.9, lean, lean * 0.6, lean * 0.2), 0.285, 0.05 * (1 - smooth(u, 0, 0.35)), (0.55, 0.30, -1))
    p.free_leg(-4 - 4 * u, 10 + 14 * u)
    p.props["bar"] = HIGH_BAR
    return p.done()


def check_pull_up(poses, far):
    a, low = poses[far], start(poses)
    v = a.vertices()
    m = part(a.fig, "chest", 0.4) & (np.abs(v[:, 0]) < 0.10) & (np.abs(v[:, 2] - HIGH_BAR[2]) < 0.015)
    return {
        "albuevinkel i hæng (grader)": (elbow_angle(low), 160, 180),
        "bryst til stang i top (cm)": ((v[m][:, 1].min() - HIGH_BAR[1] - BAR_R) * 100, -1, 2.5),
        "stang til ansigt, mindst (cm)": (min(face_gap(p) for p in every(poses, 21)), 0.5, 99),
        "albue under hånd i top (cm)": ((a.at["wrist"][2] - a.at["elbow"][2]) * 100, 12, 30),
        "fødder over gulv (cm)": (min(p.vertices()[:, 2].min() for p in every(poses, 5)) * 100, 3, 80),
    }


def khr(fig, u):
    at = HIGH_BAR + [0, 0.015 + 0.02 * u, -0.600]
    p = hanging(fig, at, (-58 * u, -34 * u, -2 * u, 6 * u, 10 * u), 0.235, 0.045, (0.4, 1, 0))
    p.free_leg(2 + 140 * u, 6 + 122 * u)
    p.props["bar"] = HIGH_BAR
    return p.done()


def check_khr(poses, far):
    a, low = poses[far].at, poses[0].at
    return {
        "skuldrens bevægelse (cm)": (spread([p.at["shoulder"] for p in poses]) * 100, 0, 3),
        "albuevinkel, mindst (grader)": (min(elbow_angle(p) for p in poses), 155, 180),
        "knæ over hofte i top (cm)": ((a["knee"][2] - a["hip"][2]) * 100, 15, 45),
        "knæ under skulder i top (cm)": ((a["shoulder"][2] - a["knee"][2]) * 100, 0, 30),
        "hofte ret i start (grader)": (angle(low["shoulder"], low["hip"], low["knee"]), 165, 180),
    }


# --- 14. Hip thrust ---------------------------------------------------------
SEAT = 0.40


def hip_thrust(fig, u):
    j = fig.j
    p = Pose(fig)
    t = -50 - 40 * u
    blades = np.array([0, 0.107, 1.235])
    p.torso_at("chest", blades, np.array([0, 0.40, SEAT]), t, t, t, t + 16, t + 34)
    p.leg(np.array([0.155, -0.395, j["ankle"][2]]), yaw=-8, pole=np.array([0.10, -1, 0.9]))
    bar = p.on("pelvis", np.array([0, front(fig, 0.875, 0, 0.12) - 0.030, 0.885]))
    s = p.at["shoulder"]
    grip = bar + [0.285, 0, 0]
    p.reach(grip, unit(unit((grip - s) * [0, 1, 1]) + [0.05, 0, -0.1]), -X, np.array([1, 0.25, -0.5]), depth=0.07)
    p.props["bar"] = bar
    p.at["torso"] = t
    return p.done()


def check_hip_thrust(poses, far):
    a = poses[far].at
    shin = a["knee"] - a["ankle"]
    return {
        "skinneben fra lodret i top (grader)": (np.degrees(np.arccos(unit(shin * [0, 1, 1]) @ Z)), 0, 10),
        "overkrop fra vandret i top (grader)": (abs(a["torso"] + 90), 0, 5),
        "hoftevinkel i top (grader)": (angle(a["shoulder"], a["hip"], a["knee"]), 160, 184),
        "hoftens vandring op (cm)": ((a["hip"][2] - poses[0].at["hip"][2]) * 100, 15, 40),
        "sæde over gulv i bund (cm)": (poses[0].vertices()[part(poses[0].fig, "pelvis")][:, 2].min() * 100, 1, 25),
    }


# --- 15. and 16. On the floor -----------------------------------------------
def prone(fig, tilt, chest=0.0, head=0.0):
    """Straight body on the balls of the feet, face down, head towards -Y."""
    j = fig.j
    p = Pose(fig)
    pitch = tilt - 9
    ankle = p.ankle_over(np.array([0.115, 0.72, fig.ball[2]]), -20, pitch)
    body = rot(X, tilt)
    pelvis = ankle * [0, 1, 1] + body @ ((j["pelvis"] - j["ankle"]) * [0, 1, 0.9975])
    p.torso(pelvis, tilt, tilt, tilt + chest, tilt - 3 + head, tilt - 6 + head)
    p.leg(ankle, yaw=-20, pole=body @ np.array([0.05, -1, 0]), pitch=pitch)
    return p


def push_up_tilt(fig):
    """Tilt with straight arms, and with the chest just touching the floor."""
    chest = part(fig, "chest", 0.5)
    up = solve(lambda t: prone(fig, t).at["shoulder"][2] - 0.545, 60, 86, 30)

    def floor(t):
        p = prone(fig, t)
        r, c = p.moves["chest"]
        return (fig.co[chest] @ r.T + c)[:, 2].min() - 0.008

    fig.push_up = up, solve(floor, 70, 92, 30)


def push_up(fig, u):
    up, down = fig.push_up
    p = prone(fig, up + (down - up) * u)
    hand = np.array([0.205, prone(fig, up).at["shoulder"][1] + 0.015, 0.044])
    d, a, q = p._hand0()
    p.hand_r = turn(d, a, np.array([0.06, -1, -0.10]), -X)
    p.arm(hand, pole=np.array([0.80, 0.80, 0.25]), curl=None)
    return p.done()


def straightness(p):
    side = np.array([0, 1, 1])  # seen from the side
    return angle(p.at["shoulder"] * side, p.at["hip"] * side, p.at["ankle"] * side)


def check_push_up(poses, far):
    a, v = poses[far].at, poses[far].vertices()
    upper = (a["elbow"] - a["shoulder"]) * [1, 1, 0]
    return {
        "kroppens linje, mindst (grader)": (min(straightness(p) for p in poses), 172, 180),
        "bryst over gulv i bund (cm)": (v[part(poses[far].fig, "chest", 0.5)][:, 2].min() * 100, -0.6, 2),
        "overarm mod krop i bund (grader)": (np.degrees(np.arccos(unit(upper) @ Y)), 30, 60),
        "albuevinkel i top (grader)": (elbow_angle(poses[0]), 158, 180),
        "hånd under skulder i top (cm)": (abs(poses[0].at["wrist"][1] - poses[0].at["shoulder"][1]) * 100, 0, 6),
        "hånd mod gulv (cm)": (v[poses[far].fig.wd[:, BONES.index("hand.L")] > 0.6][:, 2].min() * 100, -0.8, 1),
    }


def plank(fig, u):
    """A hold: only the breath moves, a few millimetres."""
    j = fig.j
    upper = np.linalg.norm(j["elbow"] - j["shoulder"])

    def body(t):
        return prone(fig, t, chest=-0.9 * u, head=-0.5 * u)

    p = body(solve(lambda t: body(t).at["shoulder"][2] - upper - 0.044, 66, 92, 30))
    s = p.at["shoulder"]
    elbow = s - Z * upper
    d, a, q = p._hand0()
    fore = unit([-0.10, -1, 0.0])
    p.hand_r = turn(d, a, fore, Z)
    p.arm(elbow + fore * np.linalg.norm(j["wristj"] - j["elbow"]), pole=X, elbow=elbow)
    return p.done()


def check_plank(poses, far):
    p, v = poses[far], poses[far].vertices()
    arm = p.fig.wd[:, [BONES.index("forearm.L"), BONES.index("wrist.L")]].sum(1) > 0.6
    return {
        "kroppens linje, mindst (grader)": (min(straightness(p) for p in poses), 172, 180),
        "albue under skulder (cm)": (abs(p.at["elbow"][1] - p.at["shoulder"][1]) * 100, 0, 2),
        "underarm mod gulv (cm)": (v[arm][:, 2].min() * 100, -1.2, 1),
        "hoftens bevægelse (cm)": (spread([p.at["hip"] for p in poses]) * 100, 0, 1),
    }


# --- 17. Dip ----------------------------------------------------------------
RAILS = np.array([0.285, 0, 1.18])


def dip(fig, u):
    j = fig.j
    lean = 12 + 16 * u
    hand, across = np.array([0.50, 0, -0.86]), -Y
    wrist = Pose(fig).grip_wrist(RAILS, hand, across, 0.075)
    l1, l2 = np.linalg.norm(j["elbow"] - j["shoulder"]), np.linalg.norm(j["wristj"] - j["elbow"])
    bend = np.radians(166 + (91 - 166) * u)
    dist = np.sqrt(l1**2 + l2**2 - 2 * l1 * l2 * np.cos(bend))
    dx, dy = j["shoulder"][0] - wrist[0], -0.035 - 0.150 * u
    at = wrist + [-wrist[0], dy, np.sqrt(dist**2 - dx**2 - dy**2)]
    p = Pose(fig)
    p.torso_at("chest", j["shoulder"] * [0, 1, 1], at, lean, lean, lean, lean * 0.6, lean * 0.3)
    p.reach(RAILS, hand, across, np.array([0.42, 1, 0.1]))
    p.free_leg(-6 + 4 * u, 72)
    return p.done()


def check_dip(poses, far):
    a, top = poses[far], poses[0]
    return {
        "albuevinkel i bund (grader)": (elbow_angle(a), 88, 100),
        "albuevinkel i top (grader)": (elbow_angle(top), 160, 180),
        "overkroppens hældning i bund (grader)": (np.degrees(np.arctan2(*((a.at["shoulder"] - a.at["hip"]) * [1, -1, 1])[1:])), 15, 40),
        "skulder under øre (cm)": (min(p.at["head"][2] - p.at["shoulder"][2] for p in poses) * 100, 12, 30),
        "fødder over gulv (cm)": (a.vertices()[:, 2].min() * 100, 5, 80),
    }


# --- 18. Lateral raise ------------------------------------------------------
def lateral_raise(fig, u):
    j = fig.j
    p = Pose(fig)
    p.torso(j["pelvis"] + [0, 0.002, -0.004], 3, 2, 1, 0, 2)
    p.leg(j["ankle"] + [-0.02, 0, 0], yaw=-6)
    lift = np.array([-0.012, 0, 0.020]) * smooth(u, 0.2, 1)
    s = p.at["shoulder"] + lift
    raised = np.radians(13 + (87 - 13) * u)

    def way(a, fwd):
        return unit([np.sin(a), -fwd, -np.cos(a)])

    elbow = s + way(raised, 0.10) * np.linalg.norm(j["elbow"] - j["shoulder"])
    fore = way(raised - np.radians(3), 0.44)
    d, a, q = p._hand0()
    # The little finger leads: the thumb side tips down towards the top.
    p.hand_r = turn(d, a, fore, -Y - 0.22 * u * Z)
    p.arm(elbow + fore * np.linalg.norm(j["wristj"] - j["elbow"]), elbow=elbow, shoulder=lift)
    p.props["dumbbell"] = (p.palm(), unit(p.hand_r @ a))
    return p.done()


def check_lateral(poses, far):
    a = poses[far]
    grip, axis = a.props["dumbbell"]
    return {
        "albuevinklens ændring (grader)": (spread([elbow_angle(p) for p in poses]), 0, 4),
        "albuevinkel (grader)": (elbow_angle(a), 150, 172),
        "hånd over skulder i top (cm)": ((a.at["wrist"][2] - a.at["shoulder"][2]) * 100, -5, 2),
        "lillefinger over tommel i top": (-axis[2], 0.05, 0.5),
        "kroppens bevægelse (cm)": (spread([p.at["hip"] for p in poses]) * 100, 0, 0.5),
    }


# --- 19. Standing calf raise ------------------------------------------------
BLOCK = 0.14


def standing_calf_raise(fig, u):
    j = fig.j
    p = Pose(fig)
    pitch = -17 + 59 * u
    ankle = p.ankle_over(np.array([0.135, -0.060, BLOCK + fig.ball[2]]), -20, pitch)
    p.torso(np.zeros(3), 1, 1, 0, 0, 0)
    hip = p.at["hip"]
    y = 0.000
    z = ankle[2] + np.sqrt(0.8045**2 - (hip[0] - ankle[0]) ** 2 - (y - ankle[1]) ** 2)
    p.torso(np.array([0, y - hip[1], z - hip[2]]), 1, 1, 0, 0, 0)
    p.leg(ankle, yaw=-20, pitch=pitch)
    s = p.at["shoulder"]
    p.props["pads"] = np.array([0, s[1], s[2]])
    p.reach(np.array([0.185, s[1] - 0.185, s[2] - 0.035]), np.array([0, -0.25, 1]), -X, np.array([0.35, 0.10, -1]), depth=0.07)
    return p.done()


def check_calf(poses, far):
    heel = [p.at["ankle"][2] for p in poses]
    v = poses[0].vertices()
    foot = part(poses[0].fig, "foot.L")
    return {
        "hælens vandring (cm)": (spread(heel) * 100, 9, 16),
        "hæl under platform i bund (cm)": ((BLOCK - v[foot][:, 2].min()) * 100, 2, 8),
        "knævinkel, mindst (grader)": (min(knee_angle(p) for p in poses), 165, 180),
        "knævinklens ændring (grader)": (spread([knee_angle(p) for p in poses]), 0, 3),
    }


LYING = (118, 15)  # from the head end, so the plate hides neither head nor chest

LIFTS = {
    # slug: pose, checks, `u` at the end of each phase, equipment, repetitions
    "back-squat": dict(pose=back_squat, check=check_squat, path=(1, 1, 0), kit="barbell", reps=1),
    "bench": dict(pose=bench, check=check_bench, prepare=prepare_bench, path=(1, 1, 0), kit="bench", view=LYING, reps=1),
    "paused-bench": dict(pose=bench, check=check_bench, prepare=prepare_bench, path=(1, 1, 0), kit="bench", view=LYING, reps=1),
    "tricep-pushdown": dict(pose=tricep_pushdown, check=check_pushdown, path=(1, 1, 0), kit="cable", reps=2),
    "front-squat": dict(pose=front_squat, check=check_front_squat, path=(1, 1, 0), kit="barbell", reps=1),
    # Four lifts have no phase for the way back. `knots` (ms, u) lowers the
    # weight across the seam between two repetitions instead.
    "deadlift": dict(pose=deadlift, prepare=trace_legs("deadlift"), check=check_deadlift, knots=[(450, 0), (600, 0), (2200, 1), (2350, 1)], kit="big_barbell", reps=1),
    "rdl": dict(pose=rdl, prepare=trace_legs("rdl"), check=check_rdl, path=(1, 1, 0), kit="big_barbell", reps=1),
    "row": dict(pose=row, check=check_row, path=(1, 1, 0), kit="barbell", reps=1),
    "ohp": dict(pose=ohp, check=check_ohp, knots=[(300, 0), (400, 0), (1800, 1), (2000, 1)], kit="barbell", reps=1),
    "push-press": dict(pose=push_press, check=check_push_press, knots=[(0, 0), (500, -1), (2000, 1), (2150, 1)], kit="barbell", reps=1),
    "lunge": dict(pose=lunge, check=check_lunge, path=(1, 1, 2, 3, 3, 4), wrap=4, far=1, kit="barbell", reps=1),
    "pull-up": dict(pose=pull_up, check=check_pull_up, knots=[(450, 0), (600, 0), (2100, 1), (2200, 1)], kit="rack", reps=1),
    "khr": dict(pose=khr, check=check_khr, path=(1, 1, 0), kit="rack", reps=1),
    "hip-thrust": dict(pose=hip_thrust, check=check_hip_thrust, path=(1, 1, 0), kit="thrust", view=LYING, reps=1),
    "push-up": dict(pose=push_up, check=check_push_up, prepare=push_up_tilt, path=(1, 1, 0), kit="floor", reps=1),
    "plank": dict(pose=plank, check=check_plank, path=(1, 0), kit="floor", reps=1),
    "dip": dict(pose=dip, check=check_dip, path=(1, 1, 0), kit="rails", reps=1),
    "lateral-raise": dict(pose=lateral_raise, check=check_lateral, path=(1, 1, 0), kit="dumbbells", reps=2),
    "standing-calf-raise": dict(pose=standing_calf_raise, check=check_calf, path=(1, 1, 0), kit="calf", reps=1),
    "barbell-curl": dict(pose=barbell_curl, check=check_curl, path=(1, 1, 0), kit="barbell", reps=1),
}
