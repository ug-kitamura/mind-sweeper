# Design

## Decisions

- **The limit is 2,000 nodes, and "more than 2,000" is refused** (the author's number). It matches the measurements: at about 1,750 nodes the export still ends (36 seconds, 0.58 times), and between there and about 3,900 it starts to fail.
- **The nodes that would be drawn are counted** (the chosen node and its visible descendants), not the nodes of the note. The author confirmed this reading. It is the number that decides the time and the size of the picture, and it leaves the person two ways out: fold, or export a branch.
- **The count is taken where the range is decided** (`Exporter.run`, the set `ids`), after the input is settled and the layout is idle, and before anything on the screen is changed for the picture. `run` answers `"too-many"` instead of a picture; `exportNode` turns that into the message. Nothing else is done: no picture, no dialog, no file.
- **The message replaces "Exporting…" in place** and disappears like the other results (about 5 seconds, or a click). It is not the failure message: the person can do something about it, so it says what.
- **No setting for the limit.** One number, chosen from measurements; a setting would let people into the failing range.
- The limit is a constant `EXPORT_NODE_LIMIT` in `ui/parts/exporter.ts`. The wording carries the number as text ("2,000"); the interaction test reads both, so they cannot drift apart unnoticed.

## Not done

- Exporting every node unfolded without changing the folds of the map (the author's first idea). It is possible (a second map built off-screen from the same note), but it sends every large map into the limits above. Dropped by the author.
- Making large exports work (splitting into several pages or pictures). Larger work; noted in `docs/backlog.md`.
