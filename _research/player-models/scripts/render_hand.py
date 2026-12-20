import bpy, sys, math, mathutils
glb, out, bone = sys.argv[-3], sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
arm=[o for o in bpy.context.scene.objects if o.type=='ARMATURE'][0]
b=arm.pose.bones[bone]
tgt=arm.matrix_world@b.head
sc=bpy.context.scene
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
cam.lens=50; cam.clip_start=0.01
co.location=tgt+mathutils.Vector((0.0,-0.35,0.12))
co.rotation_euler=(tgt-co.location).to_track_quat('-Z','Y').to_euler()
for i,(r,e) in enumerate([((50,0,30),4),((60,0,-120),2)]):
    l=bpy.data.lights.new(f'l{i}','SUN'); l.energy=e; lo=bpy.data.objects.new(f'l{i}',l); sc.collection.objects.link(lo); lo.rotation_euler=[math.radians(a) for a in r]
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.3,0.3,0.32,1)
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=False
sc.render.resolution_x=500; sc.render.resolution_y=400
sc.render.filepath=out
bpy.ops.render.render(write_still=True)
