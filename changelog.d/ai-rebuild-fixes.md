- **AI rebuild, from its first trial.** Pieces a rebuild keeps (a dock, a ship) keep their height whatever is done to the
  ground under them, and the clearing's rounding leaves their ground alone. The clearing joins an import's water, a body a
  tile, into whole seas, and fills the band past the edge from the new ground (`refill_band` does it again when the edge
  is done), so the scenery beyond the edge is the new land and sea, not the old tiles. The cliff guard lets cleared tiles
  be reshaped. `water_level` and `water_drain` take a point in the water or its id, which stay the same when other water is
  drained. `draw_coast` takes `floor_below_level` for a sea floor under the water rather than under the ground.
  `check_paths` names what is cut off from most of the rest and counts the Landscaper's own waypoints, transitions and
  entrances.
