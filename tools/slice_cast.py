"""Build the eight additional atlases from the GEF FIGHTING 0.25x PNG exports.
Run python -B tools/slice_cast.py [fighter ...] from the repository root.
Cuts in 1150-unit sheet coordinates separate adjacent poses and keep detached
particles with their caster. Trailing mock opponents are deliberately omitted.
"""
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from slice_sprites import OUT, ROOT, pack
from make_faces import make_face

SHEETS = Path(ROOT) / 'sheets'
# Each line ends with the right edge of the last usable frame.
LAYOUT = {
    'catering': ('Кейтеринг', [60,155,248,335,427,519,610,700,795,885,980,1100], """
65 130 195 260 334
60 120 180 231 286 340
60 115 165 220
63 117 180
65 124 170 250
65 118 170 230
70 116 176 246 340
70 130 190 259 340 377 420 500
70 122 182 254 354 485
62 115 170 225 278 338 395
60 119 185 247 310
60 117 197 310"""),
    'client': ('Клиент', [65,155,248,338,430,516,639,721,866,952,1047,1140], """
65 130 195 260 330 395
60 120 175 230 281 340
60 117 170 230
63 114 177
60 109 149 224
64 116 168 222
62 115 165 230 310 365 434
65 117 168 258 363 515
65 113 170 225
62 115 163 217 270
61 119 171 229 280
60 112 168 245"""),
    'creator': ('Креатор', [57,139,220,294,374,451,533,608,765,845,921,1010], """
57 112 170 225 285
52 106 156 207 256 310
52 99 143 193
51 96 155
52 109 155 235
54 99 148 200
54 105 170 251
60 106 240
50 96 150 206
55 99 142 186 232 290
52 97 143 192 245
54 102 149 201 275"""),
    'tech': ('Техдир', [65,155,249,337,430,520,612,697,871,962,1053,1140], """
65 130 195 260 330 395
60 120 175 230 280 340
61 116 169 225
62 115 180
65 122 165 235
64 115 168 225
61 115 162 215 301 360
63 114 184 252 330 443
61 114 165 215 263
65 114 166 216 280
60 114 166 219 275
54 110 164 226 311"""),
    'helper': ('Хелпер', [65,155,249,337,430,519,610,708,865,961,1055,1140], """
65 130 195 260 330 395
60 120 180 236 286 345
62 117 167 226
63 114 180
65 129 174 255
63 115 168 226
65 116 168 232 336 450
63 126 191 265 345 480
60 125 302 365 481 697
61 113 160 211 265 325
63 118 170 221 275
63 117 169 236.5 330"""),
    'host': ('Ведущий', [62,146,232,314,400,488,574,670,895,974,1062,1145], """
62 110 160 220 281 345
60 120 176 226 274 330
58 106 154 215
56 105 165
60 108 153 220
58 105 152 215
57 108 157 203 275
56 105 155 220 295 410
55 103 155 213
58 105 157 202 252 300 360
57 108 156 210 275
57 111 167 233 325"""),
    'director': ('Режиссёр', [66,156,246,336,430,523,608,707,794,887,976,1080], """
65 130 195 260 330 395
60 120 193 247 299 355
61 114 165 225
61 111 180 240 299
61 115 164 221 285
62 113 164 225
62 119 205 312 427
62 121 190 252 400
63 115 165 217 266 330
62 113 165 215 275
61 118 168 220 275
62 121 187 264 365"""),
    'boss': ('Босс', [65,201,345,480,615,770,910,1120], """
57 118
123
117 242 359 486
114 214 302 410
117 213 312 414 539
115 212 305 463 681
117 213 336 525 790
114 239 440"""),
}


def isolate(cell):
    # Section borders are faint grey lines. Find the artwork before keying
    # the background, so the lines can't affect the anchor or frame size.
    rgb = np.asarray(cell.convert('RGB')).astype(np.int16)
    ink = (np.ptp(rgb, axis=2) > 6) | (rgb.max(axis=2) > 65) | (rgb.max(axis=2) < 21)
    ys, xs = np.where(ink)
    x, y = max(0, xs.min()-3), max(0, ys.min()-3)
    rgb = rgb[y:ys.max()+4, x:xs.max()+4].astype(np.float32)
    bg = (np.ptp(rgb, axis=2) <= 2) & (np.abs(rgb - 35).max(axis=2) <= 8)
    labels, _ = ndimage.label(bg)
    remove = np.bincount(labels.ravel()) > 160
    remove[np.r_[labels[0], labels[-1], labels[:, 0], labels[:, -1]]] = True
    remove[0] = False
    clear = remove[labels]
    edge = ndimage.binary_dilation(clear, iterations=2)
    a = np.where(edge, np.clip(np.abs(rgb - 35).max(axis=2)/47, 0, 1), 1)
    a[clear] = 0
    # Faint panel outlines can sit far from the character. Keep translucent
    # edges only on components with a solid core (even corners can glint).
    parts, count = ndimage.label(a > 0)
    solid = np.bincount(parts[a > .65], minlength=count+1) >= 5
    a[~solid[parts]] = 0
    art = (rgb - (1 - a[..., None])*35) / np.maximum(a[..., None], .01)
    image = Image.fromarray(np.dstack((art.clip(0, 255), 255*a)).astype('uint8'))
    return image.crop(image.getbbox())


def build(key):
    title, cuts, lines = LAYOUT[key]
    source, = SHEETS.glob(title + '*.png')
    sheet = Image.open(source)
    unit = sheet.height / 1150
    out = Path(OUT) / key
    out.mkdir(exist_ok=True)
    portraits, rows, images = [], [], []
    y0 = 5
    for r, (line, y1) in enumerate(zip(lines.strip().splitlines(), cuts, strict=True)):
        x0 = 6
        row = []
        for i, x1 in enumerate(map(float, line.split())):
            frame = isolate(sheet.crop(tuple(round(v*unit) for v in (x0, y0, x1, y1))))
            x0 = x1
            if r == 0:
                name = f'portrait-{i}.webp'
                frame.save(out/name, quality=94)
                make_face(out/name, out/f'face-{i}.webp')
                portraits.append(name)
                continue
            if r == 1 and i == 0:
                scale = (506 if key == 'boss' else 390) / frame.height
                stance = frame.width * scale
            w, h = round(frame.width*scale), round(frame.height*scale)
            frame = frame.resize((w, h), Image.LANCZOS)
            ax, ay = w/2, h
            # Wide attacks have a body on the left and effects on the right.
            if r in (3, 4, 6, 7, 8) or (key == 'boss' and r in (2, 5)):
                ax = min(ax, stance * .55)
                if h > (535 if key == 'boss' else 416) and not (key == 'client' and r == 8):
                    ay = round((h + (506 if key == 'boss' else 390))/2)
            if key == 'boss' and (r, i) == (5, 4):
                ay = h - 92
            if key == 'boss' and r == 7:
                ay = h
            row.append(dict(w=w, h=h, ax=round(ax, 1), ay=ay))
            images.append(frame)
        if row:
            rows.append(row)
        y0 = y1
    w, h, positions = pack(images)
    atlas = Image.new('RGBA', (w, h))
    for frame, meta, pos in zip(images, (m for row in rows for m in row), positions, strict=True):
        atlas.paste(frame, pos)
        meta.update(x=pos[0], y=pos[1])
    atlas.save(out/'atlas.webp', quality=91)
    data = dict(source='sheets/'+source.name, image='atlas.webp', portraits=portraits, rows=rows)
    (out/'atlas.json').write_text(json.dumps(data, indent=1, ensure_ascii=False)+'\n', encoding='utf8')
    print(key, atlas.size, [len(row) for row in rows], flush=True)


if __name__ == '__main__':
    for fighter in sys.argv[1:] or LAYOUT:
        build(fighter)
