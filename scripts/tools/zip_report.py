"""Package the LaTeX report (main.tex, figures, build notes) as report/dist/bidrig_report_latex.zip.

python scripts/tools/make_report_figures.py     # redraw figures from the logged results
python scripts/tools/check_latex.py             # static checks
python scripts/tools/zip_report.py
"""

import zipfile
from pathlib import Path

REPORT = Path(__file__).resolve().parents[2] / "report"
OUT = REPORT / "dist" / "bidrig_report_latex.zip"


def main():
    OUT.parent.mkdir(exist_ok=True)
    files = [REPORT / "main.tex", REPORT / "README.md"]
    files += sorted((REPORT / "figures").glob("*.png"))
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(f, f.relative_to(REPORT).as_posix())
    print(OUT, f"{OUT.stat().st_size / 1e6:.2f} MB,", len(files), "files")


if __name__ == "__main__":
    main()
