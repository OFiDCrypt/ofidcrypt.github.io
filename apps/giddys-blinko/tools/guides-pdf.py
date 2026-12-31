#!/usr/bin/env python3
"""Prints Blinko's two guides (guides/*.html, made by tools/guides.js) to PDF in a light and a dark look, like Trip Sheet's guide PDFs.

    python3 tools/guides-pdf.py      writes guides/<name>-light-mode.pdf and guides/<name>-dark-mode.pdf

Needs WeasyPrint (pip install weasyprint). Run node tools/guides.js first so the pages match the game. The pages pick their look from
?mode= in a browser; here the look is set by adding the class straight onto <html>, since WeasyPrint runs no scripts,
and the page margins get the same background.
"""
import pathlib, sys
from weasyprint import HTML

DIR = pathlib.Path(__file__).resolve().parent.parent / 'guides'
for page in sorted(DIR.glob('Blinko-*.html')):
    html = page.read_text(encoding='utf-8')
    for mode in ('light', 'dark'):
        out = DIR / f'{page.stem}-{mode}-mode.pdf'
        bg = '#160e28' if mode == 'dark' else '#fdfbff'   # the page margins too (CSS variables can't reach @page)
        html_mode = html.replace('<html lang="en">', f'<html lang="en" class="{mode}">', 1).replace('</style>', f'@page {{ background: {bg}; }}</style>', 1)
        HTML(string=html_mode, base_url=str(DIR)).write_pdf(out)
        print('wrote', out.name)
