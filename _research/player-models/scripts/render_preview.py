import sys, bpy, math, mathutils
src, dst = sys.argv[1], sys.argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
# bounds
mn = mathutils.Vector((1e9,)*3); mx = mathutils.Vector((-1e9,)*3)
dg = bpy.context.evaluated_depsgraph_get()
for o in sc.objects:
    if o.type == 'MESH':
        oe = o.evaluated_get(dg)
        for c in oe.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
ctr = (mn+mx)/2; h = (mx-mn).length
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam)
cam.data.lens = 50
# figure up-axis: glTF importer converts Y-up to Z-up
cam.location = ctr + mathutils.Vector((h*0.35, -h*1.6, h*0.1))
d = ctr - cam.location; cam.rotation_euler = d.to_track_quat('-Z','Y').to_euler()
sc.camera = cam
for loc, e in (((3,-4,5), 3.0), ((-4,-2,3), 1.5)):
    L = bpy.data.objects.new("l", bpy.data.lights.new("l", 'SUN')); L.data.energy = e
    L.rotation_euler = (mathutils.Vector((0,0,0))-mathutils.Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(L)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.35,0.37,0.4,1)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24
sc.render.resolution_x = 640; sc.render.resolution_y = 800
sc.render.filepath = dst
bpy.ops.render.render(write_still=True)
print("rendered", dst, "bounds", tuple(mn), tuple(mx))
