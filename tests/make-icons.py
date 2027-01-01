from PIL import Image, ImageDraw, ImageFilter
S = 1024
def icon(scale=1.0):
    im = Image.new("RGBA", (S, S), (29, 58, 95, 255))
    px = im.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * (S - 1))
            px[x, y] = (round(39 - 14*t), round(74 - 20*t), round(117 - 30*t), 255)
    d = ImageDraw.Draw(im)
    def sc(v): return S/2 + (v - S/2) * scale
    def box(c): return tuple(sc(v) for v in c)
    # calendar card
    d.rounded_rectangle(box((232, 250, 792, 800)), radius=70*scale, fill=(251, 251, 250, 255))
    d.rounded_rectangle(box((232, 250, 792, 380)), radius=70*scale, fill=(244, 166, 74, 255))
    d.rectangle(box((232, 330, 792, 380)), fill=(244, 166, 74, 255))
    for x in (360, 664):
        d.rounded_rectangle(box((x-22, 200, x+22, 300)), radius=22*scale, fill=(207, 230, 228, 255))
    # day dots
    cols = [330, 450, 570, 690]
    rows = [470, 580, 690]
    for r, y in enumerate(rows):
        for c, x in enumerate(cols):
            if r == 2 and c == 3: continue
            col = (29, 58, 95, 255)
            rad = 26
            if r == 1 and c == 2:
                d.ellipse(box((x-46, y-46, x+46, y+46)), fill=(244, 166, 74, 255))
                col = (255, 255, 255, 255)
            d.ellipse(box((x-rad, y-rad, x+rad, y+rad)), fill=col)
    return im
base = icon()
base.resize((180, 180), Image.LANCZOS).convert("RGB").save("icons/apple-touch-icon.png")
base.resize((192, 192), Image.LANCZOS).save("icons/icon-192.png")
base.resize((512, 512), Image.LANCZOS).save("icons/icon-512.png")
icon(0.78).resize((512, 512), Image.LANCZOS).save("icons/icon-maskable-512.png")
print("icons ok")
