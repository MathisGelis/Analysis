---
paths:
  - "foot-analytics-fullstack/foot-analytics-api/parser/**/*.py"
---

# Python conventions

- Tooling: `uv` for environments and dependencies, `ruff` for lint and format, `mypy` for types, `pytest` for tests. Use the commands from the project map.
- Target the Python version pinned in `pyproject.toml`. Dependencies are declared in `pyproject.toml` and locked in `uv.lock`; never `pip install` into the project environment by hand.
- Type hints on every public function and class. `mypy` must pass on changed files; no blanket `# type: ignore`.
- Small, pure functions where possible; side effects (I/O, network, files) at the edges, injected or passed in, so the core is testable.
- `pathlib.Path` for paths, `logging` (not `print`) for diagnostics, `dataclasses` or Pydantic models for structured data.
- Errors: raise specific exceptions; never `except Exception: pass`.
- Data processing on large inputs streams or chunks instead of loading everything in memory when sizes can grow.
- Tests: `pytest` with fixtures in `conftest.py`, one test module per source module, parametrize edge cases. Use small synthetic sample data in `tests/data/`, never real personal data.
- CLI entry points use the project's existing choice (`argparse`, `typer`, `click`); do not add a second one.

## Project-specific

- Only the FMI match-sheet parser is Python (`parse_fmi.py`, pdfplumber), called by the API. Dependencies are in `requirements.txt` / `requirements-dev.txt` (no `uv`/`pyproject.toml` here): use `pip` and `pytest tests` from the `parser/` folder.
- Test fixtures must be anonymised sheets (`parser/outils/anonymiser_fmi.py`). Never commit a real match sheet.
