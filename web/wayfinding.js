// Survey IDs are stable even when the quick-travel order changes.
export const important=['Brandeis University','Usen Castle','Shapiro Campus Center','Ridgewood Commons','Usdan Student Center','Kane Reflecting Pool','Goldfarb Library','Mandel Quad','Gordon Field','The Village','North Quad','Rose Art Museum','Carl J. Shapiro Science Center','Chum’s','Squire Bridge','Slosberg Music Center','Gosman Sports and Convocation Center','Berlin Chapel','Bethlehem Chapel','Harlan Chapel','Rabb Steps','Fellows Garden','Red Square','East Quad · Lower Court','Foster Mods · Approach','Ziv Quad','Shapiro Admissions','Massell Quad','Rosenthal Quad','Sachar International Center','Schwartz Hall','Chapel Pond']
// A jump is a view of a place, often outside it. Give large sites a few
// more position samples. The extra samples never create menu items or pins.
const areas={
 // Secondary samples only influence the heading and maps.
 'Chapel Pond':['Chapels · Pond bench',[-6.55,14.32],[10,3],[3,-19]],
 'Harlan Chapel':['Harlan · Side court',[-13,28]],
 'Berlin Chapel':['Berlin · West lawn',[-22,-30]],
 'Bethlehem Chapel':['Bethlehem · Steps',[24,-21]],
 'Chum’s':[[393.1,-184.95]],
 'Usen Castle':['Castle · North Gate','Castle · South Gate','Castle · Inner Court','Castle · B–C Stair','Castle · East Overlook'],
 'Usdan Student Center':['Usdan · Courtyard','Usdan · South'],
 'Shapiro Campus Center':['Shapiro · Atrium'],
 'Squire Bridge':['Squire Bridge · Campus side','Squire Bridge · South tower'],
 'Gordon Field':['Gordon · Track','Gordon · Stands','Gordon · Goal'],
 'Shapiro Admissions':['Admissions entrance','Admissions lawn','Admissions west'],
 'The Village':['Village courtyard','Village north','Village steps'],
 'Carl J. Shapiro Science Center':['Science Center · South','Science Center · West'],
 'Goldfarb Library':['Library · East'],
 'Rabb Steps':['Rabb · The landing'],
 'Fellows Garden':[[56,-232],[55,-188]],
 'Rosenthal Quad':[[42,-159]],
 'Brandeis University':['South Street'],
 'Massell Quad':['Massell · Colonnade'],
 'Foster Mods':['Foster Mods · Upper','Foster Mods · South court','Foster Mods · Drive','Foster Mods · East end','Foster Mods · West end','Foster Mods · Lower'],
 'Gosman Sports and Convocation Center':['Gosman · Covered walk'],
 'Slosberg Music Center':['Slosberg · Foyer','Slosberg · Practice','Slosberg · North']
}
// These are geographic labels along the walk, not extra destinations.
const signs=[
 'Entrance Drive','Information Booth','Starr Plaza','Chapels Field',
 'Light of Reason','Spingold Theater','Sherman Dining Hall','Hassenfeld Conference Center','Volen Center','Irving','South Gallery','Faculty Steps',
 'Kutz Hall','Gordon Hall','Goldsmith Building','Rosenstiel','Farber Library','Rieger · West',
 'Morry Stein Diamond','Joseph M. Linsey Sports Center',
 'Epstein Building','Women’s Studies Research Center','Lower field','Schwartz Castle','Flag Court','Albert Yakus Meditation Area']

// Match the footprints of the existing 2016 exterior models. For a quad,
// keep one neighbourhood title across connected dorms. Avoid opaque survey
// IDs, utility sheds and composite camera labels.
const names={
 W18738:'Lown',W18881:'Gordon Hall',W18887:'Shiffman',W18924:'Reitman Hall',
 W19073:'Cable Hall',W19136:'Rabb Steps',W19332:'Harlan Chapel',
 W19581:'Hassenfeld–Krivoff Hall',W19726:'East Quad',W19815:'Massell Quad',
 W19874:'Rosenthal Quad',W19955:'Rosenthal Quad',W20029:'Rosenthal Quad',
 W19903:'Massell Quad',W19976:'Massell Quad',W20193:'Foster Mods',W20202:'Foster Mods',
 W20284:'Foster Mods',W20256:'Wien Faculty Center',W20356:'Bernstein-Marcus',
 W20458:'Pollack Fine Arts',W20556:'Goldman-Schwartz',W20628:'Spingold Theater',
 W21077:'Ziv Quad',W21116:'Ziv Quad',W21188:'Ziv Quad',W21233:'Ziv Quad',
 W21228:'Rabb School',W22984:'Ridgewood Commons',W22985:'Ridgewood Commons',
 W22986:'Ridgewood Commons',W23120:'Shapiro Admissions',W26298:'Scheffres Hall',
 W26302:'Foster Biomedical',W26309:'Shapiro Brothers Hall',W26315:'DeRoy Hall',
 W26318:'Lemberg Academic Center',W26320:'The Village',W36534:'Mandel Quad',
 W81891:'Rosenstiel',Harlan:'Harlan Chapel',Bethlehem:'Bethlehem Chapel',Berlin:'Berlin Chapel'
}
const other={
 'Spingold Theater':['Spingold · South'],
 'Rieger':['Rieger · East','Rieger · Aisle'],
 'Morry Stein Diamond':['Stein · Dugout','Stein · Mound'],
 'Goldsmith Building':['Goldsmith · Passage','Goldsmith · Steps'],
 'Wien Faculty Center':['Faculty Club · Garden'],
 'Starr Plaza':['Starr Plaza · West Stair',[43,-340],[60,-354]],
 'South Street':['South Street · Hilltop','South Street · Lower walk','Squire Bridge · South Street'],
 'Schwartz Castle':['Schwartz · Old Laundry'],
 'Joseph M. Linsey Sports Center':['Linsey · Steps','Linsey · Glass Link']
}

function distanceSquared(x,y,poly){
 let best=Infinity
 for(const ring of poly){
  let [a,b]=ring[ring.length-1]
  for(const [c,d] of ring){
   const u=c-a,v=d-b
   const t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)))
   best=Math.min(best,(x-a-u*t)**2+(y-b-v*t)**2)
   a=c;b=d
  }
 }
 return best
}

export class Wayfinding{
 constructor(places,locations,world){
  const byName=new Map(places.map(p=>[p.name,p]))
  const get=name=>{
   if(!byName.has(name))byName.set(name,{name})
   return byName.get(name)
  }
  const points=this.points=[],walls=this.walls=[]
  const onMap=new Map(locations.map(([name,x,y])=>[name,[x,y]]))
  const add=(name,position)=>{
   const [x,y]=typeof position==='string'?onMap.get(position):position
   points.push({x,y,place:get(name)})
  }
  for(const p of places)add(p.name,[p.x,p.y])
  for(const name of signs)add(name.split(' · ')[0],name)
  for(const [name,positions] of Object.entries({...areas,...other})){
   for(const position of positions)add(name,position)
  }
  for(const p of [[115,-412],[85,-425],[52,-424],[20,-417],[-7,-411],[-61,-8],[-49,12],[-41,26]])add('Loop Road',p)

  const buildings=new Map(world.cfg.bldg.map(b=>[b.id,b.name]))
  for(const body of world.bodies){
   const id=body.id
   let name=names[id]||buildings.get(id)
   if(/^USEN\.(A|B|C|D|E|F|AB|BC|CD)(\.|$)/.test(id))name='Usen Castle'
   if(id.startsWith('USEN.Schwartz'))name='Schwartz Castle'
   if(!name||/^W\d+$|^(Utility Building|Cedarwood Pump Station|Maintenance)$/.test(name))continue
   walls.push({body,place:get(name)})
  }
 }
 closest(x,y,previous){
  let nearest,min=Infinity,last=Infinity
  for(const pt of this.points){
   const d=(x-pt.x)**2+(y-pt.y)**2
   if(d<min){nearest=pt.place;min=d}
   if(pt.place===previous)last=Math.min(last,d)
  }
  if(min<.25)return nearest
  // Doors and landmarks take precedence within six metres. Use distance
  // to actual walls along long facades. Fade that influence beyond 14 m.
  for(const {place,body:b} of this.walls){
   if(x<b.x0-40||x>b.x1+40||y<b.y0-40||y>b.y1+40)continue
   const distance=Math.sqrt(distanceSquared(x,y,b.poly))
   const d=(6+distance+.24*Math.max(0,distance-14)**2)**2
   if(d<min){nearest=place;min=d}
   if(place===previous)last=Math.min(last,d)
  }
  // Give the previous place one metre of hysteresis at a boundary.
  return Math.sqrt(min)+1<Math.sqrt(last)?nearest:previous
 }
}
