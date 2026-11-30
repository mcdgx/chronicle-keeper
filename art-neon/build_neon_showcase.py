"""
Neon's complete 16-bit Final Fantasy Record Keeper pixel-art showcase builder:
1. Refines Ignis Rex Boss (curved horns, clenched molten-ember gauntlet, dynamic stance)
2. Paints authentic tall 9:16 high-angle FFRK battle arena (270x480 native pixel art)
3. Paints 5 crisp 16-bit pixel ability icons (Attack, Defend, Blizzara, Thundara, Astral Meteor)
4. Composites real pixelfx Frost Nova frame + 4 heroes + Boss + classic FFRK HUD into:
   - E:\t3\.t3\projects\gamedev\art-neon\neon_battle_mockup.png (540x960)
   - E:\t3\.t3\projects\gamedev\art-neon\neon_sprite_sheet.png (clean zoomed art board)
"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

SPRITES_DIR = r"E:\t3\.t3\projects\gamedev\assets\sprites"
NEON_DIR = r"E:\t3\.t3\projects\gamedev\art-neon"
os.makedirs(NEON_DIR, exist_ok=True)
os.makedirs(SPRITES_DIR, exist_ok=True)

BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def lerp(a, b, t):
    return a + (b - a) * t


def hash2(x, y, seed=1337):
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def dither_pick(ramp, t, x, y):
    t = clamp(t, 0.0, 1.0)
    scaled = t * (len(ramp) - 1)
    idx = int(math.floor(scaled))
    frac = scaled - idx
    if idx >= len(ramp) - 1:
        return ramp[-1]
    threshold = (BAYER4[y & 3][x & 3] + 0.5) / 16.0
    return ramp[idx + 1] if frac > threshold else ramp[idx]


def paint_ignis_rex_final():
    """Refined 10/10 Ignis Rex Boss with curved dragon horns, molten fire orb in left gauntlet, and crisp 1px ink outlines."""
    W, H = 128, 114
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    px = img.load()

    INK = (14, 11, 20, 255)
    OB_0 = (30, 28, 46, 255)
    OB_1 = (52, 50, 76, 255)
    OB_2 = (84, 82, 114, 255)
    OB_3 = (132, 134, 168, 255)
    OB_4 = (196, 200, 228, 255)
    CR_0 = (68, 14, 24, 255)
    CR_1 = (118, 22, 32, 255)
    CR_2 = (176, 36, 40, 255)
    CR_3 = (224, 68, 52, 255)
    GD_0 = (104, 62, 24, 255)
    GD_1 = (168, 108, 36, 255)
    GD_2 = (226, 164, 56, 255)
    GD_3 = (255, 226, 126, 255)
    BN_0 = (86, 62, 52, 255)
    BN_1 = (150, 120, 92, 255)
    BN_2 = (212, 184, 142, 255)
    BN_3 = (248, 236, 202, 255)
    FL_0 = (196, 46, 22, 255)
    FL_1 = (244, 112, 28, 255)
    FL_2 = (255, 198, 54, 255)
    FL_3 = (255, 250, 214, 255)

    def poly(pts, fill, outline=INK):
        dr.polygon(pts, fill=fill, outline=outline)

    def rect(x0, y0, x1, y1, fill, outline=INK):
        dr.rectangle([x0, y0, x1, y1], fill=fill, outline=outline)

    def ell(x0, y0, x1, y1, fill, outline=INK):
        dr.ellipse([x0, y0, x1, y1], fill=fill, outline=outline)

    def line(p0, p1, fill, width=1):
        dr.line([p0, p1], fill=fill, width=width)

    # 1. Massive Spreading Demon-Dragon Wings
    poly([(62, 44), (82, 16), (104, 10), (98, 28), (106, 42), (90, 50), (70, 56)], CR_0, INK)
    poly([(66, 44), (83, 20), (100, 14), (94, 30), (84, 44)], CR_1, None)
    poly([(62, 44), (80, 15), (104, 10), (103, 14), (83, 20), (67, 46)], OB_1, INK)
    line((82, 18), (97, 28), INK, 2)
    line((81, 19), (96, 28), OB_2, 1)
    line((80, 21), (104, 42), INK, 2)
    line((79, 22), (103, 42), OB_1, 1)
    poly([(80, 15), (84, 7), (86, 14)], BN_2, INK)

    poly([(50, 44), (28, 12), (4, 8), (10, 32), (4, 52), (20, 62), (34, 72), (48, 60)], CR_0, INK)
    poly([(46, 44), (29, 17), (10, 13), (14, 32), (42, 48)], CR_2, None)
    poly([(44, 47), (26, 26), (12, 34), (9, 49), (38, 56)], CR_1, None)
    poly([(45, 52), (26, 46), (22, 60), (34, 68)], CR_1, None)
    poly([(40, 42), (28, 21), (18, 18), (22, 28)], CR_3, None)
    poly([(36, 48), (20, 36), (16, 45), (30, 52)], CR_2, None)
    poly([(50, 45), (36, 28), (27, 11), (4, 8), (5, 13), (25, 17), (33, 33), (47, 50)], OB_2, INK)
    line((26, 13), (6, 10), OB_3, 1)
    line((36, 30), (48, 46), OB_3, 1)
    for tip in ((10, 33), (6, 52), (21, 62), (34, 72)):
        line((27, 16), tip, INK, 3)
        line((27, 16), tip, OB_2, 1)
    poly([(27, 12), (23, 3), (31, 9)], BN_2, INK)
    px[25, 6] = BN_3

    # 2. Flowing Tattered Crimson War-Cape (sweeping dynamically left-behind)
    poly([(42, 54), (26, 93), (38, 99), (47, 92), (55, 98), (66, 92), (72, 95), (75, 56)], CR_0, INK)
    poly([(44, 56), (32, 90), (41, 94), (48, 86), (55, 92), (64, 86), (69, 58)], CR_1, None)
    poly([(46, 58), (37, 85), (45, 80), (51, 60)], CR_2, None)
    line((29, 92), (38, 97), GD_1, 2)
    line((48, 91), (55, 96), GD_1, 2)
    line((65, 91), (71, 93), GD_1, 2)

    # 3. Sculpted Armored Legs (dynamic 3/4 wide combat stance facing right!)
    # Rear-left leg
    poly([(46, 70), (57, 70), (51, 87), (38, 86)], OB_0, INK)
    poly([(47, 72), (55, 72), (49, 85), (40, 84)], OB_1, None)
    poly([(48, 73), (52, 73), (48, 83), (43, 82)], OB_2, None)
    ell(36, 81, 51, 92, OB_1, INK)
    ell(38, 82, 48, 89, OB_2, None)
    ell(40, 83, 45, 86, OB_3, None)
    px[41, 84] = OB_4
    dr.arc([36, 81, 51, 92], 190, 350, fill=GD_2, width=1)
    poly([(37, 89), (49, 90), (47, 102), (31, 102)], OB_1, INK)
    poly([(39, 91), (46, 91), (45, 100), (35, 100)], OB_2, None)
    line((40, 92), (38, 99), OB_3, 1)
    poly([(29, 101), (48, 100), (51, 106), (28, 106)], OB_2, INK)
    poly([(32, 101), (44, 101), (45, 104), (32, 104)], OB_3, None)
    poly([(49, 101), (55, 104), (50, 106)], BN_2, INK)

    # Forward-right leg (stepped forward toward heroes!)
    poly([(62, 70), (74, 70), (82, 86), (69, 87)], OB_0, INK)
    poly([(64, 72), (73, 72), (80, 84), (70, 85)], OB_1, None)
    poly([(66, 73), (71, 73), (77, 82), (71, 83)], OB_2, None)
    ell(69, 81, 84, 92, OB_1, INK)
    ell(71, 82, 81, 89, OB_2, None)
    ell(73, 83, 78, 86, OB_3, None)
    px[74, 84] = OB_4
    dr.arc([69, 81, 84, 92], 190, 350, fill=GD_2, width=1)
    poly([(70, 90), (83, 89), (88, 102), (72, 102)], OB_1, INK)
    poly([(72, 91), (81, 91), (85, 100), (74, 100)], OB_2, None)
    line((74, 92), (76, 99), OB_3, 1)
    poly([(71, 100), (91, 101), (95, 106), (70, 106)], OB_2, INK)
    poly([(73, 101), (86, 101), (88, 104), (73, 104)], OB_3, None)
    poly([(91, 101), (97, 104), (92, 106)], BN_2, INK)

    # 4. Tapered V-Waist Tassets & Tabard
    poly([(46, 64), (73, 64), (78, 76), (41, 76)], OB_0, INK)
    poly([(42, 66), (54, 66), (52, 76), (39, 75)], OB_2, INK)
    poly([(44, 67), (51, 67), (50, 72), (42, 72)], OB_3, None)
    line((41, 74), (51, 74), GD_1, 1)
    poly([(65, 66), (77, 66), (80, 75), (67, 76)], OB_2, INK)
    poly([(67, 67), (75, 67), (77, 72), (68, 72)], OB_3, None)
    line((68, 74), (78, 74), GD_1, 1)
    poly([(55, 66), (66, 66), (65, 86), (60, 92), (56, 86)], CR_1, INK)
    poly([(57, 68), (64, 68), (63, 84), (60, 88), (58, 84)], CR_2, None)
    line((60, 69), (60, 86), GD_2, 1)
    poly([(46, 62), (73, 62), (72, 67), (60, 69), (47, 67)], GD_1, INK)
    line((48, 63), (71, 63), GD_2, 1)
    poly([(57, 62), (64, 62), (63, 69), (60, 71), (58, 69)], GD_2, INK)
    rect(59, 64, 62, 67, FL_2, INK)

    # 5. Heroic V-Tapered Cuirass + Molten Furnace Core
    poly([(41, 39), (78, 39), (72, 63), (47, 63)], OB_0, INK)
    poly([(43, 41), (60, 43), (59, 54), (45, 52)], OB_2, INK)
    poly([(45, 42), (57, 44), (56, 49), (46, 48)], OB_3, None)
    line((46, 43), (55, 44), OB_4, 1)
    poly([(61, 43), (76, 41), (74, 52), (62, 54)], OB_2, INK)
    poly([(63, 44), (73, 42), (72, 48), (64, 49)], OB_3, None)
    line((65, 44), (71, 43), OB_4, 1)
    poly([(48, 54), (71, 54), (69, 62), (50, 62)], OB_1, INK)
    poly([(50, 55), (69, 55), (68, 58), (51, 58)], OB_2, None)
    line((50, 58), (69, 58), INK, 1)
    line((52, 56), (65, 56), OB_3, 1)
    poly([(46, 36), (73, 36), (75, 41), (60, 44), (44, 41)], GD_1, INK)
    line((48, 38), (71, 38), GD_3, 1)
    poly([(60, 43), (67, 50), (60, 57), (53, 50)], GD_2, INK)
    poly([(60, 45), (65, 50), (60, 55), (55, 50)], FL_0, INK)
    poly([(60, 46), (64, 50), (60, 54), (56, 50)], FL_2, None)
    rect(59, 49, 61, 51, FL_3, None)

    # 6. Curved Multi-Tiered Dragon-Scale Pauldrons
    ell(28, 35, 51, 53, OB_0, INK)
    ell(30, 36, 49, 49, OB_1, INK)
    ell(32, 37, 46, 45, OB_2, None)
    ell(34, 38, 43, 42, OB_3, None)
    px[37, 39] = OB_4
    dr.arc([29, 36, 50, 51], 10, 165, fill=GD_2, width=1)
    poly([(33, 38), (24, 30), (21, 24), (29, 28), (37, 35)], BN_1, INK)
    line((33, 35), (24, 27), BN_3, 1)
    poly([(40, 36), (37, 26), (43, 31), (45, 35)], BN_2, INK)

    ell(68, 35, 91, 53, OB_0, INK)
    ell(70, 36, 89, 49, OB_1, INK)
    ell(72, 37, 86, 45, OB_2, None)
    ell(74, 38, 83, 42, OB_3, None)
    px[77, 39] = OB_4
    dr.arc([69, 36, 90, 51], 15, 170, fill=GD_2, width=1)
    poly([(86, 38), (95, 30), (98, 24), (90, 28), (82, 35)], BN_1, INK)
    line((86, 35), (95, 27), BN_3, 1)
    poly([(79, 36), (82, 26), (76, 31), (74, 35)], BN_2, INK)

    # 7. Left Armored Gauntlet Clenching a Crisp Molten Flame Orb (NO stray thin lines!)
    poly([(33, 51), (45, 51), (42, 66), (30, 65)], OB_1, INK)
    poly([(35, 53), (41, 53), (40, 63), (33, 62)], OB_2, None)
    ell(26, 62, 42, 75, OB_1, INK)
    ell(28, 63, 40, 71, OB_2, None)
    ell(30, 64, 37, 68, OB_3, None)
    line((27, 63), (41, 63), GD_2, 1)
    # Glowing fire-ember orb clenched inside armored palm
    ell(20, 64, 32, 76, FL_0, INK)
    ell(22, 66, 30, 74, FL_1, None)
    ell(24, 67, 28, 72, FL_2, None)
    rect(25, 68, 27, 70, FL_3, None)
    for sx, sy, c in ((18, 62, FL_2), (24, 60, FL_1), (19, 77, FL_1)):
        px[sx, sy] = c

    # Right Arm + Giant Flaming Inferno Greatsword (facing right!)
    poly([(75, 50), (88, 52), (92, 63), (79, 63)], OB_1, INK)
    poly([(77, 52), (86, 54), (88, 61), (80, 61)], OB_2, None)
    ell(84, 58, 97, 70, OB_2, INK)
    ell(86, 59, 94, 65, OB_3, None)
    line((85, 60), (96, 60), GD_2, 1)

    rect(88, 69, 93, 76, GD_1, INK)
    ell(86, 75, 95, 82, GD_2, INK)
    px[89, 77] = GD_3
    poly([(76, 56), (91, 52), (106, 56), (102, 62), (91, 60), (80, 62)], GD_1, INK)
    line((80, 56), (102, 56), GD_3, 1)
    poly([(91, 53), (94, 57), (91, 61), (88, 57)], FL_2, INK)
    poly([(86, 54), (96, 54), (114, 16), (117, 4), (105, 13)], OB_1, INK)
    poly([(88, 53), (92, 53), (109, 15), (115, 7), (106, 15)], OB_3, None)
    line((91, 51), (113, 10), OB_4, 1)
    poly([
        (96, 52), (102, 46), (100, 42), (108, 35), (105, 30),
        (114, 23), (119, 13), (115, 11), (118, 4), (113, 15), (95, 52)
    ], FL_0, INK)
    poly([
        (96, 50), (101, 44), (105, 35), (112, 23), (116, 12),
        (110, 22), (102, 36)
    ], FL_1, None)
    line((97, 47), (114, 14), FL_2, 1)
    for sx, sy, c in ((120, 9, FL_2), (122, 16, FL_1), (115, 29, FL_2), (109, 41, FL_3), (123, 5, FL_3), (111, 20, FL_3)):
        px[sx, sy] = c

    # 8. Sculpted Curved-Horn Dragon-Knight Helm (thick organic curved demon horns!)
    # Sweeping curved left horn (thick base -> graceful inward-upward hook)
    poly([(52, 23), (44, 21), (37, 15), (34, 6), (39, 4), (43, 11), (49, 16), (55, 20)], BN_0, INK)
    poly([(51, 21), (44, 18), (39, 13), (37, 7), (41, 11), (48, 17)], BN_2, None)
    line((47, 18), (38, 8), BN_3, 1)
    # Sweeping curved right horn
    poly([(67, 23), (75, 21), (82, 15), (86, 6), (81, 4), (77, 11), (71, 16), (65, 20)], BN_0, INK)
    poly([(68, 21), (75, 18), (80, 13), (83, 7), (79, 11), (72, 17)], BN_2, None)
    line((72, 18), (82, 8), BN_3, 1)
    # Central crown spike
    poly([(56, 21), (60, 10), (64, 21)], GD_2, INK)
    line((60, 12), (60, 20), GD_3, 1)

    # Domed sculpted helmet (gazing slightly right)
    ell(47, 18, 74, 40, OB_0, INK)
    ell(49, 19, 72, 35, OB_1, None)
    ell(51, 20, 68, 29, OB_2, None)
    ell(54, 21, 64, 25, OB_3, None)
    px[58, 22] = OB_4

    # Sharp V-brow crown
    poly([(49, 26), (63, 30), (75, 26), (74, 29), (63, 33), (50, 29)], GD_1, INK)
    line((51, 27), (63, 30), GD_3, 1)
    line((63, 30), (73, 27), GD_3, 1)

    # Recessed shadow visor with fierce angled molten eyes gazing right
    poly([(52, 29), (63, 32), (74, 29), (72, 36), (63, 37), (54, 36)], INK, INK)
    poly([(56, 31), (61, 33), (60, 34), (56, 33)], FL_2, None)
    px[59, 33] = FL_3
    poly([(66, 33), (71, 31), (71, 33), (67, 34)], FL_2, None)
    px[68, 33] = FL_3

    # Pointed chin plate & crimson cheek fins
    poly([(53, 36), (73, 36), (69, 42), (63, 43), (57, 42)], OB_2, INK)
    line((57, 37), (69, 37), OB_3, 1)
    poly([(49, 25), (40, 19), (44, 33), (51, 34)], CR_2, INK)
    line((47, 26), (42, 22), CR_3, 1)

    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    img.save(os.path.join(SPRITES_DIR, "boss_ignis_wyrm.png"))
    img.save(os.path.join(NEON_DIR, "boss_ignis_rex.png"))
    return img


def paint_vertical_ffrk_arena():
    """
    Paint an authentic TALL 9:16 high-angle FFRK Battle Arena (270x480 native pixel art):
    - Top ~18% (y=0..86): twilight Astral Citadel horizon, starry indigo sky, moon, spires, parapet wall & twin glowing braziers
    - Main ~82% (y=86..480): high-angle wide frost-veined slate & sandstone Astral Bridge deck
      (just like FFRK's iconic tall vertical ice cavern / harbour pier battlefields!)
    """
    W, H = 270, 480
    img = Image.new("RGB", (W, H), (14, 15, 32))
    px = img.load()

    SKY_RAMP = [
        (10, 13, 30),
        (18, 22, 48),
        (28, 34, 70),
        (44, 48, 92),
        (68, 66, 114),
        (98, 86, 132),
    ]
    HORIZON_Y = 76
    FLOOR_TOP = 88

    # 1. Dithered twilight sky
    for y in range(FLOOR_TOP):
        t = (y / float(HORIZON_Y)) ** 1.3
        for x in range(W):
            px[x, y] = dither_pick(SKY_RAMP, t, x, y)

    # Stars & Moon
    for y in range(6, 44):
        for x in range(8, W - 8):
            r = hash2(x, y, 88)
            if r > 0.9965:
                px[x, y] = (232, 240, 255)
            elif r > 0.993:
                px[x, y] = (114, 132, 184)

    mx, my, mr = 212, 26, 10
    for y in range(my - mr - 2, my + mr + 3):
        for x in range(mx - mr - 2, mx + mr + 3):
            d = math.hypot(x - mx, y - my)
            dc = math.hypot(x - (mx + 4), y - (my - 2))
            if d <= mr and dc > mr - 1.5:
                px[x, y] = (244, 242, 232) if d < mr - 1.8 else (204, 210, 230)

    # Distant frost mountains & citadel spire silhouette
    for x in range(W):
        my_ridge = int(60 - abs(math.sin(x * 0.025 + 0.7)) * 16 - abs(math.sin(x * 0.06 + 1.8)) * 7)
        if abs(x - 135) < 11:
            my_ridge = min(my_ridge, int(68 - 32 * (1.0 - abs(x - 135) / 11.0)))
        for y in range(max(0, my_ridge), FLOOR_TOP):
            if y == my_ridge:
                px[x, y] = (118, 128, 168)
            elif y < my_ridge + 6:
                px[x, y] = (46, 52, 86)
            else:
                px[x, y] = (24, 28, 54)
            if 131 <= x <= 139 and y in (46, 52, 58) and x % 3 == 0:
                px[x, y] = (248, 192, 92)

    # Carved Stone Parapet Battlements across y=68..88
    W_OUT = (16, 18, 32)
    W_DARK = (38, 42, 66)
    W_MID = (62, 68, 98)
    W_LIT = (98, 108, 142)
    for x in range(W):
        merlon = (x % 18) < 11
        top_y = 66 if merlon else 72
        for y in range(top_y, FLOOR_TOP):
            if y == top_y or (merlon and x % 18 in (0, 10)) or y == 87:
                px[x, y] = W_OUT
            elif y == top_y + 1:
                px[x, y] = (146, 164, 198) if merlon else W_LIT
            elif y == 73:
                px[x, y] = W_LIT
            else:
                bx = (x + ((y - 72) // 5 % 2) * 9) % 18
                by = (y - 72) % 5
                px[x, y] = W_DARK if (bx == 0 or by == 0) else (W_MID if hash2(x // 4, y // 3, 5) > 0.3 else W_DARK)

    # Twin iron braziers on the parapet (x=66, x=204)
    BRAZIERS = [(66, 68), (204, 68)]
    for bx, by in BRAZIERS:
        # Warm halo
        for y in range(by - 20, min(H, by + 22)):
            for x in range(bx - 22, bx + 23):
                if 0 <= x < W:
                    d = math.hypot(x - bx, y - (by - 4))
                    if d < 20:
                        w_amt = (1.0 - d / 20.0) ** 1.6
                        if w_amt > (BAYER4[y & 3][x & 3] + 0.5) / 16.0:
                            r0, g0, b0 = px[x, y]
                            px[x, y] = (int(clamp(r0 + 70 * w_amt, 0, 255)), int(clamp(g0 + 38 * w_amt, 0, 255)), int(clamp(b0 + 6 * w_amt, 0, 255)))
        for y in range(by, by + 18):
            for x in range(bx - 6, bx + 7):
                dx = abs(x - bx)
                if y <= by + 3 and dx <= 5 - (y - by):
                    px[x, y] = (18, 16, 26) if dx == 5 - (y - by) else (66, 60, 78)
                elif y > by + 3 and dx <= 1:
                    px[x, y] = (42, 38, 54)
        for dy in range(-10, 1):
            wf = max(1, int(4.5 * (1.0 - (-dy) / 11.0)))
            for dx in range(-wf, wf + 1):
                dist = abs(dx) / (wf + 0.4) + (-dy) / 11.0
                if dist < 0.45:
                    px[bx + dx, by + dy] = (255, 248, 186)
                elif dist < 0.8:
                    px[bx + dx, by + dy] = (252, 164, 48)
                elif dist < 1.1:
                    px[bx + dx, by + dy] = (212, 68, 32)

    # 2. HIGH-ANGLE TALL FFRK CITADEL BRIDGE DECK (y = 88..479)
    # Atmospheric frost-slate stone flagstones + grand carved astral circle in center of arena!
    # Designed with calm, rich tonal depth so sprites, yellow active rings, blue SB auras & HP bars POP!
    STONE_RAMP = [
        (24, 30, 52),
        (36, 46, 74),
        (50, 64, 98),
        (66, 84, 122),
        (88, 110, 148),
        (118, 142, 178),
    ]
    cx_med, cy_med = 132, 242  # Subtle carved Astral Rune Medallion on the arena floor

    # Horizontal stone course seams (gently accelerating perspective down the tall 9:16 deck)
    seams = set()
    yy = float(FLOOR_TOP)
    step = 11.0
    row_map = [0] * H
    r_id = 0
    while yy < H:
        y_i = int(round(yy))
        seams.add(y_i)
        nxt = min(H, int(round(yy + step)))
        for k in range(y_i, nxt):
            row_map[k] = r_id
        r_id += 1
        yy += step
        step *= 1.032

    for y in range(FLOOR_TOP, H):
        depth = (y - FLOOR_TOP) / float(H - FLOOR_TOP)
        r_idx = row_map[y]
        is_row_seam = y in seams
        is_row_hi = (y - 1) in seams
        for x in range(W):
            # Subtle vignette: brighter tactical center, deeper cool twilight edges & bottom HUD zone
            nx = (x - W * 0.5) / (W * 0.5)
            ny = (y - 235.0) / 210.0
            rad_light = clamp(1.0 - (nx * nx * 0.42 + ny * ny * 0.38), 0.15, 1.0)
            # Subtle icy diagonal sheen wave across the stone deck (echoing FFRK's atmospheric floor lighting!)
            sheen = 0.08 * math.sin(x * 0.035 + y * 0.022) + 0.05 * math.cos(x * 0.07 - y * 0.04)

            rel_x = (x - W * 0.5) / lerp(0.75, 1.18, depth) + (r_idx % 2) * 18.0
            col_idx = int(math.floor(rel_x / 34.0))
            lu = (rel_x / 34.0) - col_idx
            is_col_seam = lu < 0.032 or lu > 0.978

            tile_var = (hash2(col_idx, r_idx, 31) - 0.5) * 0.14
            grain = (hash2(x // 2, y // 2, 17) - 0.5) * 0.08
            val = clamp(0.24 + rad_light * 0.48 + sheen + tile_var + grain, 0.02, 0.96)

            # Bottom gradient darkening for crisp bottom command deck readability
            if y > 365:
                val *= lerp(1.0, 0.42, (y - 365) / 115.0)

            # Subtle carved Astral Citadel Magic Circle embedded in the stone floor
            md = math.hypot((x - cx_med) * 0.85, (y - cy_med) * 1.25)
            if 68 < md < 72 or 48 < md < 51:
                val = clamp(val + 0.18, 0.0, 0.98)
            elif 72 <= md <= 74 or 51 <= md <= 53:
                val = clamp(val - 0.16, 0.0, 1.0)

            if y == FLOOR_TOP:
                px[x, y] = (16, 18, 32)
            elif is_row_seam or is_col_seam:
                px[x, y] = dither_pick(STONE_RAMP, clamp(val - 0.24, 0.0, 1.0), x, y)
            elif is_row_hi:
                px[x, y] = dither_pick(STONE_RAMP, clamp(val + 0.12, 0.0, 1.0), x, y)
            else:
                px[x, y] = dither_pick(STONE_RAMP, val, x, y)

        # Warm torch light pool near top of stone bridge
        if depth < 0.18:
            for bx, _ in BRAZIERS:
                for x in range(max(0, bx - 28), min(W, bx + 29)):
                    f = max(0.0, (1.0 - abs(x - bx) / 28.0) * (1.0 - depth / 0.18))
                    if f > 0.12 and f > (BAYER4[y & 3][x & 3] + 1) / 18.0:
                        r0, g0, b0 = px[x, y]
                        px[x, y] = (int(clamp(r0 + 38 * f, 0, 255)), int(clamp(g0 + 20 * f, 0, 255)), b0)

    out_p = os.path.join(NEON_DIR, "battle_bg_vertical.png")
    img.save(out_p)
    img.save(os.path.join(SPRITES_DIR, "battle_bg_vertical.png"))
    return img


def draw_pixel_icon(kind: str, size: int = 32) -> Image.Image:
    """Paint crisp 16-bit SNES pixel art ability icons for the 5 FFRK bottom command buttons."""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    INK = (12, 14, 28, 255)

    if kind == "attack":
        # Crossed glowing sapphire-steel swords!
        for flip in (False, True):
            s = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            sd = ImageDraw.Draw(s)
            # Blade diagonal
            sd.polygon([(6, 4), (11, 5), (24, 18), (21, 21), (8, 8)], fill=(120, 198, 255, 255), outline=INK)
            sd.line([(8, 6), (22, 20)], fill=(235, 248, 255, 255), width=2)
            # Crossguard
            sd.polygon([(17, 23), (25, 15), (27, 17), (19, 25)], fill=(238, 186, 68, 255), outline=INK)
            # Grip & pommel
            sd.line([(23, 21), (27, 25)], fill=(96, 56, 32, 255), width=3)
            sd.ellipse([25, 23, 29, 27], fill=(246, 204, 88, 255), outline=INK)
            if flip:
                s = s.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            im = Image.alpha_composite(im, s)
    elif kind == "defend":
        # Beveled cobalt-silver kite shield!
        dr.polygon([(5, 4), (16, 2), (27, 4), (26, 17), (16, 29), (6, 17)], fill=(48, 118, 224, 255), outline=INK)
        dr.polygon([(7, 6), (16, 4), (25, 6), (24, 16), (16, 26), (8, 16)], fill=(86, 164, 248, 255), outline=(218, 238, 255, 255))
        dr.polygon([(16, 4), (25, 6), (24, 16), (16, 26)], fill=(38, 94, 192, 255), outline=None)
        # Central silver star emblem
        dr.polygon([(16, 9), (18, 14), (22, 15), (18, 17), (16, 22), (14, 17), (10, 15), (14, 14)], fill=(236, 246, 255, 255), outline=INK)
    elif kind == "blizzara":
        # Crisp 16-bit Ice Crystal cluster inside circular orb
        dr.ellipse([2, 2, 29, 29], fill=(24, 52, 112, 255), outline=(210, 236, 255, 255), width=2)
        dr.ellipse([4, 4, 27, 27], fill=(38, 86, 168, 255))
        # Center tall crystal + two side crystals
        dr.polygon([(16, 5), (21, 13), (19, 24), (13, 24), (11, 13)], fill=(122, 224, 255, 255), outline=INK)
        dr.polygon([(16, 6), (19, 13), (16, 22), (13, 13)], fill=(224, 252, 255, 255))
        dr.polygon([(8, 12), (12, 17), (11, 24), (7, 22)], fill=(96, 198, 248, 255), outline=INK)
        dr.polygon([(24, 12), (25, 22), (21, 24), (20, 17)], fill=(96, 198, 248, 255), outline=INK)
    elif kind == "thundara":
        # Crisp 16-bit jagged Thunder bolt inside purple-indigo orb
        dr.ellipse([2, 2, 29, 29], fill=(54, 34, 108, 255), outline=(228, 214, 255, 255), width=2)
        dr.ellipse([4, 4, 27, 27], fill=(78, 48, 148, 255))
        dr.polygon([(19, 5), (10, 16), (16, 16), (12, 27), (23, 14), (17, 14)], fill=(255, 224, 72, 255), outline=INK)
        dr.line([(17, 8), (13, 15)], fill=(255, 252, 214, 255), width=1)
        dr.line([(19, 16), (14, 24)], fill=(255, 252, 214, 255), width=1)
    elif kind == "soulbreak":
        # Oversized Soul Break Meteor orb (40x40)
        dr.ellipse([1, 1, size - 2, size - 2], fill=(42, 24, 58, 255), outline=(255, 220, 112, 255), width=2)
        dr.ellipse([4, 4, size - 5, size - 5], fill=(82, 30, 56, 255), outline=(255, 164, 56, 255))
        # Streaking fiery meteor + impact burst!
        dr.polygon([(7, 7), (21, 12), (28, 26), (16, 24), (11, 16)], fill=(238, 86, 28, 255), outline=INK)
        dr.polygon([(10, 10), (22, 16), (26, 25), (18, 23)], fill=(255, 184, 52, 255))
        dr.ellipse([19, 18, 31, 30], fill=(255, 232, 112, 255), outline=(212, 54, 24, 255))
        dr.ellipse([22, 21, 28, 27], fill=(255, 252, 232, 255))
    return im


def extract_pixelfx_frost_burst() -> Image.Image:
    """Extract the peak crystal eruption frame (#20) from pixelfx ice/frost-nova contact sheet with clean alpha."""
    sheet = Image.open(r"E:\t3\tools\pixelfx\records\ice\frost-nova\contact.png").convert("RGBA")
    # Frame 20 is top row, 4th tile (col=3, row=0) in 5-col layout!
    w, h = sheet.size
    col_w = w // 5
    # Crop just the central frost crystal burst area (skipping header label & brick floor)
    crop = sheet.crop((col_w * 3 + 24, 46, col_w * 4 - 24, 220))
    # Convert dark purple/navy background (#14111e) to clean additive-style alpha!
    px = crop.load()
    cw, ch = crop.size
    for y in range(ch):
        for x in range(cw):
            r, g, b, _ = px[x, y]
            # Remove dark background & stock gray figure pixels in center if needed; keep bright cyan/white ice crystals!
            lum = max(r, g, b)
            sat = max(r, g, b) - min(r, g, b)
            if lum < 48 or (sat < 18 and lum < 170):
                px[x, y] = (0, 0, 0, 0)
            else:
                alpha = int(clamp((lum - 45) * 1.5, 0, 255))
                px[x, y] = (r, g, b, alpha)
    bbox = crop.getbbox()
    if bbox:
        crop = crop.crop(bbox)
    return crop


def draw_pixel_text(dr, x, y, text, fill=(255, 255, 255, 255), outline=(10, 12, 24, 255), font=None, anchor="la"):
    for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
        dr.text((x + ox, y + oy), text, fill=outline, font=font, anchor=anchor)
    dr.text((x, y), text, fill=fill, font=font, anchor=anchor)


def build_neon_battle_mockup(boss_im, bg_im):
    """Build exact 540x960 (2x crisp pixel) vertical 9:16 FFRK Battle Screen Mockup."""
    # Scale 270x480 native pixel arena -> 540x960 crisp nearest-neighbor!
    W, H = 540, 960
    canvas = bg_im.resize((W, H), Image.Resampling.NEAREST).convert("RGBA")
    dr = ImageDraw.Draw(canvas)

    # Load crisp bold system pixel/clean fonts
    try:
        f_title = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 20)
        f_med = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 16)
        f_sm = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 13)
        f_dmg = ImageFont.truetype("C:/Windows/Fonts/impact.ttf", 34)
        f_weak = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 18)
    except Exception:
        f_title = f_med = f_sm = f_dmg = f_weak = ImageFont.load_default()

    # Load our 4 crisp heroes (native ~45x60 -> scale 1.7x or 2x! At 540x960, 2x native ~90x120 is slightly large; 1.5x or ~82px matches FFRK vertical spacing!)
    # Better: keep strict INTEGER pixel ratio by drawing sprites onto 270x480 native buffer OR clean 2x integer pixel scale!
    # Wait: let's check native heights: hero_alden is 45x61; at 270x480, 61px is 12.7% of height -> 4 heroes * 61 = 244px fits cleanly in y=130..360!
    # Wait: 4 heroes at 1.4x on 540x960 vs crisp native 1x on 270x480 scaled 2x -> ON 270x480:
    # Let's place heroes at ~46px tall on 270x480 (exact 2x = 92px on 540x960!) OR keep exact native heroes at 1.5x?
    # NEVER non-integer scale pixel art! Let's render ALL sprites on a true 270x480 native canvas first, then 2x nearest-neighbor to 540x960 so EVERY SINGLE PIXEL across background, boss, heroes, and VFX is 100% locked to ONE unified 2x2 pixel grid!!
    native = bg_im.convert("RGBA")
    ndr = ImageDraw.Draw(native)

    # Helper to cleanly pixel-snap a sprite to native FFRK proportion if needed
    def load_hero(fname):
        return Image.open(os.path.join(SPRITES_DIR, fname)).convert("RGBA")

    alden = load_hero("hero_alden.png")
    sera = load_hero("hero_sera.png")
    kael = load_hero("hero_kael.png")
    lyra = load_hero("hero_lyra.png")

    # Boss on LEFT middle of tall arena (exact 1:1 native pixel grid! 120x104 -> ~116x100 sits commandingly on left!)
    bx, by = 14, 174
    # Boss soft ground shadow oval
    sh = Image.new("RGBA", native.size, (0, 0, 0, 0))
    sdr = ImageDraw.Draw(sh)
    sdr.ellipse([bx + 8, by + boss_im.height - 10, bx + boss_im.width - 14, by + boss_im.height + 5], fill=(8, 10, 22, 150))

    # 4 Heroes stacked vertically on RIGHT side (authentic FFRK staggered Front/Back Row!)
    # Vertical space from y=118 to y=338 (220px for 4 heroes -> ~54px per lane, plenty of breathing room!)
    # Heroes are ~56-63px tall -> let's give generous vertical lanes y_feet = 166, 226, 286, 344!
    hero_slots = [
        ("Alden", alden, 198, 162, 0.92, 0.72, False, True),   # Front Row, SB Ready Aura!
        ("Sera",  sera,  228, 218, 0.84, 1.00, True,  False),  # Back Row, ACTIVE TURN (yellow ring)!
        ("Kael",  kael,  192, 276, 0.78, 0.86, False, True),   # Front Row, SB Ready Aura!
        ("Lyra",  lyra,  230, 332, 0.96, 0.48, False, False),  # Back Row
    ]

    for name, sp, hx, hy, hp_r, atb_r, is_active, sb_ready in hero_slots:
        # Ground shadow
        sdr.ellipse([hx - 15, hy - 4, hx + 15, hy + 4], fill=(8, 10, 22, 150))
        # Iconic FFRK Active Turn glowing yellow oval under feet!
        if is_active:
            sdr.ellipse([hx - 23, hy - 8, hx + 23, hy + 6], fill=(255, 224, 62, 145), outline=(255, 248, 172, 235))
            sdr.ellipse([hx - 17, hy - 5, hx + 17, hy + 4], fill=(255, 242, 118, 175))
        # Iconic FFRK Blue Soul Break Ready Aura behind hero!
        if sb_ready:
            for r_i, alpha in ((22, 60), (17, 105), (12, 145)):
                sdr.ellipse([hx - r_i, hy - sp.height + 4 - r_i // 3, hx + r_i, hy + 2], fill=(48, 168, 255, alpha))
                # Rising flame wisps
                sdr.polygon([(hx - r_i + 4, hy - sp.height // 2), (hx, hy - sp.height - 8), (hx + r_i - 4, hy - sp.height // 2)], fill=(122, 222, 255, alpha))

    native = Image.alpha_composite(native, sh)
    ndr = ImageDraw.Draw(native)

    # Paste Boss
    native.paste(boss_im, (bx, by), boss_im)

    # Composite REAL pixelfx Frost Nova pixel burst right over Ignis Rex!
    frost = extract_pixelfx_frost_burst()
    # Resize frost burst slightly to fit boss cleanly on native grid
    fw = 104
    fh = int(round(frost.height * (fw / float(frost.width))))
    frost_s = frost.resize((fw, fh), Image.Resampling.NEAREST)
    native.alpha_composite(frost_s, (bx + 14, by + 34))

    # Boss HP bar right under Ignis Rex's boots (authentic FFRK style!)
    bhp_x, bhp_y, bhp_w = bx + 14, by + boss_im.height + 6, 86
    ndr.rectangle([bhp_x - 1, bhp_y - 1, bhp_x + bhp_w + 1, bhp_y + 5], fill=(12, 14, 24, 255), outline=(196, 208, 234, 255))
    ndr.rectangle([bhp_x, bhp_y, bhp_x + int(bhp_w * 0.56), bhp_y + 4], fill=(228, 72, 54, 255))
    ndr.line([(bhp_x, bhp_y), (bhp_x + int(bhp_w * 0.56), bhp_y)], fill=(255, 162, 118, 255))

    # Paste 4 Heroes + their classic FFRK underfoot HP + ATB bars!
    for name, sp, hx, hy, hp_r, atb_r, is_active, sb_ready in hero_slots:
        native.paste(sp, (hx - sp.width // 2, hy - sp.height), sp)
        # Mini HP bar (bright cobalt-cyan) + ATB bar (orange -> bright white when full!) right under feet
        bw = 34
        bx0 = hx - bw // 2
        by0 = hy + 3
        # HP bar
        ndr.rectangle([bx0 - 1, by0 - 1, bx0 + bw + 1, by0 + 3], fill=(12, 16, 30, 255), outline=(170, 192, 228, 255))
        ndr.rectangle([bx0, by0, bx0 + int(bw * hp_r), by0 + 2], fill=(54, 178, 248, 255))
        ndr.line([(bx0, by0), (bx0 + int(bw * hp_r), by0)], fill=(166, 234, 255, 255))
        # ATB bar directly below
        ay0 = by0 + 5
        ndr.rectangle([bx0 - 1, ay0 - 1, bx0 + bw + 1, ay0 + 3], fill=(16, 14, 26, 255), outline=(170, 192, 228, 255))
        atb_col = (248, 248, 255, 255) if atb_r >= 0.99 else (244, 152, 46, 255)
        atb_hi = (255, 255, 255, 255) if atb_r >= 0.99 else (255, 214, 112, 255)
        ndr.rectangle([bx0, ay0, bx0 + int(bw * atb_r), ay0 + 2], fill=atb_col)
        ndr.line([(bx0, ay0), (bx0 + int(bw * atb_r), ay0)], fill=atb_hi)

    # Upscale unified pixel stage 2x nearest-neighbor -> 540x960!
    canvas = native.resize((W, H), Image.Resampling.NEAREST).convert("RGBA")
    dr = ImageDraw.Draw(canvas)

    # Floating crisp damage number + WEAKNESS popup over Boss (authentic FFRK pop!)
    draw_pixel_text(dr, 152, 434, "WEAKNESS!", fill=(126, 238, 255, 255), font=f_weak, anchor="mm")
    draw_pixel_text(dr, 152, 468, "4820", fill=(255, 238, 128, 255), font=f_dmg, anchor="mm")

    # Tiny "HP" micro-tags next to each hero bar (like real FFRK!)
    for name, sp, hx, hy, hp_r, atb_r, is_active, sb_ready in hero_slots:
        draw_pixel_text(dr, (hx - 17) * 2 - 4, (hy + 4) * 2, "HP", fill=(182, 224, 255, 255), font=f_sm, anchor="rm")

    # ==========================================================
    # TOP FFRK CLASSIC COBALT-SILVER BATTLE HEADER BAR
    # ==========================================================
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    odr = ImageDraw.Draw(overlay)
    # Top loot/round strip
    odr.rectangle([0, 0, W, 34], fill=(10, 18, 44, 195))
    # Main translucent cobalt action banner ("Blizzara")
    odr.rounded_rectangle([14, 24, W - 14, 62], radius=8, fill=(18, 44, 122, 215), outline=(172, 206, 255, 240), width=2)
    odr.line([(20, 26), (W - 20, 26)], fill=(120, 178, 255, 180), width=2)
    # Circular Pause button on top right
    odr.ellipse([W - 64, 10, W - 10, 64], fill=(22, 54, 148, 235), outline=(196, 224, 255, 255), width=3)
    odr.rectangle([W - 45, 24, W - 39, 50], fill=(224, 240, 255, 255))
    odr.rectangle([W - 34, 24, W - 28, 50], fill=(224, 240, 255, 255))
    canvas = Image.alpha_composite(canvas, overlay)
    dr = ImageDraw.Draw(canvas)

    # Top-left Round & Orb counters
    draw_pixel_text(dr, 22, 13, "ROUND 3/3  •  IGNIS REX", fill=(232, 242, 255, 255), font=f_sm, anchor="lm")
    draw_pixel_text(dr, W // 2, 43, "Blizzara", fill=(255, 255, 255, 255), font=f_title, anchor="mm")

    # ==========================================================
    # BOTTOM FFRK CONTROL DECK (AUTO, SKIP, SOUL BREAK BAR, 5 BUTTONS!)
    # ==========================================================
    hud = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hdr = ImageDraw.Draw(hud)

    # Soft dark cobalt bottom command panel gradient
    for y in range(748, H):
        a = int(lerp(20, 238, clamp((y - 748) / 72.0, 0.0, 1.0)))
        hdr.line([(0, y), (W, y)], fill=(10, 22, 58, a))

    # AUTO double-chevron button (left, y=696..750)
    hdr.polygon([(22, 696), (72, 723), (22, 750)], fill=(20, 56, 156, 235), outline=(196, 224, 255, 255))
    hdr.polygon([(56, 700), (96, 723), (56, 746)], fill=(28, 72, 186, 235), outline=(196, 224, 255, 255))
    # SKIP curved-style arrow button (right, y=696..750)
    hdr.polygon([(W - 98, 723), (W - 56, 696), (W - 56, 710), (W - 22, 710), (W - 22, 736), (W - 56, 736), (W - 56, 750)], fill=(24, 62, 170, 235), outline=(196, 224, 255, 255))

    # Active Hero Name + 3-Segment Soul Break Bar (y=772..790)
    sb_x0, sb_y0, sb_w, sb_h = 152, 772, 362, 18
    hdr.rounded_rectangle([sb_x0 - 2, sb_y0 - 2, sb_x0 + sb_w + 2, sb_y0 + sb_h + 2], radius=6, fill=(14, 18, 36, 240), outline=(196, 214, 244, 255), width=2)
    # 2 blue segments + 1 glowing amber-gold ready segment!
    seg_w = sb_w // 3
    hdr.rectangle([sb_x0 + 1, sb_y0 + 1, sb_x0 + seg_w - 2, sb_y0 + sb_h - 1], fill=(48, 128, 242, 255))
    hdr.rectangle([sb_x0 + seg_w + 1, sb_y0 + 1, sb_x0 + seg_w * 2 - 2, sb_y0 + sb_h - 1], fill=(58, 158, 255, 255))
    hdr.rectangle([sb_x0 + seg_w * 2 + 1, sb_y0 + 1, sb_x0 + int(seg_w * 2.88), sb_y0 + sb_h - 1], fill=(252, 206, 62, 255))
    # Top specular highlight on SB bar + dividers
    hdr.line([(sb_x0 + 2, sb_y0 + 3), (sb_x0 + int(seg_w * 2.86), sb_y0 + 3)], fill=(255, 255, 255, 140), width=2)
    for k in (1, 2):
        hdr.line([(sb_x0 + seg_w * k, sb_y0), (sb_x0 + seg_w * k, sb_y0 + sb_h)], fill=(12, 16, 32, 255), width=2)
    # Iconic FFRK threshold chevron pointer above SB bar!
    px_tri = sb_x0 + seg_w * 2
    hdr.polygon([(px_tri - 8, sb_y0 - 12), (px_tri + 8, sb_y0 - 12), (px_tri, sb_y0 - 4)], fill=(235, 244, 255, 255), outline=(14, 22, 52, 255))

    canvas = Image.alpha_composite(canvas, hud)
    dr = ImageDraw.Draw(canvas)

    draw_pixel_text(dr, 54, 723, "AUTO", fill=(242, 248, 255, 255), font=f_sm, anchor="mm")
    draw_pixel_text(dr, W - 52, 723, "SKIP", fill=(242, 248, 255, 255), font=f_sm, anchor="mm")
    draw_pixel_text(dr, 24, 781, "Sera", fill=(248, 250, 255, 255), font=f_title, anchor="lm")

    # Small Hero Portrait chip next to Sera's name!
    p_sera = Image.open(os.path.join(SPRITES_DIR, "portrait_sera.png")).resize((42, 42), Image.Resampling.NEAREST).convert("RGBA")
    dr.rectangle([94, 756, 140, 802], fill=(16, 22, 44, 255), outline=(212, 228, 255, 255), width=2)
    canvas.paste(p_sera, (96, 758), p_sera)

    # Bottom 5 Command Buttons (crisp integer-scaled pixel icons!)
    cmds = [
        ("attack",    "Attack",   "∞",  54,  876, 76),
        ("defend",    "Defend",   "∞",  152, 876, 76),
        ("blizzara",  "Blizzara", "4",  250, 876, 76),
        ("thundara",  "Thundara", "4",  348, 876, 76),
        ("soulbreak", "Meteor",   "SB", 464, 870, 96),
    ]
    for kind, label, uses, cx, cy, sz in cmds:
        raw_sz = 40 if kind == "soulbreak" else 32
        ico = draw_pixel_icon(kind, raw_sz).resize((sz, sz), Image.Resampling.NEAREST)
        canvas.alpha_composite(ico, (cx - sz // 2, cy - sz // 2))
        # Uses badge at top
        badge_col = (255, 222, 92, 255) if kind == "soulbreak" else (240, 246, 255, 255)
        draw_pixel_text(dr, cx, cy - sz // 2 - 4, uses, fill=badge_col, font=f_med, anchor="mm")
        # Label underneath
        draw_pixel_text(dr, cx, 938, label, fill=(236, 244, 255, 255), font=f_sm, anchor="mm")

    out_path = os.path.join(NEON_DIR, "neon_battle_mockup.png")
    canvas.convert("RGB").save(out_path)
    print(f"Saved {out_path} ({canvas.size})")
    return out_path


def build_neon_sprite_sheet(boss_im):
    """Build Neon's crisp dark-slate Sprite Sheet showcasing ALL 4 Heroes, 2 Minions, Final Boss, 4 Portraits & 5 Icons."""
    W, H = 1280, 620
    sheet = Image.new("RGBA", (W, H), (16, 18, 30, 255))
    dr = ImageDraw.Draw(sheet)
    try:
        f_h = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 18)
        f_sm = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", 13)
    except Exception:
        f_h = f_sm = ImageFont.load_default()

    dr.rectangle([16, 16, W - 16, H - 16], fill=(22, 25, 40, 255), outline=(56, 64, 96, 255), width=2)
    draw_pixel_text(dr, 32, 36, "NEON PIXEL ART PACK  —  4 HEROES, 2 MINIONS, FINAL BOSS, PORTRAITS & COMMAND ICONS", fill=(236, 242, 255, 255), font=f_h, anchor="lm")

    # Boss on left (3x integer zoom)
    b3 = boss_im.resize((boss_im.width * 3, boss_im.height * 3), Image.Resampling.NEAREST)
    sheet.alpha_composite(b3, (36, 408 - b3.height))
    draw_pixel_text(dr, 36 + b3.width // 2, 434, f"IGNIS REX (Round 3 Boss)  {boss_im.width}x{boss_im.height}", fill=(255, 210, 128, 255), font=f_sm, anchor="mm")

    # Top-right row: 4 Heroes + 2 Minions (ALL 6 sprites clearly spaced!)
    sprites_top = [
        ("Alden",        "hero_alden.png",     2),
        ("Sera",         "hero_sera.png",      2),
        ("Kael",         "hero_kael.png",      2),
        ("Lyra",         "hero_lyra.png",      2),
        ("Cinder Imp",   "enemy_imp.png",      2),
        ("Sentinel",     "enemy_sentinel.png", 2),
    ]
    x = 420
    for label, fname, sc in sprites_top:
        im = Image.open(os.path.join(SPRITES_DIR, fname)).convert("RGBA")
        s = im.resize((im.width * sc, im.height * sc), Image.Resampling.NEAREST)
        sheet.alpha_composite(s, (x, 248 - s.height))
        draw_pixel_text(dr, x + s.width // 2, 268, label, fill=(220, 230, 248, 255), font=f_sm, anchor="mm")
        draw_pixel_text(dr, x + s.width // 2, 286, f"{im.width}x{im.height}", fill=(138, 152, 184, 255), font=f_sm, anchor="mm")
        x += max(s.width, 92) + 18

    # Bottom-right row: 4 Hero Soul Break Portraits (2x = 128x128)
    ports = [
        ("Alden Cut-In", "portrait_alden.png"),
        ("Sera Cut-In",  "portrait_sera.png"),
        ("Kael Cut-In",  "portrait_kael.png"),
        ("Lyra Cut-In",  "portrait_lyra.png"),
    ]
    px_x = 420
    for label, fname in ports:
        im = Image.open(os.path.join(SPRITES_DIR, fname)).resize((128, 128), Image.Resampling.NEAREST).convert("RGBA")
        dr.rectangle([px_x - 2, 344, px_x + 130, 476], outline=(98, 118, 168, 255), width=2)
        sheet.alpha_composite(im, (px_x, 346))
        draw_pixel_text(dr, px_x + 64, 496, label, fill=(214, 224, 244, 255), font=f_sm, anchor="mm")
        px_x += 164

    # Bottom-left under Boss: 5 custom pixel ability icons at 2x
    ix = 42
    for kind in ("attack", "defend", "blizzara", "thundara", "soulbreak"):
        rs = 40 if kind == "soulbreak" else 32
        ic = draw_pixel_icon(kind, rs).resize((56, 56), Image.Resampling.NEAREST)
        sheet.alpha_composite(ic, (ix, 488))
        ix += 68
    draw_pixel_text(dr, 212, 566, "Custom 16-bit Pixel Command Icons", fill=(162, 178, 214, 255), font=f_sm, anchor="mm")

    out_path = os.path.join(NEON_DIR, "neon_sprite_sheet.png")
    sheet.convert("RGB").save(out_path)
    print(f"Saved {out_path} ({sheet.size})")
    return out_path


if __name__ == "__main__":
    boss = paint_ignis_rex_final()
    bg = paint_vertical_ffrk_arena()
    build_neon_battle_mockup(boss, bg)
    build_neon_sprite_sheet(boss)
