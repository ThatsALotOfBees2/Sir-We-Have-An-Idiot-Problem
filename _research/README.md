# Research material (not game code)
- ui-mockups/: the three UI mockup directions. The user chose a-tactical ("Tactical Glass"); b-holo and c-industrial are graft sources. compare.png compares all three.
- player-models/rbt/: Microsoft Rocketbox avatars (MIT, see LICENSE-ROCKETBOX.md + CREDITS.md in each folder), from the ch-bas/rocketbox-threejs release GLBs (meshopt + WebP). high/ (~6.8 MB, 15.4k tris, Biped rig with 80 bones incl. 30 finger bones), mid/ (~2 MB), anims/.
- player-models/m2m/: Mesh2Motion clips (CC0): rifle idle/run, sprint, slide, crouch walk, jump, death.
- player-models/eval/: viewer.html + jobs_rt.json = working SkeletonUtils retarget prototype (Mesh2Motion clips onto the Rocketbox rig); shots/ = previews.
- player-models/scripts/: glbinfo.py, inspect.mjs, bpy round-trip/render helpers (pip install bpy works in a venv for Blender-as-Python).
