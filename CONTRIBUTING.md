# Contributing

## Code

- No frameworks, no dependencies, no build step unless a feature truly needs one.
- Game rules live in pure modules: no DOM, no storage, no clock. The UI renders, animates and saves.
- Everything random is seeded, so a run is reproducible from its seed. No `Math.random` in game
  logic.
- Anomalies, rooms, staff and events are data-driven definitions, so numbers are easy to tweak.
- Saves carry a `v` field; every schema change ships with a migration and a fixture test.
- Match the surrounding style: compact, terse JS.
- Two channels: `src/channel.js` sets `CHANNEL` (`release` or `testing`) and with it `PREFIX`
  (`redact-` or `redact-test-`). Every storage key, IndexedDB database, Web Lock,
  BroadcastChannel and cache name starts with `PREFIX`, so a testing build never touches release
  saves. The deploy rewrites the first line of `channel.js` for the testing channel.

## Copy

- Sentence case, short and plain.
- Until Redact has its own copy guide, follow Farreach's English and German copy rules in
  `../Farreach/docs/writing.md`.
- No em-dashes in UI copy or docs. Use typographic apostrophes (’) in visible text.
- All visible text lives in `lang/`. To add a language, copy `lang/en.json` to
  `lang/<code>.json`, translate the values, and add the code to `lang/languages.json`.
- Text adapted from the SCP Wiki lives in `scp/`, under CC BY-SA 3.0 (see `scp/LICENSE.md`),
  with each article and author credited. It is added in a later milestone. Keep it out of the
  rest of the code base, which is PolyForm Noncommercial 1.0.0.

## Tests

- `node --test` runs the unit tests in `tests/`.

## Commits

Conventional Commits: `type: subject`.

- Types: `feat`, `fix`, `docs`, `test`, `ci`, `refactor` (no behaviour change), `chore`.
- Subject: imperative, lowercase, no period, about 72 characters max.
- Body (optional): explain why, not what. Wrap at 72 characters.
- No attribution lines: no `Co-Authored-By` trailers, no "Generated with" lines.
