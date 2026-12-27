"""Blender 4.3+ · procedural VEYNELO studio headset.
blender -b -t 4 -P media/model/headset.py -- /path/to/out [size] [samples] [glb]
The compact GLB and the offline print share proportions and material names.
"""
import sys
import math
from pathlib import Path

import bpy
from mathutils import Vector, Matrix, Quaternion
from math import pi, sin, cos, radians, copysign

args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve()
out.mkdir(exist_ok=True, parents=True)
size=int(args[1]) if len(args)>1 else 768
samples=int(args[2]) if len(args)>2 else 36
lod='glb' in args
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene

def color(hexval):
    def linear(n):
        s=int(n,16)/255
        return s/12.92 if s<=.04045 else ((s+.055)/1.055)**2.4
    return tuple(linear(hexval[i:i+2]) for i in (0,2,4))+(1.,)

def material(name, hexval, metal=0, matte=.48, grain=0, glow=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=color(hexval)
    nt=m.node_tree
    bs=nt.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=color(hexval)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=matte
    if grain and not lod:
        noise=nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=grain
        noise.inputs['Detail'].default_value=2.8
        bump=nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.21
        bump.inputs['Distance'].default_value=.012
        nt.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    if glow:
        bs.inputs['Emission Color'].default_value=color(hexval)
        bs.inputs['Emission Strength'].default_value=glow
    return m

pad=material('Foam · graphite','211e2a',0,.58,125)
lining=material('Alcantara · inside','121018',0,.88,168)
band=material('Enamel · plum','282536',.26,.32,215)
titan=material('Titanium · brushed','65606b',.84,.29,292)
dark=material('Powder coated','14121d',.35,.34,155)
shell=material('Enclosure · graphite','312f42',.32,.31,244)
face=material('Dial · satin','201e2e',.4,.37,210)
polish=material('Trim · obsidian','191523',.87,.21)
copper=material('Trim · anodised','e57848',.72,.28)
peach=material('Signal · amber','ff974b',.18,.25,0,1.2)
core=material('Signal · light','ffb663',.08,.27,0,1.9)
liner=material('Band · cinnamon','b3532c',.12,.49,116)
rose=material('Signal · coral','ff6934',.25,.34,0,1.25)
cold=material('Reflection · iris','8d78fe',.18,.35,0,1.35)

def setmat(o,mat):
    o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    return o

def mesh(name,vertices,faces,mat):
    me=bpy.data.meshes.new(name)
    me.from_pydata(vertices,[],faces);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    return setmat(o,mat)

def shape(name,sections,mat,wrap=False,reverse=False):
    cols=len(sections[0])
    faces=[]
    for j in range(len(sections)-(not wrap)):
        a=j*cols;b=(j+1)%len(sections)*cols
        for i in range(cols):
            q=(i+1)%cols
            faces.append((a+i,a+q,b+q,b+i))
    if not wrap:
        faces.extend([tuple(reversed(range(cols))),tuple(range((len(sections)-1)*cols,len(sections)*cols))])
    if reverse:faces=[tuple(reversed(f)) for f in faces]
    o=mesh(name,[v for section in sections for v in section],faces,mat)
    if not wrap:
        for p in o.data.polygons[-2:]:p.use_smooth=False
    return o

def box(name,center,dims,roundness,mat,rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    o=bpy.context.object;o.name=name
    o.data.transform(Matrix.Diagonal((*dims,1.)))
    if rot is not None:
        o.rotation_mode='QUATERNION';o.rotation_quaternion=rot
    b=o.modifiers.new('Fillet','BEVEL');b.width=roundness;b.segments=3 if lod else 6
    b.harden_normals=True
    w=o.modifiers.new('Smooth caps','WEIGHTED_NORMAL');w.keep_sharp=True
    return setmat(o,mat)

def pipe(name,points,r,mat,cyclic=False):
    curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D'
    curve.resolution_u=6 if lod else 18;curve.bevel_depth=r
    curve.bevel_resolution=2 if lod else 4
    curve.use_fill_caps=True
    spline=curve.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
    for p,co in zip(spline.bezier_points,points):
        p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
    spline.use_cyclic_u=cyclic
    o=bpy.data.objects.new(name,curve);bpy.context.collection.objects.link(o)
    curve.materials.append(mat)
    return o

def signed(v,p):
    return copysign(abs(v)**p,v)

# One continuous arch with a curved metal core, ribbed underside and a bright inset.
def arch(name,radius,height,origin,depth,thickness,reach,mat,e=.54,segments=80,y=0):
    sections=[]
    n=12 if lod else 32
    count=int(segments*.6) if lod else segments
    for j in range(count+1):
        a=radians(reach)*(2*j/count-1)
        pts=[]
        for i in range(n):
            u=2*pi*i/n
            k=thickness*signed(sin(u),e)
            pts.append(((radius+k)*sin(a), y+depth*signed(cos(u),e), origin+(height+k)*cos(a)))
        sections.append(pts)
    return shape(name,sections,mat)

arch('Spring steel',1.445,1.61,.34,.218,.039,93,titan)
arch('Spine',1.45,1.62,.34,.291,.094,77,band)
arch('Inner welt',1.368,1.54,.34,.269,.038,72,copper)
arch('Suspension',1.306,1.471,.34,.268,.097,65,liner,.79)
arch('Cushion',1.255,1.415,.34,.251,.084,59,pad,.76)
for s in [-1,1]:
    arch('Edge binding',1.466,1.636,.34,.02,.014,73,copper,.9,y=s*.286)
    if not lod:
        for j in range(-44,45):
            ang=radians(j*1.33)
            pipe('Sewn stitch',[(1.248*sin(a),s*.251,.34+1.412*cos(a)) for a in [ang-.006,ang+.006]],.0036,titan)
    box('Adjuster',(s*1.42,0,.67),(.267,.61,.405),.081,polish,Quaternion((0,1,0),s*-.15))
    box('Collar',(s*1.445,0,.521),(.267,.614,.069),.025,copper,Quaternion((0,1,0),s*-.15))
    box('Clevis',(s*1.42,0,.24),(.282,.38,.32),.085,dark)
    box('Rail',(s*1.5,0,.2),(.067,.236,.34),.03,titan)
    for j in range(3):
        box('Grip',(s*1.561,0,.648+j*.058),(.014,.205,.013),.006,copper,Quaternion((0,1,0),s*-.15))

# The ear pads lean inwards with a completely separate inner bowl.
def ear(s):
    center=Vector((s*1.226,0,-.68))
    rot=Quaternion((0,1,0),s*.16) @ Quaternion((0,0,1),s*-.075)
    def xyz(u,y,z):return center+rot@Vector((s*u,y,z))
    def disc(name,profile,mat,sy=.953,sz=1.032,n=None,p=1.0,wrap=False):
        sections=[]
        n=n or (40 if lod else 112)
        for u,r in profile:
            sections.append([xyz(u,sy*r*signed(cos(2*pi*i/n),p),sz*r*signed(sin(2*pi*i/n),p)) for i in range(n)])
        return shape(name,sections,mat,reverse=s<0,wrap=wrap)
    def trim(name,u,r,th,mat,sy=1,sz=1):
        points=8 if lod else 16
        return disc(name,[(u+th*sin(2*pi*j/points),r+th*cos(2*pi*j/points)) for j in range(points)],mat,sy,sz,wrap=True)
    def part(name,pos,dims,rad,mat,rotation=None):
        return box(name,xyz(*pos),dims,rad,mat,rot @ (rotation or Quaternion()))
    disc('Inner ear', [(-.13,.62),(-.118,.76),(-.06,.81),(.015,.79)],lining)
    disc('Gel ear pad',[(-.065,.79),(-.11,.838),(-.2,.86),(-.34,.86),(-.437,.835),(-.505,.78),(-.548,.711),(-.56,.621),(-.541,.53),(-.505,.484),(-.421,.432),(-.28,.413),(-.155,.438),(-.071,.476)],pad,p=.923,wrap=True)
    disc('Inner aperture',[(-.06,.422),(-.05,.53),(-.02,.72),(.05,.814),(.102,.822)],dark)
    if not lod:
        for j in range(3):
            disc('Ultrasound weld',[(u-j*.023,r) for u,r in [(-.204,.858),(-.208,.864),(-.216,.864),(-.217,.858)]],lining,p=.923)
    disc('Spring joint',[(-.045,.838),(-.028,.862),(.075,.862),(.094,.83)],polish)
    disc('Case · inlay',[(.033,.866),(.06,.87),(.102,.864),(.105,.83)],copper)
    disc('Ear cup',[(.088,.845),(.101,.872),(.126,.88),(.212,.875),(.304,.841),(.369,.786),(.394,.731),(.401,.61)],shell)
    disc('Engraved seat',[(.363,.73),(.385,.77),(.419,.744),(.439,.671),(.44,.57)],dark,1,1)
    trim('Anodised concentric',.398,.744,.019,copper)
    trim('Precision rim',.426,.673,.021,titan)
    disc('Dial · reveal',[(.416,.675),(.467,.643),(.491,.589),(.497,.52)],polish,1,1)
    trim('Peripheral light',.458,.644,.014,peach)
    disc('Dial',[(.45,.635),(.481,.623),(.507,.565),(.521,.503),(.527,.381),(.529,.273),(.531,.08)],face,1,1)
    if not lod:
        for i in range(8):
            trim('Turned grooves',.508+i*.001,.56-i*.005,.0019,polish)
        for i in range(96):
            a=i*pi/48
            part('Dial index',(.481,.601*cos(a),.601*sin(a)),(.009,.024 if i%8 else .043,.0065),.002,copper if not i%8 else titan,Quaternion((1,0,0),a))
    # Recessed illuminated six-bar crest, lengths from public/brand.js.
    for j,(x,length) in enumerate([(26,14),(41,34),(56,52),(72,52),(87,34),(102,14)]):
        y=s*(x-64)*.00724
        z=(26-length/2)*.0075
        part('Mark · socket',(.524,y,z),(.043,.094,length*.0075+.032),.021,polish)
        part('Mark · bar',(.547,y,z),(.036,.066,length*.0075),.017,[core,core,peach,peach,rose,rose][j])
    # The U-shaped support attaches to the pivots at the sides.
    pipe('Yoke',[xyz(.125,y,z) for y,z in [(-.863,.01),(-.745,.516),(-.464,.807),(0,.93),(.464,.807),(.745,.516),(.863,.01)]],.061,titan)
    part('Pivot key',(.12,0,.922),(.277,.401,.18),.065,band)
    for h in (-1,1):
        part('Hinge',(.124,h*.844,.007),(.24,.19,.21),.079,dark)
        part('Hinge · stud',(.124,h*.941,.007),(.13,.034,.13),.017,copper)
    if s==1:
        part('Mic socket',(.237,-.738,-.411),(.227,.192,.213),.079,polish)
        pipe('Mic · flex',[xyz(.24,-.772,-.402),xyz(.211,-1.154,-.48),xyz(-.11,-1.49,-.542),xyz(-.592,-1.707,-.593),xyz(-1.089,-1.782,-.578)],.046,band)
        part('Boom end',(-1.132,-1.794,-.576),(.516,.203,.203),.097,polish,Quaternion((0,0,1),.1))
        part('Mic window',(-1.238,-1.874,-.576),(.202,.055,.102),.026,titan,Quaternion((0,0,1),.1))
        part('Mic signal',(-.982,-1.777,-.576),(.048,.21,.21),.023,peach,Quaternion((0,0,1),.1))
        for i in range(4):
            part('Port',(-1.292+.036*i,-1.903,-.576),(.014,.007,.055),.003,lining)
for s in [-1,1]:ear(s)

if lod:
    # Batch by material to keep draw calls low and leave signal colors editable.
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.convert(target='MESH')
    for mat in bpy.data.materials:
        batch=[o for o in sc.objects if o.type=='MESH' and o.active_material==mat]
        if not batch: continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in batch:o.select_set(True)
        bpy.context.view_layer.objects.active=batch[0]
        if len(batch)>1:bpy.ops.object.join()
        batch[0].name=mat.name
    bpy.ops.export_scene.gltf(filepath=str(out/'headset.glb'),export_format='GLB',export_yup=True,export_apply=True,export_texcoords=False)
else:
    def point(o,target=(0,0,0)):
        o.rotation_mode='QUATERNION'
        o.rotation_quaternion=(Vector(target)-o.location).to_track_quat('-Z','Y')
    def key(name,loc,power,size,tint,y=None):
        ld=bpy.data.lights.new(name,type='AREA')
        ld.energy=power;ld.color=color(tint)[:3]
        ld.shape='RECTANGLE' if y else 'DISK';ld.size=size
        if y:ld.size_y=y
        o=bpy.data.objects.new(name,ld);o.location=loc;bpy.context.collection.objects.link(o);point(o)
    key('Softbox · paper',(1,-4,5.5),655,4.5,'fff3e6',1.95)
    key('Strip · apricot',(-4,-1.5,1.8),710,1.85,'ff8a56',5)
    key('Edge · lilac',(.7,2.3,3.7),830,3.2,'8a76ff',1.3)
    key('Fill · white',(4.3,-3.8,-.7),337,1.85,'c5c7ff',4.1)
    key('Bottom · warm',(.7,.7,-4),300,3,'ff7d45',1)
    world=bpy.data.worlds.new('Studio');sc.world=world
    world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=color('908ca8')
    world.node_tree.nodes['Background'].inputs[1].default_value=.4
    camera=bpy.data.cameras.new('Camera')
    co=bpy.data.objects.new('Camera',camera);bpy.context.collection.objects.link(co)
    sc.camera=co
    co.location=(5.95,-4.9,2.08)
    point(co,(0,-.015,-.03));co.rotation_quaternion @= Quaternion((0,0,1),radians(13))
    camera.type='ORTHO';camera.ortho_scale=4.82
    sc.render.engine='CYCLES';sc.cycles.device='CPU'
    sc.cycles.samples=samples;sc.cycles.use_denoising=False;sc.cycles.max_bounces=5
    sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGBA';sc.render.resolution_percentage=100
    sc.render.resolution_x=sc.render.resolution_y=size
    sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
    sc.render.filepath=str(out/'headset.png')
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'headset.blend'),compress=True)
    bpy.ops.render.render(write_still=True)
