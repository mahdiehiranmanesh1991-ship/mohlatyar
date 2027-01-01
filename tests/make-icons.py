"""Generate the مُهلت‌یار app icons: solid navy background, centered white «م».

Run from the `site` directory:  python3 ../tests/make-icons.py
Requires Pillow (with FreeType woff2 support) and the bundled Vazirmatn font.
"""
from PIL import Image, ImageDraw, ImageFont

S = 1024
NAVY = (29, 58, 95, 255)
WHITE = (255, 255, 255, 255)
FONT_PATH = "fonts/Vazirmatn-Variable.woff2"
LETTER = "\u0645"  # م


def icon(letter_scale=0.62):
    im = Image.new("RGBA", (S, S), NAVY)
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT_PATH, int(S * letter_scale * 1.25))
    try:
        font.set_variation_by_axes([800])
    except Exception:
        pass
    # Center the glyph's ink box (not its em box) on the canvas.
    l, t, r, b = d.textbbox((0, 0), LETTER, font=font, anchor="ls")
    x = S / 2 - (l + r) / 2
    y = S / 2 - (t + b) / 2
    d.text((x, y), LETTER, font=font, fill=WHITE, anchor="ls")
    return im


base = icon()
base.resize((180, 180), Image.LANCZOS).convert("RGB").save("icons/apple-touch-icon.png")
base.resize((192, 192), Image.LANCZOS).save("icons/icon-192.png")
base.resize((512, 512), Image.LANCZOS).save("icons/icon-512.png")
# Maskable: keep the letter inside the ~80% safe zone.
icon(0.46).resize((512, 512), Image.LANCZOS).save("icons/icon-maskable-512.png")
print("icons ok")
