// X and Z follow the walkable grid. Y is elevation above the floor.
const DuskStage=(()=>{
  'use strict';
  const bounds={
    bed:[12,17,0],monitor:[6,6,0],nurse:[27,8,0],bars:[21,3,0],bunk:[16,7,0],
    guard:[19,10,0],locker:[7,6,0],desk:[10,8,0],board:[31,5,0]
  };
  const modeled=kind=>!!bounds[kind] || ['house','chapel','crate','tree','fruit','lamp','shelf','furnace'].includes(kind);
  function flat(ctx,[kind,x,y]) {
    const [w,h]=bounds[kind];
    ctx.fillStyle='#272638';ctx.fillRect(x-w,y-h,w*2,h*2);
    ctx.fillStyle={bed:'#98cfcf',board:'#245653',desk:'#b88558',bars:'#8992aa'}[kind] || '#788690';
    ctx.fillRect(x-w+1,y-h+1,w*2-2,h*2-2);
    if(kind==='bars'||kind==='board') for(let i=-w;i<w;i+=5)ctx.fillRect(x+i,y-20,2,20);
  }
  function create() {
    const T=window.THREE;
    const surface=document.createElement('canvas');
    const gl=surface.getContext('webgl2',{alpha:false,antialias:false});
    if(!T || !gl) return null;
    const renderer=new T.WebGLRenderer({canvas:surface,context:gl,alpha:false});
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,1,5000);
    const scale=Math.SQRT2;
    const sun=new T.DirectionalLight(0xffedce,2.2);
    scene.add(new T.HemisphereLight(0xe6efff,0x88749b,1.65),sun,sun.target);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.BasicShadowMap;
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-410,right:410,top:410,bottom:-410,near:1,far:1800});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.6;
    const geometry=new T.BoxGeometry();
    const material=new T.MeshLambertMaterial();
    const marker=new T.Object3D();
    const color=new T.Color();
    let structures,blocks=[];
    function block(x,z,y,w,d,h,tint,tilt=0) {
      marker.position.set(x,y+h/2,z*scale);
      marker.rotation.set(0,0,tilt);
      marker.scale.set(w,h,d*scale);
      marker.updateMatrix();
      blocks.push([marker.matrix.clone(),tint]);
    }
    function model([kind,x,z],theme) {
      const add=(dx,dz,y,w,d,h,tint,angle)=>block(x+dx,z+dz,y,w,d,h,tint,angle);
      const iron=0x49546a, white=0xcdddda, wood=0xa46c46, black=0x252438;
      function legs(w,d,h) {
        for(const i of [-1,1]) for(const j of [-1,1]) add(w*i,d*j,0,2,2,h,iron);
      }
      function cross(y,dz) {
        add(0,dz,y,4,1,12,0xef414c);add(0,dz,y+4,12,1,4,0xef414c);
      }
      switch(kind) {
        case 'house':case 'chapel': {
          const w=kind==='house'?44:58;
          add(0,-5,0,w,22,26,0xb89681);
          for(const side of [-1,1]) {
            add(side*w/4,-5,25,w*.64,28,4,theme.roof,-side*.58);
            for(let i=-17;i<=7;i+=4) add(side*w/4,i,27,w*.64,1,2,0x78455e,-side*.58);
            add(side*14,6,7,8,1,10,iron);add(side*14,7,8,6,1,8,0xffbe66);
            add(side*14,8,8,1,1,8,wood);
          }
          for(let i=0;i<8;i++) add(0,-5,24+i*2,w*(8-i)/8,22,2,0x8e6d65);
          add(0,-5,39,4,29,3,0xb67678);
          add(0,7,0,10,2,17,0x523c48);add(3,8,6,2,1,2,0xffcd64);
          add(12,-10,29,6,5,17,0x755267);add(12,-10,46,8,7,2,0xc18987);
          if(kind==='chapel'){add(0,2,40,3,2,16,white);add(0,2,49,12,2,3,white);}
          break;
        }
        case 'tree':case 'fruit':
          add(0,0,0,6,6,17,wood);
          for(let i=0;i<3;i++) add(-i,-1,11+i*8,23-i*5,16-i*3,11,[0x2a5047,0x416754,0x63825a][i]);
          if(kind==='fruit') for(const dx of [-7,3,8]) add(dx,7,19+dx%4,3,3,3,0xd87854);
          break;
        case 'lamp':
          add(0,0,0,3,3,21,iron);add(0,0,20,7,6,8,0xffce73);add(0,0,28,9,7,2,black);break;
        case 'crate':
          add(0,0,0,13,10,12,wood);
          for(const dx of [-5,5]) add(dx,0,0,2,11,13,0x694657);
          break;
        case 'shelf':case 'locker':
          add(0,0,0,kind==='shelf'?30:14,11,29,kind==='shelf'?wood:iron);
          for(let i=0;i<3;i++) {
            if(kind==='locker') add(0,6,19+i*3,8,1,1,black);
            else for(let k=0;k<8;k++) add(k*3.5-12,6,2+i*9,3,2,7,[0x754045,0x497578,0xc09a64][(i+k)%3]);
          }
          break;
        case 'furnace':
          add(0,0,0,26,15,23,iron);add(0,8,4,17,1,11,0xff7439);add(7,-3,23,7,6,13,black);break;
        case 'bed':
          legs(10,14,8);add(0,0,7,24,34,3,iron);add(0,0,10,22,32,4,white);
          add(0,-10,14,16,7,3,0xfff4dc);add(0,5,14,22,18,2,0x529ca4);
          for(const dz of [-16,16]) add(0,dz,10,24,2,9,0xb1c6ce);
          break;
        case 'monitor':
          add(0,0,0,10,8,3,iron);add(0,0,3,2,2,16,white);add(0,0,18,13,6,11,white);
          add(0,3,19,11,1,9,black);
          for(let i=-4;i<=4;i++) add(i,4,22+Math.round(Math.sin(i*2)*2),1,1,2,0x5bffb5);
          break;
        case 'nurse':
          add(0,0,0,54,16,16,0x34808b);add(0,0,16,56,18,3,white);cross(2,9);
          add(-16,0,19,12,4,11,iron);add(-16,2,20,10,1,8,0x7fdbce);
          add(12,0,19,7,6,5,white);break;
        case 'bars':
          for(let i=-20;i<=20;i+=5) add(i,0,0,2,3,32,iron);
          for(const y of [1,14,31]) add(0,0,y,43,4,2,black);
          add(9,2,12,6,1,6,0xd49338);break;
        case 'bunk':
          legs(15,6,25);
          for(const y of [5,21]) {add(0,0,y,32,14,2,iron);add(0,0,y+2,30,13,2,0x998e73);add(-10,0,y+4,8,11,2,white);}
          break;
        case 'guard':
          add(0,0,0,38,20,15,iron);
          for(const dx of [-17,17]) add(dx,0,15,3,18,15,black);
          add(0,0,30,41,23,4,0xb57631);
          add(0,0,34,29,14,2,iron);
          add(0,0,36,8,6,6,0xe85447);
          add(0,0,42,6,5,1,0xffccb1);
          for(let dx=-14;dx<=14;dx+=7) add(dx,10,15,2,2,15,black);
          break;
        case 'desk':
          legs(8,5,11);add(0,0,11,20,12,3,wood);add(0,7,5,11,6,3,0x735039);add(0,10,3,11,2,10,wood);
          if((x+z)%3) add(-3,0,14,8,5,1,0xffecc7);break;
        case 'board':
          add(0,0,0,62,6,33,wood);add(0,3,4,58,1,26,0x20554c);
          for(let i=0;i<5;i++) add(-19+i*8,4,19+(i%2)*3,5,1,2,white,i*.35);
          add(-20,4,10,13,1,1,white);add(-14,4,14,4,1,1,white);
          add(19,4,12,7,1,1,white);add(19,4,15,7,1,1,white);
          add(0,5,4,63,3,2,0xe8b676);add(17,5,6,7,2,2,white);break;
      }
    }
    function build(dungeon) {
      if(structures){scene.remove(structures);structures.dispose();}
      blocks=[];
      const {grid,rooms,region}=dungeon;
      const {MAP_W,TILE}=DuskDungeon;
      const tint={hospital:0x577d83,prison:0x454959,school:0x80553f}[region.material] || 0x534761;
      grid.forEach((id,i)=>{
        if(id!==-1) return;
        const back=grid[i+MAP_W]!==undefined && grid[i+MAP_W]!==-1;
        if(!back && ![i-1,i+1,i-MAP_W].some(j=>grid[j]!==undefined && grid[j]!==-1))return;
        const x=(i%MAP_W+.5)*TILE,z=(Math.floor(i/MAP_W)+.5)*TILE;
        const h=back?24:6;
        block(x,z,0,16,16,h,tint);
        block(x,z,h,16,16,2,region.indoor?0xb4ad99:0x968096);
        if(back && region.indoor && i%3===0) {
          block(x,z+8,14,12,1,7,0x344251);
          block(x,z+9,15,10,1,5,region.material==='school'?0xffcf82:0x8ed4da);
          block(x,z+10,15,1,1,5,0x455366);
        }
        if(back) block(x,z+8,8,16,1,3,region.material==='prison'?0xdb983e:0x94b1ad);
      });
      for(const room of rooms) for(const prop of room.props) if(modeled(prop[0])) model(prop,room.theme);
      structures=new T.InstancedMesh(geometry,material,blocks.length);
      blocks.forEach(([matrix,tint],i)=>{
        structures.setMatrixAt(i,matrix);
        structures.setColorAt(i,color.set(tint));
      });
      blocks=[];
      structures.castShadow=structures.receiveShadow=true;
      scene.add(structures);
    }
    function texture(source) {
      const map=new T.CanvasTexture(source);
      map.colorSpace=T.SRGBColorSpace;
      map.minFilter=map.magFilter=T.NearestFilter;
      map.generateMipmaps=false;
      return map;
    }
    const atlas=document.createElement('canvas');
    const brush=atlas.getContext('2d');
    const tile=64, cols=14, playerSize=448;
    atlas.width=tile*cols;atlas.height=playerSize+tile*4;
    const sprites=texture(atlas);
    const ink=new T.MeshBasicMaterial({map:sprites,transparent:true,alphaTest:.02,side:T.DoubleSide});
    const cards=[];
    const beaconGeometry=new T.OctahedronGeometry(5);
    const beaconMaterial=new T.MeshStandardMaterial({color:0x70ffdb,emissive:0x175047,flatShading:true});
    const beacons=[];
    let ground;
    function render(screen,left,top,mirror,actors,rooms,time,paint) {
      const {width:w,height:h}=screen;
      const x=left+w/2,z=(top+h/2)*scale;
      if(!ground) {
        const map=texture(screen);
        ground=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map,depthWrite:false}));
        ground.rotation.x=-Math.PI/2;
        ground.renderOrder=-2;
        scene.add(ground);
        const shade=new T.Mesh(new T.PlaneGeometry(),new T.ShadowMaterial({opacity:.33,color:0x100d25,depthWrite:false}));
        shade.receiveShadow=true;shade.renderOrder=-1;
        ground.add(shade);
      }
      if(surface.width!==w || surface.height!==h) {
        ground.material.map.dispose();
        renderer.setSize(w,h,false);
      }
      Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
      camera.position.set(x,1400,z+1400);camera.lookAt(x,0,z);camera.updateProjectionMatrix();
      ground.position.set(x,0,z);ground.scale.set(w,h*scale,1);
      const map=ground.material.map;
      map.repeat.x=mirror?-1:1;map.offset.x=mirror?1:0;map.needsUpdate=true;
      sun.position.set(x-260,620,z-340);sun.target.position.set(x,0,z);
      for(const beacon of beacons) beacon.visible=false;
      rooms.forEach(({station},i)=>{
        if(!beacons[i]) {
          beacons[i]=new T.Mesh(beaconGeometry,beaconMaterial);
          scene.add(beacons[i]);
        }
        const beacon=beacons[i];
        beacon.visible=!station.used;
        beacon.position.set(station.x,47+Math.sin(time*3)*3,station.y*scale);
        beacon.scale.set(1,1.65,1);
        beacon.rotation.y=time*2;
      });
      if(actors.length>(atlas.height-playerSize)/tile*cols) {
        sprites.dispose();
        atlas.height=playerSize+tile*Math.ceil(actors.length/cols);
        cards.forEach(card=>{scene.remove(card);card.geometry.dispose();});
        cards.length=0;
      }
      brush.clearRect(0,0,atlas.width,atlas.height);
      cards.forEach(card=>card.visible=false);
      let player=0,small=0;
      actors.forEach((actor,order)=>{
        const i=actor.player ? player++ : 2+small++;
        const size=actor.player ? playerSize : tile;
        const ax=actor.player ? i*size : (i-2)%cols*tile;
        const ay=actor.player ? 0 : playerSize+Math.floor((i-2)/cols)*tile;
        const lift=actor.player ? 0 : 16;
        brush.save();brush.beginPath();brush.rect(ax,ay,size,size);brush.clip();
        brush.translate(ax+size/2-Math.round(actor.x),ay+size/2+lift-Math.round(actor.y));
        paint(actor,brush);brush.restore();
        if(!cards[i]) {
          const plane=new T.PlaneGeometry(size,size*scale);
          const uv=plane.attributes.uv;
          for(let j=0;j<4;j++) uv.setXY(j,(ax+uv.getX(j)*size)/atlas.width,1-(ay+(1-uv.getY(j))*size)/atlas.height);
          const card=new T.Mesh(plane,ink);

          cards[i]=card;scene.add(card);
        }
        const card=cards[i];
        card.visible=true;card.renderOrder=order+1;
        card.position.set(Math.round(actor.x),lift*scale,Math.round(actor.y)*scale);
      });
      sprites.needsUpdate=true;
      renderer.render(scene,camera);
      return surface;
    }
    return {render,build,active:()=>!gl.isContextLost()};
  }
  return {create,modeled,bounds,flat};
})();
