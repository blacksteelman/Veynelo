"""Shared VEYNELO product materials and geometry for Blender 4.3+."""
import bpy
import sys
from mathutils import Matrix
lod='glb' in sys.argv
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

