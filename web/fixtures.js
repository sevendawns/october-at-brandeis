import * as T from 'three'
// Shared geometry for repeating site elements. A batch has one material,
// one LOD and one 64 m cell. The support elevation is per instance rather
// than per template vertex so no lamp borrows the hillside's lighting.
export class Fixtures {
 static async load(world,data,model) {
  const layout=new Fixtures(world)
  await Promise.all(data.groups.map(async g=>{
   const templates=await Promise.all(g.files.map(file=>model(file)))
   const cells=new Map()
   for(const s of g.items){
    const [x,y]=s.p
    const key=Math.floor(x/64)+'/'+Math.floor(y/64)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(s)
   }
   for(const [key,list] of cells){
    const group=new T.Group()
    group.name=g.id+' / '+key
    const levels=templates.map((o,i)=>layout.bake(list,o,g.id+'.'+i))
    const bounds=new T.Box3()
    for(const obj of list)bounds.expandByPoint(new T.Vector3(obj.p[0],obj.p[2]-50,-obj.p[1]))
    group.add(...levels);world.scene.add(group)
    layout.batches.push({group,levels,bounds,cut:g.cut,near:null})
   }
  }))
  return layout
 }
 constructor(world){this.world=world;this.batches=[]}
 bake(list,o,tag) {
  const group=new T.Group()
  group.name=tag
  const tr=new T.Object3D()
  const support=new Float32Array(list.length*2)
  const m=list.map((v,i)=>{
   tr.position.set(v.p[0],v.p[2]-50,-v.p[1])
   tr.rotation.set(v.pitch||0,v.angle,v.roll||0,'YXZ')
   tr.scale.set(v.scale[0],v.scale[2],v.scale[1])
   tr.updateMatrix()
   support[2*i]=v.terrain-50;support[2*i+1]=1
   return tr.matrix.clone()
  })
  o.traverse(n=>{
   if(!n.isMesh)return
   const name=n.material.name
   const mat=this.world.env.material(name,'probe')
   const g=n.geometry.clone()
   g.setAttribute('_support',new T.InstancedBufferAttribute(support,2))
   const batch=new T.InstancedMesh(g,mat,list.length)
   batch.name=tag+' '+name
   if(['paint','pane'].includes(name.split('@')[0]))batch.userData.noShadow=true
   for(let i=0;i<m.length;i++){
    batch.setMatrixAt(i,m[i])
    if(list[i].tint&&name.startsWith('auto@'))batch.setColorAt(i,new T.Color(list[i].tint))
   }
   batch.instanceMatrix.needsUpdate=true
   batch.computeBoundingSphere()
   group.add(batch)
  })
  return group
 }
 update(x,y) {
  for(const batch of this.batches){
   const {bounds,levels}=batch
   if(levels.length<2)continue
   const dx=Math.max(0,bounds.min.x-x,x-bounds.max.x),dy=Math.max(0,bounds.min.z+y,-y-bounds.max.z)
   // The silhouettes share the same profile, changing only subpixel
   // ornament. Keep both sides of the transition stable while turning.
   const radius=batch.cut*(this.world.high?1:.72)+(batch.near?7:-7)
   const near=dx*dx+dy*dy<radius*radius
   if(batch.near===near)continue
   batch.near=near
   levels[0].visible=near
   levels[1].visible=!near
  }
 }
}
