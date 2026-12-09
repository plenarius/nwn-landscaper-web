- **AI rebuild, from its first trial.** Pieces a rebuild keeps (a dock, a ship) keep their height whatever is done to the
  ground under them, and the clearing's rounding leaves their ground alone. The clearing joins an import's water, a body a
  tile, into whole seas, and grows the band past the edge from the new ground near it (`refill_band` does it again when
  the edge is done): its slopes go on and level off and its paint goes on in patches, rather than every detail on the edge
  running out 50 m as a streak, and it is the new land and sea, not the old tiles. The cliff guard lets cleared tiles
  be reshaped. `water_level` and `water_drain` take a point in the water or its id, which stay the same when other water is
  drained. `draw_coast` takes `floor_below_level` for a sea floor under the water rather than under the ground.
  `check_paths` names what is cut off from most of the rest and counts the Landscaper's own waypoints, transitions and
  entrances.
