'use strict'
// 对合批前的单个零件做凸包分离轴测试。以车架为参考系减少倾斜造成的 AABB 假阳性。
const V=THREE.Vector3, parts=[], tolerance=1e-4
const bar=document.getElementById('bar'), log=document.getElementById('log')
const steps=600, issues=new Map()
function addAxis(list,v){
  if(v.lengthSq()<1e-12)return
  v.normalize()
  if(!list.some(a=>Math.abs(a.dot(v))>.9999999))list.push(v)
}
const model=buildMachine((frame,geo)=>{
  const vertices=[],known=new Set(),axes=[],edges=[]
  const attr=geo.attributes.position
  for(let i=0;i<attr.count;i++){
    const p=new V().fromBufferAttribute(attr,i)
    const key=p.toArray().join(',')
    if(known.has(key))continue
    known.add(key)
    vertices.push(p)
  }
  for(let i=0;i<(geo.index?geo.index.count:attr.count);i+=3){
    const [a,b,c]=[0,1,2].map(k=>new V().fromBufferAttribute(attr,geo.index?geo.index.getX(i+k):i+k))
    const u=b.clone().sub(a),v=c.clone().sub(a)
    addAxis(axes,u.clone().cross(v))
    addAxis(edges,u);addAxis(edges,v);addAxis(edges,c.sub(b))
  }
  parts.push({id:parts.length,frame,vertices,axes,edges,points:vertices.map(p=>p.clone()),
    matrix:new THREE.Matrix4(),bounds:new THREE.Box3()})
})
function transformAxes(part){
  if(part.normals)return
  const normals=new THREE.Matrix3().getNormalMatrix(part.matrix)
  part.normals=part.axes.map(v=>v.clone().applyNormalMatrix(normals))
  part.lines=part.edges.map(v=>v.clone().transformDirection(part.matrix))
}
const cross=new V()
function intersects(a,b){
  function separated(d){
    let a1=Infinity,a2=-Infinity,b1=Infinity,b2=-Infinity
    for(const v of a.points){
      const p=v.dot(d);a1=Math.min(a1,p);a2=Math.max(a2,p)
    }
    for(const v of b.points){
      const p=v.dot(d);b1=Math.min(b1,p);b2=Math.max(b2,p)
    }
    return a2-b1<=tolerance||b2-a1<=tolerance
  }
  transformAxes(a);transformAxes(b)
  for(const n of a.normals)if(separated(n))return false
  for(const n of b.normals)if(separated(n))return false
  for(const u of a.lines)for(const v of b.lines){
    cross.crossVectors(u,v)
    if(cross.lengthSq()>1e-10&&separated(cross.normalize()))return false
  }
  return true
}
// Check support independently of the lowest vertex, so a floating pair
// of legs cannot pass just because a bumper or another panel touches.
const planted=new Map()
let maxSlip=0
function checkGround(t,pos){
  const rise=1-t
  const count=joint=>model.patches.filter(p=>p.joint===joint&&Math.abs(p.point.y)<tolerance).length
  if(count('ankle')+count('knee')<2)issues.set('后支点',pos+' 后轮和脚掌均未可靠接地')
  if(rise<.52&&count('fan')+count('wrist')<2)issues.set('前支点',pos+' 前轮和手部均未可靠接地')
  if(rise>=.26&&rise<=.52&&count('wrist')<2)issues.set('撑地',pos+' 双拳未同时接地')
  if(rise<.68)return
  for(const patch of model.patches){
    if(patch.joint!=='ankle')continue
    const frame=patch.part.g
    if(!planted.has(frame))planted.set(frame,frame.matrixWorld.clone())
    const matrix=planted.get(frame)
    for(const ref of [new V(),new V(1,0,0),new V(0,0,1)]){
      const slip=ref.clone().applyMatrix4(matrix).distanceTo(ref.applyMatrix4(frame.matrixWorld))
      maxSlip=Math.max(maxSlip,slip)
      if(slip>tolerance)issues.set('脚底滑移',pos+' 站起期间脚掌发生位移')
    }
  }
}
// 只检查站稳的姿态，起身借力时允许肩部前倾。
function checkStance(){
  const hips=[],shoulders=[]
  model.root.traverse(joint=>{
    if(joint.name==='髋关节')hips.push(joint.getWorldPosition(new V()))
    if(joint.name==='肩外摆')shoulders.push(joint.getWorldPosition(new V()))
  })
  if(hips.length!==2||shoulders.length!==2){
    issues.set('站姿','未找到双侧肩轴与髋轴')
    return
  }
  for(const hip of hips){
    const shoulder=shoulders.find(p=>p.x*hip.x>0)
    if(!shoulder||Math.abs(shoulder.z-hip.z)>tolerance)
      issues.set('站姿','站稳后肩轴与髋轴在侧视图中未对齐')
  }
}
function check(t){
  model.pose(t)
  const chassis=model.root.children[0].matrixWorld
  const inverse=chassis.clone().invert(),m=chassis.elements
  let height=Infinity
  for(const p of parts){
    p.matrix.multiplyMatrices(inverse,p.frame.matrixWorld)
    p.normals=null
    p.vertices.forEach((v,i)=>{
      const q=p.points[i].copy(v).applyMatrix4(p.matrix)
      height=Math.min(height,q.x*m[1]+q.y*m[5]+q.z*m[9]+m[13])
    })
    p.bounds.setFromPoints(p.points)
  }
  const pos=((1-t)*100).toFixed(2)+'%'
  checkGround(t,pos)
  if(t===0)checkStance()
  if(Math.abs(height)>tolerance)issues.set('地面',pos+' 最低点高度 '+height)
  parts.sort((a,b)=>a.bounds.min.y-b.bounds.min.y)
  for(let i=0;i<parts.length;i++){
    const a=parts[i]
    for(let j=i+1;j<parts.length&&parts[j].bounds.min.y<a.bounds.max.y;j++){
      const b=parts[j]
      if(a.frame===b.frame||!a.bounds.intersectsBox(b.bounds))continue
      const key=a.id<b.id?a.id+'-'+b.id:b.id+'-'+a.id
      if(issues.has(key)||!intersects(a,b))continue
      issues.set(key,pos+'  '+a.frame.name+' #'+a.id+' 与 '+b.frame.name+' #'+b.id)
    }
  }
}
let index=0
function batch(){
  const end=performance.now()+50
  do{check(index++/steps)}while(index<=steps&&performance.now()<end)
  bar.value=100*index/(steps+1)
  const done=index>steps
  const status=done?(issues.size?'检查异常':'通过'):'正在检查'
  log.textContent=status+' · '+parts.length+' 个零件 · '+index+' / '+(steps+1)+' 个姿态\n'+Array.from(issues.values()).join('\n')
  if(done)log.textContent+='\n起身阶段脚掌最大位移 '+maxSlip.toFixed(6)+' 个场景单位'
  if(!done)setTimeout(batch,0)
}
batch()
