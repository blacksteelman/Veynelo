"""Original VEYNELO acoustic diffuser landscape. Blender 4.3+, Cycles.
blender -b -t 4 -P media/model/grooves.py -- <out> [width] [samples] [night|day] [variant]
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
def swell(x,mu,sigma):
    return exp(-(((x-mu)/sigma)**2))
# The ridges form a wide basin to keep labels clear at all zooms.
def profile(x,t,layer):
    if layer==0:
        return 2.27*swell(x,8.75-1.25*t,2.65)+1.64*swell(x,-7.15+1.8*t,2.2)+.56*swell(x,3.1,1.6)+.20*sin(1.5*x+.8*t)+.31*cos(.91*x+4.2*t)-.68*t
    if layer==1:
        return 1.83*swell(x,-9.1+2.5*t,2.86)+1.5*swell(x,6.2+2.6*t,2.9)+.32*sin(.77*x+2.6*t+2.5)+.28*cos(x-2.1*t)-.64*t
    return 2.15*swell(x,10.3-2.45*t,2.9)+1.04*swell(x,-7.3-3.6*t,2.55)+.7*cos(.61*x-2.3*t+.2)+.42*sin(.82*x+1.8*t)-.85*t

base=material('Paper' if day else 'Black walnut','dfd2c6' if day else '292435',.32,.42)
rim=material('Edges','d3a984' if day else '836274',.64,.32)
copper=material('Crown','f0a561' if day else 'f87e40',.66,.27)
slate=material('Front','eddacf' if day else '242034',.50,.41)
ridge=material('Underside','9d8481' if day else '534968',.51,.31)
strip=material('Filament','be5422' if day else 'ff8135',.14,.26,0,.15 if day else 1.78)
# Each baffle has a rounded, continuous edge. The form is lit in three
# dimensions; we keep one alpha plate for the entire scene at runtime.
for layer in (0,1,2):
    n=(26,29,32)[layer]
    step=.146
    for j in range(n):
        t=j/(n-1)
        x0=-12
        vertices=[];faces=[]
        N=191
        for i in range(N):
            x=x0+24*i/(N-1)
            y=5.7-layer*4.92-j*step
            h=profile(x,t,layer)+(-.14,-.12,-.32)[layer]
            if variant:
                h+=.62*(x/10)**2-.8*swell(x,0,3.4)
            # Gently sculpt both the face and top of the baffle.
            yo=.21*sin(.56*x+layer*1.6+2*t)
            for dy,dz in [(-.053,-4),(-.053,-.03),(-.048,-.012),(-.031,0),(.023,0),(.035,-.018),(.035,-3.8)]:
                vertices.append((x,y+yo+dy,h+dz))
        for i in range(N-1):
            for k in range(6):
                a=i*7+k
                faces.append((a,a+7,a+8,a+1))
        o=mesh(f'Bank {layer+1} • Fin {j:02}',vertices,faces,base if layer!=2 else slate)
        for m in (rim,copper,ridge,strip):o.data.materials.append(m)
        for k,p in enumerate(o.data.polygons):
            side=k%6
            if side in (1,2,3,4):
                if layer==1 and j in (2,3,6,11,18):p.material_index=4 if side in (2,3) else 2
                elif layer==1 or layer==0 and j<4:p.material_index=2
                elif layer==2:p.material_index=3
                else:p.material_index=1
            if side in (0,5):p.use_smooth=False
cam=bpy.data.cameras.new('Landscape')
co=bpy.data.objects.new('Landscape',cam);sc.collection.objects.link(co)
co.location=(0,-32,10);cam.type='ORTHO';cam.ortho_scale=20
point_at(co,(0,0,.18));sc.camera=co
area('Backlight',1850,(-7,7,5.2),6,.56,'ffa368',(-7,1,1))
area('Long rim',2200,(7.7,8,5.2),5.4,.22,'ff984d',(5.5,1,1))
area('Window',1020,(-9,-4,4.7),9,.6,'beb5ff',(-9,-2,1))
area('Studio',1040,(8,-6,5),7,.18,'adb9ff',(7,-4,-.5))
area('Centre glint',720,(0,2,3.7),6,.26,'ffb891',(0,0,.2))
if day:area('Clouds',3100,(0,-7,9),18,.77,'fff3ed',(0,0,0))
sc.world=bpy.data.worlds.new('Studio')
sc.world.color=(.46,.46,.58) if day else (.026,.021,.045)
sc.render.engine='CYCLES'
sc.cycles.samples=samples;sc.cycles.max_bounces=3;sc.cycles.use_denoising=False
sc.cycles.use_adaptive_sampling=False
sc.cycles.sample_clamp_indirect=2.5;sc.cycles.sample_clamp_direct=9
sc.cycles.blur_glossy=1.5;sc.cycles.seed=358
sc.render.filter_size=1.85
sc.render.film_transparent=True
sc.render.resolution_x=width;sc.render.resolution_y=round(width*.46);sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
sc.render.filepath=str(out/(f'grooves-{style}-{variant}.png'))
if 'webp' in args:
    sc.render.image_settings.file_format='WEBP';sc.render.image_settings.quality=91
    sc.render.filepath=str(out/('grooves-'+style+'.webp'))
bpy.ops.render.render(write_still=True)
