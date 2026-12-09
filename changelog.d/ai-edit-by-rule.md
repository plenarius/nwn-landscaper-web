- **Edit by rule:** a `rule` edit paints, raises, lowers or scatters wherever the ground meets conditions (its slope, height,
  or distance from water, cliffs, objects or a texture), fading in at the edges and broken into patches by seeded noise. The
  AI's `edit_by_rule` tool uses it, so grass follows the damp ground and rocks gather at cliff feet instead of following a
  brush. On an imported area it can follow the original tiles' ground (their dirt roads, their beaches) and keeps off what
  they built (docks, decks, paving) and, when painting, their cliff faces, unless told otherwise. A scatter says how many it
  placed and why it skipped the rest. Every editor in a live session works out the same edit, and one
  undo takes it back.
