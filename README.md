# Mountain Drift · Hakone Pass, Fuji Ridge & Mount Haruna

[**Play on Vercel**](https://hakone-mountain-drift.vercel.app/) · [GitHub Pages](https://abhimanyuthakur98.github.io/mountainDrift/)

Both links share a top 100 for each map and category. Finish within ten minutes to save your score and time automatically. No login is required. New guests appear under a generated driver ID. Open the driver profile to choose a nickname or **Play privately**. A private driver can publish a specific verified finish from the results screen. Open the trophy button or press **L** to see drift scores and fastest times. The menu shows your personal bests for the selected road and setup class.

Open the driver profile in the upper left to link a guest save across devices with a private driver code. The Vercel game also supports Google and Apple when configured. [Provider setup and player save behavior](SIGN_IN.md). Offline play saves to this browser.

Open [index.html](index.html) in Chrome or Edge with WebGL 2 enabled. The file includes all five cars, all three courses, textures, fonts, shaders and sound synthesis. You can copy this one file to play offline. No server, login or package installation is needed.

![The parking overlook at Hakone Pass](assets/preview.jpg)

Choose **Change map** on the main menu to compare road previews and route outlines. Select any of the three fictional roads to return to the start screen. The game remembers your last choice.

| Road | Length | Descent | Bends | Driving landmarks |
| --- | ---: | ---: | ---: | --- |
| Hakone Pass | 3.55 km | 276 m | 22 | Autumn maples and hillside tea houses |
| Fuji Ridge | 3.02 km | 197 m | 16 | Spring blossom, a long opening straight and three steel bridges |
| Mount Haruna | 4.47 km | 378 m | 27 | Summer forest, a summit ropeway and five linked hairpins with red road markings |

![Linking the lakeside hairpins on Mount Haruna in the Skyline](assets/haruna-drive.jpg)

The third course takes inspiration from [Mount Haruna](https://www.visit-gunma.jp/en/spots/mt-haruna/) and [Lake Haruna](https://www.visit-gunma.jp/en/spots/lake-haruna/). The layout and elevation profile were designed for drifting. Start braking on the approach to the first hairpin, roughly 1.3 km from the start, and switch directions between bends 9 and 13.

Choose **Change car** on the main menu and select an unlocked model to drive it. Start with the Nissan Skyline GT-R R34 and Mazda RX-7 FD. The R34 has stronger acceleration and a steadier chassis. The RX-7 has a shorter wheelbase, quicker steering response and more rotation on entry. Both use the same scoring rules. The game remembers the last car and weather on this browser. [Car models by Lexyc16, CC BY 4.0, with sources and changes](assets/cars/README.md).

## First run

Pick **Golden hour**, **Night** or **Rain** at the mountain parking area, then choose **Start run**. The camera sweeps from the front wheel into your driving view. Skip the intro at any time, or use the system reduced-motion setting to bypass it automatically. The timer waits for throttle input. Your weather choice stays on this device. All three conditions share the same grip, scoring and leaderboard.

Hold **W**. At roughly 65 km/h, press **D** and **Space** together for about 0.4 seconds as the road bends right. Release both while keeping the throttle down. The rear will continue to swing out briefly. To catch it sooner, ease off the gas or tap **A**. Brake before the tight switchbacks. Try to switch sides before the link bar runs out.

| Action | Keyboard | Other inputs |
| --- | --- | --- |
| Change weather at the main menu | ← / → | Select the weather icon |
| Start run | Enter | Start run or gamepad Start |
| Skip intro | Enter, Space or W | Skip intro or right trigger |
| Toggle headlights | H | Headlights in Settings |
| Accelerate | W or ↑ | Gas button or right trigger |
| Brake | S or ↓ | Brake button or left trigger |
| Steer | A / D or ← / → | Touch arrows or left stick |
| Handbrake | Space | Drift button or bottom face button |
| Change view | C | View setting in the pause menu |
| Rewind during a run or after losing a streak | Hold R | Hold the rewind button or left gamepad face button |
| Continue after a crash | Enter / Esc | Continue run or right gamepad face button |
| Pause or resume | Esc or P | Pause button |
| Mute or unmute | M | Speaker button |
| Global leaderboard | L | Trophy button |
| Mix sound | Esc | Pause button, then Audio |
| Return to the main menu | Esc, then select the house | House button in Settings or at the finish |

The timer starts with the throttle. Drifts above 9° and 8 m/s score according to speed, angle and multiplier. Each direction change during a chain brings you closer to the next multiplier, capped at ×5. Stay straight for 1.7 seconds to bank the chain. A rail impact clears the unbanked score. Finishing banks any remaining points. The browser remembers the best score when local storage is available.

### Drift feedback and rewind

The HUD grades active chains from **Good** through **Great**, **Insane**, **Legendary** and **Godlike** based on sliding time and multiplier. Get within 18 cm of the rail during a drift at 12 m/s or faster and clear it by half a metre for **+150** once per chain. Switch direction through neutral in 0.38 s or less after at least 0.3 s on one side at a switch speed of at least 13 m/s for **+250**. Perfect switches have a one-second cooldown. Both bonuses stay at risk until banked and use the same scoring code on the server.

Each run starts with **two free rewinds**. Hold **R** or the on-screen rewind control while driving or at the streak-loss prompt. Every second held moves you back two seconds, up to four seconds or the start of the run. Release to lock in your position. The countdown gives you time to steer before the clock resumes. A quick tap moves back a quarter second. **Continue run** costs nothing. Turn off **Rewind prompts** in Settings to skip the crash dialog and keep manual rewinding.

Rewinding restores the clock, car, drift and points at that instant. The server replays every input, including discarded sections, so abandoned points never stack. Both drift and time rankings show how many rewinds the corresponding best run used. Pre-update records have zero. Returning to the grid still consumes one use. Restarting a run restores the two free uses.

### Rewarded ads

The [Vercel site](https://hakone-mountain-drift.vercel.app/) publishes the AdSense ownership meta tag and `/ads.txt` in production. Keep `H5_REWARDED_ADS` unset until the publisher, site and [H5 Games Ads application](https://support.google.com/adsense/answer/1705831?hl=en) are approved and the required consent messages are configured. Then set it to `1` in Vercel production and redeploy. GitHub Pages, local previews and the standalone edition have two free uses and skip the ad SDK.

Once enabled, pressing R after both uses offers a choice. **Find a rewarded ad** checks availability. **Watch ad** opts into one placement. Only Google's [adViewed callback](https://developers.google.com/ad-placement/apis/adbreak) earns an extra rewind in that attempt. Skipping or a missing ad leaves the player free to continue. The server binds each extra use to a one-time driver ticket, rate-limits claims and accepts retries. The Google H5 completion signal is client-side. A ticket prevents duplicate use, but cannot prove viewing by a human. Test the flow with `node tools/test-garage.cjs`, which uses a simulated placement and isolated boards.

The default steering assist helps recover when you let go of the wheel. Disable it in the pause menu for more direct control. Chase, Wide and Bumper views are available. Use Lite graphics for lower resolution and simpler lighting.

## Footage and physics

Open the [interactive motion study](analysis/index.html) with the original MP4 in `references/`. Use the arrow keys to step one frame at a time. The interactive chart links 14 body-axis observations to their source frames. The [complete scan](analysis/frames.csv) includes one row per decoded frame and the [hairpin data](analysis/corner.csv) includes the manual endpoints and stabilized travel directions.

The [driving model](src/drive.js) runs at 120 Hz. It calculates the slip at the front and rear axles from the car's travel direction, steering and rotation. The available tire grip is shared between cornering, acceleration and braking. Weight transfer, rear wheel spin and the time it takes the tires to grip again affect how a drift plays out. Body roll and pitch use separate damped springs.

The overhead sequence near **5:20** informed the quick initial rotation, the shallower slide under power and the exit as the rear tires hook up. The angles observed in the camera image are projections. The game's HUD reports the angle between the car's nose and its velocity on the road. The clip doesn't provide tire forces, steering inputs or a calibrated ground plane. Grip, stability and steering response are tuned for forgiving play. Disabling Assist removes the road-following correction and reduces stability help. The self-aligning steering and spin limits stay active.

## Graphics and sound

- The [parking area and roadside](src/overlook.js) include [two-storey inns, tea and soba shops, and plaster storehouses](src/architecture.js). Timber galleries, gable trim, split curtains, paper lanterns and posted bus timetables are built and batched with each road section. The [opening camera](src/camera.js) and menu render the same car as the timed run.
- The [garage](src/car.js) loads the selected car on demand. The [bodywork](src/coachwork.js) uses a local clear-coat reflection on High. Projectors and moving headlights, brake lamps, exhaust flames, wheel steering and tire rotation follow the simulation.
- Asphalt uses aggregate, procedural noise, painted lane wear, normal and roughness maps, ambient occlusion and rubber traces. High mode projects a low-resolution mirrored camera view onto the local road plane, refreshed every other frame while driving. Lite mode omits this extra pass. Rain adds moving drops, puddle ripples and spray at the rear wheels. Night replaces the warm sunlight with cool moonlight and amber pools under lamps. Reflections fade with distance as the grade changes.
- The [landscape](src/landscape.js) builds terrain around each road. Nearby shrubs, boulders, broadleaf trees and forested ridges move against the distant skyline. Two generated panoramas supply the visible sky and the basis for synthetic half-float HDR lighting maps. Sun radiance is added in code. Directional shadows use soft filtering. The [roadside forest](src/forest.js) draws instanced 3D cedars and branching deciduous trees with curved, backlit leaf clusters. Wind bends the branches and their shadows together. Distant trees use simpler geometry and the far hills use a canopy texture.
- [Mountain fog](src/mist.js) samples a moving field at different heights along the view ray and stops at the scene depth. The first 18 metres stay clear. Rain thickens the banks, and rewinding also reverses the wind. Lite uses four fog samples instead of seven and switches to simpler trees sooner.
- High mode approximates volumetric shafts by sampling occlusion toward the sun in screen space. The final pass adds contact shading, highlight bloom, speed-dependent peripheral motion blur and a color grade. The rear tires leave independent smoke trails that thicken with sustained slip under power. Upward shifts under power trigger brief exhaust jets. Sparks scatter and bounce away from the contact rail. The trail, tread marks and impacts follow the rewind clock.
- Web Audio synthesizes engine, intake, shifting, wind and tire slip. [Mountain Drift Radio](assets/audio/README.md) adds 52 calls by two commentators, crash and high-angle slide cues and an original 48-second loop of **Redline**. The commentators react to switches, near misses, growing streaks and mistakes. The cue sheet documents the ElevenLabs voices, scripts and asset IDs. Press Esc to open the right-hand drawer. Use **Preview voice** to audition drift calls while paused and set Master, In-game, Commentary and Music levels. Short screens have a separate Audio tab. Levels persist on this browser. Commentary temporarily lowers the music.
- The [artwork notes](assets/ARTWORK.md) include the built-in image generation prompts and saved texture paths. Three.js r180 and Barlow Condensed are bundled under their [MIT](vendor/THREE-LICENSE.txt) and [OFL](vendor/BARLOW-LICENSE.txt) licenses.

## Driver levels and daily challenges

**Change car** opens the collection. Select a locked car to preview its model. The garage keeps your current car selected for driving. **Paint** in the top bar applies any of twelve free colors to the selected car. **Factory paint** restores its original color. Each car has a separate saved finish.

| Driver level | XP | Automatic unlock | Handling |
| --- | ---: | --- | --- |
| 1 | 0 | Skyline R34 and RX-7 FD | Stability or easy rotation |
| 2 | 250 | Toyota Trueno AE86 | Light, rewards preserving momentum |
| 4 | 750 | Nissan Silvia S13 | Loose rear for longer slides |
| 7 | 1,500 | Honda NSX NA1 | Mid-engine balance and sharp turn-in |

Each level takes 250 XP. Finish within ten minutes to earn 100 XP plus 1 XP per 500 drift points, up to 200 XP before bonuses. Existing profiles get 100 XP for every finish saved before this update. Levels continue after the last car unlocks.

The **Daily** button shows three challenges with a countdown to midnight UTC. Drift time accumulates across eligible runs. The score challenge rotates through all three maps. Complete it and the rotating technical goal in individual runs. Each challenge pays once per day, up to 225 XP and 700 extra credits combined. The server determines the day on submission, checks car ownership and derives all measurements from the replay. Anonymous drivers can earn the same rewards privately. The offline edition uses the device clock and a separate local save.

## Garage and credits

Start with **500 CR**. Completing a verified run within ten minutes earns 300 CR plus 1 CR per 100 drift points, up to 1,000 CR before daily bonuses. Open **Upgrades** from the main menu to buy one of three levels for the engine, tires, brakes, suspension or steering. Each level costs 400, 800 or 1,400 CR respectively. Credits are shared, and parts belong to the selected car. Purchases fit immediately. Choose **Return to stock** or **Fit upgrades** at any time in the garage without paying again.

The [handling and upgrade definitions](src/progression.js) are shared between the game and the server. Garage saves use version checks on concurrent purchases. Recent replay fingerprints keep resubmissions from paying twice. The browser cannot submit its own balance.

## Leaderboard

`GET /api/leaderboard` defaults to Hakone. Use `?course=fuji-1` for Fuji Ridge or `?course=haruna-1` for Mount Haruna. Add `&class=tuned` for upgraded builds. Each course keeps separate stock and tuned records. The original `hakone-1` storage key and browser token are unchanged. Test automatic posting locally with `node build.mjs` and `node tools/test-garage.cjs`. The garage test intercepts all HTTP requests and verifies submissions against an in-memory leaderboard.

The server repeats the recorded 120 Hz input changes with the same course, car, owned parts and assist settings. It computes the results itself and keeps only the best 100 per category in a separate private Vercel Blob for each course. Each player's best time and highest score can come from different attempts. Ties use the other metric. The stored records contain the nickname, a pseudonymous driver ID, car and the two values. The server rejects supplied results, including scores, times and credits. It discards inputs after verification. The online game keeps pending replays in browser storage until acknowledged and retries them after a reload or reconnection. Keep site data and the same driver until the save completes. If storage is blocked, retry a failed save before leaving the page.

The optional integration test `node tools/test-cloud.mjs` needs a private Vercel Blob token in the environment. It tests conditional updates of larger saves and standings using temporary objects under `checks/`, then removes those objects. It never writes public rankings.

Drivers share their identity across browsers by linking a guest code or using the same social sign-in. Nicknames can repeat. Verification checks the replay against the physics model. It does not establish that the inputs came from a human.

## Analytics

The two published sites load the Google Analytics 4 tag only after a player allows it. Change the choice in the driver profile on each browser and site. Game events cover starts, finishes and leaderboard views. They include the course, car and stock or tuned class. The game excludes nicknames, replays and driver codes from these events. Offline copies, previews and local builds skip the tag. Run `node tools/test-analytics.mjs` to test both sites without contacting Google.

## Project layout

- `src/` contains the game and interfaces. `api/` exposes Vercel endpoints for accounts, profiles and rankings. `server/` verifies identities and replays, awards credits and saves progress.
- `assets/` contains the preview, textures, fonts and recorded audio. `vendor/` contains Three.js and license notices.
- `analysis/` contains the motion study. `references/` holds the local video and the original settings reference. Keep these source files local.
- `tools/` contains analysis and test scripts. `dist/` is the generated web build. The root `index.html` remains the portable offline game.

## Development

Each push to `main` triggers the [Pages workflow](https://github.com/abhimanyuthakur98/mountainDrift/actions/workflows/pages.yml). It installs dependencies from the lockfile, runs the driving tests, rebuilds the game from source, and publishes the web build with separately cached media and the share preview. If a test or build fails, the previous game stays live. Set `GAME_URL` to the live link to run the browser test against the deployment.

Use Node 22 or newer. Run `npm ci`, then `npm test` and `npm run build:web` to produce `dist/`. Vercel builds the same output and runs the API with a connected private Blob store. Keep storage credentials on the server. The project's GitHub Pages client uses the production Vercel API with an explicit origin policy. For a manual release from the linked checkout use `vercel deploy --prod` and check both the homepage and `/api/leaderboard`.

Edit the files in `src/` and rebuild the standalone page with `node build.mjs`. The build accepts a path to esbuild in the `ESBUILD` environment variable, a workspace copy at `.work/package/esbuild.exe`, or the esbuild package installed by `npm install`.

Run `node tools/test-phase3.mjs` for offline OAuth fixtures, save conflicts, all five cars on all three roads, migration, paint, level locks and daily reward validation. Run `node tools/test-drive.mjs` for the physics, scoring, impact, recovery and route tests. Run `node tools/test-scenery.mjs` for tree geometry, repeatable fog noise and roadside batching on every map. Run `node tools/test-browser.cjs` with Playwright installed and a Chromium browser available. The optional `CHROME_PATH` variable selects a Chrome executable. Set `HIGH=1` for a full High graphics run, or leave it unset for the Lite run. Both start in High mode and test switching quality. For frame times, run `node tools/bench-scenery.cjs` or add `--lite`. This drives the opening of each course locally at 1280 × 720 and measures real animation frame intervals. This test uses a controlled clock to replay keyboard inputs through the packaged game and checks for a complete run, a ×5 multiplier, the rewind limit, restart and console errors.

The study can be regenerated with Python, NumPy and OpenCV. Run `python tools/analyze.py`, then `python tools/corner.py`, then `node tools/build-study.mjs` from the project root. The source MP4 is read only. Frame numbering begins at zero and timestamps are based on 24000/1001 fps. The nose and tail measurements in `tools/corner.py` apply only to this clip.
