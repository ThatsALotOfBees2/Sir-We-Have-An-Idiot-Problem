import sys, bpy
src, dst = sys.argv[1], sys.argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arms=[o for o in bpy.data.objects if o.type=='ARMATURE']
print("objects", len(bpy.data.objects), "armatures", [ (a.name, len(a.data.bones)) for a in arms])
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB')
print("exported", dst)
