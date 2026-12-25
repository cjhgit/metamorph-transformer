'use strict'
const $=id=>document.getElementById(id), canvas=$('view')
const T=THREE, pi=Math.PI, clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
let renderer
try {
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
} catch(error) {
  $('error').hidden=false
  throw error
}
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.2,160)
const machine=buildMachine()
scene.add(machine.root)

// Large luminous panels reflected in the paint and machined edges.
function studio(){
  const env=new T.Scene()
  env.background=new T.Color(0x717581)
  for(const [x,y,z,w,h,power] of [[5,4,5,4,7,2.3],[-5,6,4,6,5,5],[0,8,-2,10,5,3],[1,4,-6,9,3,6],[-7,1,-2,3,7,2],[5,0,-1,5,3,.06],[1,-6,0,12,12,.53]]){
    const card=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(power,power,power)}))
    card.position.set(x,y,z);card.lookAt(0,0,0);env.add(card)
  }
  const pmrem=new T.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(env,.04,.1,40).texture
  pmrem.dispose()
  env.children.forEach(o=>{o.geometry.dispose();o.material.dispose()})
}
studio()
scene.add(new T.HemisphereLight(0xfffaff,0xe3dacf,.46))
const sun=new T.DirectionalLight(0xfff3de,2.23)
sun.position.set(-9.8,14,5.6)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-12,right:12,bottom:-11,top:13,near:.1,far:38})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.00021;sun.shadow.normalBias=.019
scene.add(sun,sun.target)
const rim=new T.DirectionalLight(0xd6edff,2.75)
rim.position.set(3,5,-4)
scene.add(rim)
const floor=new T.Mesh(new T.PlaneGeometry(110,110),new T.ShadowMaterial({opacity:.165,color:0x28221c}))
floor.rotation.x=-pi/2;floor.receiveShadow=true;floor.position.y=-.003
// Diffuse the ground shadow with a disk filter, keeping the metal edges sharp.
floor.material.onBeforeCompile=shader=>{
  const block=T.ShaderChunk.shadowmap_pars_fragment.replace(
    'if ( frustumTest ) {',
    `if ( frustumTest ) {
      float phase = 6.283185 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
      float sum = 0.;
      for(int i=0; i<24; i++){
        float a=phase+2.39996*float(i);
        vec2 offset=vec2(cos(a),sin(a))*(.028*sqrt((float(i)+.5)/24.));
        sum+=texture2DCompare(shadowMap,shadowCoord.xy+offset,shadowCoord.z);
      }
      return sum/24.;`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',block)
}
scene.add(floor)
function shade(){
  const c=document.createElement('canvas');c.width=c.height=256
  const ctx=c.getContext('2d'),r=ctx.createRadialGradient(128,128,0,128,128,128)
  r.addColorStop(0,'#282522fe');r.addColorStop(.33,'#282522ab');r.addColorStop(.7,'#28252225');r.addColorStop(1,'#28252200')
  ctx.fillStyle=r;ctx.fillRect(0,0,256,256)
  const o=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}))
  o.rotation.x=-pi/2;scene.add(o);return o
}
const ambient=shade(),contact=Array.from({length:machine.patches.length},shade),pressure=Array.from({length:machine.patches.length},shade)
const grid=new T.GridHelper(54,54,0x707779,0x707779)
grid.material.transparent=true;grid.material.opacity=.135
grid.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vGround;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGround=position;')
  shader.fragmentShader='varying vec3 vGround;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(5.,14.,length(vGround));')
}
grid.rotation.y=.43;grid.position.set(0,-.007,-2.5);scene.add(grid)
let progress=1,direction=-1,running=false,speed=1
let yaw=0,elevation=0,zoom=1,dirty=true,angle=0,raise=0,magnification=1
let width,height
function resize(){
  width=canvas.clientWidth;height=canvas.clientHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(4200000/(width*height))))
  renderer.setSize(width,height,false)
  camera.aspect=width/height
  dirty=true
}
function smooth(a,b,x){
  const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)
}
function render(){
  const p=progress,u=1-p,t=smooth(.135,.737,u)
  const portrait=width/height<.76
  const azimuth=.774-.362*t+.235*Math.sin(t*pi)+angle
  const el=clamp(.306-.149*t-.065*Math.sin(pi*t)+raise,.035,1.46)
  const travel=machine.root.position.z
  const load=smooth(.21,.433,u)*(1-smooth(.563,.76,u))
  // Follow the contact area, then hold the camera on the planted feet.
  const plant=smooth(.492,.67,u)
  const focusZ=-2.832*smooth(.226,.47,u)-2.52*smooth(.485,.665,u)
  const focusY=T.MathUtils.lerp(machine.height*.487,5.45,plant)
  const focus=new T.Vector3(0,focusY,focusZ)
  const span=Math.max(10.39+4.66*t+2.47*load+1.94*Math.sin(pi*t), (13.03+.63*t+3.56*Math.sin(pi*t))/camera.aspect)
  const distance=span/(2*Math.tan(camera.fov*pi/360))*magnification
  camera.position.set(Math.sin(azimuth)*Math.cos(el),Math.sin(el),Math.cos(azimuth)*Math.cos(el)).multiplyScalar(distance).add(focus)
  camera.lookAt(focus)
  const brace=smooth(.086,.207,u)*(1-smooth(.237,.34,u))
  const yOffset=.027+.026*smooth(.7,.865,p)+.069*brace
  camera.setViewOffset(width,height,width*(portrait?.044:camera.aspect<=1.2?.017:-.042),height*(portrait?-.028:yOffset),width,height)
  sun.position.z=5.6+travel
  sun.target.position.z=travel
  sun.target.updateMatrixWorld()
  ambient.position.set(0,0,focusZ-.74*load)
  ambient.scale.set(7.26+1.54*t,14-8*t-1.3*load,1)
  ambient.material.opacity=.43-.16*t
  machine.patches.forEach(({point,joint},i)=>{
    const near=1-smooth(0,.5,point.y)
    const large=joint==='ankle'?smooth(.33,.55,u):joint==='wrist'?-.13:0
    const o=contact[i]
    o.position.set(point.x,.001,point.z)
    o.scale.set(1.69+2.22*large,2.38+.64*large,1)
    o.material.opacity=.74*near
    const pad=pressure[i]
    pad.position.set(point.x,.002,point.z)
    pad.scale.set(1.14+1.83*large,1.18+.573*large,1)
    pad.material.opacity=.72*near*near
  })
  renderer.render(scene,camera);dirty=false
}
function toggle(id,value){
  $(id).setAttribute('aria-pressed',String(value))
}
function update(){
  const p=progress
  $('rail').style.setProperty('--pos',p*100+'%')
  $('rail').setAttribute('aria-valuenow',Math.round(p*100))
  $('rail').setAttribute('aria-valuetext','机甲 '+Math.round(100*(1-p))+'%')
  for(const [id,n] of [['robot',0],['vehicle',1]]){
    $(id).classList.toggle('active',p===n);toggle(id,p===n)
  }
  $('play').querySelector('span').textContent=running?'暂停变形':p===0?'变为跑车':p===1?'变为机甲':'继续变形'
  toggle('play',running)
  dirty=true
}
function seek(p){
  progress=clamp(p,0,1)
  machine.pose(progress)
  update()
}
function play(dir){
  direction=dir;running=true
  update()
}
function pause(){
  running=false;update()
}
function togglePlay(){
  if(running)pause()
  else play(progress===0?1:progress===1?-1:direction)
}
$('play').onclick=togglePlay
function moveTo(n){
  if(n===progress)pause()
  else play(n?1:-1)
}
$('robot').onclick=()=>moveTo(0)
$('vehicle').onclick=()=>moveTo(1)
$('speed').onclick=()=>{
  const list=[1,1.5,2,.5]
  speed=list[(list.indexOf(speed)+1)%list.length]
  $('speed').textContent=speed.toFixed(1)+'×'
}
function reset(){
  angle%=2*pi;if(angle>pi)angle-=2*pi;if(angle<-pi)angle+=2*pi
  yaw=elevation=0;zoom=1
}
$('reset').onclick=reset
const rail=$('rail')
function scrub(e){
  const rect=rail.getBoundingClientRect()
  seek((e.clientY-rect.top)/rect.height)
}
rail.onpointerdown=e=>{pause();rail.setPointerCapture(e.pointerId);scrub(e)}
rail.onpointermove=e=>{if(rail.hasPointerCapture(e.pointerId))scrub(e)}
rail.onkeydown=e=>{
  if(['ArrowDown','ArrowUp','End','Home'].includes(e.key)){
    e.preventDefault();pause()
    seek(e.key==='Home'?0:e.key==='End'?1:progress+(e.key==='ArrowDown'?.01:-.01))
  }
}
const pointers=new Map()
const separation=()=>{const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return
  const prev=pointers.get(e.pointerId),pinch=pointers.size===2?separation():0
  pointers.set(e.pointerId,e)
  if(pinch)zoom=clamp(zoom*pinch/separation(),.36,2.4)
  else{
    yaw-=(e.clientX-prev.clientX)*.007
    elevation=clamp(elevation+(e.clientY-prev.clientY)*.006,-.34,1.27)
  }
}
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(clamp(e.deltaY,-200,200)*.0014),.36,2.4)}
canvas.ondblclick=reset
addEventListener('keydown',e=>{
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)togglePlay()}
  if(e.code==='KeyR')reset()
})
addEventListener('resize',resize)
let last=performance.now()
function frame(now){
  const dt=Math.min((now-last)*.001,.08);last=now
  if(running){
    seek(progress+direction*dt*speed/8.8)
    if(progress===0||progress===1)pause()
  }
  if(Math.abs(yaw-angle)+Math.abs(raise-elevation)+Math.abs(zoom-magnification)>.00005){
    const f=1-Math.exp(-dt*16)
    angle+=(yaw-angle)*f;raise+=(elevation-raise)*f;magnification+=(zoom-magnification)*f;dirty=true
  }
  if(dirty)render()
  requestAnimationFrame(frame)
}
resize();update();frame(last)
