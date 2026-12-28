# Mountain Drift

For each completed game iteration, rebuild the standalone game with `node build.mjs` and run `node tools/test-drive.mjs`. Check the packaged game with `node tools/test-browser.cjs` when changing rendering, controls, or gameplay. Rebuild the motion study with `node tools/build-study.mjs` if its inputs change.

Commit the iteration's source, assets, tests, and updated build together. Push each completed iteration to `origin/main` at https://github.com/abhimanyuthakur98/mountainDrift.git unless the user requests another workflow. Verify the pushed commit on GitHub and include its link in the reply.

Respect `.gitignore` and leave unrelated local changes alone. Preserve remote history. If the remote has advanced, inspect and integrate its changes before pushing.

Pushes to `main` publish the game through `.github/workflows/pages.yml`. Check that the deployment succeeds and the [live game](https://abhimanyuthakur98.github.io/mountainDrift/) loads before reporting a release. The browser test accepts the live URL in `GAME_URL`.
