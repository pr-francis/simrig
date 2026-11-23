"""Prepare the home-page car: strip trademark logos, then compress for the web.

Source: "Car Concept" from the Khronos glTF Sample Assets (CC-BY 4.0, Eric Chadwick,
Darmstadt Graphics Group). The licence excludes the Khronos and 3D Commerce logos, so
this script removes them before the model ships:
  - the Khronos logo texture is dropped from every emissive slot (those parts sampled
    black anyway) and the licence plate gets a SimRig plate instead;
  - the tyre sidewall loses its colour texture (logos on a flat dark grey) and the two
    logos are flattened out of the sidewall normal map.
Then glTF Transform runs the plan's optimize command (meshopt geometry, WebP textures,
2048 px max). Palette merging and instancing are switched off so the paint materials
keep their names for the colour swatches.

Usage (from the repo root, needs Python with Pillow, and Node for npx):
    python scripts/prep_car.py path/to/CarConcept.glb frontend/public/models/car.glb
Then generate the typed component:
    npx gltfjsx@6.5.3 frontend/public/models/car.glb --types --output frontend/src/scenes/models/CarModel.tsx
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

GLTF_TRANSFORM = ["npx", "--yes", "@gltf-transform/cli@4.5.1"]
SAIRA = Path(__file__).resolve().parent.parent / (
    "frontend/node_modules/@fontsource-variable/saira/files/saira-latin-wdth-normal.woff2"
)
FLAT_NORMAL = (128, 128, 255)


def run(cmd: list[str]) -> None:
    print("$", " ".join(cmd))
    subprocess.run(cmd, check=True)


def srgb_to_linear(channel: int) -> float:
    c = channel / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_plate(size: tuple[int, int]) -> Image.Image:
    """A dark plate reading SIMRIG, sized like the logo texture it replaces."""
    width, height = size
    plate = Image.new("RGB", size, (13, 15, 18))
    draw = ImageDraw.Draw(plate)
    draw.rectangle([0, 0, int(width * 0.035), height], fill=(225, 6, 0))
    font = ImageFont.truetype(str(SAIRA), int(height * 0.62))
    font.set_variation_by_axes([800, 62])  # weight, width
    text = "SIMRIG"
    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    x = (width - (right - left)) / 2 - left + width * 0.02
    y = (height - (bottom - top)) / 2 - top
    draw.text((x, y), text, font=font, fill=(242, 242, 238))
    return plate


def annulus_sector_mask(size: tuple[int, int], r_in: float, r_out: float, spans: list[tuple[float, float]]):
    """White where r_in <= r <= r_out inside the given angle spans (degrees, clockwise from 3 o'clock)."""
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    cx, cy = (size[0] - 1) / 2, (size[1] - 1) / 2
    for start, end in spans:
        draw.pieslice([cx - r_out, cy - r_out, cx + r_out, cy + r_out], start, end, fill=255)
        draw.pieslice([cx - r_in, cy - r_in, cx + r_in, cy + r_in], start, end, fill=0)
    return mask


def clean(gltf_dir: Path) -> None:
    gltf_path = gltf_dir / "car.gltf"
    gltf = json.loads(gltf_path.read_text(encoding="utf-8"))
    materials = gltf["materials"]

    # Drop material variants; the variant-only materials become unused and are pruned.
    gltf["extensionsUsed"] = [e for e in gltf.get("extensionsUsed", []) if e != "KHR_materials_variants"]
    gltf.get("extensions", {}).pop("KHR_materials_variants", None)
    for mesh in gltf["meshes"]:
        for prim in mesh["primitives"]:
            prim.get("extensions", {}).pop("KHR_materials_variants", None)

    license_mat = next(m for m in materials if m.get("name") == "License")
    logo_tex = license_mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]
    for mat in materials:
        emissive = mat.get("emissiveTexture")
        if emissive and emissive["index"] == logo_tex:
            del mat["emissiveTexture"]
            mat.pop("emissiveFactor", None)
    logo_image = gltf_dir / gltf["images"][gltf["textures"][logo_tex]["source"]]["uri"]
    with Image.open(logo_image) as img:
        size = img.size
    make_plate(size).save(logo_image)

    tire = next(m for m in materials if m.get("name") == "Tireside")
    side_tex = tire["pbrMetallicRoughness"].pop("baseColorTexture")["index"]
    side_image = gltf_dir / gltf["images"][gltf["textures"][side_tex]["source"]]["uri"]
    with Image.open(side_image) as img:
        r, g, b = img.convert("RGB").getpixel((img.width // 2, img.height // 2))
    tire["pbrMetallicRoughness"]["baseColorFactor"] = [
        round(srgb_to_linear(r), 5),
        round(srgb_to_linear(g), 5),
        round(srgb_to_linear(b), 5),
        1,
    ]

    normal_image = gltf_dir / gltf["images"][gltf["textures"][tire["normalTexture"]["index"]]["source"]]["uri"]
    with Image.open(normal_image) as img:
        normal = img.convert("RGB")
    scale = normal.width / 1024  # spans were measured on the 1024 px map
    mask = annulus_sector_mask(
        normal.size,
        456 * scale,
        503 * scale,
        [(163, 197), (349, 360), (0, 11)],  # Khronos logo on the left, 3D Commerce on the right
    )
    normal.paste(FLAT_NORMAL, mask=mask)
    normal.save(normal_image)

    gltf_path.write_text(json.dumps(gltf), encoding="utf-8")


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    source, target = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        run([*GLTF_TRANSFORM, "copy", str(source), str(work / "car.gltf")])
        clean(work)
        target.parent.mkdir(parents=True, exist_ok=True)
        run(
            [
                *GLTF_TRANSFORM,
                "optimize",
                str(work / "car.gltf"),
                str(work / "car.opt.glb"),
                "--compress", "meshopt",
                "--texture-compress", "webp",
                "--texture-size", "2048",
                "--palette", "false",
                "--instance", "false",
            ]
        )
        shutil.copyfile(work / "car.opt.glb", target)
    print(f"Wrote {target} ({target.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
