# Asset credits

All files in this folder are derived from **CC0 (public domain)** assets by
[Poly Haven](https://polyhaven.com) (downloaded from dl.polyhaven.org at build time by
`src/world/tools/build_assets.py`, then resized / re-encoded to WebP or 1k RGBE).
CC0 requires no attribution; this list is kept for provenance.

## HDRIs (sky + image-based lighting)

| theme | asset | source | license | processing |
|---|---|---|---|---|
| canyon | kloofendal_48d_partly_cloudy_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_48d_partly_cloudy_puresky_4k.hdr (https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | CC0 | rotated, sun extracted to a directional light, lower hemisphere replaced by ground colour |
| ice | kloofendal_overcast_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_overcast_puresky_4k.hdr (https://polyhaven.com/a/kloofendal_overcast_puresky) | CC0 | rotated, sun extracted to a directional light, lower hemisphere replaced by ground colour |
| city | overcast_soil_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/overcast_soil_puresky_4k.hdr (https://polyhaven.com/a/overcast_soil_puresky) | CC0 | rotated, sun extracted to a directional light, lower hemisphere replaced by ground colour, re-lit as an overcast night with city light pollution |
| industrial | wasteland_clouds_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/wasteland_clouds_puresky_4k.hdr (https://polyhaven.com/a/wasteland_clouds_puresky) | CC0 | rotated, sun extracted to a directional light, lower hemisphere replaced by ground colour |
| concrete | kloofendal_28d_misty_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_28d_misty_puresky_4k.hdr (https://polyhaven.com/a/kloofendal_28d_misty_puresky) | CC0 | rotated, sun extracted to a directional light, lower hemisphere replaced by ground colour |

## PBR texture sets (albedo `col`, OpenGL normal `nrm`, AO/roughness/metal `arm`; arm only at 1k)

| asset | source | license |
|---|---|---|
| cliff_side (1k, 2k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/cliff_side/ (https://polyhaven.com/a/cliff_side) | CC0 |
| sandy_gravel_02 (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/sandy_gravel_02/ (https://polyhaven.com/a/sandy_gravel_02) | CC0 |
| rocky_trail_02 (1k, 2k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/rocky_trail_02/ (https://polyhaven.com/a/rocky_trail_02) | CC0 |
| snow_02 (1k, 2k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/snow_02/ (https://polyhaven.com/a/snow_02) | CC0 |
| snow_03 (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/snow_03/ (https://polyhaven.com/a/snow_03) | CC0 |
| rock_boulder_dry (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/rock_boulder_dry/ (https://polyhaven.com/a/rock_boulder_dry) | CC0 |
| rock_face (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/rock_face/ (https://polyhaven.com/a/rock_face) | CC0 |
| asphalt_02 (1k, 2k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/asphalt_02/ (https://polyhaven.com/a/asphalt_02) | CC0 |
| concrete_pavement (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/concrete_pavement/ (https://polyhaven.com/a/concrete_pavement) | CC0 |
| metal_plate (1k, 2k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/metal_plate/ (https://polyhaven.com/a/metal_plate) | CC0 |
| metal_grate_rusty (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/metal_grate_rusty/ (https://polyhaven.com/a/metal_grate_rusty) | CC0 |
| corrugated_iron_02 (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/corrugated_iron_02/ (https://polyhaven.com/a/corrugated_iron_02) | CC0 |
| rust_coarse_01 (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/rust_coarse_01/ (https://polyhaven.com/a/rust_coarse_01) | CC0 |
| concrete_wall_008 (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/concrete_wall_008/ (https://polyhaven.com/a/concrete_wall_008) | CC0 |
| forest_ground_04 (1k, 2k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/forest_ground_04/ (https://polyhaven.com/a/forest_ground_04) | CC0 |
| leafy_grass (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/leafy_grass/ (https://polyhaven.com/a/leafy_grass) | CC0 |
| mossy_rock (1k) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/<res>/mossy_rock/ (https://polyhaven.com/a/mossy_rock) | CC0 |

## Model material packs (mat/)

Channel-packed by `src/models/tools/build_material_assets.py` (details in `mat/CREDITS.md`).

| asset | used for | source | license |
|---|---|---|---|
| green_metal_rust | painted steel (paint layer of the hard pack: albedo detail, normal, roughness, AO) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/ (https://polyhaven.com/a/green_metal_rust) | CC0 |
| rusty_metal_02 | bare steel with rust spots (steel layer + rust mask of the hard pack) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/ (https://polyhaven.com/a/rusty_metal_02) | CC0 |
| leather_white | fine grain (poly pack: polymer, rubber, glove leather) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/leather_white/ (https://polyhaven.com/a/leather_white) | CC0 |
| hessian_230 | plain weave (fabric pack: sleeves, uniforms, straps) | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hessian_230/ (https://polyhaven.com/a/hessian_230) | CC0 |
