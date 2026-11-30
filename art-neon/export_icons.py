"""Export all 14 crisp 16-bit pixel ability & command icons for Chronicle Keeper."""
import os
from PIL import Image, ImageDraw

OUT = r"E:\t3\.t3\projects\gamedev\assets\icons"
os.makedirs(OUT, exist_ok=True)
INK = (12, 14, 28, 255)


def make_orb(bg0, bg1, rim, size=32):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.ellipse([1, 1, size - 2, size - 2], fill=bg0, outline=rim, width=2)
    dr.ellipse([4, 4, size - 5, size - 5], fill=bg1)
    return im, dr


def export_icons():
    # 1. Attack (crossed sapphire-steel swords)
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    for flip in (False, True):
        s = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        sd = ImageDraw.Draw(s)
        sd.polygon([(6, 4), (11, 5), (24, 18), (21, 21), (8, 8)], fill=(120, 198, 255, 255), outline=INK)
        sd.line([(8, 6), (22, 20)], fill=(235, 248, 255, 255), width=2)
        sd.polygon([(17, 23), (25, 15), (27, 17), (19, 25)], fill=(238, 186, 68, 255), outline=INK)
        sd.line([(23, 21), (27, 25)], fill=(96, 56, 32, 255), width=3)
        sd.ellipse([25, 23, 29, 27], fill=(246, 204, 88, 255), outline=INK)
        if flip:
            s = s.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        im = Image.alpha_composite(im, s)
    im.save(os.path.join(OUT, "attack.png"))

    # 2. Defend (cobalt-silver kite shield)
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.polygon([(5, 4), (16, 2), (27, 4), (26, 17), (16, 29), (6, 17)], fill=(48, 118, 224, 255), outline=INK)
    dr.polygon([(7, 6), (16, 4), (25, 6), (24, 16), (16, 26), (8, 16)], fill=(86, 164, 248, 255), outline=(218, 238, 255, 255))
    dr.polygon([(16, 4), (25, 6), (24, 16), (16, 26)], fill=(38, 94, 192, 255))
    dr.polygon([(16, 9), (18, 14), (22, 15), (18, 17), (16, 22), (14, 17), (10, 15), (14, 14)], fill=(236, 246, 255, 255), outline=INK)
    im.save(os.path.join(OUT, "defend.png"))

    # 3. Armor Break (cracked iron shield in crimson-violet orb)
    im, dr = make_orb((72, 24, 62, 255), (112, 36, 86, 255), (234, 198, 238, 255))
    dr.polygon([(9, 8), (15, 7), (14, 16), (10, 22), (8, 15)], fill=(172, 188, 212, 255), outline=INK)
    dr.polygon([(18, 7), (24, 8), (24, 16), (18, 24), (16, 17)], fill=(142, 158, 186, 255), outline=INK)
    dr.line([(16, 6), (14, 15), (17, 18), (14, 25)], fill=(255, 218, 96, 255), width=2)
    im.save(os.path.join(OUT, "armor_break.png"))

    # 4. Aegis Guard (golden aura bastion shield in gold-indigo orb)
    im, dr = make_orb((38, 56, 118, 255), (56, 86, 168, 255), (255, 228, 138, 255))
    dr.polygon([(9, 9), (16, 7), (23, 9), (22, 18), (16, 25), (10, 18)], fill=(246, 198, 74, 255), outline=INK)
    dr.polygon([(12, 11), (16, 10), (20, 11), (19, 17), (16, 22), (13, 17)], fill=(255, 242, 176, 255))
    im.save(os.path.join(OUT, "aegis_guard.png"))

    # 5. Blizzara (crystalline ice cluster in sapphire orb)
    im, dr = make_orb((24, 52, 112, 255), (38, 86, 168, 255), (210, 236, 255, 255))
    dr.polygon([(16, 5), (21, 13), (19, 24), (13, 24), (11, 13)], fill=(122, 224, 255, 255), outline=INK)
    dr.polygon([(16, 6), (19, 13), (16, 22), (13, 13)], fill=(224, 252, 255, 255))
    dr.polygon([(8, 12), (12, 17), (11, 24), (7, 22)], fill=(96, 198, 248, 255), outline=INK)
    dr.polygon([(24, 12), (25, 22), (21, 24), (20, 17)], fill=(96, 198, 248, 255), outline=INK)
    im.save(os.path.join(OUT, "blizzara.png"))

    # 6. Thundara (jagged lightning bolt in violet orb)
    im, dr = make_orb((54, 34, 108, 255), (78, 48, 148, 255), (228, 214, 255, 255))
    dr.polygon([(19, 5), (10, 16), (16, 16), (12, 27), (23, 14), (17, 14)], fill=(255, 224, 72, 255), outline=INK)
    dr.line([(17, 8), (13, 15)], fill=(255, 252, 214, 255), width=1)
    im.save(os.path.join(OUT, "thundara.png"))

    # 7. Frost Jump (icy teal diving spear in cyan-teal orb)
    im, dr = make_orb((18, 68, 88, 255), (28, 112, 138, 255), (190, 246, 255, 255))
    dr.line([(8, 8), (22, 22)], fill=(214, 242, 255, 255), width=2)
    dr.polygon([(17, 22), (25, 25), (22, 17)], fill=(120, 232, 255, 255), outline=INK)
    dr.line([(12, 6), (25, 19)], fill=(142, 234, 255, 255), width=1)
    dr.line([(6, 12), (19, 25)], fill=(142, 234, 255, 255), width=1)
    im.save(os.path.join(OUT, "frost_jump.png"))

    # 8. Power Break (snapped blade in crimson-purple orb)
    im, dr = make_orb((82, 24, 48, 255), (128, 38, 68, 255), (242, 198, 218, 255))
    dr.polygon([(8, 22), (14, 16), (17, 19), (11, 25)], fill=(214, 224, 240, 255), outline=INK)
    dr.polygon([(17, 11), (23, 7), (25, 10), (19, 14)], fill=(182, 196, 218, 255), outline=INK)
    dr.line([(13, 11), (20, 20)], fill=(255, 214, 88, 255), width=2)
    im.save(os.path.join(OUT, "power_break.png"))

    # 9. Curaga (emerald-gold healing cross + sparkle in emerald orb)
    im, dr = make_orb((20, 78, 56, 255), (34, 128, 86, 255), (196, 255, 224, 255))
    dr.rectangle([13, 7, 19, 25], fill=(166, 255, 206, 255), outline=INK)
    dr.rectangle([7, 13, 25, 19], fill=(166, 255, 206, 255), outline=INK)
    dr.rectangle([14, 9, 18, 23], fill=(238, 255, 246, 255))
    dr.rectangle([9, 14, 23, 18], fill=(238, 255, 246, 255))
    im.save(os.path.join(OUT, "curaga.png"))

    # 10. Haste (winged golden clock / swift chevron in amber-teal orb)
    im, dr = make_orb((34, 72, 92, 255), (52, 108, 134, 255), (255, 238, 168, 255))
    dr.polygon([(7, 10), (16, 16), (7, 22), (10, 16)], fill=(255, 224, 86, 255), outline=INK)
    dr.polygon([(15, 10), (25, 16), (15, 22), (18, 16)], fill=(255, 246, 168, 255), outline=INK)
    im.save(os.path.join(OUT, "haste.png"))

    # 11. SB Alden — Cross-Blade Reckoning (40x40 golden-cobalt X-slash orb)
    im, dr = make_orb((24, 42, 96, 255), (38, 72, 152, 255), (255, 222, 112, 255), 40)
    dr.polygon([(8, 10), (12, 7), (32, 28), (28, 32)], fill=(122, 212, 255, 255), outline=INK)
    dr.polygon([(32, 10), (28, 7), (8, 28), (12, 32)], fill=(255, 236, 142, 255), outline=INK)
    dr.ellipse([15, 15, 25, 25], fill=(255, 252, 234, 255))
    im.save(os.path.join(OUT, "sb_alden.png"))

    # 12. SB Sera — Astral Meteor (40x40 crimson-gold meteor orb)
    im, dr = make_orb((48, 22, 58, 255), (92, 30, 56, 255), (255, 220, 112, 255), 40)
    dr.polygon([(7, 7), (21, 12), (28, 26), (16, 24), (11, 16)], fill=(238, 86, 28, 255), outline=INK)
    dr.polygon([(10, 10), (22, 16), (26, 25), (18, 23)], fill=(255, 184, 52, 255))
    dr.ellipse([19, 18, 31, 30], fill=(255, 232, 112, 255), outline=(212, 54, 24, 255))
    dr.ellipse([22, 21, 28, 27], fill=(255, 252, 232, 255))
    im.save(os.path.join(OUT, "sb_sera.png"))

    # 13. SB Kael — Skybreaker Dive (40x40 emerald-ice dragon lance orb)
    im, dr = make_orb((18, 66, 78, 255), (28, 108, 118, 255), (255, 226, 128, 255), 40)
    dr.polygon([(8, 8), (15, 8), (31, 24), (31, 31), (24, 31), (8, 15)], fill=(108, 236, 228, 255), outline=INK)
    dr.line([(10, 10), (29, 29)], fill=(240, 255, 255, 255), width=2)
    dr.polygon([(18, 8), (30, 12), (22, 16)], fill=(255, 232, 112, 255), outline=INK)
    im.save(os.path.join(OUT, "sb_kael.png"))

    # 14. SB Lyra — Sanctuary Hymn (40x40 golden-emerald crescent sanctuary orb)
    im, dr = make_orb((26, 72, 66, 255), (42, 116, 98, 255), (255, 228, 134, 255), 40)
    dr.ellipse([9, 9, 31, 31], fill=(255, 236, 146, 255), outline=INK)
    dr.ellipse([15, 8, 33, 26], fill=(42, 116, 98, 255))
    dr.polygon([(22, 12), (24, 17), (29, 19), (24, 21), (22, 26), (20, 21), (15, 19), (20, 17)], fill=(246, 255, 238, 255), outline=INK)
    im.save(os.path.join(OUT, "sb_lyra.png"))

    print("Exported 14 pixel ability icons to", OUT)


if __name__ == "__main__":
    export_icons()
