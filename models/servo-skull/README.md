# Servo skull with torn wires

`servo_skull_wires.blend` (Blender 5.3, 1 unit = 1 cm, front faces -Y, root empty `Servo Skull` at the origin).

- **Torn wires** (collection `Torn Wires`): 5 meshes skinned to the armature `Wires Rig`, child of `Servo Skull`.
  Root bone `Wires_Root` (no deform), one chain per wire from the ports under the skull to the torn end:
  `Wire_Spine_01..08`, `Wire_Hose_01..06`, `Wire_Conduit_01..04`, `Wire_Lead_A_01..04`, `Wire_Lead_B_01..03`.
  Bones about 2.6 cm, weights by length along the wire (2 influences max). No animation or simulation in the file:
  the swing comes from physics in the app (pin bone `_01` of each chain to the skull). About 270k tris for the wires.
- **Forehead brow plate** seated on the bone (it used to sink in).
- The skull's materials are procedural Cycles node groups; bake them to textures before a glTF export.

`scripts/fix_brow.py` and `scripts/build_wires.py` turn the original `servo_skull.blend` into this file:

    blender -b servo_skull.blend --python scripts/fix_brow.py -- step1.blend
    blender -b step1.blend --python scripts/build_wires.py -- servo_skull_wires.blend --check

## Credits
- Forehead, dome, temples and base of the skull from the Visible Human CT data: Courtesy of the U.S. National Library of Medicine. This does not mean they endorse this project.
- Face bones, teeth and bone seams: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/). Changed: reshaped, smoothed, joined to the other skull and partly broken away. **Keep this line when you share the model.**
- Metal scans from Poly Haven (CC0): rusty_metal_sheet, rust_coarse_01, rusty_metal_04, rusty_metal_02, metal_plate_02, green_metal_rust.
- Unofficial fan project, not connected to Games Workshop.
