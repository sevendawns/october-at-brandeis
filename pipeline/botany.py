"""Multi-leader maples, red oaks and low woody shrubs. Metre-scale growth, grown once and shared."""

from math import cos, pi, sin

import numpy as np


def normalize(p):
    return p / max(1.0e-7, np.linalg.norm(p))


Z = np.array([0.0, 0.0, 1.0])


def D(a, h=0.0):
    return np.array([cos(a), sin(a), h])


def spline(p):
    """One common polyline for the first two distance bands and branch sockets."""
    p = np.asarray(p)
    if len(p) < 3:
        return p
    p = p.copy()
    # Ease sharp polygon vertices without moving the base or tip. Descendants
    # call this exact function to find their own attachment on the curved parent.
    p[1:-1] += 0.103 * (p[:-2] - 2 * p[1:-1] + p[2:])
    v = np.vstack([p[0] * 2.0 - p[1], p, p[-1] * 2.0 - p[-2]])
    steps = 4 if len(p) > 6 else 3
    t = np.arange(steps, dtype=float)[None, :, None] / steps
    a, b, c, d = [v[i : i + len(p) - 1, None, :] for i in range(4)]
    curve = 0.5 * (
        (2 * b)
        + (-a + c) * t
        + (2 * a - 5 * b + 4 * c - d) * t * t
        + (-a + 3 * b - 3 * c + d) * t * t * t
    )
    return np.vstack([curve.reshape(-1, 3), p[-1]])


def sample(p, alpha):
    p = spline(p)
    f = max(0.0, min(1.0, float(alpha))) * (len(p) - 1)
    j = min(len(p) - 2, int(f))
    return p[j] + (p[j + 1] - p[j]) * (f - j)


def spec(self):
    U = self.U
    if self.k == 9:
        return shrub(self)
    # Fork-dependent form, with high leader on the lake side of Berlin.
    # The low-forked west bank tree has a separately fitted stem. Retain
    # its original 2013 leaf-off height envelope and broad crown scaffold.
    west = self.k == 11
    k = 1 if west else self.k - 6
    top = 2.615 if west else [8.31, 4.06, 3.18][k]
    spread = [0.96, 1.02, 1.09][k]
    main = 0.242 if west else [0.384, 0.421, 0.37][k]
    lean = D(U(0, 6.28)) * [0.42, 0.95, 0.76][k]
    base = []
    for t in (
        [
            -0.9,
            -0.32,
            0,
            0.16,
            0.32,
            0.62,
            1.0,
            1.7,
            *np.linspace(1.892, top + 0.52, 10),
        ]
        if west
        else [
            -0.9,
            -0.32,
            0,
            0.16,
            0.32,
            0.62,
            1.0,
            1.7,
            2.69,
            *np.linspace(3.0, top + 0.52, 9),
        ]
    ):
        a = max(t, 0) / top
        v = lean * a + D(1.6 + 0.43 * t) * (0.062 + 0.073 * a) * sin(t * 0.85) + Z * t
        r = (
            main
            * (1.0 - 0.228 * a)
            * (1.0 + 0.048 * sin(t * 1.76) + 0.53 * np.exp(-max(0, t) * 3.6))
        )
        if west:
            # Local +Y is almost south after the rotation determined by the seed.
            v = Z * t + np.array(
                [
                    -0.034 * np.sin(t * 1.54) + 0.011 * t,
                    0.046 - 0.021 * t + 0.028 * np.sin(t * 3.12),
                    0.0,
                ]
            )
            r = (
                main
                * (1.0 - 0.118 * a)
                * (
                    1.0
                    + 0.021 * sin(t * 3.39)
                    + 0.345 * np.exp(-max(0, t) * 4.17)
                    + 0.112 * np.exp(-(((t - 2.36) / 0.388) ** 2))
                )
            )
        base.append([v, r])
    self.parts.append(
        (np.array([o for o, r in base]), np.array([r for o, r in base]), 0)
    )
    # Intersect the trunk with the local grade before roots diverge.
    for i in range(12):
        a = i * 2.39996 + U(-0.28, 0.28)
        x = D(a)
        y = D(a + 1.571)
        length = U(0.65, 1.75)
        u = U(0.71, 1.25)
        v = U(0.19, 0.33)
        drift = U(-0.18, 0.18)
        pp = np.array(
            [
                x * 0.19 + Z * u,
                x * 0.35 + Z * (u * 0.35),
                x * 0.53 + Z * v,
                x * 0.71 + Z * 0.135 + y * drift * 0.5,
                x * max(0.8, length) + Z * 0.03 + y * drift,
                x * (length + 0.21) - Z * 0.32 + y * (drift + 0.09),
            ]
        )
        self.parts.append(
            (pp, np.array([0.13, 0.169, 0.123, 0.08, 0.042, 0.007]) * U(0.73, 1.2), 4)
        )
        if i % 2:
            q = pp[3] + D(a + U(0.33, 0.81)) * U(0.38, 0.94) - Z * 0.26
            self.add([pp[2], pp[3], q], 0.075, 0.011, 4)
    major = 5 if k == 0 else 6
    phase = U(-pi, pi)

    def tips(path, radius, ang, vertical, density):
        # A daughter's position is interpolated on the parent, so forks remain joined across LODs.
        for j in range(density):
            frac = 0.176 + 0.819 * ((j + U(0.16, 0.94)) / density)
            org = sample(path, frac)
            theta = ang + (-1) ** j * U(0.38, 1.52)
            d = normalize(D(theta, U(-0.25, 1.35) + vertical))
            tip = org + d * U(0.84, 2.19)
            pts = self.arc(org, tip, 4, 0.088, Z * U(-0.31, 0.12))
            self.add(pts, radius * U(0.28, 0.61) * (0.99 - frac * 0.45), 0.0045, 2)
            self.joints.append((tip, d, 1.8))
            branches = 3 if k == 0 else 4
            dropout = U(0, 1) < [0.39, 0.17, 0.25][k]
            if not dropout:
                self.shoots.append((tip, d, U(0.59, 1.12)))
            for l in range(branches):
                start = sample(pts, 0.118 + 0.82 * (l + U(0.1, 0.93)) / branches)
                an = theta + (-1) ** l * U(0.63, 1.75)
                direction = normalize(D(an, U(-0.6, 1.23)))
                ending = start + direction * U(0.39, 1.14)
                twig = self.arc(start, ending, 3, 0.043, Z * U(-0.12, 0.09))
                self.add(twig, 0.009, 0.0024, 3)
                if dropout or U(0, 1) < 0.14:
                    continue
                self.shoots.append((ending, direction, U(0.71, 1.13)))
                for w in [-1, 1]:
                    if U(0, 1) < 0.16:
                        continue
                    self.shoots.append(
                        (
                            sample(twig, U(0.21, 0.84)),
                            normalize(D(an + U(0.47, 1.52) * w, U(-0.6, 1.1))),
                            U(0.57, 1.07),
                        )
                    )

    for j in range(major):
        angle = phase + j * 2.39996 + U(-0.42, 0.42)
        radius = U(3.23, 5.14) * spread if j else 0.68
        h = U(11.1, 15.2) if j else U(15.29, 16.4)
        z0 = top + (0.44 if j == 0 else U(-0.65, 0.34))
        base0 = sample(
            [a[0] for a in base],
            np.interp(z0, [o[2] for o, r in base], np.linspace(0, 1, len(base))),
        )
        dx, dy = D(angle), D(angle + pi / 2)
        peak = np.r_[lean[:2] + dx[:2] * radius, h]
        perturb = dy * U(-0.67, 0.67) + dx * U(-0.86, 0.96) + Z * U(-0.47, 0.17)
        leader = self.arc(base0, peak, 11, 0.18, perturb)
        if west:
            # Hold a short, strong diverging fork before the upright secondary leaders.
            spread0 = [-0.03, -0.54, 0.52, 0.24, -0.37, 0.47][j]
            leader[1] = 0.44 * leader[1] + 0.56 * (
                base0 + np.array([0.14 * cos(angle), spread0, 0.893])
            )
            leader[2] = 0.67 * leader[2] + 0.33 * (
                base0 + np.array([0.36 * cos(angle), spread0 * 1.78, 1.872])
            )
        rad = main * (0.52 if j == 0 else U(0.27, 0.44))
        if west:
            rad *= 1.15
        self.add(leader, rad, 0.022, 1)
        self.top.append((peak, normalize(peak - base0), 2))
        for b in range(6 if j else 7):
            t = U(0.07, 0.98)
            org = sample(leader, t)
            theta = angle + (-1) ** b * U(0.32, 1.57) if j else U(0, 6.28)
            ds = D(theta)
            distance = max(
                0.3, min(U(2.18, 4.18) * spread, 7.59 - np.linalg.norm(org[:2]))
            )
            grow = max(1, min(U(0.7, 3.26) * (1.12 - 0.29 * t), 17.46 - org[2]))
            goal = org + ds * distance + Z * grow
            branch = self.arc(
                org, goal, 7, 0.13, dy * U(-0.48, 0.48) + Z * U(-0.51, 0.13)
            )
            r = rad * (1.0 - t * 0.62) * U(0.36, 0.56)
            self.add(branch, r, 0.008, 1)
            self.top.append((goal, normalize(goal - org), 1.0))
            tips(branch, r, theta, U(-0.13, 0.21), U_int(U, 5, 8))
    # slender secondary branch with a few leaves below crown, occasionally bare
    for m in range(0 if west else 4):
        p = sample([a[0] for a in base], U(0.62, 0.96))
        a = phase + m * 1.61
        tip = p + D(a, U(0.01, 0.63)) * U(1.86, 4.15)
        twig = self.arc(p, tip, 9, 0.084, Z * U(-0.57, -0.11))
        self.add(twig, U(0.028, 0.063), 0.005, 1)
        tips(twig, 0.019, a, 0.06, 5)


def U_int(uniform, a, b):
    return int(uniform(a, b + 0.999))


def shrub(self):
    U = self.U
    for i in range(13):
        a = i * 2.39996 + U(-0.46, 0.46)
        base = D(a) * U(0.09, 0.93) - Z * 0.89
        d = D(a)
        end = d * U(2.82, 5.92) + Z * U(7.6, 12.7)
        path = self.arc(base, end, 7, 0.31, d * U(-1.63, 0.31))
        self.add(path, 0.26, 0.042, 1)
        self.top.append((end, normalize(end - base), 2.0))
        for j in range(7):
            start = sample(path, 0.3 + j * 0.098)
            f = D(a + U(-1.64, 1.64))
            u = normalize(f + Z * U(0.35, 2.0))
            tip = start + u * U(3.1, 5.46)
            twig = self.arc(start, tip, 3, 0.17, Z * 0.25)
            self.add(twig, 0.108, 0.02, 2)
            self.joints.append((tip, u, 3.2))
            for k in range(4):
                v = normalize(u + D(a + 2.399 * k, U(-0.53, 0.76)))
                self.shoots.append((sample(twig, U(0.43, 0.999)), v, U(2.4, 4.72)))
