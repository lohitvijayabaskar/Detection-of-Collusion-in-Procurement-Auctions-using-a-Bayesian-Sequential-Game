"""Static checks of report/main.tex (no TeX engine needed): environments, braces, files, labels.

python scripts/tools/check_latex.py

This does not compile the document. It catches the usual mistakes before a build: unbalanced
environments or braces, missing figure files, undefined references and citations.
"""

import re
import sys
from collections import Counter
from pathlib import Path

REPORT = Path(__file__).resolve().parents[2] / "report"


def main() -> int:
    tex = (REPORT / "main.tex").read_text(encoding="utf-8")
    body = re.sub(r"(?<!\\)%.*", "", tex)
    problems = []
    begins = Counter(re.findall(r"\\begin\{([A-Za-z*]+)\}", body))
    ends = Counter(re.findall(r"\\end\{([A-Za-z*]+)\}", body))
    for env in sorted(set(begins) | set(ends)):
        if begins[env] != ends[env]:
            problems.append(f"environment {env}: {begins[env]} begin, {ends[env]} end")
    stripped = re.sub(r"\\[{}]", "", body)
    if stripped.count("{") != stripped.count("}"):
        problems.append(f"braces: {stripped.count('{')} open, {stripped.count('}')} close")
    for name in re.findall(r"\\includegraphics\[[^\]]*\]\{([^}]+)\}", body):
        if not (REPORT / "figures" / name).exists():
            problems.append(f"missing figure file: {name}")
    labels = set(re.findall(r"\\label\{([^}]+)\}", body))
    for ref in sorted(set(re.findall(r"\\ref\{([^}]+)\}", body)) - labels):
        problems.append(f"undefined reference: {ref}")
    keys = set(re.findall(r"\\bibitem\{([^}]+)\}", body))
    for cite in sorted(set(re.findall(r"\\cite\{([^}]+)\}", body)) - keys):
        problems.append(f"undefined citation: {cite}")
    print("figures used:", len(re.findall(r"\\includegraphics", body)), "| labels:", len(labels))
    print("OK" if not problems else "\n".join(problems))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
