"""Draws Rendi's mark (the forge from the Base map: a stepped block seen from above) at every size the app needs."""
import math
import sys
from PIL import Image, ImageDraw

OUT = sys.argv[1]
SS = 4  # supersampling

ACCENT = (255, 138, 31)
LEFT = (196, 98, 14)
RIGHT = (128, 62, 8)
BLACK = (0, 0, 0)

COS, SIN = math.cos(math.radians(30)), math.sin(math.radians(30))


def project(x, y, z):
    return ((x - y) * COS, (x + y) * SIN - z)


def box(x0, y0, x1, y1, z0, z1):
    """The three faces of a box you can see from the front: top, left and right."""
    top = [project(x0, y0, z1), project(x1, y0, z1), project(x1, y1, z1), project(x0, y1, z1)]
    left = [project(x0, y1, z1), project(x1, y1, z1), project(x1, y1, z0), project(x0, y1, z0)]
    right = [project(x1, y0, z1), project(x1, y1, z1), project(x1, y1, z0), project(x1, y0, z0)]
    return [('top', top), ('left', left), ('right', right)]


# A wide slab with a smaller block on it: the forge at level two.
FACES = box(0, 0, 3, 3, 0, 0.8) + box(0.8, 0.8, 2.2, 2.2, 0.8, 2.0)
XS = [p[0] for _, poly in FACES for p in poly]
YS = [p[1] for _, poly in FACES for p in poly]
W, H = max(XS) - min(XS), max(YS) - min(YS)
CX, CY = (max(XS) + min(XS)) / 2, (max(YS) + min(YS)) / 2


def place(size, share):
    """Maps mark coordinates to pixels so the mark fills `share` of the canvas width, centred."""
    scale = size * share / W
    return lambda p: (size / 2 + (p[0] - CX) * scale, size / 2 + (p[1] - CY) * scale)


def colour(size, share, background):
    big = size * SS
    image = Image.new('RGBA', (big, big), background)
    draw = ImageDraw.Draw(image)
    to_px = place(big, share)
    gap = max(2, round(big * share * 0.012))
    fills = {'left': LEFT, 'right': RIGHT, 'top': ACCENT}
    for name, poly in FACES:
        points = [to_px(p) for p in poly]
        draw.polygon(points, fill=fills[name])
        draw.line(points + [points[0]], fill=BLACK if background[3] else (0, 0, 0, 0), width=gap, joint='curve')
    return image.resize((size, size), Image.LANCZOS)


def silhouette(size, share, ink=(255, 255, 255)):
    """One flat colour on a clear background, for the themed icon and the status bar."""
    big = size * SS
    mask = Image.new('L', (big, big), 0)
    draw = ImageDraw.Draw(mask)
    to_px = place(big, share)
    gap = max(3, round(big * share * 0.03))
    for block in (FACES[:3], FACES[3:]):
        # Clear a margin around the block first, so the upper one stands apart from the slab under it.
        for _, poly in block:
            points = [to_px(p) for p in poly]
            draw.polygon(points, fill=0)
            draw.line(points + [points[0]], fill=0, width=gap * 3, joint='curve')
        # The top face is solid and the sides are outlines, so the shape still reads in one colour.
        for name, poly in block:
            points = [to_px(p) for p in poly]
            if name == 'top':
                draw.polygon(points, fill=255)
            draw.line(points + [points[0]], fill=255, width=gap, joint='curve')
    image = Image.new('RGBA', (big, big), ink + (0,))
    image.putalpha(mask)
    return image.resize((size, size), Image.LANCZOS)


colour(1024, 0.56, BLACK + (255,)).convert('RGB').save(f'{OUT}/icon.png')
colour(1024, 0.46, (0, 0, 0, 0)).save(f'{OUT}/android-icon-foreground.png')
Image.new('RGB', (512, 512), BLACK).save(f'{OUT}/android-icon-background.png')
silhouette(432, 0.46).save(f'{OUT}/android-icon-monochrome.png')
colour(512, 0.86, (0, 0, 0, 0)).save(f'{OUT}/splash-icon.png')
colour(96, 0.70, BLACK + (255,)).convert('RGB').resize((48, 48), Image.LANCZOS).save(f'{OUT}/favicon.png')
silhouette(96, 0.84).save(f'{OUT}/notification-icon.png')
print('ok')
