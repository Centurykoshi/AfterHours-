import {bikeScale} from './vehicle-collision.js'
import * as T from 'three'

// Original procedural low-poly vehicle geometry for Lantern Quay. No external
// vehicle assets, textures, logos, animation clips or sound are required.
// Local +X faces front; +Y up; wheel/steer groups keep gameplay's coordinates.
const pi=Math.PI, rubber='#262b31', tyreSide='#34383b', steel='#b4b9b6', dark='#343e44',
  chrome='#d9d3be', leather='#4c3431', glass='#456e79', glassShade='#304e5d',
  trimDark='#30353a', gold='!#ffe4a8', tailRed='!#e86d49'
const materials=new Map(), shapes=new Map(), templates=new Map()
function material(color){
 if(!materials.has(color))materials.set(color,color.startsWith('!')?new T.MeshBasicMaterial({color:color.slice(1),side:T.DoubleSide}):new T.MeshLambertMaterial({color,flatShading:true,side:T.DoubleSide}))
 return materials.get(color)
}
function shape(key,create){if(!shapes.has(key))shapes.set(key,create());return shapes.get(key)}
function node(parent,g,color,x=0,y=0,z=0){const m=new T.Mesh(g,material(color));m.position.set(x,y,z);m.castShadow=!color.startsWith('!');m.receiveShadow=true;parent.add(m);return m}
function group(parent,x=0,y=0,z=0,name=''){const g=new T.Group();g.position.set(x,y,z);g.name=name;parent.add(g);return g}
function box(parent,x,y,z,w,h,d,color){const m=node(parent,shape('unit-box',()=>new T.BoxGeometry(1,1,1)),color,x,y,z);m.scale.set(w,h,d);return m}
function cyl(parent,x,y,z,r,h,color,n=10){const m=node(parent,shape(`cyl${n}`,()=>new T.CylinderGeometry(1,1,1,n,1,false)),color,x,y,z);m.scale.set(r,h,r);return m}
function ball(parent,x,y,z,w,h,d,color){const m=node(parent,shape('faceted-round',()=>new T.IcosahedronGeometry(1,0)),color,x,y,z);m.scale.set(w,h,d);return m}
function rod(parent,a,b,r,color,n=6){const av=new T.Vector3(...a),bv=new T.Vector3(...b),d=bv.clone().sub(av),p=av.clone().lerp(bv,.5),m=cyl(parent,p.x,p.y,p.z,r,d.length(),color,n);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m}
function planar(parent,pts,color){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...pts[0],...pts[1],...pts[2],...pts[0],...pts[2],...pts[3]],3));g.computeVertexNormals();return node(parent,g,color)}
function disc(parent,x,z,w,d){const m=cyl(parent,x,.045,z,1,.016,'#454650',20);m.scale.set(w,.016,d);m.castShadow=false;return m}
// Chamfered hull cross-sections, e.g. [x, underside y, shoulder y, half-width,
// top width fraction]. Explicit faceted shape avoids cube bodies while staying
// compatible with the game's existing CPU fallback and GPU renderer.
function loft(parent,stations,color){
 const rings=stations.map(([x,b,t,w,k=.84])=>{
  const h=t-b;return [[x,b,-w*.77],[x,b,w*.77],[x,b+h*.24,w],[x,t-h*.24,w],[x,t,w*k],[x,t,-w*k],[x,t-h*.24,-w],[x,b+h*.24,-w]]
 })
 const vertices=[]
 function triangle(a,b,c,expected){const va=new T.Vector3(...a),n=new T.Vector3(...b).sub(va).cross(new T.Vector3(...c).sub(va));if(n.dot(expected)<0)vertices.push(...a,...c,...b);else vertices.push(...a,...b,...c)}
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<8;j++){
  const k=(j+1)%8,a=rings[i][j],b=rings[i][k],c=rings[i+1][k],d=rings[i+1][j], mid=(stations[i][1]+stations[i][2]+stations[i+1][1]+stations[i+1][2])/4
  const outward=new T.Vector3(0,(a[1]+b[1]+c[1]+d[1])/4-mid,(a[2]+b[2]+c[2]+d[2])/4)
  triangle(a,b,c,outward);triangle(a,c,d,outward)
 }
 for(const i of [0,rings.length-1]){const s=stations[i],cent=[s[0],(s[1]+s[2])/2,0],out=new T.Vector3(i===0?-1:1,0,0);for(let j=0;j<8;j++)triangle(cent,rings[i][j],rings[i][(j+1)%8],out)}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();return node(parent,geo,color)
}
// Tapered cross-section tire/rim rings; cylinders and bars alone used to look
// like two solid discs. Keep the wheel origin exact for game spin/steering.
function ring(parent,profile,color,n=20){const key='ring/'+n+'/'+JSON.stringify(profile);const m=node(parent,shape(key,()=>new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n)),color);m.rotation.x=pi/2;return m}
function wheel(parent,x,y,z,r,w,bike,side=1,front=false){
 const pivot=group(parent,x,y,z,front?'steer-front-'+side:'axle-'+side), spin=group(pivot,0,0,0,`wheel-${front?'front':'rear'}-${side}`), bits=group(spin)
 const w2=w/2, inner=r*(bike?.70:.66), shoulder=r*.93
 ring(bits,[[inner,-w2],[shoulder,-w2],[r,-w2*.62],[r,w2*.62],[shoulder,w2],[inner,w2],[inner,-w2]],rubber,bike?18:14)
 for(const s of bike?[-1,1]:[side])node(bits,shape('rim/'+inner+'/'+(bike?16:12),()=>new T.RingGeometry(inner*.89,inner*1.035,bike?16:12,1)),steel,0,0,s*w2*.92)
 const hub=cyl(bits,0,0,0,r*.19,w+.025,chrome,10);hub.rotation.x=pi/2
 // Five spokes let the road and brake hardware show through; ring is not a
 // painted circular plug. Spokes + hubs are merged once per prototype.
 for(const s of bike?[-1,1]:[side]){
  for(let i=0;i<5;i++){const a=i*2*pi/5+.23,cx=Math.cos(a)*inner*.49,cy=Math.sin(a)*inner*.49;box(bits,cx,cy,s*w2*.87,inner*.89,r*.105,.026,steel).rotation.z=a}
  const cap=cyl(bits,0,0,s*(w2+.005),r*.12,.026,dark,8);cap.rotation.x=pi/2
 }
 if(bike){const disc=cyl(bits,0,0,-w2*.65,r*.53,.023,'#939d9b',12);disc.rotation.x=pi/2}
 mergeStatic(bits)
 return {pivot,spin}
}
function fender(parent,cx,cy,r,width,color,front){
 const a0=front?.20*pi:.05*pi,a1=front?.86*pi:.84*pi,seg=8,verts=[]
 const outer=r+.032,inner=r-.008,half=width/2
 function pt(a,rad,z){return [cx+Math.cos(a)*rad,cy+Math.sin(a)*rad,z]}
 const quad=(a,b,c,d)=>verts.push(...a,...b,...c,...a,...c,...d)
 for(let j=0;j<seg;j++){const a=a0+(a1-a0)*j/seg,b=a0+(a1-a0)*(j+1)/seg
  quad(pt(a,outer,-half),pt(b,outer,-half),pt(b,outer,half),pt(a,outer,half))
  quad(pt(a,inner,half),pt(b,inner,half),pt(b,inner,-half),pt(a,inner,-half))
  for(const s of [-1,1])quad(pt(a,inner,s*half),pt(b,inner,s*half),pt(b,outer,s*half),pt(a,outer,s*half))
 }
 for(const a of [a0,a1])quad(pt(a,inner,-half),pt(a,inner,half),pt(a,outer,half),pt(a,outer,-half))
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.computeVertexNormals();return node(parent,g,color)
}
// Merge only STATIC meshes under one group by visual material. No skinning,
// instancing, material arrays or texture sampling needed by the CPU renderer.
// Dynamic steering, spin and breakable windshield groups are never merged into
// the body. Cache prototype clones share immutable GPU geometry and materials.
function mergeStatic(parent){
 parent.updateMatrixWorld(true);const local=new T.Matrix4().copy(parent.matrixWorld).invert(),buckets=new Map()
 for(const m of [...parent.children]){if(!m.isMesh||!m.geometry?.attributes?.position)continue
  const p=m.geometry.attributes.position,n=m.geometry.attributes.normal,indices=m.geometry.index?.array,mat=m.material
  const M=new T.Matrix4().multiplyMatrices(local,m.matrixWorld),N=new T.Matrix3().getNormalMatrix(M),key=mat.uuid+'/'+m.castShadow
  let bucket=buckets.get(key);if(!bucket){bucket={p:[],n:[],i:[],mat,castShadow:m.castShadow};buckets.set(key,bucket)}
  const v=new T.Vector3(),normal=new T.Vector3(),offset=bucket.p.length/3;for(let at=0;at<p.count;at++){v.fromBufferAttribute(p,at).applyMatrix4(M);normal.fromBufferAttribute(n,at).applyMatrix3(N).normalize();bucket.p.push(v.x,v.y,v.z);bucket.n.push(normal.x,normal.y,normal.z)}for(let i=0;i<(indices?indices.length:p.count);i++)bucket.i.push(offset+(indices?indices[i]:i))
  parent.remove(m)
 }
 for(const b of buckets.values()){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));g.setIndex(b.i);g.computeBoundingSphere();const m=new T.Mesh(g,b.mat);m.castShadow=b.castShadow;m.receiveShadow=true;parent.add(m)}
}
function bikeModel(color,night,style){
 const g=new T.Group(),body=group(g),silver=steel,head=gold

 if(style==='tour'){
  for(const side of [-1,1]){
   box(body,-.78,.78,side*.34,.56,.43,.24,leather)
   box(body,-.78,1,side*.34,.59,.08,.27,color)
   box(body,-.78,.85,side*.47,.11,.08,.02,chrome)
  }
  box(body,-1,1.08,0,.49,.07,.57,steel)
  box(body,-1,1.24,0,.42,.32,.45,leather)
 }else if(style==='racer'){
  ball(body,.68,1.1,0,.32,.28,.3,color)
  box(body,.69,1.31,0,.12,.29,.36,glass).rotation.z=.46
  box(body,-.79,1.07,0,.57,.18,.4,color).rotation.z=-.22
 }
 wheel(g,-.88,.44,0,.43,.19,true,-1,false)
 const front=wheel(g,.88,.44,0,.43,.17,true,1,true).pivot
 const fork=group(front,-.88,-.44,0)
 // Rear subframe and twin visible swing arms plus separate front steering
 // fork. Tank, engine and seat leave the wheel contact areas free.
 for(const s of [-1,1]){
  rod(body,[-.88,.44,s*.15],[-.18,.62,s*.18],.044,dark)
  rod(body,[-.66,.79,s*.18],[-.89,.44,s*.16],.049,silver)
  rod(body,[-.20,.62,s*.19],[.38,1.04,s*.16],.047,dark)
  rod(body,[-.52,.96,s*.19],[-.19,.63,s*.19],.038,dark)
  rod(fork,[.88,.44,s*.108],[.58,1.16,s*.115],.047,silver)
  rod(fork,[.87,.48,s*.11],[.71,.84,s*.11],.066,trimDark)
  rod(body,[-.1,.50,s*.15],[.34,.62,s*.15],.031,steel)
  rod(body,[.33,.69,s*.16],[.33,.69,s*.25],.033,dark)
  box(body,.33,.69,s*.25,.16,.045,.13,trimDark)
 }
 loft(body,[[-.43,.70,.84,.11],[-.20,.74,1.04,.21],[.14,.77,1.112,.245],[.38,.75,1.05,.21],[.52,.74,.92,.12]],color)
 cyl(body,.025,1.116,0,.071,.026,chrome,12)
 loft(body,[[-.81,.94,.983,.11],[-.65,.95,1.047,.185],[-.34,.94,1.042,.19],[-.13,.94,.993,.115]],leather)
 loft(body,[[-.87,.80,.87,.12],[-.70,.79,.94,.2],[-.39,.80,.97,.20],[-.18,.78,.86,.14]],color)
 fender(body,-.88,.44,.465,.216,color,false)
 fender(fork,.88,.44,.465,.19,color,true)
 // Motor and exhaust details; matte alloy fin block gives recognizable bike
 // silhouette without expensive textures or hidden logos.
 loft(body,[[-.35,.43,.77,.17],[-.20,.41,.82,.195],[.19,.42,.82,.195],[.35,.49,.70,.15]],'#78817e')
 for(let j=0;j<5;j++)box(body,-.03,.59+j*.050,0,.46,.021,.414,j%2?chrome:'#9aa39d')
 for(const s of [-1,1]){
  const crank=cyl(body,-.15,.58,s*.218,.127,.068,steel,12);crank.rotation.x=pi/2
  const screw=cyl(body,-.15,.58,s*.267,.051,.027,dark,8);screw.rotation.x=pi/2
 }
 rod(body,[.21,.57,-.19],[.34,.49,-.31],.041,chrome)
 rod(body,[.34,.49,-.31],[-.39,.40,-.30],.047,chrome)
 const muff=cyl(body,-.55,.425,-.30,.071,.48,steel,12);muff.rotation.z=pi/2
 const pipe=cyl(body,-.80,.425,-.30,.045,.032,dark,10);pipe.rotation.z=pi/2
 // Steering bars and mirrors deliberately align to the existing seated
 // detective's hands (~x .45, y1.25, ±.33). Pegs align to existing boots.
 rod(fork,[.57,1.12,0],[.50,1.25,0],.039,chrome)
 for(const s of [-1,1]){
  rod(fork,[.50,1.25,0],[.51,1.25,s*.25],.025,chrome)
  rod(fork,[.51,1.25,s*.25],[.43,1.25,s*.40],.033,trimDark)
  rod(fork,[.51,1.25,s*.27],[.52,1.43,s*.40],.018,chrome)
  const mirror=ball(fork,.52,1.43,s*.40,.052,.047,.055,'#a6b7bb');mirror.castShadow=false
 }
 const housing=cyl(fork,.70,1.15,0,.143,.189,dark,14);housing.rotation.z=-pi/2
 const rim=cyl(fork,.799,1.15,0,.132,.038,chrome,14);rim.rotation.z=-pi/2
 const lens=cyl(fork,.824,1.15,0,.115,.017,head,14);lens.rotation.z=-pi/2
 const dial=cyl(fork,.515,1.21,0,.071,.023,trimDark,12);dial.rotation.z=-.38
 box(fork,.515,1.229,0,.087,.012,.06,'#e7d4a4').rotation.z=-.38
 box(body,-.963,.865,0,.055,.108,.157,tailRed)
 box(body,-.992,.755,0,.035,.13,.24,chrome).rotation.z=-.25
 box(body,-1.010,.754,0,.016,.059,.13,trimDark).rotation.z=-.25
 // Leather panniers, latches, shocks and amber indicators flank the rear wheel.
 for(const side of [-1,1]){
  const bag=group(body,-.68,0,side*.3)
  loft(bag,[[-.27,.58,.76,.078],[-.21,.52,.84,.125],[.16,.52,.86,.125],[.23,.59,.78,.09]],'#57392d')
  box(bag,-.01,.808,0,.49,.066,.259,'#946445')
  box(bag,-.277,.678,0,.022,.19,.051,leather)
  box(bag,-.29,.716,0,.024,.055,.076,'#e0bd7b')
  rod(body,[-.93,.875,0],[-.97,.89,side*.30],.017,chrome)
  ball(body,-.974,.89,side*.3,.05,.047,.065,'!#ffad42')
  rod(body,[-.86,.48,side*.142],[-.59,.93,side*.14],.041,chrome)
  for(let j=0;j<6;j++)cyl(body,-.76+j*.025,.65+j*.042,side*.142,.063,.022,trimDark).rotation.z=-.54
  mergeStatic(bag)
 }
 box(body,-.98,.875,0,.046,.10,.206,'#922534')
 box(g,-1.009,.875,0,.02,.074,.174,'!#ff5b43').name='brake'
 mergeStatic(body);mergeStatic(fork)
 return g
}
function sidePanel(parent,s,color){
 const contour=[[-2.07,.49]]
 for(const center of [-1.32,1.32])for(let j=0;j<=8;j++){const a=pi-j*pi/8;contour.push([center+.465*Math.cos(a),.428+.465*Math.sin(a)])}
 contour.push([2.07,.48],[2.07,.78],[1.85,.92],[.72,1.015],[-.37,1.015],[-1.82,.96],[-2.07,.78])
 const sh=new T.Shape();contour.forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();const geo=new T.ExtrudeGeometry(sh,{depth:.11,bevelEnabled:false,curveSegments:1,steps:1});const m=node(parent,geo,color,0,0,s>0?.79:-.90);return m
}
function carModel(color,own,variant,night){
 const g=new T.Group(),b=group(g),estate=variant===1,coupe=variant===2,roofY=estate?1.81:coupe?1.43:1.62,
   roofBack=estate?-1.58:coupe?-1.03:-.95,roofFront=coupe?.54:.56,rearBottom=estate?-1.78:coupe?-1.58:-1.37,
   frontBottom=1.035,belt=1.035,roofColor=own?'#ead7aa':estate?'#d8bf91':coupe?color:'#d5c7b0',head=gold
 disc(b,0,0,2.34,1.14)
 // Body panels cut actual wheel arches, with rounded/chamfered hood, corners,
 // bumpers and cabin. Still the exact original visual envelope/collider size.
 box(b,0,.40,0,3.81,.19,1.42,trimDark)
 loft(b,[[-2.075,.72,.79,.71],[-1.89,.88,.937,.895],[-.75,.888,1.01,.91],[.68,.889,1.015,.91],[1.78,.88,.983,.89],[2.075,.71,.81,.71]],color)
 for(const s of [-1,1]){
  sidePanel(b,s,color)
  box(b,0,.49,s*.915,1.69,.052,.055,trimDark)
  box(b,-.14,.877,s*.92,1.48,.045,.038,roofColor)
  box(b,.115,.92,s*.945,.27,.045,.038,chrome)
  // Mirrors plus matching door/window perimeter, visible on both sides.
  rod(b,[.70,1.11,s*.809],[.72,1.11,s*.955],.026,trimDark)
  ball(b,.74,1.12,s*.985,.104,.051,.061,color)
  const bottomMid=-.24,topMid=-.26,zlo=s*.84,zhi=s*.721
  planar(b,[[rearBottom,belt,zlo],[bottomMid,belt,zlo],[topMid,roofY,zhi],[roofBack,roofY,zhi]],glassShade)
  planar(b,[[bottomMid+.07,belt,zlo],[frontBottom,belt,zlo],[roofFront,roofY,zhi],[topMid+.07,roofY,zhi]],glass)
  // Thin pillars/frame are actual rails, not a thick solid opaque cabin.
  rod(b,[frontBottom,belt,zlo],[roofFront,roofY,zhi],.039,roofColor)
  rod(b,[rearBottom,belt,zlo],[roofBack,roofY,zhi],.047,roofColor)
  rod(b,[bottomMid+.035,belt,zlo],[topMid+.035,roofY,zhi],.034,roofColor)
  rod(b,[rearBottom,belt,zlo],[frontBottom,belt,zlo],.027,roofColor)
  rod(b,[roofBack,roofY,zhi],[roofFront,roofY,zhi],.026,roofColor)
  for(const i of [-1,1])wheel(g,i*1.32,.428,s*.893,.431,.29,false,s,i===1)
 }
 // Detached breakable windshield mesh retains original name used by damage.
 const wind=planar(g,[[frontBottom,belt,-.81],[frontBottom,belt,.81],[roofFront,roofY,.696],[roofFront,roofY,-.696]],glass)
 wind.name='windshield'
 planar(b,[[rearBottom,belt,.81],[rearBottom,belt,-.81],[roofBack,roofY,-.696],[roofBack,roofY,.696]],glassShade)
 loft(b,[[roofBack-.06,roofY-.015,roofY+.075,.76],[roofBack+.09,roofY-.01,roofY+.09,.793],[roofFront-.09,roofY-.01,roofY+.09,.793],[roofFront+.07,roofY-.015,roofY+.075,.755]],roofColor)
 rod(b,[frontBottom,belt,-.81],[frontBottom,belt,.81],.027,chrome)
 rod(b,[roofFront,roofY,-.70],[roofFront,roofY,.70],.026,roofColor)
 // Dash and dark interior are still present if the windshield is hidden.
 box(b,.82,1.003,0,.36,.105,1.50,trimDark)
 for(const s of [-1,1]){
  const seat=box(b,-.36,1.10,s*.39,.15,.27,.43,leather);seat.rotation.z=.19
  box(b,-.167,1.024,s*.39,.41,.12,.43,leather)
 }
 // Faceted bumpers, inset grill, separate lamps and rear plate.
 loft(b,[[-2.14,.39,.54,.57],[-2.06,.37,.57,.84],[-1.93,.39,.57,.89]],chrome)
 loft(b,[[1.93,.38,.57,.895],[2.06,.37,.56,.84],[2.135,.40,.54,.59]],chrome)
 box(b,2.086,.692,0,.057,.208,.84,trimDark)
 for(let j=-3;j<=3;j++)box(b,2.119,.691,j*.112,.022,.15,.021,steel)
 box(b,2.122,.48,0,.035,.103,.34,roofColor)
 box(b,-2.115,.608,0,.035,.148,.46,chrome)
 box(b,-2.137,.608,0,.016,.073,.32,trimDark)
 for(const s of [-1,1]){
  const casing=cyl(b,2.047,.815,s*.645,.174,.11,chrome,14);casing.rotation.z=-pi/2
  const h=cyl(b,2.109,.815,s*.645,.145,.035,head,14);h.rotation.z=-pi/2
  box(b,-2.063,.785,s*.621,.08,.19,.323,trimDark)
  box(b,-2.112,.793,s*.621,.037,.135,.257,tailRed)
  box(b,1.96,.644,s*.80,.12,.075,.10,night?'!#f2ad57':'#e8aa64')
 }
 if(own){for(const s of [-1,1])box(b,1.29,1.009,s*.23,.47,.017,.075,roofColor).rotation.z=-.025;box(b,-.25,roofY+.131,0,.33,.09,.98,trimDark);for(const s of [-1,1])box(b,-.25,roofY+.207,s*.27,.29,.103,.46,s>0?'!#ee6947':'!#68bbff')}
 if(own){
  // Inset rear panel, chrome strip, double exhausts and split lenses.
  loft(b,[[-2.095,.55,.84,.72],[-1.99,.50,.92,.86],[-1.86,.53,.938,.882]],color)
  box(b,-2.10,.89,0,.05,.035,1.52,chrome)
  box(b,-2.11,.789,0,.032,.137,.82,trimDark)
  box(b,-2.132,.789,0,.025,.058,.173,'#eaca86')
  box(b,-1.406,1.042,0,.028,.034,1.6,chrome)
  for(const side of [-1,1]){
   const z=side*.57
   box(b,-2.135,.788,z,.02,.124,.236,'#9f2530')
   box(b,-2.137,.79,side*.74,.024,.124,.078,'!#f4ad4f')
   box(b,-2.13,.628,side*.44,.028,.046,.15,chrome)
   cyl(b,-2.02,.339,z,.077,.20,steel,12).rotation.z=pi/2
   cyl(b,-2.125,.339,z,.051,.018,rubber,12).rotation.z=pi/2
   rod(b,[-1.95,.94,side*.63],[-1.42,1.014,side*.69],.015,chrome)
   box(b,-1.71,.989,side*.19,.43,.015,.07,roofColor).rotation.z=.087
  }
  const brake=group(g,0,0,0,'brake')
  for(const side of [-1,1])box(brake,-2.15,.792,side*.57,.018,.096,.21,'!#ff5433')
  box(brake,-1.398,1.087,0,.025,.042,.43,'!#ff5433')
  mergeStatic(brake)
 }
 if(estate)for(const s of [-1,1])rod(b,[roofBack+.17,roofY+.126,s*.59],[roofFront-.12,roofY+.126,s*.59],.037,trimDark)
 if(coupe){box(b,-1.71,1.077,0,.24,.07,1.68,trimDark)}
 mergeStatic(b)
 return g
}
function signals(g,bike){
 const blink=[]
 for(const s of [-1,1]){
  const pair=group(g)
  box(pair,bike?-1.033:-2.166,bike?.89:.79,s*(bike?.27:.79),.053,.093,.122,'!#ffb01c')
  box(pair,bike?.85:2.144,bike?1.06:.79,s*(bike?.23:.8),.06,.089,.101,'!#ffb01c')
  pair.visible=false;blink.push(pair)
 }
 const reverse=group(g)
 if(!bike)for(const s of [-1,1])box(reverse,-2.166,.78,s*.38,.06,.092,.118,'!#fff3db')
 reverse.visible=false
 g.userData.blink=blink;g.userData.reverse=reverse
 return g
}
function instantiate(key,create){
 if(!templates.has(key))templates.set(key,create())
 const g=templates.get(key).clone(true);g.userData.wheels=[];g.userData.steering=[]
 g.traverse(o=>{if(o.name==="brake"){g.userData.brake=o;o.visible=false}if(o.name.startsWith('wheel-'))g.userData.wheels.push(o);if(o.name.startsWith('steer-front-'))g.userData.steering.push(o)})
 return g
}
export function createCarVisual(color,own,variant,night){const o=instantiate(`car/${color}/${own}/${variant}/${night}`,()=>carModel(color,own,variant,night));return own?signals(o,false):o}
export function createBikeVisual(color,night,style="moto"){
 const frame=instantiate(`bike/${color}/${night}/${style}`,()=>bikeModel(color,night,style))
 const root=new T.Group()
 root.scale.setScalar(bikeScale)
 root.add(frame)
 const contacts=[-.88,.88].map(x=>{
  const mark=disc(root,x,0,.237,.121)
  mark.scale.y=.004
  return mark
 })
 root.userData={frame,contacts,brake:frame.userData.brake,wheels:frame.userData.wheels,steering:frame.userData.steering}
 signals(root,true)
 return root
}
