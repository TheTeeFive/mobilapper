"""Lager app-ikoner (SVG + PNG) for en app.

Bruk:  python3 verktoy/lag-ikoner.py apps/<appnavn> "#2563eb" H
       (mappe, bakgrunnsfarge, 1-2 bokstaver)
Krever Pillow:  pip install pillow
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONTER = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
]


def font(storrelse):
    for sti in FONTER:
        if Path(sti).exists():
            return ImageFont.truetype(sti, storrelse)
    return ImageFont.load_default(storrelse)


def tegn(storrelse, farge, tekst, avrundet=True):
    bilde = Image.new("RGBA", (storrelse, storrelse), (0, 0, 0, 0))
    d = ImageDraw.Draw(bilde)
    if avrundet:
        d.rounded_rectangle([0, 0, storrelse - 1, storrelse - 1], radius=int(storrelse * 0.22), fill=farge)
    else:
        d.rectangle([0, 0, storrelse, storrelse], fill=farge)
    f = font(int(storrelse * (0.5 if len(tekst) == 1 else 0.38)))
    d.text((storrelse / 2, storrelse / 2), tekst, font=f, fill="white", anchor="mm")
    return bilde


def main():
    mappe, farge, tekst = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    tegn(512, farge, tekst).save(mappe / "ikon-512.png")
    tegn(192, farge, tekst).save(mappe / "ikon-192.png")
    # iPhone runder hjørnene selv, så her fyller vi hele flaten.
    tegn(180, farge, tekst, avrundet=False).convert("RGB").save(mappe / "apple-touch-icon.png")
    storrelse = 230 if len(tekst) == 1 else 180
    (mappe / "ikon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
        f'<rect width="512" height="512" rx="112" fill="{farge}"/>'
        f'<text x="256" y="256" fill="#fff" font-family="system-ui,Arial,sans-serif" font-weight="700" '
        f'font-size="{storrelse}" text-anchor="middle" dominant-baseline="central">{tekst}</text></svg>\n'
    )
    print(f"Ikoner laget i {mappe}")


if __name__ == "__main__":
    main()
