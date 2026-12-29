import * as T from 'three'

// Only the sky changes with weather. The software renderer uses the same ramp.
export function atmosphere(scene){
 const sky=document.createElement('canvas');sky.width=1;sky.height=128
 const skyCtx=sky.getContext('2d')!,skyMap=new T.CanvasTexture(sky),original=scene.background
 skyMap.colorSpace=T.SRGBColorSpace;skyMap.generateMipmaps=false;skyMap.minFilter=T.LinearFilter
 const palettes=[['#5baad5','#ffe6b3'],['#664d85','#ffad68'],['#10203e','#485975'],['#627c94','#bdcbd1'],['#a2b5c3','#e0dacf']]
 let skyKey=-1,rows=null
 function skyColor(k){
  if(k!==skyKey){
   skyKey=k
   const g=skyCtx.createLinearGradient(0,0,0,80)
   g.addColorStop(0,palettes[k][0]);g.addColorStop(1,palettes[k][1]);skyCtx.fillStyle=g;skyCtx.fillRect(0,0,1,128)
   rows=new Uint32Array(skyCtx.getImageData(0,0,1,128).data.buffer);skyMap.needsUpdate=true
  }
  scene.background=skyMap
 }
 function update(outdoor,night,hour,weather){
  if(!outdoor){scene.background=original;rows=null;skyKey=-1;return}
  skyColor(night?2:weather===1?3:weather===2?4:hour<7||hour>17.4?1:0)
 }
 return {update,get sky(){return rows}}
}
