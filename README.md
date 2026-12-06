# Frond Drive

An independent concept pitch for Palm Jebel Ali: a drivable, first-person 3D street experience, plus a 30-second flight film that opens high over the island and lands on a villa.

**This is an independent concept prototype.** It is not affiliated with Nakheel or Dubai Holding. No Nakheel imagery, renders, logos or typefaces are used. Plot numbers, villa specifications and community facilities shown are illustrative concept content, not a Nakheel listing.

## Run it

Static site, no build step. Serve the folder and open it:

    python3 -m http.server 8000

Then open http://localhost:8000

## Controls

- `1` aerial, `2` street, `3` plot, `4` flight film
- `D` toggles day / dusk
- `W` / `S` change speed
- drag to look

URL switches: `?cut=30` plays the 30-second pitch cut instead of the full flight, `?view=aerial|street|plot`, `?dusk=1`.

## Built from

Publicly published information about Palm Jebel Ali: the Palm's published trunk, 16 fronds and crescent (A-F confirmed as the first six fronds, 16 fronds confirmed; the lettering of the remaining fronds, including I and J, and which side carries which run, is this concept's reading by sequence, not read off a plan sheet), the announced villa collections and construction progress. Geometry, villa design, landscaping and facilities are original concept work.

## Interaction and interior

Tap or click any villa to open it, then "See inside". **The interior is a stand-in:** one living-room set, the same for every villa, with simple blocky furniture. It is not a villa interior from any real plan. Deep links: `?open=C-107`, `?open=C-107&inside=1`.
