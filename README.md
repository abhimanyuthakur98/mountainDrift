# Mountain Drift · Hakone Pass

[**Play Mountain Drift in your browser**](https://abhimanyuthakur98.github.io/mountainDrift/)

Open [index.html](index.html) in Chrome or Edge with WebGL 2 enabled. The file includes the car, course, textures, fonts, shaders and sound synthesis. You can copy this one file to play offline. No server, login or package installation is needed.

![Drifting through the first right-hand bend](preview.jpg)

The course is an original interpretation of an autumn descent near Hakone, Japan. It drops 276 metres over 3.55 km with 22 bends. The pearl white coupe is a custom 3D model inspired by a Nissan Skyline GT-R R34. The route and handling are fictional.

## First run

Hold **W**. At roughly 65 km/h, press **D** and **Space** together for about 0.4 seconds as the road bends right. Release both while keeping the throttle down. The rear will continue to swing out briefly. To catch it sooner, ease off the gas or tap **A**. Brake before the tight switchbacks. Try to switch sides before the link bar runs out.

| Action | Keyboard | Other inputs |
| --- | --- | --- |
| Accelerate | W or ↑ | Gas button or right trigger |
| Brake | S or ↓ | Brake button or left trigger |
| Steer | A / D or ← / → | Touch arrows or left stick |
| Handbrake | Space | Drift button or bottom face button |
| Change view | C | View setting in the pause menu |
| Recover at the same distance | R | Adds two seconds and clears the current chain |
| Pause or resume | Esc or P | Pause button |
| Mute or unmute | M | Speaker button |

The timer starts with the throttle. Drifts above 9° and 8 m/s score according to speed, angle and multiplier. Each direction change during a chain brings you closer to the next multiplier, capped at ×5. Stay straight for 1.7 seconds to bank the chain. A rail impact clears the unbanked score. Finishing banks any remaining points. The browser remembers the best score when local storage is available.

The default steering assist helps recover when you let go of the wheel. Disable it in the pause menu for more direct control. Chase, Wide and Bumper views are available. Use Lite graphics for lower resolution and simpler lighting.

## Footage and physics

Open the [interactive motion study](analysis/index.html) with the original MP4 in the project root. Use the arrow keys to step one frame at a time. The interactive chart links 14 body-axis observations to their source frames. The [complete scan](analysis/frames.csv) includes one row per decoded frame and the [hairpin data](analysis/corner.csv) includes the manual endpoints and stabilized travel directions.

The [driving model](src/drive.js) runs at 120 Hz. It calculates the slip at the front and rear axles from the car's travel direction, steering and rotation. The available tire grip is shared between cornering, acceleration and braking. Weight transfer, rear wheel spin and the time it takes the tires to grip again affect how a drift plays out. Body roll and pitch use separate damped springs.

The overhead sequence near **5:20** informed the quick initial rotation, the shallower slide under power and the exit as the rear tires hook up. The angles observed in the camera image are projections. The game's HUD reports the angle between the car's nose and its velocity on the road. The clip doesn't provide tire forces, steering inputs or a calibrated ground plane. Grip, stability and steering response are tuned for forgiving play. Disabling Assist removes the road-following correction and reduces stability help. The self-aligning steering and spin limits stay active.

## Graphics and sound

- The [bodywork](src/coachwork.js) has a shaped rear fascia, wing and prismatic lamp lenses. The [wheels](src/wheels.js) have tread, brake discs and fixed calipers. The front follows the steering rack and the rear speeds up or locks with tire slip. On High, the glass and clear coat sample a local reflection cube that refreshes one face per moving frame.
- Asphalt uses aggregate, procedural noise, painted lane wear, normal and roughness maps, ambient occlusion and rubber traces. High mode projects a low-resolution mirrored camera view onto the local road plane, refreshed every other frame. Reflections fade with distance as the grade changes.
- A generated mountain panorama supplies the visible sky and the basis for a synthetic half-float HDR lighting map. Sun radiance is added in code. Directional shadows use soft filtering. Foliage uses crossed textured planes with a backlighting approximation for thin-leaf subsurface scattering.
- High mode approximates volumetric shafts by sampling occlusion toward the sun in screen space. The final pass adds contact shading, highlight bloom, speed-dependent peripheral motion blur and a color grade. The rear tires leave independent smoke trails that thicken with sustained slip under power. Airborne leaves, sparks, braking lights and camera shake respond during the run.
- Web Audio synthesizes a six-cylinder engine, intake, shifting, wind, tire slip and impacts from game state. There is no extracted soundtrack or video content in the game.
- The [artwork notes](assets/ARTWORK.md) include the built-in image generation prompts and saved texture paths. Three.js r180 and Barlow Condensed are bundled under their [MIT](vendor/THREE-LICENSE.txt) and [OFL](vendor/BARLOW-LICENSE.txt) licenses.

## Development

Each push to `main` triggers the [Pages workflow](https://github.com/abhimanyuthakur98/mountainDrift/actions/workflows/pages.yml). It installs dependencies from the lockfile, runs the driving tests, rebuilds the game from source, and publishes the standalone page and share preview. If a test or build fails, the previous game stays live. Set `GAME_URL` to the live link to run the browser test against the deployment.

Use Node 22 or newer. Edit the files in `src/` and rebuild the standalone page with `node build.mjs`. The build accepts a path to esbuild in the `ESBUILD` environment variable, a workspace copy at `.work/package/esbuild.exe`, or the esbuild package installed by `npm install`.

Run `node tools/test-drive.mjs` for the physics, scoring, impact, recovery and route tests. Run `node tools/test-browser.cjs` with Playwright installed and a Chromium browser available. The optional `CHROME_PATH` variable selects a Chrome executable. Set `HIGH=1` for a full High graphics run, or leave it unset for the Lite run. Both start in High mode and test switching quality. This test uses a controlled clock to replay keyboard inputs through the packaged game and checks for a complete run, a ×5 multiplier, restart and console errors.

The study can be regenerated with Python, NumPy and OpenCV. Run `python tools/analyze.py`, then `python tools/corner.py`, then `node tools/build-study.mjs` from the project root. The source MP4 is read only. Frame numbering begins at zero and timestamps are based on 24000/1001 fps. The nose and tail measurements in `tools/corner.py` apply only to this clip.
