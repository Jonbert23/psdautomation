"""Make a seamless pattern tile from a flattened motif (flatten.py output: one path of M/C/Z absolute commands).

  python -I tile.py motif.svg out.svg [--size 0.46] [--rotate-alt]

Half-drop repeat: the motif in the centre of a square tile, and the same motif centred on each corner (each tile
shows a quarter; neighbouring tiles complete it), so the repeat has no seams.
"""
import re
import sys

S = 400.0


def main():
    a = sys.argv[1:]
    src, dst = a[0], a[1]
    size = float(a[a.index("--size") + 1]) if "--size" in a else 0.46
    s = open(src).read()
    vw, vh = [float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', s).groups()]
    d = re.search(r' d="([^"]+)"', s).group(1)
    k = size * S / max(vw, vh)
    toks = re.findall(r"[MCZ]|-?[\d.]+(?:e-?\d+)?", d)

    def place(cx, cy):
        out, nums = [], []
        for t in toks:
            if t in "MCZ":
                out.append(t)
            else:
                nums.append(float(t))
                if len(nums) == 2:
                    x = (nums[0] - vw / 2) * k + cx
                    y = (nums[1] - vh / 2) * k + cy
                    out.append(f"{x:.1f} {y:.1f}".replace(".0 ", " ").removesuffix(".0"))
                    nums = []
        return " ".join(out).replace(" C ", "C").replace(" M ", "M").replace(" Z", "Z").replace("M ", "M").replace("C ", "C")

    parts = [place(S / 2, S / 2)] + [place(x, y) for x in (0, S) for y in (0, S)]
    open(dst, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S:g} {S:g}"><path fill="#1c1917" fill-rule="evenodd" d="{"".join(parts)}"/></svg>')
    print("ok", dst)


if __name__ == "__main__":
    main()
