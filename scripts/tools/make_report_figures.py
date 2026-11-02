"""Figures for the LaTeX report, drawn from logged result files (no experiment is re-run).

python scripts/tools/make_report_figures.py

Reads results/literature/, results/real/ and results/retraining/ and writes report/figures/:
fig9 (real-tender AUC by method), fig10 (simulated versus real), fig11 (the attempts), fig12
(study design). The earlier figures fig1 to fig8 are copied from docs/figures/. Palette: the same
four categorical slots as make_figures.py (blue = published methods, orange = ours, aqua = the
credited CV screen, gray = neutral), with marker shapes and direct labels so colour is never the
only code.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import json
import re
import shutil

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

from bidrig.cli import RESULTS, ROOT

OUT = ROOT / "report" / "figures"
BLUE, ORANGE, AQUA, GRAY = "#2a78d6", "#eb6834", "#1baf7a", "#9a9893"
INK, INK2, GRID = "#0b0b0b", "#52514e", "#e4e3df"
COUNTRIES = ("brazil", "italy", "japan")
OURS = ("full_gbm", "previous", "stat_auc", "rl_screens")
plt.rcParams.update(
    {
        "font.size": 9,
        "axes.edgecolor": INK2,
        "axes.labelcolor": INK2,
        "xtick.color": INK2,
        "ytick.color": INK2,
        "text.color": INK,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "grid.color": GRID,
        "grid.linewidth": 0.6,
        "axes.axisbelow": True,
        "figure.dpi": 100,
        "savefig.dpi": 200,
    }
)


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def real_values():
    """Tender AUC per (method, country) from the logged result files."""
    scoring = load(RESULTS / "real" / "real_market_scoring_1.json")["results"]
    sparse = load(RESULTS / "retraining" / "sparse_training_real.json")
    cv = load(RESULTS / "real" / "cv_screen_baseline.json")
    tender = load(RESULTS / "retraining" / "tender_detector_real.json")
    vals = {}
    for c in COUNTRIES:
        vals[("CV screen (credited)", c)] = cv[c]["auc"]["point"]
        for pub in ("variance_screen", "isolation_forest", "relative_distance", "ml_screens"):
            vals[(f"pub:{pub}", c)] = scoring[c][f"pub:{pub}"]["auc"]["point"]
        for d in OURS:
            vals[(d, c)] = float(np.mean(sparse[c]["seed_auc"][f"{d}|pooled"]))
        vals[("per-tender detector", c)] = tender[c]["tender_detector"]["auc"]["point"]
    return vals


def group_color(name):
    if name.startswith("CV screen"):
        return AQUA
    if name.startswith("pub:"):
        return BLUE
    return ORANGE


def fig_real_methods(vals):
    names = sorted({k[0] for k in vals}, key=lambda n: -np.mean([vals[(n, c)] for c in COUNTRIES]))
    fig, axes = plt.subplots(1, 3, figsize=(10, 3.9), sharey=True)
    for ax, c in zip(axes, COUNTRIES):
        y = np.arange(len(names))[::-1]
        v = [vals[(n, c)] for n in names]
        ax.barh(y, v, color=[group_color(n) for n in names], height=0.62)
        for yi, vi in zip(y, v):
            ax.text(
                vi + 0.012,
                yi,
                f"{vi:.2f}",
                va="center",
                fontsize=8,
                color=INK2,
                bbox={"fc": "white", "ec": "none", "pad": 0.8, "alpha": 0.9},
            )
        ax.axvline(0.5, color=INK2, lw=0.9, ls="--")
        ax.set_xlim(0, 1.05)
        ax.set_title(c.capitalize(), fontsize=10)
        ax.set_xlabel("tender AUC")
        ax.grid(axis="y", visible=False)
    axes[0].set_yticks(np.arange(len(names))[::-1])
    axes[0].set_yticklabels(names)
    axes[1].text(
        0.5,
        -0.27,
        "dashed line = chance (0.5)",
        transform=axes[1].transAxes,
        ha="center",
        fontsize=8,
        color=INK2,
    )
    handles = [
        plt.Rectangle((0, 0), 1, 1, color=AQUA),
        plt.Rectangle((0, 0), 1, 1, color=BLUE),
        plt.Rectangle((0, 0), 1, 1, color=ORANGE),
    ]
    fig.legend(
        handles,
        [
            "CV screen (published, credited baseline)",
            "published methods (our re-implementations)",
            "our detectors",
        ],
        loc="upper center",
        ncol=3,
        frameon=False,
        fontsize=8.5,
        bbox_to_anchor=(0.5, 1.02),
    )
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(OUT / "fig9_real_methods.png")
    plt.close(fig)


def sim_macro():
    """Macro LOMO AUC from the logged literature comparison table."""
    text = (RESULTS / "literature" / "literature_comparison_lit_cmp_v1.md").read_text(
        encoding="utf-8"
    )
    out = {}
    for line in text.splitlines():
        m = re.match(r"\| ([\w:]+) \| ([0-9.]+) \[", line)
        if m:
            out[m.group(1)] = float(m.group(2))
    return out


def fig_sim_vs_real(vals):
    sim = sim_macro()
    methods = list(OURS) + [
        "pub:ml_screens",
        "pub:variance_screen",
        "pub:isolation_forest",
        "pub:relative_distance",
    ]
    left = [sim[m] for m in methods]
    right = [np.mean([vals[(m, c)] for c in COUNTRIES]) for m in methods]
    cvm = float(np.mean([vals[("CV screen (credited)", c)] for c in COUNTRIES]))
    methods.append("CV screen (credited)")
    left.append(sim["pub:variance_screen"])
    right.append(cvm)
    fig, ax = plt.subplots(figsize=(8.2, 5.0))
    markers = ["o", "s", "^", "D", "v", "P", "X", "<", "*"]
    for i, m in enumerate(methods):
        ax.plot(
            [0, 1],
            [left[i], right[i]],
            color=group_color(m),
            lw=1.6,
            marker=markers[i % len(markers)],
            ms=6,
            mec="white",
            mew=0.8,
        )

    def spread(vals_, gap=0.024):
        order = np.argsort(vals_)
        y = np.array(vals_)[order].copy()
        for k in range(1, len(y)):
            y[k] = max(y[k], y[k - 1] + gap)
        return order, y

    order, y = spread(right)
    for yy, i in zip(y, order):
        ax.text(1.04, yy, f"{methods[i]}  {right[i]:.2f}", va="center", fontsize=8, color=INK)
    order, y = spread(left)
    for yy, i in zip(y, order):
        ax.text(
            -0.04,
            yy,
            f"{methods[i]}  {left[i]:.2f}",
            va="center",
            ha="right",
            fontsize=8,
            color=INK,
        )
    ax.set_xlim(-0.75, 1.75)
    ax.set_ylim(0.38, 0.97)
    ax.set_xticks([0, 1])
    ax.set_xticklabels(
        [
            "simulated markets\n(macro LOMO AUC, validation)",
            "real tenders\n(mean tender AUC, 3 countries)",
        ]
    )
    ax.set_ylabel("AUC")
    ax.grid(axis="x", visible=False)
    ax.text(
        0.5,
        0.40,
        "CV screen: left = market-level variance screen, right = per tender",
        ha="center",
        fontsize=7.5,
        color=INK2,
    )
    fig.tight_layout()
    fig.savefig(OUT / "fig10_sim_vs_real.png")
    plt.close(fig)


def fig_attempts(vals):
    sparse = load(RESULTS / "retraining" / "sparse_training_real.json")
    window = load(RESULTS / "real" / "window_scaling_20.json")
    rules = load(RESULTS / "retraining" / "rule_training_real.json")
    cv = {c: vals[("CV screen (credited)", c)] for c in COUNTRIES}
    steps = ["original", "sparse\ntrained", "20-tender\nwindows", "+Italy/\nJapan\nmarkets"]
    style = {
        "full_gbm": (BLUE, "o"),
        "previous": (ORANGE, "s"),
        "stat_auc": (INK, "D"),
        "rl_screens": (GRAY, "^"),
    }
    fig, axes = plt.subplots(1, 3, figsize=(10, 3.8), sharey=True)
    for ax, c in zip(axes, COUNTRIES):
        for d in OURS:
            y = [
                np.mean(sparse[c]["seed_auc"][f"{d}|base"]),
                np.mean(sparse[c]["seed_auc"][f"{d}|pooled"]),
                np.mean(window[c]["ours_seed_auc"][d]),
                np.mean(rules[c]["seed_auc"][f"{d}|rules"]),
            ]
            col, mk = style[d]
            ax.plot(
                range(4), y, color=col, marker=mk, ms=5.5, lw=1.4, mec="white", mew=0.7, label=d
            )
        ax.axhline(cv[c], color=AQUA, lw=1.4, ls="--")
        ax.text(-0.15, cv[c] + 0.012, f"CV screen {cv[c]:.2f}", color=AQUA, fontsize=8, va="bottom")
        ax.axhline(0.5, color=INK2, lw=0.8, ls=":")
        ax.set_xticks(range(4))
        ax.set_xticklabels(steps, fontsize=7.5)
        ax.set_xlim(-0.3, 3.3)
        ax.set_title(c.capitalize(), fontsize=10)
        ax.grid(axis="x", visible=False)
    axes[0].set_ylabel("tender AUC (mean over seeds)")
    axes[0].set_ylim(0.2, 1.0)
    axes[1].legend(
        loc="upper center", bbox_to_anchor=(0.5, -0.28), ncol=4, frameon=False, fontsize=8
    )
    fig.tight_layout()
    fig.savefig(OUT / "fig11_attempts.png")
    plt.close(fig)


def box(ax, xy, w, h, text, fc, ec=INK2, fs=8.5):
    ax.add_patch(
        FancyBboxPatch(xy, w, h, boxstyle="round,pad=0.02,rounding_size=0.03", fc=fc, ec=ec, lw=1.0)
    )
    ax.text(xy[0] + w / 2, xy[1] + h / 2, text, ha="center", va="center", fontsize=fs, color=INK)


def arrow(ax, a, b):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=11, color=INK2, lw=1.1))


def fig_design():
    fig, ax = plt.subplots(figsize=(10, 4.0))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4)
    ax.axis("off")
    box(
        ax,
        (0.1, 2.3),
        1.9,
        1.3,
        "Simulator\nrepeated first-price\ntenders, persistent\nfirms, public estimate",
        "#eaf2fc",
    )
    box(
        ax,
        (0.1, 0.4),
        1.9,
        1.3,
        "8 imposed cartel\nmechanisms +\nhonest markets\n(+ uniform-markup\ncontrol)",
        "#eaf2fc",
    )
    box(
        ax,
        (2.6, 1.35),
        1.8,
        1.3,
        "Market features\n56 columns:\nliterature screens,\ndependence, ...",
        "#fdeee8",
    )
    box(
        ax,
        (5.0, 2.3),
        1.9,
        1.3,
        "Our four detectors\nfull_gbm, previous,\nstat_auc, rl_screens",
        "#fdeee8",
    )
    box(
        ax,
        (5.0, 0.4),
        1.9,
        1.3,
        "Published methods\n(9 re-implementations)\n+ CV screen baseline",
        "#e3f5ee",
    )
    box(
        ax,
        (7.5, 2.3),
        2.3,
        1.3,
        "Simulated protocol\nleave-one-mechanism-out,\nlocked test once per\nfrozen design",
        "#f0efec",
    )
    box(
        ax,
        (7.5, 0.4),
        2.3,
        1.3,
        "Real tenders\nBrazil, Italy, Japan\n(tender AUC, 3 countries)",
        "#f0efec",
    )
    arrow(ax, (2.0, 2.9), (2.6, 2.3))
    arrow(ax, (2.0, 1.05), (2.6, 1.7))
    arrow(ax, (4.4, 2.3), (5.0, 2.9))
    arrow(ax, (4.4, 1.7), (5.0, 1.05))
    arrow(ax, (6.9, 2.95), (7.5, 2.95))
    arrow(ax, (6.9, 1.05), (7.5, 1.05))
    arrow(ax, (6.9, 2.5), (7.5, 1.4))
    arrow(ax, (6.9, 1.6), (7.5, 2.4))
    ax.text(
        5.0,
        3.85,
        "Main result: ours lead on simulated markets; on real tenders the published CV screen is best",
        ha="center",
        fontsize=8.5,
        color=INK2,
    )
    fig.savefig(OUT / "fig12_study_design.png", bbox_inches="tight")
    plt.close(fig)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    vals = real_values()
    fig_real_methods(vals)
    fig_sim_vs_real(vals)
    fig_attempts(vals)
    fig_design()
    for p in sorted((ROOT / "docs" / "figures").glob("fig[1-8]_*.png")):
        shutil.copy2(p, OUT / p.name)
    print(sorted(p.name for p in OUT.iterdir()))


if __name__ == "__main__":
    main()
