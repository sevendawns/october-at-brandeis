// Seeded placement is pure. Use exactly the same arithmetic and random
// sequence with a worker or on the synchronous fallback.
export function random(seed){
 let x=seed|0
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}
}
export const inLeafBed=(x,y)=>x>=-73&&x<=56&&y>=-74&&y<=64
export function plant(world,field,buf,k,ii,jj,type,garden,sward,folds){
  const {w,h,sc}=field
  const r=world.tiles.get(k).rect
  const sizeX=12*sc,sizeY=10*sc
  const x0=r[0]+12*ii,y0=r[1]+10*jj
  const rand=random((x0+780)*97718+(y0+1100)*3392+275*type+615)
  const anchors=[],features=[],oldAnchors=[],oldFeatures=[]
  // Preserve the seed sequence even at the border. Split the existing
  // grass instances over the same band as the terrain, with a fixed
  // per-anchor choice instead of changing batches as the eye moves.
  const survey=type&&garden
  const many=Array.isArray(survey?.[0])
  const [east,south,width]=(many?survey[0]:survey)||[0,6,96]
  const half=width*.5
  const yard=many?survey.some(([x,y,w])=>x0>x-w*.5-12&&x0<x+w*.5&&y0>-y-w*.5-10&&y0<-y+w*.5):
    type&&((k==='t25'&&sward)||survey)&&x0>east-half-12&&x0<east+half&&y0>-south-half-10&&y0<-south+half
  const W=world
  for(let j=0;j<sizeY;j++)for(let i=0;i<sizeX;i++){
   const pos=4*((h-1-jj*sizeY-j)*w+ii*sizeX+i)
   const rate=buf[pos+type]*(type?(W.high?171:78):59)/(255*sc*sc)
   const count=Math.floor(rand()+rate)
   for(let m=0;m<count;m++){
    const x=x0+(i+rand())/sc,y=y0+(j+rand())/sc
    const v=W.get(x,y),a=rand()*6.283185,p=rand(),size=rand()
    const sx=(W.get(x+.037,y)-W.get(x-.037,y))/.074
    const sz=(W.get(x,y-.037)-W.get(x,y+.037))/.074
    if(Math.abs(sx)+Math.abs(sz)>(type?1.84:.87))continue
    if(type&&W.apron(x,y,.128))continue
    // Cull only blades underneath the sculpture. Keep all random draws above
    // this check so the same ground outside the contact patch regenerates.
    if(type&&k==='t25'&&x>-40.28&&x< -38.75&&y>8.31&&y<9.42){
     const dx=Math.max(0,Math.abs(x+39.51)-.257),dy=(y-8.87)*.986
     if(dx*dx+dy*dy<.172)continue
    }
    const scale=type?(.026+.066*buf[pos+2]/255)*(.40+size*.92):.067+size*.125
    if(!type&&k==='t25'&&folds&&inLeafBed(Math.fround(x),Math.fround(y)))continue
    if(yard){
     const edge=half-Math.max(Math.abs(x-east),Math.abs(y+south))
     const d=Math.min(1,Math.max(0,(edge-1.34)/6.28))
     const chance=(p*829.41+a*137.73)%1
     let weight=d*d*(3-2*d)
     if(many)for(let r=1;r<survey.length&&weight<1;r++){
      const q=survey[r],gap=q[2]*.5-Math.max(Math.abs(x-q[0]),Math.abs(y+q[1]))
      const e=Math.min(1,Math.max(0,(gap-1.34)/6.28))
      weight+=e*e*(3-2*e)*(1-weight)
     }
     if(chance>=weight){
      oldAnchors.push(x,v,-y,scale);oldFeatures.push(sx,sz,p,a)
      continue
     }
    }
    anchors.push(x,v,-y,scale);features.push(sx,sz,p,a)
   }
  }
  return {x0,y0,yard:!!yard,arrays:[anchors,features,oldAnchors,oldFeatures].map(v=>new Float32Array(v))}
}
