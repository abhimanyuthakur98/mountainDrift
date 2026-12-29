# Car model credits

Both vehicle meshes are original uploads by [Lexyc16](https://sketchfab.com/Lexyc16), distributed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit and source links are available in the game's Controls tab. Each source GLB embeds the author, license, and original Sketchfab URL in `asset.extras`.

| Packaged mesh | Source | GLB archived by [Objaverse](https://huggingface.co/datasets/allenai/objaverse) |
| --- | --- | --- |
| r34.car | [Nissan Skyline R34 GT-R](https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-126/ff8fb2251dfa4bb9979e7022c5a6666c.glb) |
| fd.car | [Mazda RX-7 FD](https://sketchfab.com/3d-models/mazda-rx-7-fd-d35ff630df614771b82e7b2f59035b1e) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-000/d35ff630df614771b82e7b2f59035b1e.glb) |

Mountain Drift adapts the meshes with axis, scale and origin changes, quantized and welded vertices, material batching, separate wheel pivots, replacement materials and textures, working lights, plates, exhaust and animation. The [license permits commercial reuse with attribution](https://creativecommons.org/licenses/by/4.0/). It [does not license trademarks](https://creativecommons.org/licenses/by/4.0/legalcode.en#s2b). No brand or artist endorsement is implied.

## Rebuild the compact geometry

The packed files are checked in. To regenerate them from the two GLBs above, run the following commands from the repository root with Node 22 or newer. No source textures or model downloads are required by the running game.

```
node tools/pack-car.mjs r34 .work/models/lex.glb
node tools/pack-car.mjs fd .work/models/fd.glb
```

| File | Source SHA-256 |
| --- | --- |
| lex.glb | `4436C0FAAD3892E6250856EFF6B60DFBCA7EE1E8B2E3B6336A6C4C2F6834A1B7` |
| fd.glb | `B40AE6B0F60ACA70509188C3C844AE80418D94729CB789B14E2CE887C06948A0` |
