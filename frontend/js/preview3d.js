let activeViewer=null;

function paperMaterial(material){
  const THREE=window.THREE;
  if(material==='Kraft')return new THREE.MeshPhysicalMaterial({color:'#c49a6c',roughness:.88});
  if(material==='Ivory')return new THREE.MeshPhysicalMaterial({color:'#fdfdfb',roughness:.76});
  if(material==='Couche'||material==='Decal nhựa')return new THREE.MeshPhysicalMaterial({color:'#fff',roughness:.24,clearcoat:.45,clearcoatRoughness:.2});
  if(material==='Carton sóng')return new THREE.MeshPhysicalMaterial({color:'#e9e1d1',roughness:.94});
  return new THREE.MeshPhysicalMaterial({color:'#fdfdfb',roughness:.82});
}

function dispatchPreviewError(message){
  window.dispatchEvent(new CustomEvent('epack:preview3d-error',{detail:{message}}));
}

function init3DViewer(containerId){
  const THREE=window.THREE;
  if(!THREE?.WebGLRenderer||!THREE.OrbitControls)throw new Error('Three.js hoặc OrbitControls chưa được tải.');
  const container=document.getElementById(containerId);
  if(!container)throw new Error(`Không tìm thấy khung xem trước 3D "${containerId}".`);

  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#eef6ee');
  const camera=new THREE.PerspectiveCamera(36,1,.1,100);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  if('outputColorSpace' in renderer)renderer.outputColorSpace=THREE.SRGBColorSpace;
  else renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label','Mô hình 3D bao bì, kéo để xoay và cuộn để thu phóng');
  container.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight('#ffffff','#d8e4d7',2));
  const keyLight=new THREE.DirectionalLight('#fff8e9',3.2);
  keyLight.position.set(-4,7,5);
  keyLight.castShadow=true;
  keyLight.shadow.mapSize.set(1024,1024);
  keyLight.shadow.camera.near=.1;
  keyLight.shadow.camera.far=20;
  keyLight.shadow.camera.left=-5;
  keyLight.shadow.camera.right=5;
  keyLight.shadow.camera.top=5;
  keyLight.shadow.camera.bottom=-5;
  keyLight.shadow.bias=-.0005;
  scene.add(keyLight);
  const fillLight=new THREE.DirectionalLight('#e5f1ff',1.25);
  fillLight.position.set(4,3,-4);
  scene.add(fillLight);

  const floor=new THREE.Mesh(
    new THREE.PlaneGeometry(30,30),
    new THREE.MeshStandardMaterial({color:'#eef6ee',roughness:1})
  );
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.025;
  floor.receiveShadow=true;
  scene.add(floor);

  const controls=new THREE.OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=.075;
  controls.enableZoom=true;
  controls.minDistance=3.2;
  controls.maxDistance=10;
  controls.minPolarAngle=.02;
  controls.maxPolarAngle=Math.PI-.02;
  controls.target.set(0,1.1,0);

  const modelRoot=new THREE.Group();
  scene.add(modelRoot);
  const loader=new THREE.TextureLoader();
  let modelHeight=2.2;
  let generation=0;
  let visible=false;
  let disposed=false;

  function resize(){
    const width=container.clientWidth,height=container.clientHeight;
    if(!width||!height)return;
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
  }

  function resetView(){
    camera.position.set(4.4,3.5,5.2);
    controls.target.set(0,Math.max(.7,modelHeight*.46),0);
    controls.update();
  }

  function clearModel(){
    modelRoot.traverse(object=>{
      if(object.geometry)object.geometry.dispose();
      if(object.material){
        const materials=Array.isArray(object.material)?object.material:[object.material];
        materials.forEach(material=>{
          material.map?.dispose();
          material.dispose();
        });
      }
    });
    modelRoot.clear();
  }

  function addMesh(geometry,material,position=[0,0,0]){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(...position);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    modelRoot.add(mesh);
    return mesh;
  }

  function addOutline(geometry,position=[0,0,0]){
    const lines=new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry,18),
      new THREE.LineBasicMaterial({color:'#93a892',transparent:true,opacity:.72})
    );
    lines.position.set(...position);
    modelRoot.add(lines);
    return lines;
  }

  function addLine(points,color='#aebdad'){
    const geometry=new THREE.BufferGeometry().setFromPoints(points.map(point=>new THREE.Vector3(...point)));
    const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity:.9}));
    modelRoot.add(line);
    return line;
  }

  function normalizeDimensions(productType,dimensions){
    const values=Array.isArray(dimensions)?dimensions.map(Number):[];
    let length=values[0]>0?values[0]:120;
    let width=values[1]>0?values[1]:80;
    let height=values[2]>0?values[2]:45;
    if(productType==='tube'){
      length=values[0]>0?values[0]:75;
      width=length;
      height=values[2]>0?values[2]:150;
    }else if(productType==='label'){
      length=values[0]>0?values[0]:60;
      width=values[1]>0?values[1]:40;
      height=.06;
    }
    const factor=3.1/Math.max(length,width,height);
    return {length:length*factor,width:width*factor,height:height*factor};
  }

  function buildModel(productType,dimensions,materialName,logoUrl,epackLogoUrl,removeEpackLogo,hasUserLogo){
    generation+=1;
    const buildId=generation;
    clearModel();
    const size=normalizeDimensions(productType,dimensions);
    const material=paperMaterial(materialName);
    const edgeMaterial={logoWidth:size.length*.46,logoHeight:size.height*.34,logoY:size.height*.53,logoZ:size.width/2+.018};
    modelHeight=size.height;
    let logoSurface=edgeMaterial;

    if(productType==='tube'){
      const radius=size.length/2;
      const lidHeight=Math.max(.09,size.height*.12);
      const bodyHeight=Math.max(.25,size.height-lidHeight*.55);
      addMesh(new THREE.CylinderGeometry(radius,radius,bodyHeight,56,1,false),material,[0,bodyHeight/2,0]);
      addMesh(new THREE.CylinderGeometry(radius*.99,radius*.99,lidHeight,56,1,false),material,[0,bodyHeight+lidHeight/2,0]);
      const seam=new THREE.Mesh(
        new THREE.TorusGeometry(radius*.995,.012,8,56),
        new THREE.MeshStandardMaterial({color:'#9aa995',roughness:.7})
      );
      seam.rotation.x=Math.PI/2;
      seam.position.y=bodyHeight;
      modelRoot.add(seam);
      logoSurface={logoWidth:radius*1.08,logoHeight:size.height*.34,logoY:size.height*.52,logoZ:radius+.025};
    }else if(productType==='label'){
      const radius=Math.min(size.length,size.width)*.09;
      const shape=new THREE.Shape();
      shape.moveTo(-size.length/2+radius,-size.width/2);
      shape.lineTo(size.length/2-radius,-size.width/2);
      shape.quadraticCurveTo(size.length/2,-size.width/2,size.length/2,-size.width/2+radius);
      shape.lineTo(size.length/2,size.width/2-radius);
      shape.quadraticCurveTo(size.length/2,size.width/2,size.length/2-radius,size.width/2);
      shape.lineTo(-size.length/2+radius,size.width/2);
      shape.quadraticCurveTo(-size.length/2,size.width/2,-size.length/2,size.width/2-radius);
      shape.lineTo(-size.length/2,-size.width/2+radius);
      shape.quadraticCurveTo(-size.length/2,-size.width/2,-size.length/2+radius,-size.width/2);
      const geometry=new THREE.ExtrudeGeometry(shape,{depth:.07,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.018,bevelThickness:.012});
      const position=geometry.attributes.position;
      for(let index=0;index<position.count;index++){
        const x=position.getX(index);
        position.setZ(index,position.getZ(index)+.075*(1-(x/(size.length/2))**2));
      }
      position.needsUpdate=true;
      geometry.computeVertexNormals();
      addMesh(geometry,material,[0,size.width/2+.035,-.035]);
      logoSurface={logoWidth:size.length*.58,logoHeight:size.width*.48,logoY:size.width/2+.035,logoZ:.17};
    }else{
      const geometry=new THREE.BoxGeometry(size.length,size.height,size.width);
      addMesh(geometry,material,[0,size.height/2,0]);
      addOutline(geometry,[0,size.height/2,0]);
      if(productType==='bag'){
        const foldZ=size.width/2+.008;
        [-1,1].forEach(side=>{
          const x=side*size.length*.34;
          addLine([[x,.08,foldZ],[x,size.height*.88,foldZ]],'#b4c3b2');
        });
        [-1,1].forEach(depthSide=>{
          const z=depthSide*size.width*.46;
          const rise=Math.max(.2,size.height*.2);
          const points=[
            new THREE.Vector3(-size.length*.22,size.height,z),
            new THREE.Vector3(-size.length*.22,size.height+rise*.55,z),
            new THREE.Vector3(-size.length*.13,size.height+rise,z),
            new THREE.Vector3(size.length*.13,size.height+rise,z),
            new THREE.Vector3(size.length*.22,size.height+rise*.55,z),
            new THREE.Vector3(size.length*.22,size.height,z)
          ];
          const curve=new THREE.CatmullRomCurve3(points);
          addMesh(new THREE.TubeGeometry(curve,36,.028,8,false),material);
        });
        logoSurface={logoWidth:size.length*.48,logoHeight:size.height*.34,logoY:size.height*.52,logoZ:size.width/2+.02};
      }else{
        const flap=new THREE.Mesh(
          new THREE.BoxGeometry(size.length*.91,.014,size.width*.94),
          new THREE.MeshStandardMaterial({color:material.color,roughness:material.roughness})
        );
        flap.position.set(0,size.height+.008,0);
        flap.castShadow=true;
        modelRoot.add(flap);
        addLine([[-size.length*.45,size.height+.017,0],[size.length*.45,size.height+.017,0]],'#9eae9c');
        addLine([[-size.length*.46,size.height*.91,size.width/2+.01],[size.length*.46,size.height*.91,size.width/2+.01]],'#aab9a8');
      }
    }

    const groundShadow=new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(size.length,size.width)*.72,48),
      new THREE.MeshBasicMaterial({color:'#71896f',transparent:true,opacity:.075,depthWrite:false})
    );
    groundShadow.rotation.x=-Math.PI/2;
    groundShadow.position.y=.002;
    groundShadow.scale.set(1,.6,1);
    modelRoot.add(groundShadow);

    function addLogoPlane(url,width,height,x,y){
      loader.load(url,texture=>{
        if(buildId!==generation||disposed){texture.dispose();return;}
        if('colorSpace' in texture)texture.colorSpace=THREE.SRGBColorSpace;
        else texture.encoding=THREE.sRGBEncoding;
        texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
        const logo=new THREE.Mesh(
          new THREE.PlaneGeometry(width,height),
          new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false})
        );
        logo.position.set(x,y,logoSurface.logoZ);
        modelRoot.add(logo);
      },undefined,()=>{
        if(buildId===generation)dispatchPreviewError('Không thể tải logo vào mô hình 3D.');
      });
    }
    if(logoUrl)addLogoPlane(logoUrl,logoSurface.logoWidth,logoSurface.logoHeight,0,logoSurface.logoY);
    if(!removeEpackLogo&&epackLogoUrl){
      if(hasUserLogo){
        const width=logoSurface.logoWidth*.28,height=logoSurface.logoHeight*.28;
        addLogoPlane(epackLogoUrl,width,height,logoSurface.logoWidth*.5-width*.58,logoSurface.logoY-logoSurface.logoHeight*.5+height*.58);
      }else addLogoPlane(epackLogoUrl,logoSurface.logoWidth,logoSurface.logoHeight,0,logoSurface.logoY);
    }
  }

  function update3DModel(productType,dimensions,materialName,logoUrl,epackLogoUrl,removeEpackLogo,hasUserLogo){
    if(disposed)return;
    buildModel(productType,dimensions,materialName,logoUrl,epackLogoUrl,removeEpackLogo,hasUserLogo);
    controls.target.y=Math.max(.7,modelHeight*.46);
    controls.update();
  }

  function animate(){
    if(disposed||!visible)return;
    controls.update();
    renderer.render(scene,camera);
  }

  const observer=new ResizeObserver(resize);
  observer.observe(container);
  resize();
  resetView();

  const viewer={
    update3DModel,
    resetView,
    setActive(isActive){
      visible=Boolean(isActive);
      renderer.setAnimationLoop(visible?animate:null);
      if(visible){resize();controls.update();renderer.render(scene,camera);}
    },
    dispose(){
      disposed=true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      clearModel();
      floor.geometry.dispose();
      floor.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
  activeViewer=viewer;
  window.addEventListener('pagehide',viewer.dispose,{once:true});
  return viewer;
}

function update3DModel(productType,dimensions,material,logoUrl,epackLogoUrl,removeEpackLogo,hasUserLogo){
  activeViewer?.update3DModel(productType,dimensions,material,logoUrl,epackLogoUrl,removeEpackLogo,hasUserLogo);
}

function reset3DView(){
  activeViewer?.resetView();
}

window.EPackPreview3D={init3DViewer,update3DModel,reset3DView};
