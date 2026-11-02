# LaTeX report

`main.tex` is the project report. The 12 figures it uses are in `figures/`: eight earlier figures
(copied from `docs/figures/`) and four drawn from the logged results by
`scripts/tools/make_report_figures.py` (study design, real tenders by method, simulated versus real, the
attempts). Every number comes from `results/` and `docs/experiment_log.md`.

## Build

```bash
cd report
pdflatex main.tex
pdflatex main.tex      # second run resolves the references
```

Packages used: geometry, fontenc, lmodern, graphicx, booktabs, array, amsmath, enumitem, float,
placeins, hyperref (all in a standard TeX Live or MiKTeX install). The bibliography is inline.

## Status

The source was checked statically (`python scripts/tools/check_latex.py`: balanced environments and braces,
all figure files present, all references and citations defined). It has **not been compiled** in this
environment, because no TeX engine was available. Build it once and read the PDF before submitting.

## Still to do before submission

- Check and cite the original source of the coefficient-of-variation screen, and the related work.
- Check the data licence of the real datasets.
- Author names are withheld (`\author{...}`); fill in or keep for double-blind review.

## Regenerate figures and the zip

```bash
python scripts/tools/make_report_figures.py
python scripts/tools/check_latex.py
python scripts/tools/zip_report.py     # report/dist/bidrig_report_latex.zip (gitignored)
```
