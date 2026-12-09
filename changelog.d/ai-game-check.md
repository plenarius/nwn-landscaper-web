<!-- markdownlint-disable-file MD041 -->
- **AI: `review_area` checks what the game will make of the area.** Besides its pictures, it asks the engine about what
  no picture in the editor shows: a sky row with no model (the game draws only the fog's colour), doors and transitions
  that lead to no tag in the module, and models the engine can't load. These come first in its `problems`.
