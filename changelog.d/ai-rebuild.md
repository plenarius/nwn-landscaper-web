- **AI: rebuild an imported area.** Besides reworking an import, the AI can start it again: `rebuild_brief` reads what the
  area connects to and what it is like, `clear_for_rebuild` clears its tiles' ground and pieces and rounds off their
  terraces, `move_originals` and `remove_originals` place the area's own things in the new landscape (its transitions stay
  on their edges), and `check_paths` runs the export's path check to show every transition and door is still joined.
