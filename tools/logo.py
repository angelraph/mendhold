"""Cut the site's logo files from site/src/logo/original.png. Needs Pillow."""
import os
from PIL import Image, ImageDraw

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "src", "logo")
INDIGO = "#1d2c66"
logo = Image.open(os.path.join(HERE, "original.png")).convert("RGBA")
# The original has a faint glow around the shapes. Dropping weak alpha leaves clean edges.
logo.putalpha(logo.getchannel("A").point(lambda v: 0 if v < 130 else min(255, round((v - 130) * 255 / 100))))


def cut(box):
    part = logo.crop(box)
    return part.crop(part.getchannel("A").getbbox())


def fit(image, height):
    return image.resize((round(image.width * height / image.height), height), Image.LANCZOS)


def on_indigo(image, size, height, radius=0):
    base = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(base).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius, fill=INDIGO)
    part = fit(image, height)
    base.alpha_composite(part, ((size[0] - part.width) // 2, (size[1] - part.height) // 2))
    return base


emblem, word = cut((530, 80, 1060, 560)), cut((225, 585, 1312, 755))
fit(emblem, 132).save(os.path.join(HERE, "emblem.webp"), quality=90)
fit(word, 84).save(os.path.join(HERE, "word.webp"), quality=90)
on_indigo(emblem, (256, 256), 190, 52).resize((64, 64), Image.LANCZOS).save(os.path.join(HERE, "icon.png"))
on_indigo(emblem, (180, 180), 126).convert("RGB").save(os.path.join(HERE, "touch.png"))
full = cut((225, 80, 1312, 845))
on_indigo(full, (1200, 420), 330).convert("RGB").save(os.path.join(HERE, "banner.png"), optimize=True)
fit(full, 440).save(os.path.join(HERE, "full.png"))
for name in sorted(os.listdir(HERE)):
    print(name, Image.open(os.path.join(HERE, name)).size, os.path.getsize(os.path.join(HERE, name)))
