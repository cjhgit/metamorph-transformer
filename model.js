/* AX-09 以跑车为装配基准，+Z 车头，+Y 车顶。所有活动件用实体铰链或滑轨。 */
function buildMachine(inspectPart) {
  const T=THREE, pi=Math.PI, root=new T.Group(), pieces=[], rigid=new Set(), sides=[]
  const paint=(color,metalness=.37,roughness=.33,emissive=0)=>new T.MeshStandardMaterial({color,metalness,roughness,emissive})
  const orange=paint(0xf95103,.42,.225),  red=paint(0xb52d06),
    coal=paint(0x20242a,.55,.34), black=paint(0x0d1116,.4,.46), steel=paint(0x555e66,.78,.29),
    edge=paint(0x9aa4ab,.77,.25), silver=paint(0xd0d7da,.8,.21),
    tire=paint(0x15171a,.08,.71), rubber=paint(0x22252a,.09,.64), glass=paint(0x0b1724,.44,.115),
    led=paint(0xa6faff,.15,.18,0x70ebff), lamp=paint(0xffffff,.15,.2,0xfff8e6), tail=paint(0xfb2510,.2,.25,0xf51503)
  function group(parent,name,x=0,y=0,z=0){
    const g=new T.Group()
    g.name=name;g.position.set(x,y,z);parent.add(g)
    return g
  }
  function joint(parent,name,x,y,z){
    const pivot=group(parent,name,x,y,z)
    pivot.mount=group(pivot,'mount',-x,-y,-z)
    return pivot
  }
  function mesh(g,geo,mat,x,y,z){
    const m=new T.Mesh(geo,mat)
    m.position.set(x,y,z);g.add(m);return m
  }
  // Convex, bevelled extrusions. The bevel lies inside the specified envelope.
  function panel(g,m,points,z,d,b=.025,axis='z'){
    const v=[], n=points.length
    const dir=points.reduce((a,[x,y],i)=>a+x*points[(i+1)%n][1]-y*points[(i+1)%n][0],0)
    if(dir<0)points=points.slice().reverse()
    b=Math.min(b,d*.43)
    const normals=points.map(([x,y],i)=>{
      const [u,w]=points[(i+1)%n],l=Math.hypot(u-x,w-y)
      return [(y-w)/l,(u-x)/l]
    })
    function ring(depth,t){
      return points.map(([x,y],i)=>{
        const a=normals[(i+n-1)%n],c=normals[i],s=t/(1+a[0]*c[0]+a[1]*c[1])
        return [x+s*(a[0]+c[0]),y+s*(a[1]+c[1]),depth]
      })
    }
    const rings=[ring(-d/2,b),ring(-d/2+b,0),ring(d/2-b,0),ring(d/2,b)]
    for(let i=1;i<n-1;i++)v.push(...rings[0][0],...rings[0][i+1],...rings[0][i],...rings[3][0],...rings[3][i],...rings[3][i+1])
    for(let l=b?0:1;l<(b?3:2);l++){
      const p=rings[l],q=rings[l+1]
      for(let i=0;i<n;i++){
        const j=(i+1)%n
        v.push(...p[i],...p[j],...q[j],...q[j],...q[i],...p[i])
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
    geo.computeVertexNormals()
    const obj=mesh(g,geo,m,0,0,0)
    if(axis==='x'){obj.rotation.y=-pi/2;obj.position.x=z} // (z,y) cross section
    else if(axis==='y'){obj.rotation.x=pi/2;obj.position.y=z}
    else obj.position.z=z
    return obj
  }
  function box(g,m,x,y,z,w,h,d,c=.04,b=.019){
    let r=Math.min(c,w*.39,h*.39),u=w/2,v=h/2
    if(!r)return mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z)
    const p=[[-u+r,-v],[u-r,-v],[u,-v+r],[u,v-r],[u-r,v],[-u+r,v],[-u,v-r],[-u,-v+r]]
    const o=panel(g,m,p,z,d,Math.min(b,r*.8))
    o.position.set(x,y,z);return o
  }
  function cyl(g,m,x,y,z,r,h,axis='x',n=24,r2=r){
    const o=mesh(g,new T.CylinderGeometry(r,r2,h,n),m,x,y,z)
    if(axis==='x')o.rotation.z=-pi/2
    if(axis==='z')o.rotation.x=pi/2
    return o
  }
  function ring(g,m,x,y,z,r,t,axis='x'){
    const o=mesh(g,new T.TorusGeometry(r,t,8,44),m,x,y,z)
    if(axis==='x')o.rotation.y=pi/2
    return o
  }
  function link(g,m,a,b,r,n=12){
    const u=new T.Vector3(...a),v=new T.Vector3(...b),p=u.clone().lerp(v,.5)
    const o=cyl(g,m,p.x,p.y,p.z,r,u.distanceTo(v),'y',n)
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize());return o
  }
  function bolt(g,x,y,z,axis='z',r=.045){
    cyl(g,black,x,y,z,r,.02,axis,12)
    cyl(g,edge,x,y,z,r*.66,.026,axis,6)
  }
  const ink=paint(0x080c11,.38,.29), tint=paint(0x101e2a,.58,.16)
  const body=group(root,'中央龙骨')
  function axis(parent,name,x=0,y=0,z=0){
    const j=joint(parent,name,x,y,z)
    rigid.add(j)
    return j
  }
  // Visible lengths of the piston and sleeve meet at the gland. Their
  // diameters and the size of all surrounding parts stay constant.
  const rods=[],up=new T.Vector3(0,1,0),axisVector=new T.Vector3()
  function ram(parent,name,from,dir,r,length,travel){
    const mount=group(parent,name,...from)
    mount.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...dir))
    const jacket=axis(mount,name+' 套筒'),rod=axis(mount,name+' 活塞')
    cyl(jacket,coal,0,.45,0,r,.9,'y',16)
    cyl(jacket,edge,0,.95,0,r*1.075,.1,'y',16)
    cyl(rod,silver,0,.5,0,r*.689,1,'y',16)
    rods.push(()=>{
      let size=length()
      if(travel){
        const down=travel()
        // Leave room at each end for the barrel as it swings down.
        const setback=1.08*r*down/Math.hypot(size,down)
        mount.position.x=from[0]+setback
        mount.quaternion.setFromUnitVectors(up,axisVector.set(size-setback,-down,0).normalize())
        size=Math.hypot(size-setback,down)
      }
      jacket.scale.y=rod.position.y=size*.46
      rod.scale.y=size*.54
    })
  }
  // Cross sections of a single stamped panel, ordered from rear to front.
  function skin(g,mat,sections){
    const v=[],idx=[]
    const n=sections[0].length
    for(const r of sections)for(const p of r)v.push(...p)
    for(let i=0;i<sections.length-1;i++)for(let j=0;j<n;j++){
      const k=i*n+j,l=i*n+(j+1)%n
      idx.push(k,l,k+n,l,l+n,k+n)
    }
    const end=(sections.length-1)*n
    for(let i=1;i<n-1;i++)idx.push(0,i+1,i,end,end+i,end+i+1)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
    geo.setIndex(idx);geo.computeVertexNormals()
    return mesh(g,geo,mat,0,0,0)
  }
  function wheel(g,z){
    const hub=group(g,'锻造轮毂',1.751,.77,z)
    cyl(hub,tire,0,0,0,.742,.457,'x',64)
    for(const x of [-.185,.185])ring(hub,tire,x,0,0,.701,.069)
    for(let i=0;i<56;i++){
      const a=i*pi/28
      box(hub,rubber,0,.751*Math.cos(a),.751*Math.sin(a),.366,.037,.069,.01,.007).rotation.x=a
    }
    ring(hub,rubber,.23,0,0,.661,.017)
    cyl(hub,black,.227,0,0,.619,.046,'x',64)
    ring(hub,edge,.25,0,0,.589,.023)
    ring(hub,coal,.26,0,0,.556,.028)
    cyl(hub,steel,.256,0,0,.436,.009,'x',48)
    cyl(hub,coal,.262,0,0,.24,.013,'x',32)
    box(hub,red,.275,.033,.356,.053,.386,.143,.024)
    for(let i=0;i<10;i++){
      const o=group(hub,'轮辐')
      o.rotation.x=i*pi/5
      panel(o,edge,[[-.04,.147],[.028,.145],[.123,.526],[.054,.567]],.297,.045,.011,'x')
      box(o,black,.326,.34,.039,.012,.352,.021,.005).rotation.x=.222
      cyl(o,ink,.263,.375,-.075,.017,.007,'x',7)
      cyl(o,ink,.263,.333,-.136,.013,.007,'x',7)
      if(i%2===0)cyl(o,silver,.344,.123,0,.018,.033,'x',6)
    }
    cyl(hub,coal,.309,0,0,.165,.066)
    cyl(hub,orange,.347,0,0,.084,.025)
    cyl(hub,ink,.362,0,0,.05,.01,'x',6)
    return hub
  }
  // Wheel arches have a genuine opening around the tread.
  function arch(g,z,lo,hi,front){
    const top=s=>front?1.659-.197*Math.pow(Math.max(0,s-2.83),2):1.603-.034*Math.pow(s+2.88,2)
    const arr=[]
    const x0=front?1.209:1.184
    function section(s,y){
      const h=top(s),k=1-Math.min(1,Math.abs(s-z)/1.55)**2
      const x=2.023+.054*k
      return [[x0,.315,s],[1.435,.307,s],[1.453,y,s],[x,y,s],
        [x+.003,Math.max(y+.02,h-.127),s],[x-.046,h-.052,s],[x-.163,h+.008,s],
        [1.635,h+.035,s],[1.423,h+.006,s],[x0,h-.012,s]]
    }
    arr.push(section(lo,.295),section(z-.856,.308))
    for(let i=0;i<=20;i++){
      const a=pi*(1-i/20)
      arr.push(section(z+.84*Math.cos(a),.77+.84*Math.sin(a)))
    }
    arr.push(section(z+.856,.305),section(hi,.286))
    skin(g,orange,arr)
    for(let i=0;i<20;i++){
      const a=pi*i/20,b=a+pi/20
      const point=(ang,r)=>[z+r*Math.cos(ang),.77+r*Math.sin(ang)]
      panel(g,ink,[point(a,.805),point(b,.805),point(b,.847),point(a,.847)],1.766,.518,.005,'x')
    }
    cyl(g,steel,1.46,.77,z,.254,.23)
    wheel(g,z)
  }
  // Hood and power unit form the spine. Leave the middle open for the head.
  const waist=axis(body,'腰部滑台')
  const spine=axis(waist.mount,'引擎翻转轴',0,1.1,1.45),engine=spine.mount
  const hoodRows=[[1.485,1.648],[1.86,1.633],[2.57,1.603],[3.21,1.551],[3.7,1.49],[4.005,1.382]]
  for(const s of [-1,1]){
    const g=group(engine,'机盖');g.scale.x=s
    skin(g,orange,hoodRows.map(([z,h])=>[[0,h-.11,z],[1.19,h-.122,z],[1.19,h-.02,z],[.99,h+.017,z],[.86,h+.014,z],[.714,h-.023,z],[.03,h,z],[0,h,z]]))
    for(const [x,w] of [[.146,.211],[.307,.051]]){
      skin(g,ink,hoodRows.map(([z,h])=>[[x-w/2,h-.04,z],[x+w/2,h-.04,z],[x+w/2,h-.031*x+.005,z],[x-w/2,h-.031*x+.005,z]]))
    }
    for(let i=0;i<5;i++)box(g,coal,.724,1.606-i*.012,2.148+i*.124,.406,.037,.077,.012).rotation.y=.18
    box(g,coal,.921,.848,2.737,.519,1.108,2.478,.096)
    box(g,steel,.91,.381,2.81,.474,.242,2.155,.044)
    for(let i=0;i<7;i++)box(g,black,.914,.252,2.034+i*.225,.378,.043,.111,.018)
    cyl(g,steel,.901,1.04,1.645,.139,.57)
    cyl(g,coal,.733,.981,1.59,.105,.659)
    box(g,orange,.968,.252,2.1,.356,.142,.787,.044)
  }
  box(engine,coal,0,.902,2.099,1.377,1.144,1.15,.074)
  box(engine,steel,0,.353,2.011,1.27,.172,1.007,.042)
  for(let i=0;i<4;i++)box(engine,black,0,.245,1.681+i*.21,1.318,.123,.133,.023)
  box(engine,coal,0,.26,3.323,1.315,.108,1.246,.049)
  // Retracting head faces the road when stowed; its neck follows two guides.
  const elevator=axis(engine,'颈部升降',0,.833,3.31)
  const h=group(elevator.mount,'头盔',0,.846,3.35)
  h.rotation.x=pi/2
  box(h,black,0,0,0,.979,.96,.763,.144,.045)
  box(h,orange,0,.246,-.083,1.051,.602,.587,.181,.057)
  box(h,coal,0,.08,.289,.919,.477,.23,.116)
  panel(h,steel,[[-.322,-.125],[0,-.01],[.322,-.125],[.191,-.442],[0,-.543],[-.191,-.442]],.39,.206,.032)
  for(const s of [-1,1]){
    const f=group(h,'面甲');f.scale.x=s
    panel(f,led,[[.018,.065],[.39,.173],[.35,.036],[.072,-.024]],.435,.048,.013)
    panel(f,orange,[[.012,.123],[.528,.24],[.423,.392],[.118,.436]],.358,.198,.032)
    panel(f,orange,[[.229,-.36],[.461,-.289],[.508,.157],[.371,-.008]],.323,.218,.024)
    cyl(f,coal,.51,-.061,-.098,.207,.147)
    cyl(f,steel,.592,-.061,-.098,.138,.036,'x',12)
    box(f,coal,.523,.262,-.257,.065,.565,.115,.024)
  }
  box(h,black,0,.374,.347,.194,.316,.241,.045)
  box(h,led,0,.389,.475,.098,.056,.01,.01)
  for(let i=0;i<4;i++)box(h,black,0,-.202-i*.066,.498,.284-i*.033,.032,.022,.008)
  cyl(h,steel,0,-.577,-.065,.277,.188,'y')
  // Face of the car turns over and then slides along the chest.
  const lift=axis(engine,'前围导轨')
  const noseJoint=axis(lift.mount,'前围铰链',0,.155,4.056),nose=noseJoint.mount
  for(const s of [-1,1]){
    const f=group(nose,'保险杠');f.scale.x=s
    box(engine,steel,.865*s,.217,3.364,.155,.058,1.282,.018)
    cyl(lift.mount,coal,.851*s,.159,3.99,.028,.556)
    const edgeRows=[[4.031,2.02,1.38],[4.231,1.988,1.303],[4.475,1.84,1.208],[4.646,1.475,1.148],[4.711,.99,1.129]]
    skin(f,orange,edgeRows.map(([z,x,y])=>[[0,.233,z],[x-.057,.233,z],[x,.436,z],[x,y-.159,z],[x-.123,y-.023,z],[x*.71,y+.01,z],[0,y,z]]))
    skin(f,ink,edgeRows.map(([z,x])=>[[0,.187,z],[x+.004,.187,z],[x+.016,.276,z],[0,.277,z]]))
    skin(f,black,edgeRows.map(([z,x,y])=>[[.039,y-.073,z],[.252,y-.073,z],[.252,y+.009,z],[.039,y+.009,z]]))
    // Sweep the light cluster around both front corners.
    function lightStrip(m,y,h,d,x0,x1){
      const pts=[[.907,4.714],[1.206,4.71],[1.506,4.645],[1.862,4.477],[1.978,4.29]]
      skin(f,m,pts.slice(x0,x1).reverse().map(([x,z])=>{
        const a=y+.126*(x-.94)
        return [[x-.108,a,z-.076],[x+d,a,z+d],[x+d,a+h,z+d],[x-.108,a+h,z-.076]]
      }))
    }
    lightStrip(ink,.807,.249,.014,0,5)
    lightStrip(lamp,.976,.047,.032,0,5)
    lightStrip(led,.866,.042,.032,1,4)
    box(f,black,.178,1.069,4.714,.273,.073,.015,.005)
    box(f,silver,.172,1.069,4.728,.134,.028,.014,.005)
    const intake=group(f,'进气口',1.465,.518,4.64)
    intake.rotation.y=.403
    panel(intake,black,[[-.386,-.212],[.313,-.227],[.321,.227],[-.302,.165]],0,.094,.03)
    for(let i=0;i<3;i++)box(intake,steel,0,-.121+i*.113,.054,.544,.033,.031,.008)
    box(intake,lamp,.042,-.119,.074,.426,.027,.014,.006)
  }
  panel(nose,ink,[[-1.06,.298],[1.06,.298],[.806,.865],[-.806,.865]],4.714,.087,.044)
  for(let i=0;i<6;i++)box(nose,coal,0,.359+i*.088,4.76,1.871-.078*i,.025,.027,.008)
  box(nose,steel,0,.611,4.792,.354,.161,.066,.038)
  box(nose,black,0,.613,4.829,.291,.117,.017,.019)
  box(nose,led,0,.613,4.841,.176,.046,.01,.008)
  // Cabin panels taper in both planes. Each half has a framed side window.
  const carriage=axis(waist.mount,'座舱滑台')
  const canopy=axis(carriage.mount,'座舱后翻轴',0,1.7,-1.19)
  const cabin=canopy.mount
  const glassRows=[[-3.296,1.732,1.661],[-2.56,2.127,1.526],[-1.661,2.549,1.381],
    [-1.407,2.616,1.359],[-.69,2.651,1.34],[-.239,2.616,1.356],[-.037,2.567,1.388],
    [.547,2.222,1.531],[1.405,1.696,1.686]]
  for(const s of [-1,1]){
    const pane=group(cabin,'车顶');pane.scale.x=s
    for(let i=0;i<glassRows.length-1;i++){
      const roof=i>=2&&i<6
      const row=glassRows.slice(i,i+2)
      if(roof||i===0||i===6){
        const sheet=roof?row:glassRows.slice(i,i+3)
        const sheetMesh=skin(pane,roof?orange:glass,sheet.map(([z,h,w])=>[[0,h-.063,z],[w,h-.062,z],[w,h,z],[w*.654,h+.056,z],[0,h+.075,z]]))
        if(!roof){
          const norm=sheetMesh.geometry.attributes.normal
          for(let j=0;j<norm.count;j++){
            const k=j%5
            if(k<2)continue
            const n=new T.Vector3(k===4?0:k===3?.094:.214,1,i===6?.49+.102*(j/5):-.516).normalize()
            norm.setXYZ(j,n.x,n.y,n.z)
          }
        }
      }
      skin(pane,orange,row.map(([z,h,w])=>[[w-.093,h-.068,z],[w+.024,h-.089,z],[w+.027,h+.007,z],[w-.093,h+.021,z]]))
      if(roof)skin(pane,black,row.map(([z,h])=>[[.04,h+.059,z],[.254,h+.043,z],[.254,h+.077,z],[.04,h+.08,z]]))
    }
    // Rear quarter windows stay with the C-pillars.
    skin(pane,tint,[[-3.291,1.71,1.668],[-2.58,2.108,1.553],[-1.907,2.407,1.448]].map(([z,h,w])=>
      [[1.64,1.679,z],[1.729,1.679,z],[w+.023,h,z],[w-.06,h,z]]))
    panel(pane,orange,[[-3.302,1.681],[-1.909,1.681],[-1.909,1.739],[-3.246,1.757]],1.753,.366,.012,'x')
    link(pane,black,[.445,1.74,-1.202],[1.178,2.471,-1.471],.065)
    link(pane,steel,[.436,1.73,-1.202],[.617,1.746,1.314],.063)
    link(pane,coal,[.445,1.74,-1.202],[.382,1.742,-3.214],.057)
    box(pane,black,1.031,1.702,-1.294,1.314,.04,.102,.018)
    cyl(pane,steel,1.562,1.723,-1.19,.041,.126)
  }
  box(cabin,coal,0,1.744,-1.201,1.12,.114,.109)
  box(cabin,black,0,1.738,1.337,3.08,.078,.118)
  for(const s of [-1,1]){
    const half=group(body,'车架侧梁');half.scale.x=s
    const saddle=group(waist.mount,'腰部上座');saddle.scale.x=s
    // 两侧导轨避开中间的髋轴，行程末端仍与上座搭接。
    for(const x of [.252,.853]){
      box(half,steel,x,1.019,.495,.336,.072,.735,.016)
    }
    box(saddle,coal,.543,1.094,1.105,.952,.078,.74,.021)
    cyl(saddle,edge,.54,1.1,1.45,.034,1.02)
    box(saddle,coal,.525,1.266,.546,1.008,.421,.609,.092)
    box(half,steel,.542,.964,1.082,.956,.182,.439,.048)
    box(half,coal,.489,.536,1.34,.896,.401,.165,.052)
    box(half,steel,.237,.572,1.444,.391,.328,.082,.031)
    box(half,ink,.216,.572,1.488,.306,.175,.016,.012)
    box(half,orange,.77,.58,1.435,.423,.339,.108,.066)
    bolt(half,.77,.571,1.482)
    box(half,coal,.596,.762,1.335,.679,.207,.137)
    // Doors open before the fenders spread. The secondary axis fans them out.
    const doorMount=group(cabin,'门框');doorMount.scale.x=s
    const wing=axis(doorMount,'门翼外展',1.774,1.697,1.276)
    const door=axis(wing.mount,'剪刀门',1.774,1.697,1.276),d=door.mount
    ram(doorMount,'门轴',[1.701,1.697,1.276],[1,0,0],.049,()=>Math.max(.019,wing.position.x-1.778))
    box(doorMount,coal,1.613,1.702,1.276,.176,.114,.179,.033)
    cyl(d,black,1.818,1.698,1.277,.08,.058)
    box(d,coal,1.853,1.633,1.26,.113,.168,.162,.033)
    const doorRows=[[-1.88,2.022,1.64],[-1.54,2.011,1.636],[-.628,1.984,1.591],[.37,1.972,1.579],[1.079,2.004,1.603],[1.398,2.022,1.639]]
    skin(d,orange,doorRows.map(([z,x,y])=>[[1.832,.292,z],[x-.004,.287,z],[x-.048,.484,z],[x-.093,.756,z],[x-.025,1.23,z],[x,1.432,z],[x-.06,y-.012,z],[1.761,y,z],[1.756,1.416,z],[1.831,1.268,z]]))
    skin(d,coal,doorRows.map(([z,x])=>[[1.816,.243,z],[x+.028,.243,z],[x+.023,.337,z],[1.82,.37,z]]))
    const windows=[[-1.865,2.441,1.523],[-1.47,2.558,1.464],[-.673,2.595,1.434],[-.047,2.506,1.503],[.541,2.16,1.646],[1.352,1.671,1.792]]
    skin(d,glass,windows.map(([z,h,w])=>[[1.791,1.586,z],[1.815,1.586,z],[w+.036,h,z],[w+.004,h,z]]))
    for(let i=1;i<windows.length;i++){
      const [z,h,w]=windows[i],[z0,h0,w0]=windows[i-1]
      link(d,black,[w0+.017,h0,z0],[w+.017,h,z],.04)
    }
    link(d,black,[1.794,1.606,-1.84],[1.523,2.415,-1.84],.043)
    link(d,coal,[1.846,1.598,-1.37],[1.496,2.54,-1.37],.048)
    link(d,ink,[1.808,1.586,-1.851],[1.806,1.586,1.301],.047)
    box(d,black,2.005,1.314,-1.343,.04,.106,.413,.02)
    box(d,steel,2.029,1.327,-1.34,.022,.043,.355,.008)
    panel(d,coal,[[-1.788,.383],[-1.207,.459],[-1.683,1.085],[-1.789,1.038]],1.945,.09,.025,'x')
    link(d,coal,[1.807,1.61,.81],[2.126,1.764,.702],.056)
    box(d,orange,2.148,1.79,.72,.396,.192,.318,.092,.054)
    box(d,glass,2.148,1.79,.56,.311,.143,.058,.044)
    box(d,ink,2.155,1.758,.879,.343,.056,.021,.012)
    box(d,lamp,2.174,1.76,.893,.258,.022,.008,.005)
    link(d,coal,[1.822,1.674,1.319],[1.52,2.506,-.047],.046)
    link(d,black,[1.514,2.483,-.068],[1.47,2.54,-1.476],.052)
    cyl(d,steel,1.813,1.547,1.292,.078,.166)
    // Front axle and upper arm. The door skin covers the folded lower arm.
    const linkOut=group(engine,'肩梁');linkOut.scale.x=s
    const shoulder=axis(linkOut,'肩部横移',1.241,.864,3.045)
    const fan=axis(shoulder.mount,'肩外摆',1.46,.86,3.04)
    const upper=fan.mount
    const stroke=()=>.864-shoulder.position.y
    for(const y of [.64,1.049]){
      ram(linkOut,'肩梁',[1.184,y,3.04],[1,0,0],.115,()=>Math.max(.01,shoulder.position.x-1.221-.31*Math.sin(-fan.rotation.y)-.16*stroke()),stroke)
    }
    ram(linkOut,'肩主轴',[1.182,.834,3.483],[1,0,0],.151,()=>Math.max(.01,shoulder.position.x-1.216-.73*Math.sin(-fan.rotation.y)-.192*stroke()),stroke)
    arch(upper,2.971,1.444,4.004,true)
    box(upper,coal,1.57,.733,1.711,.664,.926,.497,.082)
    cyl(upper,steel,1.633,.84,1.592,.152,.766)
    cyl(upper,ink,1.981,.84,1.602,.134,.107)
    cyl(upper,coal,2.046,.84,1.602,.076,.036,'x',8)
    box(upper,black,2.052,.847,1.68,.029,.466,.371,.014)
    for(let i=0;i<3;i++)box(upper,steel,2.07,.732+i*.113,1.683,.018,.031,.264,.007)
    box(upper,coal,1.637,.307,1.705,.743,.114,.479,.039)
    for(let i=0;i<3;i++)box(upper,black,1.535,1.689,2.452+i*.155,.346,.028,.086,.01).rotation.y=.11
    box(upper,coal,1.47,.296,2.744,.488,.148,1.434,.057)
    box(upper,steel,1.485,.21,2.751,.412,.069,1.059,.025)
    for(let i=0;i<5;i++)box(upper,black,1.486,.167,2.374+i*.184,.343,.053,.069,.012)
    box(upper,ink,1.607,.239,1.694,.528,.081,.191,.018)
    box(upper,lamp,1.607,.194,1.694,.339,.018,.049,.006)
    box(upper,coal,1.496,.851,1.469,.466,.199,.066,.034)
    const elbow=axis(upper,'肘关节',1.497,.816,1.317)
    const fore=elbow.mount
    box(fore,coal,1.423,.852,.812,.514,.621,.66,.067)
    cyl(fore,steel,1.439,.785,1.217,.136,.534)
    cyl(fore,silver,1.366,.461,.712,.087,.537,'z')
    cyl(fore,steel,1.554,.49,.717,.092,.533,'z')
    box(fore,coal,1.471,.828,-.228,.545,.944,1.364,.067)
    panel(fore,orange,[[1.163,.369],[1.236,.534],[1.683,.412],[1.724,-.616],[1.567,-.878],[1.199,-.727]],.338,.178,.032,'y')
    for(let i=0;i<4;i++)box(fore,black,1.453,.24,-.615+i*.142,.354,.043,.056,.013)
    box(fore,orange,1.701,.779,-.206,.104,.782,1.073,.042)
    box(fore,steel,1.731,.819,-.255,.047,.577,.813,.017)
    for(let i=0;i<3;i++)box(fore,black,1.745,.822,-.498+i*.231,.016,.447,.114,.011).rotation.x=.18
    box(fore,steel,1.433,.812,-.837,.63,.934,.125,.042)
    cyl(fore,steel,1.457,.8,-1.01,.227,.226,'z')
    box(fore,black,1.421,.902,-.411,.573,.811,.849,.058)
    const wrist=axis(fore,'腕部回转',1.465,.803,-1.16)
    const hand=wrist.mount
    box(hand,black,1.462,.875,-1.432,.55,.657,.592,.09)
    for(let i=0;i<4;i++){
      box(hand,coal,1.461,.518+i*.171,-1.655,.555,.16,.379,.044)
      box(hand,steel,1.662,.518+i*.171,-1.69,.182,.143,.185,.024)
    }
    box(hand,steel,1.336,.424,-1.426,.29,.219,.359,.052).rotation.z=.18
    // Rear axle splits in two, with a knee slider and independently rotating ankles.
    const pelvis=axis(half,'髋部导轨')
    const socket=axis(pelvis.mount,'髋臼升降')
    ram(pelvis.mount,'髋部支承',[.578,.859,.026],[0,-1,0],.092,()=>Math.max(.007,-socket.position.y-.102))
    const spread=axis(socket.mount,'髋外展',.583,.86,.026)
    const hip=axis(spread.mount,'髋关节',.583,.86,.026)
    const thigh=hip.mount
    box(pelvis.mount,steel,.584,.921,.076,.812,.122,.117,.048)
    cyl(pelvis.mount,black,.578,.888,.063,.022,.879)
    ram(half,'髋轴',[.579,.971,.855],[0,0,-1],.067,()=>.72-pelvis.position.z)
    ram(waist.mount,'座舱滑轨',[.178*s,1.468,.24],[0,0,-1],.079,()=>1.255-carriage.position.z)
    box(carriage.mount,steel,.178*s,1.544,-1.059,.168,.236,.086,.026)
    box(thigh,coal,.576,.773,-.694,.962,.842,1.175,.079)
    cyl(thigh,steel,.557,.771,-.156,.073,.891)
    box(thigh,steel,.592,.687,-1.475,1.023,.635,.576,.089)
    box(thigh,coal,.596,.404,-1.338,1.061,.293,.81,.086)
    for(let i=0;i<3;i++)cyl(thigh,steel,.305+i*.277,1.224,-1.057,.116,1.577,'z')
    box(thigh,black,.578,.785,-1.826,1.052,.755,.146,.035)
    const stage=axis(thigh,'膝部伸缩')
    const knee=axis(stage.mount,'膝部屈伸',.741,1.244,-1.918)
    const shin=knee.mount
    cyl(stage.mount,steel,.648,1.24,-1.917,.017,.983)
    box(stage.mount,coal,.618,.819,-1.92,.979,.854,.024,.011)
    // The knee pin carries the rear edge. Two short struts take the load
    // across the opening on the compression side of the bent knee.
    for(const x of [.323,.884]){
      ram(stage.mount,'膝部阻尼器',[x,.64,-1.933],[0,0,-1],.136,
        ()=>.009+.478*Math.tan(knee.rotation.x))
    }
    box(shin,steel,.647,1.171,-1.949,1.011,.142,.021,.01)
    box(shin,steel,.64,1.064,-2.023,1.032,.252,.143,.03)

    for(const x of [.31,.621,.932]){
      ram(thigh,'膝部液压缸',[x,.785,-1.899],[0,0,-1],.136,()=>-stage.position.z+.009)
      cyl(thigh,steel,x,.785,-1.85,.152,.095,'z')
    }
    for(const x of [.376,.857]){
      ram(thigh,'膝部支柱',[x,.507,-1.899],[0,0,-1],.117,()=>-stage.position.z+.009)
    }
    box(thigh,steel,.586,.248,-1.298,.927,.095,.653,.057)
    for(let i=0;i<3;i++)box(thigh,coal,.586,.191,-1.512+i*.197,.77,.043,.084,.018)
    box(thigh,orange,.6,.318,-.616,.819,.131,.589,.051)
    box(thigh,black,.6,.266,-.595,.571,.061,.324,.043)
    for(let i=0;i<3;i++)box(thigh,edge,.488+i*.111,.232,-.605,.05,.027,.175,.008).rotation.y=.27
    arch(shin,-2.956,-3.929,-1.91,false)
    box(shin,coal,.71,.801,-2.925,1.336,.906,1.947,.105)
    box(shin,steel,.768,.462,-2.146,1.386,.358,.402,.064)
    box(shin,black,.753,.279,-2.088,1.105,.213,.304,.04)
    box(shin,orange,.748,.176,-2.104,.661,.105,.173,.025)
    box(shin,orange,.632,.359,-3.053,1.199,.248,1.286,.087)
    panel(shin,black,[[.144,-3.477],[.972,-3.577],[1.088,-3.362],[.988,-2.713],[.26,-2.613],[.143,-2.759]],.226,.113,.023,'y')
    for(let i=0;i<5;i++)box(shin,steel,.609,.155,-3.386+i*.147,.621,.035,.068,.012)
    box(shin,coal,1.392,.318,-3.029,.371,.181,1.431,.071)
    box(shin,steel,1.431,.208,-3.052,.244,.071,1.142,.03)
    for(let i=0;i<3;i++)box(shin,ink,1.432,.161,-3.336+i*.228,.158,.027,.09,.013)
    box(shin,steel,1.312,.39,-2.954,.137,.136,1.752,.024)
    box(shin,orange,.608,1.438,-2.927,1.183,.395,1.986,.061)
    box(shin,black,.589,1.648,-2.602,1.127,.041,1.31,.017)
    const drop=axis(shin,'踝部导轨')
    const ankle=axis(drop.mount,'脚掌翻转',.978,.953,-3.977)
    const foot=ankle.mount
    for(const x of [.498,.909,1.32]){
      ram(shin,'踝部支柱',[x,1.175,-3.931],[0,0,-1],.123,()=>.018-drop.position.z)
    }
    for(const x of [.524,1.116]){
      ram(shin,'脚跟支撑',[x,.453,-3.954],[0,0,-1],.158,()=>.007+Math.max(0,-drop.position.z-.777*(-Math.sin(ankle.rotation.x))**.75))
    }
    box(drop.mount,steel,.883,1.145,-3.955,.918,.301,.009,.004)
    box(drop.mount,black,.883,1.201,-3.955,.916,.29,.006,.012)
    cyl(drop.mount,steel,.881,1.02,-3.947,.014,1.102)

    const rows=[[-4.698,1.652,1.503],[-4.611,1.918,1.569],[-4.38,2.005,1.603],[-3.962,2.024,1.631]]
    skin(foot,orange,rows.map(([z,w,h])=>[[.019,.283,z],[w-.146,.283,z],[w,.701,z],[w-.022,h-.096,z],[w-.114,h,z],[.019,h,z]]))
    box(foot,ink,.928,1.187,-4.697,1.826,.331,.088,.051)
    for(let i=0;i<2;i++)box(foot,tail,1.304,1.121+i*.127,-4.749,.942,.067,.031,.016)
    box(foot,tail,.428,1.248,-4.747,.776,.054,.028,.01)
    box(foot,black,.937,.498,-4.696,1.823,.411,.104,.081)
    for(let i=0;i<2;i++){
      cyl(foot,steel,1.303+.306*i,.527,-4.741,.134,.138,'z')
      cyl(foot,ink,1.303+.306*i,.527,-4.816,.101,.031,'z')
    }
    box(foot,black,.902,1.605,-4.511,1.759,.071,.277,.026)
    box(foot,black,1.017,1.637,-4.001,1.956,.086,.086,.029)
    for(let i=0;i<5;i++)box(foot,coal,.187+i*.354,1.657,-4.319,.293,.051,.562,.022)
    // Folding tread on the boot doubles as the rear spoiler when stowed.
    box(foot,rubber,1.02,1.728,-4.346,1.945,.088,.847,.034)
    for(let i=0;i<6;i++)box(foot,coal,1.02,1.781,-4.677+.13*i,1.832,.026,.082,.01)
    sides.push({hip,pelvis,socket,spread,stage,knee,drop,ankle,wing,door,shoulder,fan,elbow,wrist})
  }
  function bake(g){
    const data=new Map()
    const collect=(o,local)=>{
      for(const child of o.children.slice()){
        if(rigid.has(child)){bake(child);continue}
        child.updateMatrix()
        const transform=local.clone().multiply(child.matrix)
        if(!child.isMesh){collect(child,transform);continue}
        const material=child.material
        if(!data.has(material))data.set(material,{position:[],normal:[],uv:[]})
        const dst=data.get(material),geo=child.geometry
        geo.applyMatrix4(transform)
        if(inspectPart)inspectPart(g,geo)
        const reverse=transform.determinant()<0
        const attr=geo.attributes
        for(let j=0;j<(geo.index?geo.index.count:attr.position.count);j++){
          const k=reverse?j+2-2*(j%3):j
          const i=geo.index?geo.index.getX(k):k
          dst.position.push(attr.position.getX(i),attr.position.getY(i),attr.position.getZ(i))
          dst.normal.push(attr.normal.getX(i),attr.normal.getY(i),attr.normal.getZ(i))
          if(material.map)dst.uv.push(attr.uv.getX(i),attr.uv.getY(i))
        }
        o.remove(child);geo.dispose()
      }
    }
    collect(g,new T.Matrix4())
    const pts=new Map()
    for(const [mat,arrays] of data){
      const geo=new T.BufferGeometry()
      for(const k in arrays)if(arrays[k].length)geo.setAttribute(k,new T.Float32BufferAttribute(arrays[k],k==='uv'?2:3))
      const o=mesh(g,geo,mat,0,0,0)
      o.castShadow=o.receiveShadow=true
      const p=arrays.position
      for(let i=0;i<p.length;i+=3){
        const key=p[i]+','+p[i+1]+','+p[i+2]
        if(!pts.has(key))pts.set(key,[p[i],p[i+1],p[i+2]])
      }
    }
    // Retain actual vertices for floor contact, including the turned-out feet.
    if(pts.size)pieces.push({g,v:new Float32Array(Array.from(pts.values()).flat())})
  }
  bake(body)
  const byFrame=new Map(pieces.map(o=>[o.g,o]))
  const patches=sides.flatMap(side=>['fan','knee','ankle','wrist'].map(joint=>({
    part:byFrame.get(side[joint]),point:new T.Vector3(),joint
  })))
  const front=[sides[0].fan,sides[0].elbow,sides[0].wrist,noseJoint,spine].map(g=>byFrame.get(g))
  const rear=[sides[0].ankle,sides[0].knee].map(g=>byFrame.get(g))
  // Project each support vertex onto the vertical axis after pitching
  // the chassis. Solve the front/rear tangent in the sagittal plane.
  function support(parts,pitch){
    const c=Math.cos(pitch),s=Math.sin(pitch)
    let min=Infinity,y,z
    for(const p of parts){
      const m=p.g.matrixWorld.elements,v=p.v
      const a=c*m[1]-s*m[2],b=c*m[5]-s*m[6],d=c*m[9]-s*m[10],e=c*m[13]-s*m[14]
      for(let i=0;i<v.length;i+=3){
        const h=a*v[i]+b*v[i+1]+d*v[i+2]+e
        if(h>=min)continue
        min=h
        y=m[1]*v[i]+m[5]*v[i+1]+m[9]*v[i+2]+m[13]
        z=m[2]*v[i]+m[6]*v[i+1]+m[10]*v[i+2]+m[14]
      }
    }
    return {min,y,z}
  }
  // A monotone time curve. Hold against the load, drive up, then settle.
  const beats=[[0,0],[.107,.143],[.239,.329],[.301,.373],[.446,.469],[.519,.521],
    [.617,.607],[.679,.672],[.742,.714],[.833,.858],[.901,.916],[1,1]]
  function timing(u){
    let i=0
    while(i<beats.length-2&&u>beats[i+1][0])i++
    const [x,a]=beats[i],[y,b]=beats[i+1],k=(u-x)/(y-x)
    const slope=j=>{
      const prev=beats[Math.max(0,j-1)],next=beats[Math.min(beats.length-1,j+1)]
      return (next[1]-prev[1])/(next[0]-prev[0])
    }
    return a+(b-a)*k*k*(3-2*k)+(y-x)*k*(1-k)*((1-k)*slope(i)-k*slope(i+1))
  }
  const solePoint=new T.Vector3(.978,1.794,-4.718)
  const knuckle=new T.Vector3(1.46,.517,-1.839)
  const probe=new T.Vector3()
  // 引擎翻转 -90° 后，肩轴相对翻转轴的高度差变成前后距离。
  const hipTravel=.556
  const shoulderZ=spine.position.z+spine.position.y-sides[0].fan.position.y
  const waistTravel=shoulderZ-(sides[0].hip.position.z+hipTravel)
  function pose(progress){
    const u=1-progress,t=timing(u)
    const ease=(a,b)=>{const v=Math.max(0,Math.min(1,(t-a)/(b-a)));return v*v*(3-2*v)}
    const open=ease(.048,.171),legs=ease(.166,.569),extend=ease(.23,.418),rearTilt=ease(.286,.553)
    const pulse=(a,b,c)=>ease(a,b)*(1-ease(b,c))
    const press=pulse(.614,.687,.76)
    const recoil=pulse(.833,.895,.961)-.18*pulse(.895,.953,1)
    const stand=ease(.693,.861)
    const extension=.169*extend+.721*stand-.125*press-.22*recoil
    const liftHood=ease(.59,.798),track=ease(.159,.279),flip=ease(.567,.712)
    const lock=ease(.719,.823),head=ease(.802,.913)
    const hipFlex=2.492*legs-(2.492-pi/2)*stand+.054*press+.06*recoil
    const kneeFlex=(2.492-pi/2)*ease(.193,.505)*(1-stand)+.054*press+.06*recoil
    const shoulderPitch=1.461*ease(.246,.568)+(pi/2-1.461)*stand+.252*pulse(.573,.695,.813)-.163*pulse(.695,.821,.916)+.048*recoil
    const footPitch=pi/2*ease(.387,.565)
    // 上身回收时，让肩轴与髋轴在站稳后共线，脚掌仍由腿部独立定位。
    waist.position.z=-waistTravel*ease(.768,.889)
    spine.rotation.x=-liftHood*pi/2
    noseJoint.rotation.x=flip*pi/2
    lift.position.z=-1.265*lock
    elevator.position.z=3.31+1.243*head
    canopy.rotation.x=-rearTilt*pi/2
    carriage.position.z=.843*ease(.602,.811)
    for(const a of sides){
      a.door.rotation.x=1.962*open-.152*ease(.76,.985)
      a.wing.rotation.z=-1.025*ease(.413,.681)
      a.wing.position.x=1.774+.415*ease(0,.047)-.283*ease(.23,.397)
      a.hip.rotation.x=-hipFlex
      a.socket.position.y=-.495*ease(.319,.484)*(1-ease(.742,.854))-.103*press
      a.pelvis.position.z=hipTravel*ease(.787,.907)
      // Solve hip abduction from leg length to hold the same track width
      // throughout the squat. Ankle roll cancels the hip roll.
      const length=(1.944+extension)*Math.sin(hipFlex)-.384*Math.cos(hipFlex)+2.869*Math.sin(hipFlex-kneeFlex)+.291*Math.cos(hipFlex-kneeFlex)
      const span=.395*Math.cos(.132)+5.703*Math.sin(.132)
      const roll=t<.38?0:Math.asin(span/Math.hypot(.395,length))-Math.atan2(.395,length)
      a.spread.rotation.z=roll*ease(.39,.545)
      a.stage.position.z=-extension
      a.knee.rotation.x=kneeFlex
      a.drop.position.z=-.81*ease(.263,.384)
      a.ankle.rotation.x=-footPitch
      a.ankle.rotation.z=a.spread.rotation.z*ease(.47,.562)
      a.shoulder.position.x=1.241+1.045*track
      a.shoulder.position.y=.864-.735*pulse(.215,.367,.533)
      a.fan.rotation.x=-shoulderPitch-spine.rotation.x
      a.fan.rotation.y=-.134*ease(.634,.82)
      a.elbow.rotation.x=-.63*ease(.26,.486)-.143*stand+.167*pulse(.725,.863,.948)
      a.wrist.rotation.z=-1.315*ease(.678,.894)
    }
    for(const update of rods)update()
    root.position.set(0,0,0)
    body.rotation.x=0
    root.updateMatrixWorld(true)
    let pitch=0
    if(t<.68){
      for(let i=0;i<9;i++){
        const a=support(front,pitch),b=support(rear,pitch)
        if(a.min<=b.min&&pitch===0)break
        const next=Math.max(0,Math.min(1.25,Math.atan2(a.y-b.y,a.z-b.z)))
        if(Math.abs(next-pitch)<1e-7)break
        pitch=next
      }
    }
    pitch*=1-ease(.523,.672)
    const ground=support(pieces,pitch)
    root.userData.height=-support(pieces,pitch+pi).min-ground.min
    body.rotation.x=pitch
    root.position.y=-ground.min
    // Transfer from the knuckles to the leading edge of the sole. Both
    // constraints use fixed ground coordinates, independent of playback time.
    root.updateMatrixWorld(true)
    const handZ=probe.copy(knuckle).applyMatrix4(sides[0].wrist.mount.matrixWorld).z
    const toeZ=probe.copy(solePoint).applyMatrix4(sides[0].ankle.mount.matrixWorld).z
    const onHands=ease(.31,.34),onFeet=ease(.491,.542)
    root.position.z=(-1.91-handZ)*onHands*(1-onFeet)+(-5.122-toeZ)*onFeet
    root.updateMatrixWorld(true)
    for(const {part:{g,v},point} of patches){
      const m=g.matrixWorld.elements
      let bottom=Infinity
      for(let i=0;i<v.length;i+=3){
        bottom=Math.min(bottom,m[1]*v[i]+m[5]*v[i+1]+m[9]*v[i+2]+m[13])
      }
      let total=0,x=0,z=0
      for(let i=0;i<v.length;i+=3){
        const y=m[1]*v[i]+m[5]*v[i+1]+m[9]*v[i+2]+m[13]
        const weight=Math.max(0,.09+bottom-y)
        if(weight===0)continue
        x+=(m[0]*v[i]+m[4]*v[i+1]+m[8]*v[i+2]+m[12])*weight
        z+=(m[2]*v[i]+m[6]*v[i+1]+m[10]*v[i+2]+m[14])*weight
        total+=weight
      }
      point.set(x/total,bottom,z/total)
    }
  }
  pose(1)
  return {root,pose,patches,get height(){return root.userData.height}}
}
