"""python3 -m pip install resvg-py"""
from pathlib import Path
from resvg_py import svg_to_bytes

art = Path(__file__).resolve().parent
icons = art.parent / "extension" / "icons"
icons.mkdir(exist_ok=True)
for size in (16, 32, 48, 128, 1024):
    target = art / "icon-1024.png" if size == 1024 else icons / f"icon{size}.png"
    target.write_bytes(svg_to_bytes(svg_path=str(art / "icon.svg"), width=size, height=size))

# iOS が角を丸めるので、アプリアイコンは背景を端まで塗る。
app = art.parent / "iPhone/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png"
square = (art / "icon.svg").read_text().replace('rx="226"', 'rx="0"')
app.write_bytes(svg_to_bytes(svg_string=square))

summary = art.parent / "summary" / "icons"
summary.mkdir(exist_ok=True)
for size in (16, 32, 48, 128):
    (summary / f"icon{size}.png").write_bytes(
        svg_to_bytes(svg_path=str(art / "summary.svg"), width=size, height=size)
    )
