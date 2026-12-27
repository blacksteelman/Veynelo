"""Original VEYNELO acoustic sculpture surrounding the circular voice view. Blender 4.3+, Cycles.
blender -b -t 4 -P media/model/orbit.py -- <out> [width] [samples] [night|day] [variant]
Orthographic illustration for the call. Never doubles as measured audio data.
"""
import sys
from pathlib import Path
from math import sin,cos,exp,pi
import bpy
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve()
out.mkdir(exist_ok=True,parents=True)
width=int(args[1]) if len(args)>1 else 1920
samples=int(args[2]) if len(args)>2 else 32
style=args[3] if len(args)>3 else 'night'
variant=int(args[4]) if len(args)>4 else 0
day=style=='day'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sys.path.insert(0,str(Path(__file__).parent))
from studio_kit import color,material,mesh

def point_at(o,pt):
    o.rotation_euler=(Vector(pt)-o.location).to_track_quat('-Z','Y').to_euler()
def area(name,power,loc,size,aspect,colour,target):
    data=bpy.data.lights.new(name,'AREA')
    data.shape='RECTANGLE';data.size=size;data.size_y=size*aspect
    data.energy=power;data.color=color(colour)[:3]
    o=bpy.data.objects.new(name,data)
    sc.collection.objects.link(o)
    o.location=loc;point_at(o,target)
from math import tau
base=material('Glazed clay' if day else 'Carbon','cfbeab' if day else '211f33',.44,.48)
cap=material('Crown','d4b291' if day else '55475f',.54,.34)
gold=material('Copper','b9703c' if day else 'd97647',.62,.32)
trim=material('Polished copper','c75517' if day else 'ff884e',.60,.28,0,.06 if day else .23)
underside=material('Inside','d4c7c3' if day else '231f37',.56,.27)

def metrics(phi,t):
    # Three acoustically inspired variations of a ring of compliant strips.
    # This is decoration. The voice meter is drawn independently from real RMS.
    wave=cos(2*phi-.38-3*t)
    detail=sin(3*phi-1.8+5.2*t)
    if variant==0:
        r=3.53+3.87*t+(.43*wave+.42*detail)*(.25+.75*t)
        z=.58*sin(3*phi-.8+3*t)+.71*cos(2*phi-2*t)-.22*sin(5*phi+2*t)
    elif variant==1:
        h=sin(pi*t)
        r=4.07+3.26*t+.21*sin(4*phi+2*t)*t+.26*sin(3*phi-.48+2*t)*h
        z=1.25*wave*h-.18*detail-.17*sin(6*phi+t)
    else:
        r=3.40+4.04*t+.75*wave+.48*detail+.13*sin(8*phi-1.6)
        z=.75*detail+.69*cos(3*phi+1.5*t)+.35*sin(7*phi+2*t)
    return r,z

N=680
count=(34,38,29)[variant]
for i in range(count):
    t=i/(count-1)
    vertices=[];faces=[]
    for k in range(N):
        phi=tau*k/N
        r,z=metrics(phi,t)
        for dr,dz in [(-.029,-1.56),(-.029,-.025),(-.018,-.003),(-.009,0),(.018,-.002),(.030,-.021),(.030,-1.6)]:
            vertices.append(((r+dr)*cos(phi),(r+dr)*sin(phi),z+dz))
    for k in range(N):
        for p in range(6):
            j=k*7+p;u=((k+1)%N)*7+p
            faces.append((j,j+1,u+1,u))
    obj=mesh(f'Lamella {i:02}',vertices,faces,base)
    for mat in [cap,gold,trim,underside]:obj.data.materials.append(mat)
    for j,face in enumerate(obj.data.polygons):
        edge=j%6
        if edge==0 or edge==5:face.use_smooth=False
        if edge in (1,2,3,4):
            face.material_index=4 if edge==4 else 2 if i<6 or 15<i<21 else 1
            if edge in (2,3) and i in (0,1,4,8,17,19,26):face.material_index=3

cam=bpy.data.cameras.new('Orbit')
co=bpy.data.objects.new('Orbit',cam);sc.collection.objects.link(co)
co.location=(0,0,42);cam.type='ORTHO';cam.ortho_scale=18
point_at(co,(0,0,.18));sc.camera=co
area('Soft key',1350,(-7,7,7),7,.22,'ffb583',(-4,4,0))
area('Right rim',1220,(4,-7,5),6,.31,'ff974e',(3,-6,0))
area('Left window',1330,(-8,-4,4),8,.35,'9989f0',(-6,-4,0))
area('Softbox',1580,(8,4,5),5,.22,'a8baff',(6,4,0))
area('Shaft',1050,(0,.5,2.7),5,.65,'ffc098',(0,.1,.13))
if day:area('Daylight',2300,(4,0,14),15,.7,'ffeacf',(0,0,0))
sc.world=bpy.data.worlds.new('Studio')
sc.world.color=(.46,.46,.58) if day else (.026,.021,.045)
sc.render.engine='CYCLES'
sc.cycles.samples=samples;sc.cycles.max_bounces=3;sc.cycles.use_denoising=False
sc.cycles.use_adaptive_sampling=False
sc.cycles.sample_clamp_indirect=2.5;sc.cycles.sample_clamp_direct=9
sc.cycles.blur_glossy=1.5;sc.cycles.seed=358
sc.render.filter_size=1.85
sc.render.film_transparent=True
sc.render.resolution_x=width;sc.render.resolution_y=width;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
sc.render.filepath=str(out/(f'orbit-{style}-{variant}.png'))
if 'webp' in args:
    sc.render.image_settings.file_format='WEBP';sc.render.image_settings.quality=91
    sc.render.filepath=str(out/('orbit-'+style+'.webp'))
bpy.ops.render.render(write_still=True)
