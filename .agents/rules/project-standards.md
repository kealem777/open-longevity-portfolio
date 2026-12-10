# Project Standards: Open Longevity AI Science Visualization Portfolio

1. **Storage & Disk Constraint**: Keep all project files, scripts, and caches strictly on Drive `D:` (`D:\Projects\OpenLongevityPortfolio`). Never store raw 10 MB+ API dumps in Git.
2. **Language & Terminology**: UI and editorial copy are in Russian. Preserve canonical gene symbols (`TP53`, `SIRT6`, `IGF1R`, `MTOR`, etc.) and official academic citations (authors, journal, year, DOI) verbatim.
3. **Deterministic Data Integrity**: Never let an LLM estimate, round up, or invent dataset statistics. All counts, percentages, and gene lists must be computed deterministically by `scripts/fetch-open-genes.mjs` from live verified sources and asserted before writing output.
4. **GitHub Pages & Offline Compatibility**:
   - Use strictly relative paths (`./styles.css`, `./app.js`, `./data/...`) so the site works at root, under `https://<user>.github.io/<repo>/`, and over `file://`.
   - Maintain both `data/open-genes-summary.json` and `data/open-genes-summary.js` (`window.OPEN_GENES_DATA`) for zero-CORS offline viewing.
5. **Security & Pre-Commit Hygiene**: Always run `git status` and `git diff` before committing to ensure zero secrets, tokens, or raw data dumps are staged.
