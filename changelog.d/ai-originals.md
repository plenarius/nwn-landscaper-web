- **AI in a live session:** it now sees an imported area's own objects as the editor shows them, taken out and moved ones as they
  are now. `session_info` counts them by kind and lists the area's transitions (the doors and triggers that lead elsewhere,
  with the tag and the areas they lead to), `inspect_region` lists those in its rectangle, and `view_map` draws them, the
  transitions outlined in yellow. Before, the AI saw none of them, so it couldn't lead a path to an exit.
