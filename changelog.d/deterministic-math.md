- **Shared editing: every browser works an edit out the same, to the last bit.** An edit is applied in each editor of a live
  session, and JavaScript lets each browser compute `Math.sin`, `cos`, `atan`, `atan2`, `exp`, `log`, `pow`, `hypot` and
  `**` its own way, so an editor in Chrome and one in Firefox could drift apart and one be made to load the area again. The
  code an edit runs now uses `js/dmath.js` instead: those functions after fdlibm, from + - * / and square roots alone, which
  every browser computes exactly (to the bit as V8 has them, but `pow`, within a few units in the last place). A test fails
  if that code uses the browser's own again. The plain brush is four times quicker with it, `Math.hypot` being slow.
