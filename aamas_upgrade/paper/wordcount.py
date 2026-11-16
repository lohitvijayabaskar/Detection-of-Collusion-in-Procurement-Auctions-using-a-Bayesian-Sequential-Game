"""Rough word count of main.tex (prose only) and a page estimate. TeX is not installed here, so this is the only
length check available; compile in the real AAMAS template to know the true length.

python aamas_upgrade/paper/wordcount.py
"""

import re
import sys
from pathlib import Path

TEX = Path(__file__).resolve().parent / "main.tex"
WORDS_PER_PAGE = {
    "two-column 9 pt (ACM-like, no figures)": 1000,
    "single-column 10 pt article": 550,
}


def prose(tex: str) -> str:
    tex = re.sub(r"(?m)^%.*$", "", tex)  # comments
    tex = tex.split("\\begin{document}", 1)[1].split("\\bibliographystyle", 1)[0]
    tex = re.sub(r"\\cite\{[^}]*\}|\\(?:label|ref)\{[^}]*\}", "", tex)
    tex = re.sub(r"\\[a-zA-Z]+\*?(\[[^\]]*\])?", " ", tex)  # commands
    tex = re.sub(r"[{}$\\]", " ", tex)
    return tex


def main() -> int:
    text = prose(TEX.read_text(encoding="utf-8"))
    n = len(re.findall(r"[A-Za-z0-9][A-Za-z0-9'.+\-%]*", text))
    print(f"about {n} words in the body (title, abstract, sections; references excluded)")
    for name, w in WORDS_PER_PAGE.items():
        print(f"  roughly {n / w:.1f} pages at {w} words per page: {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
