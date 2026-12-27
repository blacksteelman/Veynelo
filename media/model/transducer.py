"""A physical, front-on aluminium transducer. Renders two lightweight plates.
blender -b -t 4 -P media/model/transducer.py -- /tmp/model 600 32
The app supplies the luminous scale, live levels, label and avatar in the DOM.
"""
import sys,math
from pathlib import Path
import bpy
from math import sin,cos,pi
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve();out.mkdir(parents=True,exist_ok=True)
size=int(args[1]) if len(args)>1 else 600
samples=int(args[2]) if len(args)>2 else 32
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
world=bpy.data.worlds.new('Soft room')
world.color=(.35,.38,.44);scene.world=world

def mat(name,metal,rough,day,night):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Roughness'].default_value=rough
    n.inputs['Metallic'].default_value=metal
    m['day']=day;m['night']=night
    return m
alloy=mat('Knurled aluminium',.83,.31,(.65,.62,.61),(.105,.100,.122))
chrome=mat('Turned bright edge',.92,.26,(.78,.80,.84),(.35,.35,.4))
rubber=mat('Soft suspension',.27,.56,(.54,.52,.50),(.036,.033,.047))
rim=mat('Rear housing',.64,.38,(.76,.75,.74),(.067,.063,.08))
slot=mat('Scale bed',.1,.58,(.35,.35,.37),(.014,.012,.02))
def ring(name,profile,m,knurl=0):
    n=knurl*4 if knurl else 360
    verts=[];faces=[]
    for i in range(n):
        u=i*2*pi/n
        for r,h in profile:
            if knurl:
                h-=.0045*(1+cos(u*knurl))
                r+=.002*cos(u*knurl)
            verts.append((r*cos(u),r*sin(u),h))
    k=len(profile)
    for i in range(n):
        j=(i+1)%n
        for a in range(k):
            b=(a+1)%k
            faces.append((i*k+a,i*k+b,j*k+b,j*k+a))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces);mesh.materials.append(m);mesh.update()
    obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj)
    for p in mesh.polygons:p.use_smooth=True
    return obj

# The lathe profiles go from the hole to the outside along the visible face.
ring('Back',[ (.622,0),(.623,.055),(.63,.068),(.65,.07),(.961,.07),(.976,.066),(.985,.057),(.992,.042),(.995,.022),(.995,0),(.986,-.005),(.63,-.005)],rim)
ring('Outer glint',[(.966,.062),(.973,.067),(.98,.066),(.985,.06),(.983,.046),(.97,.046)],chrome)
ring('Packing',[(.661,.07),(.67,.092),(.685,.097),(.706,.09),(.77,.09),(.925,.10),(.941,.095),(.948,.083),(.953,.067),(.953,.03),(.665,.03)],slot)
ring('Enamel',[(.664,.081),(.67,.11),(.677,.117),(.691,.12),(.71,.12),(.72,.115),(.735,.104),(.81,.104),(.836,.104),(.85,.096),(.854,.084),(.844,.056),(.673,.056)],rubber)
ring('Lip',[(.621,.056),(.622,.114),(.63,.127),(.641,.132),(.649,.132),(.659,.127),(.666,.109),(.669,.09),(.666,.075),(.642,.058)],alloy)
ring('Inner polish',[(.637,.128),(.642,.135),(.65,.136),(.654,.132),(.65,.127),(.641,.125)],chrome)
ring('Milled ring',[(.843,.084),(.851,.111),(.855,.116),(.875,.125),(.889,.128),(.91,.126),(.926,.118),(.934,.108),(.934,.082),(.927,.073),(.86,.071)],alloy,132)
ring('Shoulder',[(.818,.101),(.821,.128),(.832,.139),(.846,.142),(.863,.138),(.882,.127),(.89,.114),(.891,.098),(.88,.083),(.825,.078)],alloy)
ring('Cross bevel',[(.815,.098),(.816,.127),(.822,.139),(.827,.141),(.832,.136),(.835,.124),(.836,.101)],chrome)
ring('Dial',[(.662,.096),(.668,.135),(.685,.158),(.7,.167),(.719,.17),(.739,.169),(.758,.164),(.774,.157),(.785,.148),(.795,.134),(.803,.109),(.803,.093),(.78,.075),(.67,.07)],rim)
ring('Turned dial line',[(.683,.152),(.687,.16),(.694,.163),(.699,.158),(.696,.149)],chrome)
for k in range(8):
    x=.70+k*.01
    z=.171-((x-.721)/.063)**2*.023
    ring('Turned grain',[(x,z-.006),(x+.001,z+.001),(x+.002,z+.001),(x+.003,z-.005)],alloy)
cam=bpy.data.cameras.new('Front')
co=bpy.data.objects.new('Front',cam);scene.collection.objects.link(co);co.location.z=6
cam.type='ORTHO';cam.ortho_scale=2.07;scene.camera=co

def lamp(name,power,loc,side,colour,aspect=1):
    data=bpy.data.lights.new(name,'AREA')
    data.shape='RECTANGLE';data.size=side;data.size_y=side*aspect
    data.energy=power;data.color=colour
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location=loc;obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
lamp('Tall softbox',95,(-2.4,2.9,3.4),2.4,(1,.92,.88),.46)
lamp('Edge',54,(2,.6,1.4),1.1,(.85,.88,1),.23)
lamp('Key',22,(-1.2,-2.4,2.3),.7,(1,.95,.92),.5)
lamp('Hairline',20,(.2,3,1.4),2,(1,.97,.93),.18)
scene.render.engine='CYCLES';scene.cycles.samples=samples;scene.cycles.max_bounces=4
scene.render.film_transparent=True;scene.cycles.use_denoising=False
scene.render.resolution_x=scene.render.resolution_y=size;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
for style in ['night','day']:
    for m in bpy.data.materials:
        if style in m:
            m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=tuple(m[style])+(1,)
    scene.render.filepath=str(out/(style+'.png'))
    bpy.ops.render.render(write_still=True)
