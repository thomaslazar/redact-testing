# Redact

Isolate. Study. Redact.

A single-player management game set in an SCP-style world. You run an underground containment
site: build it, take in anomalies, staff it, run tests and survive breaches. Made for phones, in
short sittings. It is an installable, offline-capable PWA with no ads, no accounts and no
third-party requests. English and German.

Status: milestone 1 only. You can build, rush, demolish and excavate rooms on a three-level
site, and time runs in real time (up to 24 hours while you are away). Anomalies, staff, tests
and breaches are designed but not built. See `docs/game-design.md`.

## Play

Two channels:

- Release: https://thomaslazar.github.io/redact/ (from `master`)
- Testing: https://thomaslazar.github.io/redact-testing/ (work in progress, may break, saves may
  be lost; marked TESTING, with its own name and a red icon)

The channels keep separate saves.

## Run and test

```
python3 tools/serve.py     # then open http://localhost:8083/
node --test                # all tests
```

Open it over http, not `file://` (ES modules). No build step, no dependencies. Port 8083 is
this project's; other games of the same author use 8000, 8080, 8081 and 8082.

## Docs

- `docs/game-design.md`: rules, numbers, what is built and what is not
- `docs/architecture.md`: files, rule/UI split, channels, save schema, time model
- `docs/superpowers/specs/`: design specs
- `CONTRIBUTING.md`: code, copy and commit conventions

## Licenses

- Code: PolyForm Noncommercial 1.0.0 (`LICENSE.md`).
- Text adapted from the SCP Wiki lives in `scp/` under CC BY-SA 3.0 with its own license
  file (`scp/LICENSE.md`) and a credit for each article and author (`scp/CREDITS.md`).
- Fonts: IBM Plex Mono, SIL Open Font License (shipped with the fonts).
