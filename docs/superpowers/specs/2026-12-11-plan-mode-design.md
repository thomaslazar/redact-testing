# Plan mode: design

Date: 2026-12-11. Status: approved by the owner. Builds on milestone 1
(`2026-12-11-first-version-design.md`, section 5).

## Intent

Rearranging the site one room at a time is fiddly, because every single step must obey the
connection rule. The owner wants a planning mode: change the layout freely, in any order,
and have the rules checked once, when the change is confirmed.

## Approaches

- **Draft layout (chosen).** A copy of the layout stored in the save next to the real site.
  Edits change only the draft; confirming validates the whole draft and applies it in one
  step. Survives closing the app.
- Editing the real site with undo: rejected, half-finished layouts would break the rules
  mid-edit.
- A draft kept only on screen: rejected, lost when the app closes.

## Design

- A Plan button on the site screen enters planning mode on the shown level; levels can be
  switched while planning.
- In the draft the player can add a room (any tile its zone allows on an open level), move a
  room (also to another level its zone allows) and remove a room. Fixed rooms (elevator,
  administration, visitor entrance, delivery bay) cannot be moved or removed.
- While editing, only overlap, grid bounds, zone and open-level rules apply. The connection
  rule and funding are not checked during editing.
- A live summary shows: cost of new rooms + relocation fees - refunds = net. Rooms that
  break a rule are marked, with the reason.
- **Relocation** of a built room costs a quarter of its build price and a quarter of its
  build time, rounded up (owner: "a fraction"; agent call: one quarter). The room is out of
  service until the move is done. A move can be rushed like a build. Moving a room that is
  still being built is free and keeps its remaining time.
- **Confirm** works only when every room in the draft is connected to its level's elevator
  and funding covers the net cost. New rooms start building, moved rooms start relocating,
  removed rooms pay the usual refund (half if built, full if not), and the net is charged
  at once.
- **Discard** throws the draft away.
- Site time keeps running while planning. *(agent call)* While a draft is open, the normal
  build and demolish actions are replaced by the draft's; rush and excavation still work.
  Values in the summary (refunds, fees) follow the site as it is at the moment of
  confirming.
- A cell holding an anomaly cannot be moved (rule for later milestones; no anomalies yet).

## Left to the builder

How the draft looks (outlines for new rooms, a mark for moved ones, crossed-out removed
rooms, red for rule breaks) and the wording.
