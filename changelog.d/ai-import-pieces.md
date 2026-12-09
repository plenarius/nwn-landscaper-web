- **AI in a live session:** it now knows what an import's baked pieces are. `inspect_region` gives each its kind (a tile's
  fixed part along its cliffs, or a tree, plant, rock or structure), its size and textures, and counts them by kind;
  `session_info` counts the whole area's. A brush stroke that would move an import's cliffs (steep ground falling 1.5 m or
  more) is refused, naming the tiles, unless `over_cliffs` says to: moving that ground stretches the cliff and leaves the
  tile's rocks hanging. The server's instructions now say to look in game before the first edit, to keep an area's layout
  when reworking it, to lead paths to its transitions, and to ask about what it can't see.
