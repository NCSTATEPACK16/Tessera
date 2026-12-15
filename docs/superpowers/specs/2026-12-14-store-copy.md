# Store and beta copy

The wording players see before they install. Each line answers one of the loudest complaints in
rival jigsaw apps' reviews (2026-12 adversarial review): ads mid-puzzle (~40–45% of sampled
complaints), lost progress, and edge pieces or hints sold for coins. Keep every claim true of the
build it ships with — "saves every move" is the IndexedDB autosave (debounced 800ms, plus a
synchronous write when the app is backgrounded), not a promise about cleared browser data.

## App Store

- **Subtitle** (30 chars max): `No ads. Just the puzzle.`
- **Promotional text** (170 max): `A photo jigsaw where the picture lights up as you build it. No ads,
  ever. Saves every move. Edge and colour sorting free for everyone. Use your own photos.`
- **Description, first lines** (the part shown before "more"):

  > Tessera is a jigsaw where progress is light: every piece you place makes the photo glow
  > brighter on a dark table.
  >
  > No ads, ever — not between pieces, not to unlock a hint.
  > Saves every move, so a puzzle is always where you left it.
  > Edge, corner and colour sorting are free for everyone.
  > Turn any photo from your library into a puzzle, or pick from thirty curated ones.

## Reddit / TestFlight beta post

> I'm building Tessera, a photo jigsaw for iPhone and iPad with no ads and nothing to buy. The
> picture lights up as you assemble it. One finger only ever moves pieces, never the board, and
> edge/colour sorting are free. Looking for testers, especially on iPhone: how does pulling pieces
> out of the tray feel?

## Words to avoid

- "Progress never lost" — not true if a player clears site data on the web build.
- "Addictive" — the audience skews toward players who dislike pressure; say "relaxing", "a daily
  ritual".
- Any streak language that threatens loss ("don't lose your streak").
