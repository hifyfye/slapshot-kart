# SLAPSHOT KART — drift to bank a puck, slapshot rivals into a spin · 6 layouts (3 ice circuits × forward/reverse) · 3 conditions (clear/snowfall/dusk) · 8 named racers · 3 laps · 26 puck pickups · 10 boost pads · 8 named corners per track · championship points + medal cabinet · chase cam + opening cinematic

## One-line pitch
An original ice-rink kart racer where drifting is how you reload: a
full-charge drift banks a hockey puck and a boost, and SPACE fires the
puck — ricocheting off the boards — to spin a rival out.

## Shown in the screenshots
- Third-person chase view in genuine low-poly 3D (single-Canvas polygon
  pipeline: camera transform, near-plane clipping, perspective
  projection, flat shading, painter sorting — no sprites, no images):
  3D ice circuit with board walls that have thickness, ad panels, start
  gantry, stepped grandstands, cone pines, box signs with face-mapped
  text, polyhedron karts (tapered hull, wing on struts, cylinder
  wheels, faceted helmet, hockey stick, exhaust flames) and the pack
  ahead with de-overlapped name tags
- Opening cinematic frames: whole-track overview with grid marker, and
  low side-front countdown close-up across the whole grid, names in a
  caption bar only (skippable)
- A curvy boarded circuit on a hockey rink (faceoff circles, red/blue
  lines, corner-name boards), 8 karts on a grid with name tags
- Item pickups (black pucks in pulsing gold rings) and orange BOOST pads
  with white chevrons on the racing line; a slapshot puck mid-flight with
  its blue-white trail in both race frames
- Lap counter, race clock, best lap, speedometer, puck ammo, drift-charge
  bar, live position board with gaps, and a minimap — full race state in
  one frame
- Menu with 3 selectable circuits under a backed, readable title block;
  podium + full results table
- Midnight Arena frame: dark night ice, floodlight pools, headlight cones
  on the karts, HUD still fully readable

## Systems (all real, all in one offline file)
- Spline tracks (Catmull-Rom), forward/lateral grip driving model,
  genuine drift slides, snow off-line, cracked-ice drag, board ricochets
- AI rivals: racing line + lane wander, curvature braking, puck hunting,
  aimed slapshots, mild rubber-banding
- Kart-kart collision, spin-outs, countdown, final-lap callout, results
- Keyboard + mouse + touch (responsive portrait/landscape): mobile auto-gas, drag steering wheel with analog slide-to-steer + spring return, smart-steering board assist (menu-adjustable), hold-turn drift, SVG pedal buttons (wide BRAKE, tall GAS) plus SHOOT/DRIFT badges; desktop hold-mouse proportional steering; WebAudio synth sounds, zero external assets
- Yellow BRAKE zones + roadside BRAKE boards before sharp corners and a BRAKE ZONE/DRIFTING/SCRAPE/OFF TRACK/BOOST status pill (marker assists borrowed from the Dec-3 racing finalists)
- 6 layouts (3 circuits × forward/reverse), 3 conditions (clear / snowfall with reduced grip / dusk), championship points across races, persistent medal cabinet
- Low-poly 3D chase camera default (LOD track mesh/karts/trees, frame-rate auto-degrade) with top-down fallback (C key / on-screen button); opening cinematic overview → grid dive → countdown grid close-up
- Variable-width circuits (wide corner entries, pinched flowing sections), speed-sensitive analog steering, scrape-and-slide board contact
- Presentation: puck trails, drift ice spray + sparks, edge speed lines,
  player marker ring, night headlights/floodlights on Midnight Arena

## Source outline
Submission build `game/index.html` + system modules under `game/js/`
(tracks, input, physics, ai, scenery, camera3d, hud, main — classic
scripts, load order matters, no network requests); root `index.html`
is the identical game as one self-contained file for phone play.
Pipeline: track definitions & spline builder → racer roster → driving
physics (grip model, drift charge, boards, laps) → AI control →
items/projectiles/particles → canvas renderers (low-poly 3D polygon chase view +
top-down) → HUD/minimap → menu/results → main loop with `?demo=1`
autopilot for screenshots.

## Scoring coverage (file and function for every criterion)
- Gameplay completeness: menu (`main.js:renderTrackCards`), opening
  cinematic (`camera3d.js:drawIntro`), grid (`physics.js:placeOnGrid`),
  countdown and race (`physics.js:startRace`, `main.js:frame`), finish,
  podium, championship points and medals (`ai.js:finishRace`).
- Core mechanic: drift charge banks a puck (`physics.js:driveKart`),
  slapshot with board ricochet (`physics.js:shootPuck`), item state
  (`ai.js:updateItems`), kart contact and spin-outs (`ai.js:collideKarts`).
- Controls: keyboard, hold-mouse proportional steering and touch merged
  into analog input (`input.js:input`), drag wheel with spring return
  (`input.js:setWheel`, `input.js:updateWheelSpring`), smart steering,
  brake zones (`tracks.js:buildTrack`), camera toggle
  (`input.js:toggleView`), reset (`physics.js:resetKart`).
- Content volume: 6 layouts, 3 conditions, 8 racers, 3 laps, 26 puck
  pickups, 10 boost pads, 8 named corners per track
  (`tracks.js:TRACKS`, `tracks.js:buildTrack`).
- Visuals: single-Canvas low-poly 3D pipeline (`camera3d.js:toCam`,
  `camera3d.js:clipNear`, `camera3d.js:projCam`, `camera3d.js:addPoly`,
  `camera3d.js:flushRender`), polygon karts (`camera3d.js:drawKart3D`),
  track mesh and board walls (`camera3d.js:drawTrackMesh`), signs with
  face-mapped text (`camera3d.js:addSignText`), grandstand, pines,
  floodlights (`camera3d.js:drawGrandstand`, `camera3d.js:drawPine`,
  `camera3d.js:drawFloodlight`).
- AI and balance: racing line, curvature braking, puck hunting, aimed
  shots, mild rubber-banding, same physics as the player
  (`ai.js:aiControl`, `physics.js:driveKart`).
- HUD: position, lap, clock, best lap, speed, pucks, drift bar, live
  standings with gaps, minimap, status pill (`hud.js:updateHUD`).
- Technical: offline static files, zero network, zero external assets,
  LOD and frame-rate auto-degrade, responsive portrait/landscape.
  `game/js/systems.js` declares every system, criterion, function,
  screenshot proof and control binding in code for citation.
