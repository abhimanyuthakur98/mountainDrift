# Car model credits

All five vehicle meshes are original uploads by [Lexyc16](https://sketchfab.com/Lexyc16), distributed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Credit and source links are available in the game's Controls tab. Each source GLB embeds the author, license, and original Sketchfab URL in `asset.extras`.

| Packaged mesh | Source | GLB archived by [Objaverse](https://huggingface.co/datasets/allenai/objaverse) |
| --- | --- | --- |
| r34.car | [Nissan Skyline R34 GT-R](https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-126/ff8fb2251dfa4bb9979e7022c5a6666c.glb) |
| fd.car | [Mazda RX-7 FD](https://sketchfab.com/3d-models/mazda-rx-7-fd-d35ff630df614771b82e7b2f59035b1e) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-000/d35ff630df614771b82e7b2f59035b1e.glb) |
| ae86.car | [Toyota Corolla AE86 Trueno](https://sketchfab.com/3d-models/toyota-corolla-ae86-trueno-fe02fba6302e450ea8424591493341ea) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-023/fe02fba6302e450ea8424591493341ea.glb) |
| s13.car | [Nissan Silvia S13](https://sketchfab.com/3d-models/nissan-silvia-s13-e398ad20e83d42e581ab43438d5b6e49) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-072/e398ad20e83d42e581ab43438d5b6e49.glb) |
| nsx.car | [Honda NSX 1990](https://sketchfab.com/3d-models/honda-nsx-1990-1cc15628a00a4739a6b6c01128927c8d) | [Original file](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-009/1cc15628a00a4739a6b6c01128927c8d.glb) |

Mountain Drift adapts the meshes with axis, scale and origin changes, quantized and welded vertices, material batching, separate wheel pivots, replacement materials and textures, working lights, plates, exhaust and animation. The [license permits commercial reuse with attribution](https://creativecommons.org/licenses/by/4.0/). It [does not license trademarks](https://creativecommons.org/licenses/by/4.0/legalcode.en#s2b). No brand or artist endorsement is implied.

## Rebuild the compact geometry

The packed files are checked in. To regenerate them from the GLBs above, run the following commands from the repository root with Node 22 or newer. No source textures or model downloads are required by the running game.

```
node tools/pack-car.mjs r34 .work/models/lex.glb
node tools/pack-car.mjs fd .work/models/fd.glb
node tools/pack-car.mjs ae86 .work/models/ae86.glb
node tools/pack-car.mjs s13 .work/models/s13.glb
node tools/pack-car.mjs nsx .work/models/nsx.glb
```

| File | Source SHA-256 |
| --- | --- |
| lex.glb | `4436C0FAAD3892E6250856EFF6B60DFBCA7EE1E8B2E3B6336A6C4C2F6834A1B7` |
| fd.glb | `B40AE6B0F60ACA70509188C3C844AE80418D94729CB789B14E2CE887C06948A0` |
| ae86.glb | `4CB174EB7AA032BE6E845AA867F5AA310C9D641933C527070769B020F39BA1CE` |
| s13.glb | `9C151150B06E5D179237BECD92BEFC34EE1F9D3EB36E6E09AB366E71498C1973` |
| nsx.glb | `16828F079FF8581ED716B1CB5253D27CDAF35CBF95116FA11FBF628D1F44F379` |
