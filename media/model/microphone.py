"""Offline microphone for the input control.
blender -b -t 4 -P media/model/microphone.py -- OUTDIR [size] [samples]
"""
import bpy
import sys
from pathlib import Path
from math import pi,sin,cos,radians
from mathutils import Vector,Quaternion
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve()
out.mkdir(exist_ok=True,parents=True)
size=int(args[1]) if len(args)>1 else 384
samples=int(args[2]) if len(args)>2 else 28
bpy.ops.wm.read_factory_settings(use_empty=True)
sys.path.insert(0,str(Path(__file__).parent))
from studio_kit import *

sc=bpy.context.scene

def lathe(label,profile,mat,center=(0,0,0),axis=(0,0,1),n=96):
    rot=Vector((0,0,1)).rotation_difference(Vector(axis))
    rings=[[Vector(center)+rot@Vector((r*cos(2*pi*i/n),r*sin(2*pi*i/n),z))
            for i in range(n)] for r,z in profile]
    return shape(label,rings,mat)
def drum(label,x,y,z,r,h,bevel,mat,axis=(0,0,1)):
    return lathe(label,[(r-bevel,-h/2),(r-.29*bevel,-h/2+.29*bevel),(r,-h/2+bevel),
                        (r,h/2-bevel),(r-.29*bevel,h/2-.29*bevel),(r-bevel,h/2)],mat,(x,y,z),axis)
# Metal grip. The coloured strips sit inside stepped grooves.
lathe('Transmitter',[(.39,-1.04),(.46,-1.038),(.51,-1.0),(.536,-.95),(.546,-.83),
    (.548,.14),(.535,.19),(.52,.2)],shell)
for z,r,h,m in [(-.99,.508,.032,titan),(-.91,.549,.036,copper),(-.82,.55,.065,polish),
                (.17,.556,.054,polish),(.216,.55,.043,peach),(.26,.55,.04,copper)]:
    drum('Casing',0,0,z,r,h,.009,m)
head=[(.52,.265),(.553,.295),(.567,.34),(.568,.99)]
head.extend((.266+.302*cos(pi*i/28),.99+.285*sin(pi*i/28)) for i in range(1,15))
lathe('Capsule',head,lining)
# Crossed grille wires following the rounded sides of the capsule.
wire=material('Mesh','474553',.8,.45)
for side in (-1,1):
    for i in range(40):
        curve=[]
        for k in range(35):
            t=k/34;angle=2*pi*i/40+side*t*1.73
            z=.28+t*1.24
            u=max(0,z-.99)/.53
            r=.576+cos(pi*k/2+pi*i+side)*.005-.32*(1-cos(u*pi/2))
            if u>0:z=.99+.292*sin(u*pi/2)
            curve.append((r*cos(angle),r*sin(angle),z))
        pipe('Grille',curve,.009,wire)
drum('Cap',0,0,1.258,.315,.054,.017,titan)
drum('Cap top',0,0,1.29,.25,.028,.012,polish)
drum('Monitor wheel',0,-.54,-.49,.186,.1,.02,titan,(0,-1,0))
drum('Level',0,-.603,-.49,.155,.05,.013,face,(0,-1,0))
box('Needle',(0,-.634,-.404),(.019,.014,.083),.006,core)
for i,height in enumerate([.08,.166,.242,.166,.08]):
    box('Signature',((i-2)*.061,-.552,-.066),(.029,.032,height),.014,peach)
rig=bpy.data.objects.new('Condenser',None)
bpy.context.collection.objects.link(rig)
for obj in list(sc.objects):
    if obj!=rig:obj.parent=rig
rig.rotation_euler[0]=radians(-13)
# Weighted base, vibration isolator and a U-shaped articulated yoke.
lathe('Base',[(.67,-1.94),(.818,-1.939),(.854,-1.917),(.857,-1.841),(.808,-1.787),(.7,-1.756),(.29,-1.723)],face)
drum('Foot band',0,0,-1.89,.86,.035,.008,copper)
drum('Pivot',0,0,-1.532,.21,.41,.038,polish)
drum('Pivot collar',0,0,-1.603,.218,.098,.016,titan)
arc=[(.713,0,.12),(.713,0,-1.02)]
arc.extend((.414+.299*cos(i*pi/30),0,-1.02-.299*sin(i*pi/30)) for i in range(1,16))
points=arc+[(-x,0,z) for x,y,z in reversed(arc)]
sections=[]
for i,(x,y,z) in enumerate(points):
    v=Vector(points[min(i+1,len(points)-1)])-Vector(points[max(0,i-1)])
    u=Vector((-v.z,0,v.x)).normalized()
    sections.append([Vector((x,y+dy,z))+u*dn for dn,dy in [(-.06,-.082),(-.041,-.1),(.041,-.1),(.06,-.082),(.06,.082),(.041,.1),(-.041,.1),(-.06,.082)]])
shape('Yoke',sections,band,reverse=True)
for side in (-1,1):
    for x,w,h,m in [(.647,.138,.26,titan),(.775,.2,.114,polish),(.837,.177,.055,copper),(.85,.137,.066,face),(.89,.047,.035,titan)]:
        drum('Knuckle',x*side,0,-.045,w,h,.014,m,(side,0,0))
def aim(obj,p):
    obj.rotation_mode='QUATERNION';obj.rotation_quaternion=(Vector(p)-obj.location).to_track_quat('-Z','Y')
def lamp(name,pos,power,tint,w,h):
    data=bpy.data.lights.new(name,'AREA');data.shape='RECTANGLE'
    data.energy=power;data.size=w;data.size_y=h;data.color=color(tint)[:3]
    o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);o.location=pos;aim(o,(0,0,0))
lamp('Apricot',(-3,-.3,2.3),650,'ff8b51',1.6,5)
lamp('Key',(.8,-3.7,3.6),660,'fff3df',4,1.5)
lamp('Iris',(2.4,2,2.5),830,'9981ff',3,3)
lamp('Strip',(3.6,-1.7,-1.1),235,'c6dbff',1,4)
lamp('Warm',(-1,.6,-3.6),275,'ff9654',1,4)
sc.world=bpy.data.worlds.new('Studio')
sc.world.color=(.09,.075,.16)
data=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',data)
bpy.context.collection.objects.link(cam);cam.location=(4.6,-7.9,2.7);aim(cam,(0,.1,-.3));cam.rotation_quaternion @= Quaternion((0,0,1),radians(-7))
data.type='ORTHO';data.ortho_scale=3.94;sc.camera=cam
sc.render.engine='CYCLES';sc.cycles.device='CPU'
sc.cycles.samples=samples;sc.cycles.max_bounces=4;sc.cycles.use_denoising=False
sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=size;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='WEBP';sc.render.image_settings.color_mode='RGBA';sc.render.image_settings.quality=89
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
sc.render.filepath=str(out/'microphone.webp')
bpy.ops.render.render(write_still=True)
