"""
Extract each individual card from the 3 source template SVGs into its own
standalone SVG file. Each source template contains 3 cards (one large center,
two small left/right). Output is 9 files of the form `card-tN-{l|c|r}.svg`
plus a manifest JSON describing variant + size for each.

Run from the project root:
    python3 scripts/extract-cards.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src" / "assets"
SHADOW_PAD = 56  # outer drop shadow extends ~50px


def extract_top_level_groups(content: str) -> list[tuple[int, int, str]]:
    """Return [(start, end, text)] for each top-level `<g filter="url(#filterN_dd_...)">...</g>`."""
    groups: list[tuple[int, int, str]] = []
    pos = 0
    pat = re.compile(r'<g filter="url\(#filter\d+_dd_[\d_]+\)">')
    while True:
        m = pat.search(content, pos)
        if not m:
            break
        start = m.start()
        # Walk forward, balancing <g ...> and </g>.
        depth = 1
        i = m.end()
        while depth > 0 and i < len(content):
            next_open = content.find("<g", i)
            next_close = content.find("</g>", i)
            if next_close == -1:
                break
            if next_open != -1 and next_open < next_close:
                # Make sure it's a real <g (not e.g. <gradientStop>).
                if content[next_open : next_open + 3] in ("<g ", "<g>"):
                    depth += 1
                i = next_open + 2
            else:
                depth -= 1
                i = next_close + 4
        groups.append((start, i, content[start:i]))
        pos = i
    return groups


def parse_def_blocks(defs_xml: str) -> dict[str, str]:
    """Map id -> raw XML string for each <filter> / <clipPath> in the defs."""
    blocks: dict[str, str] = {}
    pat = re.compile(
        r'<(filter|clipPath)\s+id="([^"]+)"[^>]*>.*?</\1>', re.DOTALL
    )
    for m in pat.finditer(defs_xml):
        blocks[m.group(2)] = m.group(0)
    return blocks


def outer_rect_bbox(group_xml: str) -> tuple[float, float, float, float] | None:
    """
    Bbox of the white card rect (the path with shape-rendering=crispEdges).

    The path is a rounded rect of the form
        M{x1} {y1} C... {cx} {y_top} H{x_right_inset} C... {x2} {cy} V{y2} ...
    To recover the true outer corners we need the curve endpoints as well as
    the M/H/V coordinates. We extract every number from the path and take
    min/max — control points sit either on the rect edges or just barely
    inside, so this gives the correct bbox for plain rounded rects.
    """
    m = re.search(
        r'<path d="(M[^"]+)" fill="white"[^>]*shape-rendering="crispEdges"',
        group_xml,
    )
    if not m:
        return None
    d = m.group(1)
    # Tokenize: split on path commands, then read coordinate pairs.
    # We pair numbers consecutively as (x, y) starting from the M coord.
    # H takes a single x, V takes a single y, C takes 6 numbers (3 points).
    # Build a list of explicit corners by walking the commands.
    tokens = re.findall(r"([MLHVCSZ])|(-?\d+\.?\d*)", d)
    cmd = None
    cur_x = 0.0
    cur_y = 0.0
    pts: list[tuple[float, float]] = []
    nums: list[float] = []

    def consume(needed: int) -> bool:
        return len(nums) >= needed

    for letter, num in tokens:
        if letter:
            cmd = letter
            nums.clear()
            if cmd == "Z":
                continue
            continue
        if num == "":
            continue
        nums.append(float(num))
        if cmd == "M" and consume(2):
            cur_x, cur_y = nums[0], nums[1]
            pts.append((cur_x, cur_y))
            nums.clear()
            cmd = "L"
        elif cmd == "L" and consume(2):
            cur_x, cur_y = nums[0], nums[1]
            pts.append((cur_x, cur_y))
            nums.clear()
        elif cmd == "H" and consume(1):
            cur_x = nums[0]
            pts.append((cur_x, cur_y))
            nums.clear()
        elif cmd == "V" and consume(1):
            cur_y = nums[0]
            pts.append((cur_x, cur_y))
            nums.clear()
        elif cmd == "C" and consume(6):
            # Endpoint of the cubic curve is the last (x, y) pair.
            cur_x, cur_y = nums[4], nums[5]
            pts.append((cur_x, cur_y))
            nums.clear()
        elif cmd == "S" and consume(4):
            cur_x, cur_y = nums[2], nums[3]
            pts.append((cur_x, cur_y))
            nums.clear()
    if not pts:
        return None
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return (min(xs), min(ys), max(xs), max(ys))


def detect_variant(group_xml: str, defs_xml: str) -> str:
    """
    Identify which layout variant the card uses by counting how many distinct
    `<clipPath>` defs the card references in the source file's <defs>.

    Source-file structure (verified empirically against template-1/2/3):
      - square card → 2 clipPaths (outer card + single content area)
      - hero card   → 4 clipPaths (outer + image + 2 bottom bars)
      - grid4 card  → 9 clipPaths (outer + cells + sub-clips)
    """
    refs = set(re.findall(r"url\(#(clip\d+_[\d_]+)\)", group_xml))
    n = len(refs)
    if n <= 2:
        return "square"
    if n <= 6:
        return "hero"
    return "grid4"


def main() -> None:
    manifest: dict[str, dict] = {}
    for tmpl_idx in (1, 2, 3):
        src = ASSETS / f"template-{tmpl_idx}.svg"
        content = src.read_text()

        defs_match = re.search(r"<defs>(.*?)</defs>", content, re.DOTALL)
        def_blocks = parse_def_blocks(defs_match.group(1) if defs_match else "")

        groups = extract_top_level_groups(content)
        cards = []
        for _start, _end, gtext in groups:
            bbox = outer_rect_bbox(gtext)
            if bbox is None:
                continue
            cards.append({"text": gtext, "bbox": bbox})

        # Sort left → right by horizontal center
        cards.sort(key=lambda c: (c["bbox"][0] + c["bbox"][2]) / 2)
        positions = ["l", "c", "r"]

        for pos, card in zip(positions, cards):
            x1, y1, x2, y2 = card["bbox"]
            vb_x = x1 - SHADOW_PAD
            vb_y = y1 - SHADOW_PAD
            vb_w = (x2 - x1) + 2 * SHADOW_PAD
            vb_h = (y2 - y1) + 2 * SHADOW_PAD

            refs = set(re.findall(r"url\(#([^)]+)\)", card["text"]))
            # Defs referenced but not present in our def_blocks map are skipped silently.
            needed = "\n".join(def_blocks[r] for r in refs if r in def_blocks)

            variant = detect_variant(card["text"], defs_match.group(1) if defs_match else "")
            size = "large" if pos == "c" else "small"

            out = (
                f'<svg xmlns="http://www.w3.org/2000/svg" '
                f'width="{vb_w:.0f}" height="{vb_h:.0f}" '
                f'viewBox="{vb_x:.0f} {vb_y:.0f} {vb_w:.0f} {vb_h:.0f}" '
                f'fill="none">\n{card["text"]}\n<defs>\n{needed}\n</defs>\n</svg>\n'
            )
            out_name = f"card-t{tmpl_idx}-{pos}.svg"
            (ASSETS / out_name).write_text(out)
            manifest[out_name] = {
                "variant": variant,
                "size": size,
                "intrinsic_w": int(round(x2 - x1)),
                "intrinsic_h": int(round(y2 - y1)),
                "viewbox_w": int(round(vb_w)),
                "viewbox_h": int(round(vb_h)),
            }
            print(
                f"  wrote {out_name}  variant={variant}  size={size}  "
                f"intrinsic={int(x2-x1)}x{int(y2-y1)}"
            )

    (ASSETS / "cards-manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"\nwrote {ASSETS / 'cards-manifest.json'}")


if __name__ == "__main__":
    main()
