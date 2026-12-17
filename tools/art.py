"""Draw the original low-resolution sprites and scenery. Run from project root."""

from PIL import Image, ImageDraw, ImageFilter
from random import Random
import math

R = Random(29)
ri, pick = R.randint, R.choice
ink = "#20203b"
cream = "#fff9da"


def new(w, h, color=None):
    global im, d
    im = Image.new("RGBA", (w, h), color)
    d = ImageDraw.Draw(im)


def box(x, y, w, h, c):
    if w > 0 and h > 0:
        d.rectangle((x, y, x + w - 1, y + h - 1), fill=c)


def oval(x, y, w, h, c):
    d.ellipse((x - w, y - h, x + w, y + h), fill=c)


def poly(c, *points):
    d.polygon(points, fill=c)


def save(n):
    im.save("static/art/" + n + ".png", optimize=True)


def mirror():
    im.paste(
        im.crop((0, 0, im.width // 2, im.height)).transpose(Image.Transpose.FLIP_LEFT_RIGHT),
        (im.width // 2, 0),
    )


def cloud(x, y, s):
    # billowing outlines with stair-stepped undersides
    def piece(a, b, w, h, c):
        a, b, w, h = [round(v * s) for v in (a, b, w, h)]
        box(x + a - w, y + b - h // 2, 2 * w, h, c)
        box(x + a - w + 2, y + b - h // 2 - 2, 2 * w - 4, h + 4, c)
        oval(x + a, y + b - h // 2 + 1, w - 2, h // 2, c)

    for a, b, w, h in [
        (-24, 0, 10, 4),
        (-13, -4, 12, 8),
        (-1, -7, 12, 13),
        (12, -3, 12, 8),
        (24, 0, 9, 4),
    ]:
        piece(a, b, w, h, "#fffde6")
        piece(a + 1, b + 2, w, h - 2, "#ffffff")
    for a, b, w, h in [(-22, 2, 8, 2), (-11, 2, 11, 4), (6, 1, 9, 5), (19, 2, 10, 3)]:
        piece(a, b, w, h, "#cdf5ff")
    box(x - int(s * 36), y + int(s * 4), int(72 * s), int(4 * s), "#cdf5ff")
    box(x - int(s * 26), y + int(s * 8), int(42 * s), 2, "#cdf5ff")
    box(x + int(s * 29), y + int(s * 3), int(13 * s), 2, "#fffde6")


def shrub(x, y, r, p):
    for dx, dy, sz in [(0, 0, r), (-r // 2, 1, r * 2 // 3), (r // 2, 1, r * 2 // 3)]:
        oval(x + dx, y + dy, sz, sz, p[0])
        oval(x + dx, y + dy - sz // 4, sz - 1, sz * 3 // 4, p[1])
    for i in range(r * 3):
        a = ri(-r, r)
        b = ri(-r, r // 3)
        if a * a + b * b < r * r:
            box(x + a, y + b, ri(1, 4), ri(1, 3), pick(p[1:3]))
    for i in range(max(r // 2, 2)):
        a = ri(-r * 3 // 4, r // 2)
        b = -int(math.sqrt(r * r - a * a)) + ri(0, r // 3)
        box(x + a, y + b, ri(2, 4), 2, p[-1])


def tree(x, y, r):
    oval(x, y, r + 5, 5, "#52ae64")
    oval(x - 4, y, r, 3, "#328863")
    poly(
        "#544157",
        (x - 6, y),
        (x - 4, y - 28),
        (x - 26, y - 50),
        (x + 23, y - 57),
        (x + 5, y - 29),
        (x + 5, y - 6),
        (x + 10, y),
    )
    box(x - 2, y - 28, 6, 27, "#9b5950")
    box(x + 3, y - 21, 2, 20, "#e18a56")
    box(x, y - 16, 1, 11, "#673d4b")
    for a, b, t in [
        (0, 0, 1),
        (-0.55, -0.1, 0.62),
        (0.6, 0, 0.58),
        (0.12, -0.52, 0.71),
    ]:
        shrub(
            x + int(a * r),
            y - 30 - r + int(b * r),
            int(t * r),
            ["#21635b", "#258455", "#4cb74c", "#94db47"],
        )


def house(x, y):
    oval(x, y, 30, 4, "#489d57")
    box(x - 21, y - 25, 42, 26, "#513b4b")
    box(x - 19, y - 25, 38, 24, "#ffbd65")
    for i in range(4):
        box(x - 19, y - 5 * i - 5, 38, 1, "#d98643")
    for i in range(22):
        box(x - 20 + i, y - 23 - i, 41 - i * 2, 2, "#e28645")
        box(x - 19 + i, y - 20 - i, 39 - i * 2, 1, "#ffcd77")
    box(x + 8, y - 30, 11, 29, "#bf6743")
    box(x + 17, y - 29, 2, 28, "#a55142")
    for i in range(23):
        box(x - 26 + i, y - 20 - i, 12, 5, "#552e45")
        box(x - 10 + i, y - 42 + i, 37, 6, "#552e45")
    for i in range(23):
        box(x - 24 + i, y - 20 - i, 6, 3, "#ff7852")
        box(x - 9 + i, y - 42 + i, 33, 4, "#d44142")
        box(x - 7 + i, y - 42 + i, 4, 2, "#ff9560")
    for j in [0, 6, 12, 18]:
        box(x - 3 + j, y - 40 + j, 24, 1, "#aa3842")
    for s, c in [(9, "#fff1aa"), (7, "#493047")]:
        oval(x - 5, y - 10, s, s, c)
        box(x - 5 - s, y - 10, s * 2 + 1, 11, c)
    for i in [-1, 1]:
        for j in [-1, 1]:
            oval(x - 5 + i * 4, y - 24 + j, 1, 1, cream)
    box(x - 9, y - 25, 9, 3, cream)


def field(w, h, mobile):
    global im, d
    new(w, h)
    base = h - 73
    for i in range(h):
        t = min(1, i / (h * 0.69))
        box(
            0,
            i,
            w,
            1,
            tuple(round(a + t * (b - a)) for a, b in zip((66, 176, 251), (172, 244, 251))),
        )
    for i in range(25):
        box(ri(0, w), ri(5, base - 45), ri(4, 15), 1, "#89d5ff")
    # A seamless row of high clouds, separate from the distant horizon.
    sky = im
    new(w, h)
    for x, y, s in [
        (5, 39, 1),
        (int(w * 0.22), 23, 0.57),
        (w - 35, 48, 1.08),
        (w - 85, 19, 0.5),
    ]:
        for offset in (-w, 0, w):
            cloud(x + offset, y, s)
    save("clouds-m" if mobile else "clouds")
    im, d = sky, ImageDraw.Draw(sky)
    for x, y, s in [
        (int(w * 0.17), base - 63, 0.8),
        (w - 10, base - 43, 1.6),
        (28, base - 22, 1.65),
        (int(w * 0.7), base - 18, 1.45),
    ]:
        cloud(x, y, s)
    for j, (c, l) in enumerate(
        [("#82d6db", "#a2e6da"), ("#62c5bb", "#85d8c5"), ("#6dc573", "#a3e26a")]
    ):
        for i in range(0, w + 60, 42):
            y = base - 4 + j * 9 + ri(-6, 6)
            r = ri(17, 32)
            oval(i, y + 5, 47, r, l)
            oval(i - 8, y + 10, 49, r, c)
    for i in range(0, w + 4, 5):
        shrub(i, base + 5, ri(5, 12), ["#4aaa75", "#4aba74", "#6cc967", "#9ae568"])
    box(0, base + 5, w, 80, "#ace957")
    box(0, base + 18, w, 70, "#94dc49")
    box(0, base + 36, w, 50, "#81d548")
    for i in range(w // 2):
        x = ri(-5, w)
        y = ri(base + 6, h)
        box(
            x,
            y,
            ri(4, 26),
            ri(1, 3),
            pick(
                ["#94dd47", "#beef5b", "#a2e450"]
                if y < base + 38
                else ["#90db46", "#70cb48", "#80d548"]
            ),
        )
    for x in range(-5, w, 9):
        y = base + 13 - round(7 * math.sin(x / w * 5))
        shrub(x, y, ri(7, 13), ["#328e57", "#4fb952", "#78cc45", "#b8ed4a"])
    # honey-coloured paddock fence
    for i in [0, 6]:
        box(0, base + 7 + i, w, 5, "#945348")
        box(0, base + 7 + i, w, 3, "#ec9c54")
        box(0, base + 7 + i, w, 1, "#ffd77a")
    for i in range(1, w, 23):
        box(i - 1, base + 20, 10, 2, "#70b641")
        box(i, base + 4, 7, 17, "#985440")
        box(i + 1, base + 3, 5, 17, "#f8b55c")
        box(i + 1, base + 4, 1, 16, "#ffe495")
        box(i + 1, base + 8, 2, 1, "#bd6840")
        box(i + 1, base + 14, 2, 1, "#bd6840")
    tree(0 if mobile else 19, base + 24, 26 if mobile else 42)
    tree(w - 1, base + 20, 34 if mobile else 46)
    if not mobile:
        house(w - 77, base + 34)
    for x in range(-8, w + 1, 9):
        if min(x, w - x) < (14 if mobile else 33):
            shrub(x, base + 26, ri(9, 17), ["#278d57", "#38ad4e", "#73ce3e", "#b9ed4a"])
    for i in range(w * 2):
        x = ri(0, w)
        y = ri(base + 20, h)
        c = pick(["#65ba46", "#bef04f", "#5cb948", "#c6ef61"])
        box(x, y, 2, 1, c)
        box(x - 1, y - 1, 1, 1, c)
        box(x + 2, y - 2, 1, 2, c)
    for i in range(w // 7):
        x = ri(1, w)
        y = ri(base + 25, h)
        c = pick([cream, cream, "#ff9245", "#ff6b57", "#fff253"])
        box(x, y, 1, 3, "#339950")
        box(x - 1, y + 2, 3, 1, "#4ca13a")
        box(x - 2, y, 5, 2, c)
        box(x - 1, y - 1, 3, 4, c)
        box(x, y, 1, 2, "#ffa931")
    for i in range(-2, w + 9, 7):
        gap = abs(w // 2 - i) / (w / 2)
        shrub(
            i,
            h + 9,
            ri(7, 10) + int(gap**3 * 19),
            ["#146556", "#188956", "#3bb64d", "#85d346"],
        )
    save("park-m" if mobile else "park")


field(480, 270, False)
field(200, 360, True)


# Layered, hand-pixelled dog portraits
def shiba():
    fur, light, shadow, patch = "#ff9f32", "#ffce51", "#de5a21", "#fff3cf"
    new(60, 50)
    poly(
        ink,
        (4, 25),
        (2, 17),
        (2, 4),
        (5, 1),
        (10, 1),
        (20, 9),
        (28, 8),
        (30, 8),
        (30, 33),
    )
    poly(fur, (6, 23), (4, 17), (4, 5), (6, 3), (9, 3), (21, 12), (30, 10), (30, 31))
    poly(
        light,
        (4, 7),
        (4, 5),
        (6, 3),
        (9, 3),
        (19, 11),
        (15, 11),
        (9, 6),
        (6, 6),
        (5, 14),
    )
    poly(shadow, (7, 21), (7, 8), (10, 8), (18, 15))
    poly("#ff8275", (7, 21), (7, 10), (9, 10), (16, 16))
    box(8, 12, 2, 4, "#ffb586")
    oval(29, 27, 23, 19, ink)
    oval(12, 30, 8, 9, ink)
    oval(21, 36, 12, 9, ink)
    box(20, 34, 10, 13, ink)
    oval(29, 26, 21, 16, light)
    oval(29, 29, 21, 17, fur)
    oval(12, 30, 6, 7, fur)
    poly(
        patch,
        (30, 10),
        (27, 10),
        (27, 14),
        (25, 16),
        (25, 22),
        (22, 27),
        (19, 30),
        (15, 32),
        (6, 31),
        (8, 36),
        (14, 39),
        (18, 43),
        (25, 45),
        (30, 45),
    )
    oval(17, 25, 3, 4, ink)
    box(15, 22, 2, 2, "white")
    box(17, 27, 2, 1, "#98514a")
    box(14, 18, 5, 2, patch)
    box(15, 17, 4, 1, patch)
    box(9, 29, 6, 2, "#ff8978")
    box(10, 28, 4, 1, "#ff8978")
    box(12, 29, 2, 1, "#ffc39a")
    box(26, 26, 4, 4, ink)
    box(25, 27, 5, 2, ink)
    box(27, 28, 3, 3, ink)
    box(28, 30, 2, 4, ink)
    box(27, 27, 3, 1, "#67617b")
    box(19, 32, 2, 3, ink)
    box(20, 34, 8, 2, ink)
    box(27, 33, 3, 2, ink)
    box(23, 35, 7, 4, ink)
    box(24, 39, 6, 2, ink)
    box(26, 41, 4, 2, ink)
    box(25, 36, 5, 4, "#f85069")
    box(26, 39, 4, 2, "#ff8f8a")
    box(29, 36, 1, 2, "#aa3145")
    mirror()
    save("dog0")


shiba()


# Shared features for the smaller portraits.
def eye(x, y, r=3):
    oval(x, y, r, r + 1, ink)
    box(x - r + 1, y - r, 2, 2, "white")
    box(x, y + r - 1, 2, 1, "#b77855")


def nose(y, r=5):
    box(30 - r, y, r, 4, ink)
    box(31 - r, y - 1, r - 1, 6, ink)
    box(28, y + 3, 2, 5, ink)
    box(32 - r, y, r - 2, 1, "#827b91")


def smile(y):
    box(21, y - 2, 2, 3, ink)
    box(22, y, 7, 2, ink)
    box(28, y - 1, 2, 2, ink)
    box(24, y + 2, 6, 4, ink)
    box(26, y + 6, 4, 2, ink)
    box(26, y + 2, 4, 4, "#ff7380")
    box(29, y + 2, 1, 2, "#ae3b5c")


def finish(n):
    mirror()
    save("dog" + str(n))


# Keep eye-free patches so the wink and blink preserve coat markings.
eyelids = {}


def bright_eye(n, x, y, r=3, iris="#ab6238", glint="#ffcf75"):
    eyelids[n] = im.crop((x - r, y - r - 1, x + r + 1, y + r + 2))
    oval(x, y, r, r + 1, ink)
    oval(x, y + 1, r - 1, r - 1, iris)
    oval(x, y, r - 2, r - 1, "#181729")
    box(x + 1, y + r - 1, r - 2, 1, glint)
    box(x - r + 1, y - r + 1, 2, 2, "white")
    if r >= 4:
        box(x + r - 2, y + 1, 1, 1, "white")


# Otis: velvet black folds, amber eyes and a salt-and-pepper mask.
new(60, 50)
poly(
    ink,
    (30, 2),
    (20, 2),
    (14, 5),
    (6, 6),
    (1, 11),
    (0, 22),
    (4, 32),
    (8, 32),
    (12, 26),
    (12, 37),
    (18, 44),
    (30, 48),
)
poly("#353444", (19, 7), (7, 8), (3, 12), (2, 22), (5, 29), (7, 29), (13, 19))
poly("#565669", (16, 7), (7, 8), (3, 12), (3, 21), (6, 12))
poly("#77788a", (13, 7), (7, 8), (5, 10), (10, 9))
poly("#151624", (7, 29), (12, 11), (15, 8), (15, 20))
poly("#626476", (30, 4), (20, 4), (15, 8), (13, 18), (14, 33), (30, 38))
poly("#383847", (30, 6), (21, 6), (16, 11), (14, 18), (14, 31), (30, 38))
poly("#272838", (30, 12), (26, 10), (25, 17), (20, 22), (14, 19), (14, 32), (30, 33))
poly("#515263", (30, 12), (28, 18), (24, 22), (27, 27), (30, 27))
poly("#9393a1", (15, 15), (18, 11), (22, 10), (25, 14), (20, 13))
box(18, 12, 4, 2, "#d1ced0")
box(15, 23, 2, 2, "#77788a")
bright_eye(1, 19, 19, 4, "#c47a3b", "#ffe392")
oval(29, 39, 11, 10, ink)
oval(29, 39, 9, 8, "#b6b7c3")
oval(22, 34, 10, 10, ink)
oval(22, 34, 8, 8, "#565565")
oval(23, 33, 8, 7, "#91909c")
poly("#c9c8cd", (27, 30), (22, 31), (19, 35), (21, 34), (22, 39), (25, 37), (30, 37))
for a, b in [(17, 32), (20, 34), (21, 30), (23, 36)]:
    box(a, b, 2, 2, "#4b4858")
box(16, 36, 2, 1, "#dbd7d5")
box(18, 38, 2, 2, "#b9bacc")
nose(26, 7)
box(22, 37, 2, 2, ink)
box(23, 38, 5, 2, ink)
box(27, 36, 3, 3, ink)
box(24, 39, 6, 4, ink)
box(25, 43, 5, 2, ink)
box(26, 39, 4, 4, "#ff8491")
box(29, 39, 1, 2, "#ae3b5c")
finish(1)

# Zepple: dark ears, russet crown and a quiet smile under a silver muzzle.
new(60, 50)
poly(
    ink,
    (30, 9),
    (20, 10),
    (12, 0),
    (7, 0),
    (5, 12),
    (5, 18),
    (9, 27),
    (6, 34),
    (15, 38),
    (23, 48),
    (30, 49),
)
poly(
    "#956149",
    (30, 11),
    (19, 12),
    (11, 2),
    (9, 2),
    (7, 13),
    (7, 17),
    (11, 26),
    (9, 33),
    (16, 36),
    (24, 46),
    (30, 47),
)
poly("#563c39", (9, 2), (11, 2), (19, 12), (11, 22), (7, 17), (7, 12))
poly("#302532", (10, 4), (17, 13), (11, 20), (9, 16))
poly("#664543", (11, 9), (15, 14), (12, 13), (11, 16))
poly("#b36a37", (30, 11), (19, 12), (11, 21), (12, 29), (20, 38), (30, 43))
poly("#83452e", (30, 11), (19, 12), (16, 16), (24, 13), (27, 14), (30, 13))
poly(
    "#e7ad65",
    (30, 24),
    (26, 20),
    (27, 18),
    (21, 14),
    (13, 20),
    (12, 29),
    (17, 34),
    (30, 31),
)
poly("#d88b49", (30, 15), (25, 17), (27, 20), (30, 25))
poly("#ffce88", (13, 22), (19, 17), (22, 17), (24, 20), (19, 19))
poly("#ffe3b4", (10, 33), (15, 28), (21, 28), (25, 44), (17, 36))
poly("#fff0d1", (13, 32), (17, 29), (22, 29), (22, 37), (18, 34))
poly("#905641", (13, 24), (18, 20), (21, 19), (24, 21), (23, 24), (25, 28), (19, 27))
poly("#55393a", (13, 24), (18, 21), (22, 21), (24, 24), (18, 26))
# Low lids and a warm iris, with a single catchlight.
eyelids[2] = im.crop((16, 20, 23, 29))
oval(19, 24, 3, 3, ink)
box(16, 21, 7, 2, ink)
box(17, 24, 5, 2, "#8f4931")
box(18, 26, 3, 1, "#ca8150")
box(18, 23, 3, 3, ink)
box(17, 22, 2, 2, "white")
oval(29, 37, 9, 9, "#a49790")
oval(29, 35, 10, 6, "#d5cbc0")
poly("#84797e", (30, 27), (25, 28), (21, 32), (25, 31), (23, 34), (30, 34))
box(21, 32, 2, 1, "#fff0d1")
nose(28)
box(28, 35, 2, 2, ink)
box(21, 35, 2, 2, ink)
box(22, 36, 2, 2, ink)
box(23, 37, 6, 2, ink)
box(24, 40, 6, 1, "#eee2cf")
finish(2)

# Samoyed: jagged snow-white ruff, small ears and happy crescent eyes.
new(60, 50)
poly(
    ink,
    (30, 6),
    (21, 7),
    (12, 1),
    (8, 3),
    (6, 18),
    (2, 20),
    (5, 21),
    (1, 32),
    (7, 33),
    (5, 37),
    (18, 45),
    (21, 44),
    (26, 49),
    (30, 48),
)
poly(
    "#d3d8f0",
    (30, 8),
    (20, 10),
    (12, 4),
    (10, 5),
    (8, 19),
    (6, 21),
    (8, 22),
    (4, 30),
    (11, 31),
    (9, 36),
    (18, 42),
    (21, 41),
    (27, 46),
    (30, 45),
)
poly(
    "white",
    (29, 9),
    (20, 11),
    (11, 5),
    (9, 19),
    (6, 20),
    (9, 21),
    (5, 28),
    (10, 28),
    (9, 35),
    (18, 38),
    (22, 37),
    (29, 43),
)
poly("#ffc6bf", (12, 9), (16, 13), (11, 16))
box(12, 23, 2, 3, ink)
box(14, 21, 6, 3, ink)
box(19, 23, 2, 3, ink)
box(11, 28, 7, 2, "#ffb7b5")
nose(26)
smile(33)
finish(3)

# Nora on the title and launcher: her Samoyed portrait with a big, tongue-out smile.
box(12, 21, 9, 5, "white")
box(11, 27, 7, 2, "#ff9e99")
box(12, 27, 3, 1, "#ffdacf")
box(20, 31, 2, 3, ink)
box(21, 33, 9, 2, ink)
box(23, 35, 7, 6, ink)
box(24, 41, 6, 2, ink)
box(26, 43, 4, 1, ink)
box(25, 35, 5, 6, "#f85373")
box(26, 40, 4, 2, "#ff99a2")
box(26, 36, 1, 2, "#ff99a2")
box(29, 35, 1, 3, "#a12d51")


# A pale shadow against the white fur suggests the lid without a dark lash line.
# These expressions belong to the title only; the small portrait stays untouched.
def title_face(pattern, x, y):
    global im, d
    im = title_base.copy()
    d = ImageDraw.Draw(im)
    palette = {"#": ink, "w": "white", "s": "#d3d8f0", "a": "#71505a", "b": "#b8795e"}
    for j, row in enumerate(pattern):
        for i, px in enumerate(row):
            if px != " ":
                box(x + i, y + j, 1, 1, palette[px])
    mirror()
    return im.copy()


title_base = im.copy()
title_eyes = {
    "soft": (
        [
            "  sssss  ",
            " swwwwws ",
            "s ##### s",
            " #ww#### ",
            "##ww#####",
            "#########",
            " #aab### ",
            "  #####  ",
        ],
        12,
        18,
    ),
    "smile": (["  #####  ", " ####### ", "###   ###", "##     ##", "##     ##"], 12, 20),
    "peek": (["   ####   ", " ######## ", "##ww######", "####aa####", "##      ##"], 12, 20),
}
nora = title_face(*title_eyes["soft"])
squint = title_face(*title_eyes["smile"])
peek = title_face(*title_eyes["peek"])
blink = title_face(["##     ##", "#########", "  #####  "], 12, 22)


# A round, dark eye with a single catchlight, without a contrasting iris ring.
def soft_eye(n, x, y, r):
    eyelids[n] = im.crop((x - r, y - r - 1, x + r + 1, y + r + 2))
    oval(x, y, r, r, ink)
    box(x - r + 1, y - r + 1, 2, 2, "white")
    box(x, y + r - 1, 2, 1, "#99615a")


# Penny: long silky honey-coloured ears, white blaze, freckled muzzle.
new(60, 50)
for x, y, r in [(16, 15, 11), (10, 25, 9), (10, 34, 9), (14, 40, 8), (22, 41, 6)]:
    oval(x, y, r, r, ink)
for x, y, r in [(16, 15, 9), (10, 25, 7), (10, 34, 7), (14, 40, 6), (22, 41, 4)]:
    oval(x, y, r, r, "#794536")
poly(
    "#ae693e",
    (20, 7),
    (13, 7),
    (8, 11),
    (7, 19),
    (4, 24),
    (5, 38),
    (10, 42),
    (10, 39),
    (15, 45),
    (19, 44),
    (14, 35),
    (13, 20),
)
poly("#dd995e", (13, 9), (9, 12), (9, 19), (6, 26), (7, 35), (8, 28), (12, 22))
poly("#f4c78b", (11, 11), (9, 14), (10, 18), (7, 24), (11, 20))
poly("#824433", (11, 28), (9, 32), (11, 39), (13, 40), (11, 35))
box(6, 36, 2, 3, "#d89258")
oval(29, 23, 18, 21, ink)
oval(29, 23, 16, 19, "#dedcef")
oval(29, 21, 16, 17, "#fffdf4")
poly("#e3a468", (13, 18), (17, 10), (22, 6), (24, 6), (27, 18), (24, 28), (15, 29), (13, 25))
poly("#aa5e33", (13, 19), (17, 14), (22, 13), (26, 18), (25, 27), (22, 30), (14, 26))
poly("#703932", (13, 21), (16, 18), (24, 18), (24, 27), (20, 30), (14, 27))
box(17, 14, 4, 2, "#ffc88b")
oval(26, 32, 8, 5, "#fffdf4")
soft_eye(4, 20, 22, 4)
box(25, 14, 1, 2, "#c88555")
box(27, 20, 1, 1, "#e3a468")
box(21, 30, 2, 1, "#b36b46")
box(24, 29, 1, 1, "#dd995e")
nose(25, 4)
smile(32)
finish(4)

# Bloodhound: low heavy ears, forehead wrinkles and hanging jowls.
new(60, 50)
oval(12, 26, 11, 22, ink)
oval(11, 26, 8, 19, "#593138")
oval(10, 31, 5, 12, "#80402f")
oval(29, 20, 18, 19, ink)
oval(29, 20, 15, 17, "#b95c29")
poly("#ec9650", (16, 14), (19, 7), (30, 3), (30, 32), (20, 36), (14, 27))
box(20, 10, 9, 2, "#b95c29")
box(23, 7, 7, 2, "#b95c29")
oval(20, 21, 5, 6, "#a14829")
eye(20, 22)
box(15, 16, 7, 3, "#703435")
box(21, 15, 4, 3, "#703435")
box(15, 26, 5, 2, "#ffd089")
oval(23, 36, 10, 12, ink)
oval(23, 36, 8, 10, "#9e512d")
oval(24, 34, 7, 8, "#ea924c")
box(18, 37, 4, 2, "#ae5d37")
box(28, 33, 2, 10, ink)
nose(27, 7)
finish(5)


# Helen: folded tips, a long tapered sable face and a snowy collie mane.
new(60, 50)
poly(
    ink,
    (30, 7),
    (23, 8),
    (17, 2),
    (10, 1),
    (5, 8),
    (4, 17),
    (9, 15),
    (9, 20),
    (5, 24),
    (5, 26),
    (7, 26),
    (2, 35),
    (2, 36),
    (7, 35),
    (5, 42),
    (14, 41),
    (18, 47),
    (22, 45),
    (27, 49),
    (30, 49),
)
poly(
    "#bfc2db",
    (30, 9),
    (20, 11),
    (12, 18),
    (6, 25),
    (10, 24),
    (5, 33),
    (9, 32),
    (8, 39),
    (16, 38),
    (19, 44),
    (22, 42),
    (27, 47),
    (30, 47),
)
poly(
    "#fffcf1",
    (30, 10),
    (17, 15),
    (9, 25),
    (10, 26),
    (7, 31),
    (12, 29),
    (9, 37),
    (16, 35),
    (19, 42),
    (22, 39),
    (29, 46),
    (30, 46),
)
poly(
    "#693638",
    (24, 11),
    (16, 4),
    (11, 3),
    (7, 8),
    (7, 13),
    (12, 10),
    (12, 21),
    (9, 24),
    (15, 24),
    (13, 29),
    (21, 31),
    (30, 41),
    (30, 10),
)
poly(
    "#b05a31",
    (11, 15),
    (13, 6),
    (17, 7),
    (22, 12),
    (30, 9),
    (30, 41),
    (20, 34),
    (16, 28),
    (13, 28),
    (17, 20),
)
poly(
    "#e58a3d",
    (12, 17),
    (16, 10),
    (22, 13),
    (25, 10),
    (30, 10),
    (30, 38),
    (25, 35),
    (18, 28),
    (13, 25),
    (16, 24),
)
poly(
    "#ffcc7f",
    (13, 23),
    (18, 16),
    (22, 15),
    (24, 19),
    (20, 18),
    (20, 24),
    (25, 29),
    (24, 32),
    (19, 29),
    (14, 26),
    (17, 26),
)
poly(ink, (6, 14), (11, 5), (17, 7), (12, 9))
poly("#49303a", (7, 11), (11, 4), (14, 5))
poly("#fff8e3", (30, 10), (28, 11), (29, 18), (28, 24), (23, 33), (30, 43))
oval(29, 37, 9, 8, "#d8cdda")
oval(29, 36, 8, 7, "#fffdfa")
bright_eye(6, 20, 22)
nose(30)
smile(38)
finish(6)

# Howie: dark upright ears, a tapered stripe and a frosted charcoal mask.
new(60, 50)
poly(
    ink,
    (30, 6),
    (21, 7),
    (12, 0),
    (8, 0),
    (6, 3),
    (5, 13),
    (8, 20),
    (4, 27),
    (5, 35),
    (10, 40),
    (20, 46),
    (26, 49),
    (30, 49),
)
poly(
    "#97593c",
    (30, 8),
    (20, 9),
    (11, 2),
    (9, 2),
    (8, 4),
    (7, 13),
    (11, 22),
    (7, 29),
    (8, 35),
    (20, 43),
    (26, 47),
    (30, 47),
)
poly("#483138", (8, 4), (10, 2), (20, 10), (11, 19), (7, 12))
poly("#2a2534", (10, 4), (18, 11), (11, 17), (9, 12))
poly("#624342", (10, 9), (15, 13), (12, 13), (11, 15))
poly("#c3834c", (30, 9), (20, 10), (12, 17), (7, 27), (7, 33), (11, 38), (22, 44), (30, 46))
poly("#e0a563", (13, 18), (9, 27), (11, 35), (17, 39), (21, 22), (25, 15), (20, 14))
poly("#f3d0a2", (11, 26), (17, 23), (22, 26), (20, 37), (13, 33), (10, 30))
poly("#845244", (30, 8), (24, 8), (20, 11), (24, 11), (27, 16), (28, 22), (30, 25))
poly("#473339", (30, 8), (28, 8), (26, 12), (28, 11), (30, 20))
poly(
    "#705056",
    (30, 19),
    (26, 24),
    (22, 18),
    (14, 22),
    (12, 24),
    (15, 24),
    (20, 28),
    (16, 34),
    (22, 42),
    (30, 46),
)
poly("#403743", (30, 24), (26, 26), (22, 20), (15, 23), (21, 28), (18, 34), (22, 39), (30, 41))
poly("#f4ca92", (13, 21), (16, 17), (20, 16), (23, 18), (22, 19), (18, 18))
bright_eye(7, 19, 23, 3, "#84432b", "#e59a57")
oval(29, 38, 10, 8, "#b4a9a3")
oval(29, 35, 11, 7, "#5c5660")
poly("#948b8b", (21, 28), (17, 31), (15, 30), (17, 35), (21, 40), (25, 40), (20, 34), (23, 33), (20, 32))
oval(29, 34, 9, 6, "#797580")
poly("#494450", (30, 25), (25, 28), (23, 32), (27, 31), (30, 35))
box(17, 31, 2, 1, "#cdc0b3")
box(20, 35, 2, 1, "#d1c5b7")
box(22, 33, 1, 1, "#d1c5b7")
nose(28, 6)
smile(36)
finish(7)

# Kylo: charcoal hood with silver guard hairs, brown eyes, white goggles.
new(60, 50)
poly(
    ink,
    (30, 8),
    (21, 9),
    (12, 1),
    (7, 0),
    (5, 3),
    (5, 15),
    (8, 23),
    (4, 30),
    (7, 30),
    (5, 35),
    (14, 39),
    (21, 46),
    (27, 49),
    (30, 49),
)
poly(
    "#747587",
    (30, 10),
    (20, 11),
    (11, 3),
    (8, 2),
    (7, 6),
    (7, 15),
    (10, 23),
    (7, 28),
    (10, 27),
    (8, 34),
    (17, 38),
    (25, 46),
    (30, 47),
)
poly("#383848", (8, 4), (18, 13), (10, 20), (8, 13))
poly("#e3a99a", (10, 8), (16, 14), (11, 17))
poly("#fcedd7", (10, 9), (11, 12), (12, 11), (14, 14), (11, 17))
poly("#424251", (30, 10), (21, 11), (15, 16), (12, 23), (21, 24), (29, 29), (30, 29))
poly("#999cab", (21, 11), (13, 16), (10, 23), (18, 18), (25, 19), (18, 16))
poly(
    "#d4daeb",
    (30, 46),
    (25, 45),
    (15, 37),
    (8, 34),
    (11, 31),
    (10, 24),
    (15, 19),
    (19, 18),
    (24, 21),
    (27, 27),
    (30, 27),
)
poly(
    "#fffefa",
    (30, 45),
    (25, 43),
    (17, 36),
    (11, 34),
    (14, 32),
    (10, 28),
    (14, 28),
    (14, 23),
    (18, 19),
    (22, 21),
    (27, 28),
    (30, 22),
)
poly("#f8f6ef", (29, 14), (27, 19), (28, 23), (30, 24), (30, 14))
poly("#4d4957", (13, 22), (17, 23), (23, 23), (23, 26), (16, 25))
bright_eye(8, 20, 24, 3, "#96563c", "#ffc57c")
box(13, 30, 4, 1, "#e2c5bd")
box(22, 32, 1, 1, "#968ca1")
nose(29)
smile(36)
finish(8)


# Daisy lets her tongue hang out to her right, even when she pants.
def daisy_tongue(length):
    x = 21
    y = 37 + length
    poly(
        ink, (x, 36), (x + 7, 36), (x + 5, y), (x + 3, y + 2), (x - 1, y + 2), (x - 3, y), (x - 2, 40)
    )
    poly("#dc526b", (x + 1, 37), (x + 5, 37), (x + 3, y), (x - 1, y), (x, 40))
    box(x, y - 1, 3, 2, "#ff8590")
    box(x + 3, 37, 1, 3, "#ab3952")


# Daisy: tall butterfly ears and feathery strands around a small, cream face.
new(60, 50)
poly(
    ink,
    (30, 13),
    (24, 13),
    (18, 6),
    (11, 1),
    (6, 0),
    (3, 4),
    (1, 9),
    (2, 17),
    (0, 16),
    (0, 19),
    (4, 23),
    (0, 24),
    (0, 26),
    (5, 28),
    (1, 32),
    (1, 34),
    (7, 33),
    (5, 38),
    (5, 40),
    (10, 38),
    (9, 44),
    (16, 42),
    (24, 48),
    (30, 49),
)
poly(
    "#c39270",
    (26, 17),
    (17, 8),
    (10, 3),
    (7, 2),
    (5, 6),
    (4, 11),
    (7, 22),
    (4, 20),
    (9, 25),
    (4, 25),
    (10, 28),
    (6, 31),
    (18, 28),
)
poly("#80594e", (7, 5), (14, 10), (19, 17), (16, 24), (8, 17))
poly("#eca898", (9, 10), (15, 14), (18, 21), (13, 19))
poly("#f0c892", (7, 3), (12, 5), (17, 9), (23, 16), (17, 18), (14, 12), (18, 15), (12, 9))
poly("#fff3d3", (8, 3), (14, 7), (17, 11), (11, 6))
poly("#ffefcd", (5, 9), (8, 17), (15, 21), (10, 19), (6, 17))
poly("#f8d4a3", (7, 11), (14, 17), (17, 21), (11, 18))
# Layered tufts, with the lightest strokes coming from the cheeks.
poly(
    "#d8d0d6",
    (30, 15),
    (23, 17),
    (16, 22),
    (6, 20),
    (11, 24),
    (5, 25),
    (10, 27),
    (6, 31),
    (12, 28),
    (8, 36),
    (14, 33),
    (12, 41),
    (18, 39),
    (25, 46),
    (30, 47),
)
poly(
    "#fffcf2",
    (30, 15),
    (21, 18),
    (16, 24),
    (8, 24),
    (14, 26),
    (8, 29),
    (16, 28),
    (10, 34),
    (17, 31),
    (14, 39),
    (20, 36),
    (25, 44),
    (30, 45),
)
poly(
    "#e7bb8d",
    (25, 15),
    (20, 15),
    (14, 20),
    (10, 21),
    (14, 23),
    (10, 25),
    (15, 25),
    (11, 28),
    (15, 28),
    (13, 32),
    (20, 29),
    (26, 28),
    (27, 24),
)
poly("#f5d5ab", (26, 16), (19, 18), (14, 22), (20, 21), (26, 25))
poly("#fff5dc", (16, 23), (19, 20), (22, 19), (25, 21), (21, 21))
poly("#fff1d9", (6, 16), (14, 21), (11, 21), (7, 19))
poly("#fbebcf", (4, 25), (11, 24), (16, 26), (11, 25))
poly("#fffcf2", (6, 30), (14, 26), (14, 28), (11, 28))
soft_eye(9, 21, 26, 3)
box(15, 31, 4, 1, "#ffc0a5")
nose(30, 4)
box(21, 35, 2, 2, ink)
box(22, 36, 8, 2, ink)
mirror()
daisy_face = im.copy()
daisy_tongue(5)
save("dog9")
# Maddox: buttery white coat, strawberry nose and one tipped ear.
new(60, 50)
poly(
    ink,
    (30, 9),
    (21, 10),
    (11, 3),
    (5, 2),
    (2, 5),
    (3, 10),
    (12, 23),
    (11, 31),
    (16, 39),
    (23, 47),
    (30, 49),
)
poly(
    "#dfbd99",
    (30, 11),
    (21, 13),
    (11, 6),
    (5, 4),
    (4, 7),
    (14, 23),
    (13, 30),
    (17, 38),
    (24, 45),
    (30, 47),
)
poly(
    "#ffefc9",
    (30, 11),
    (20, 12),
    (11, 6),
    (5, 4),
    (7, 9),
    (16, 21),
    (13, 29),
    (18, 38),
    (24, 42),
    (30, 45),
)
poly("#c77d6b", (6, 8), (13, 10), (17, 15), (13, 21))
poly("#fbb399", (7, 9), (14, 13), (14, 18))
poly("#fffdf1", (30, 11), (21, 14), (14, 23), (14, 30), (19, 37), (23, 33), (30, 27))
poly("#edc197", (14, 22), (17, 19), (22, 19), (25, 22), (20, 22))
bright_eye(10, 20, 24)
oval(29, 36, 9, 8, "#fffdf1")
box(20, 32, 2, 1, "#dfa986")
box(23, 34, 1, 1, "#dfa986")
nose(29)
box(26, 29, 4, 4, "#b55551")
box(27, 29, 3, 1, "#ffaea1")
box(26, 31, 2, 2, "#6f3742")
smile(37)
mirror()


def tipped_ear():
    poly(ink, (39, 10), (45, 4), (50, 2), (55, 3), (58, 7), (58, 12), (55, 12), (51, 10), (48, 16))
    poly("#fff3cd", (40, 12), (46, 6), (50, 4), (54, 5), (56, 8), (56, 10), (50, 7), (47, 14))
    poly("#d79a82", (44, 13), (49, 7), (47, 14), (46, 18))


tipped_ear()
save("dog10")


# Sunny, an apricot toy poodle. Scalloped ears, topknot and cream muzzle.
new(60, 50)
ears = [(15, 18, 9), (11, 25, 9), (9, 33, 9), (13, 38, 8)]
cap = [(29, 10, 10), (20, 12, 10), (14, 17, 7)]
for curls, shade, coat in [(ears, "#9d4834", "#d6723f"), (cap, "#cd653a", "#ffae55")]:
    for inset, color in [(0, ink), (2, shade), (4, coat)]:
        for x, y, r in curls:
            oval(x, y - inset // 2, r - inset, r - inset, color)
for x, y in [(8, 22), (6, 30), (11, 36)]:
    box(x, y, 2, 3, "#f99c4d")
    box(x + 1, y - 1, 3, 2, "#f99c4d")
oval(29, 29, 17, 19, ink)
oval(29, 29, 15, 17, "#cf643a")
oval(29, 27, 15, 15, "#ffac56")
for x, y, r in cap:
    oval(x, y + 1, r - 2, r - 2, "#db743a")
    oval(x, y - 1, r - 2, r - 3, "#ffb95d")
    box(x - 4, y - 4, 2, 3, "#ffe394")
    box(x - 3, y - 5, 4, 2, "#ffe394")
oval(24, 35, 10, 8, "#da713b")
oval(24, 35, 8, 6, "#ffcc79")
oval(23, 34, 8, 6, "#ffe7aa")
oval(29, 33, 7, 7, "#ffe7aa")
box(26, 8, 2, 3, "#ffe394")
box(27, 10, 3, 2, "#ffe394")
box(29, 8, 1, 2, "#ffe394")
box(15, 22, 2, 3, ink)
box(17, 20, 5, 3, ink)
box(22, 22, 2, 3, ink)
box(16, 28, 5, 2, "#ff8260")
nose(28)
smile(35)
finish(11)


# Six frames per breed: resting, blink, wink, pant, laugh, grin. Draw over
# copies only: the small static faces on the board keep their original pixels.
def reactions():
    global im, d
    # Eye centre, iris radius, fur underneath, top of tongue.
    features = [
        (17, 25, 3, "#ff9f32", 36),
        (19, 19, 4, "#686572", 39),
        (19, 24, 3, "#e7ad65", 38),
        (16, 23, 3, "white", 35),
        (20, 22, 4, "#a7613c", 34),
        (20, 22, 3, "#a14829", 39),
        (20, 22, 3, "#e58a3d", 40),
        (19, 23, 3, "#a1705b", 38),
        (20, 24, 3, "#fffefa", 38),
        (21, 26, 3, "#e7bb8d", 37),
        (20, 24, 3, "#fffdf1", 39),
        (19, 22, 3, "#ffac56", 37),
    ]
    sheet = Image.new("RGBA", (360, 50 * len(features)))
    for breed, (x, y, r, fur, lip) in enumerate(features):
        resting = Image.open(f"static/art/dog{breed}.png")
        sheet.paste(resting, (0, 50 * breed))
        for frame in range(1, 6):
            im = (daisy_face if breed == 9 else resting).copy()
            d = ImageDraw.Draw(im)
            if breed in eyelids:
                im.paste(eyelids[breed], (x - r, y - r - 1))
            elif breed in (3, 11):
                box(x - 4, y - 2, 9, 5, fur)
            else:
                oval(x, y, r, r + 1, fur)
            w = max(4, r)
            if breed in (1, 2, 4, 7, 9) and frame != 3:
                oval(x, y, r, r, fur)
            if frame == 1 or frame == 2:
                box(x - w, y, 2 * w + 1, 2, ink)
                box(x - w - 1, y - 1, 2, 2, ink)
            elif frame == 3:
                if breed in (3, 11):
                    eye(x, y, r)
                else:
                    im.paste(
                        resting.crop((x - r, y - r - 1, x + r + 1, y + r + 2)),
                        (x - r, y - r - 1),
                    )
            else:
                # Squint the eyes into happy arcs, lift the cheeks.
                if breed not in eyelids:
                    box(x - w, y, 2 * w + 1, 3, fur)
                box(x - w, y - 1, 2, 4, ink)
                box(x - w + 2, y - 3, 2 * w - 3, 3, ink)
                box(x + w - 1, y - 1, 2, 4, ink)
            if frame > 1:
                bx = x - w - 1 if breed != 4 else 15
                by = y + r + 1 if breed != 4 else 29
                box(bx, by, 6, 2, "#f49482")
                box(bx + 1, by, 2, 1, "#ffd0ad")
                length = min(48 - lip, {2: 6, 3: 8, 4: 9, 5: 5}[frame])
                if breed == 5:
                    box(23, 36, 2, 2, ink)
                    box(24, 37, 6, 2, ink)
            if frame > 1 and breed != 9:
                # Dark lip, pink tongue with a centre crease and a lit tip.
                box(23, lip, 7, length - 1, ink)
                box(24, lip + length - 1, 6, 2, ink)
                box(26, lip + length + 1, 4, 1, ink)
                box(25, lip, 5, length - 2, "#ee4760")
                box(26, lip + length - 2, 4, 2, "#ff8d8b")
                box(29, lip, 1, length // 2, "#a12d51")
                box(26, lip + 1, 1, 2, "#ff98a2")
            mirror()
            if frame == 2:
                im.paste(resting.crop((30, 0, 60, lip - 2)), (30, 0))
            if breed == 9:
                daisy_tongue([5, 5, 6, 8, 7, 5][frame])
            if breed == 10:
                tipped_ear()
            sheet.paste(im, (60 * frame, 50 * breed))
    sheet.save("static/art/reactions.png", optimize=True)


reactions()

# Custom logotype: ten-pixel capitals with a stepped forward lean.
letters = {
    "Z": [
        "11111111",
        "11111111",
        "00000111",
        "00001110",
        "00011100",
        "00111000",
        "01110000",
        "11100000",
        "11111111",
        "11111111",
    ],
    "O": ["01111110", "11111111"] + ["11100111"] * 6 + ["11111111", "01111110"],
    "M": [
        "1110000111",
        "1111001111",
        "1111111111",
        "1111111111",
        "1110110111",
        "1110110111",
    ]
    + ["1110000111"] * 4,
    "I": ["111"] * 10,
    "E": (
        ["11111111"] * 2 + ["11100000"] * 2 + ["11111110"] * 2 + ["11100000"] * 2 + ["11111111"] * 2
    ),
    "S": [
        "01111110",
        "11111111",
        "11100111",
        "11100000",
        "11111110",
        "01111111",
        "00000111",
        "11100111",
        "11111111",
        "01111110",
    ],
}
new(210, 97)
x = 13
gold = ["#fffdd0"] * 2 + ["#ffee5a"] * 11 + ["#ffcc28"] * 10 + ["#ffa21c"] * 5 + ["#ff791c"] * 2
for k, ch in enumerate("ZOOMIES"):
    a = letters[ch]
    y0 = 54 + abs(k - 3)
    for t, col in enumerate(gold):
        for i, p in enumerate(a[t // 3]):
            if p == "1":
                box(x + i * 3 - t // 5, y0 + t, 3, 1, col)
    x += len(a[0]) * 3 + 5
text = im.copy()
print("logo", im.getbbox())
mask = im.getchannel("A").filter(ImageFilter.MaxFilter(7))
new(210, 97)
for y in [6, 5, 4, 3, 2, 1, 0]:
    im.paste(ink if y != 3 else "#54334a", (0, y, 210, 97 + y), mask)
im.alpha_composite(text)
title = im.copy()
# Cards tilted behind the title
new(210, 97)
for i, (x, y, r, col) in enumerate(
    [
        (17, 28, 24, "#ff5343"),
        (155, 28, -24, "#3792f4"),
        (40, 17, 12, "#ffbd1c"),
        (132, 17, -12, "#2aca84"),
    ]
):
    layer = im
    new(40, 50)
    for a, c in [(1, ink), (3, cream), (5, col)]:
        d.rounded_rectangle((a, a, 39 - a, 49 - a), radius=max(1, 5 - a), fill=c)
    for j, row in enumerate(
        ["11111", "00011", "00011", "00110", "01100", "01100", "01100"]
        if i < 2
        else ["01110", "11011", "11011", "01110", "11011", "11011", "01110"]
    ):
        for b, l in enumerate(row):
            if l == "1":
                box(
                    (8 if i % 2 == 0 else 22) + b * 2,
                    8 + j * 2,
                    2,
                    2,
                    ink if i == 2 else cream,
                )
    if i < 2:
        poly(cream, (13, 36), (24, 25), (27, 28), (16, 39))
        for a, b in [(13, 34), (17, 38), (23, 26), (27, 30)]:
            oval(a, b, 3, 3, cream)
    else:
        for a, b in [(12, 30), (17, 26), (23, 26), (28, 30)]:
            oval(a, b, 2, 3, ink if i == 2 else cream)
        oval(20, 36, 6, 5, ink if i == 2 else cream)
    card = im.rotate(r, expand=True, resample=Image.Resampling.NEAREST)
    im = layer
    d = ImageDraw.Draw(im)
    im.alpha_composite(card, (x - (card.width - 40) // 2, y - (card.height - 50) // 2))
for x, y, s in [
    (11, 23, 5),
    (31, 11, 3),
    (177, 8, 4),
    (198, 23, 6),
    (6, 45, 2),
    (66, 11, 2),
    (144, 12, 2),
]:
    poly(
        cream,
        (x - s, y),
        (x - 1, y - 1),
        (x, y - s - 1),
        (x + 1, y - 1),
        (x + s, y),
        (x + 1, y + 1),
        (x, y + s + 1),
        (x - 1, y + 1),
    )
    box(x - 1, y - 1, 3, 3, "#ffe140")
back = im.copy()


def menu_logo(face):
    global im, d
    im = back.copy()
    d = ImageDraw.Draw(im)
    im.alpha_composite(face.resize((72, 60), Image.Resampling.NEAREST), (69, 0))
    im.alpha_composite(title)
    for x in (76, 134):
        oval(x, 53, 9, 7, ink)
        oval(x, 53, 7, 5, "#d3d8f0")
        oval(x, 52, 7, 4, "white")
        box(x - 3, 54, 1, 4, "#9399c6")
        box(x + 2, 54, 1, 4, "#9399c6")
    return im


# The same squint opens the loop and doubles as the reduced-motion logo.
opening = menu_logo(squint)
opening.save("static/art/logo.png", optimize=True)
closed = menu_logo(blink)
opening.save(
    "static/art/logo-animated.png",
    save_all=True,
    append_images=[closed, menu_logo(peek), closed, opening, closed, menu_logo(nora), closed],
    duration=[3000, 120, 2000, 120, 3000, 120, 2000, 120],
    loop=0,
    optimize=True,
)


# High-contrast home-screen tile. Keep the maskable design inside Android's
# central 80% safe circle so different launcher masks never crop the ears.
def app_icons():
    for size, scale, name in [
        (180, 0.9, "apple"),
        (192, 0.9, "192"),
        (512, 0.9, "512"),
        (512, 0.7, "maskable"),
    ]:
        new(80, 80, "#48b6fb")
        for y, c in [
            (24, "#69cfff"),
            (51, "#94eaff"),
            (63, "#68ce71"),
            (68, "#35a577"),
        ]:
            box(0, y, 80, 80 - y, c)
        for x, y in [(9, 30), (71, 30), (40, 8), (14, 59), (66, 59)]:
            box(x, y - 2, 1, 5, cream)
            box(x - 1, y, 3, 1, cream)
        w = round(80 * scale)
        head = nora.resize((w, round(w * 5 / 6)), Image.Resampling.NEAREST)
        im.alpha_composite(head, (40 - w // 2, 40 - head.height // 2))
        im.convert("RGB").resize((size, size), Image.Resampling.NEAREST).save(
            f"static/art/icon-{name}.png", optimize=True
        )


app_icons()


def coach():
    """Bean is a teacher, not a selectable seat. Keep the glasses legible at 1x."""
    new(36, 30)
    white, mint = "#fff9df", "#36debe"

    def patch(x, y, right, bottom, color, bevel=0):
        for row in range(y, bottom + 1):
            cut = max(0, bevel - min(row - y, bottom - row))
            d.line((x + cut, row, right - cut, row), color)

    def pair(x, y, right, bottom, color, bevel=0):
        patch(x, y, right, bottom, color, bevel)
        patch(35 - right, y, 35 - x, bottom, color, bevel)

    # Floppy ears and muzzle.
    pair(0, 5, 13, 23, ink, 4)
    pair(2, 7, 12, 21, "#692f32", 3)
    pair(3, 7, 11, 16, "#974232", 2)
    patch(5, 1, 30, 29, ink, 6)
    patch(7, 3, 28, 27, "#eb9042", 5)
    patch(8, 3, 27, 21, "#ffba59", 5)
    patch(10, 3, 20, 5, "#ffda8f", 1)
    patch(16, 3, 19, 19, white, 1)
    patch(14, 11, 21, 22, white, 3)
    pair(5, 17, 20, 28, ink, 4)
    pair(7, 17, 20, 26, white, 4)
    patch(10, 23, 25, 27, white, 1)

    # Round glasses and smile.
    pair(4, 9, 16, 20, ink, 3)
    pair(5, 10, 15, 19, mint, 3)
    pair(7, 12, 13, 17, white, 2)
    pair(10, 12, 12, 16, ink, 1)
    pair(10, 13, 10, 13, white)
    patch(16, 13, 19, 14, ink)
    patch(14, 17, 21, 20, ink, 1)
    patch(16, 20, 19, 21, ink)
    patch(15, 18, 17, 18, "#74647c")
    patch(17, 21, 18, 23, ink)
    pair(13, 23, 16, 24, ink, 1)
    pair(12, 22, 13, 23, ink)
    patch(15, 24, 20, 28, ink, 1)
    patch(16, 24, 19, 27, "#ff6064", 1)

    save("coach")


coach()
