import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";

(() => {
 const $=s=>document.querySelector(s), modal=$("#fit-modal"),stage=$("#fit-stage"),loading=$("#fit-loading");
 const genderButtons=[...document.querySelectorAll("[data-gender]")];
 let gender="male",part="full",scene,camera,renderer,controls,root,texture=null,img=null,decal=null;
 let chosenMesh=null,chosenHit=null,size=1/3,rotation=0,key="",pendingAutoPlacement=false,raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
 const loader=new GLTFLoader();

 const previewStates=[];
 function setupGenderPreviews(){
  document.querySelectorAll("[data-preview]").forEach(canvas=>{
   const genderKey=canvas.dataset.preview;
   const card=canvas.closest(".gender-card");
   const scenePreview=new THREE.Scene();
   scenePreview.background=new THREE.Color(0x101216);
   const previewCamera=new THREE.PerspectiveCamera(32,1,.1,10000);
   previewCamera.up.set(0,0,1);

   const previewRenderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
   previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
   previewRenderer.outputColorSpace=THREE.SRGBColorSpace;
   previewRenderer.toneMapping=THREE.ACESFilmicToneMapping;
   previewRenderer.toneMappingExposure=1.2;

   // Равномерное заполнение теней, чтобы кожа не проваливалась в чёрный.
   scenePreview.add(new THREE.HemisphereLight(0xffffff,0xffffff,1.05));

   // Основной белый источник сверху и немного спереди.
   const topLight=new THREE.DirectionalLight(0xffffff,3.4);
   topLight.position.set(0,-3,9);
   scenePreview.add(topLight);

   // Мягкая белая подсветка снизу: подчёркивает нижний контур тела.
   const bottomLight=new THREE.DirectionalLight(0xffffff,2.25);
   bottomLight.position.set(0,-1,-7);
   scenePreview.add(bottomLight);

   // Фронтальный заполняющий свет сохраняет детали лица и торса.
   const frontLight=new THREE.DirectionalLight(0xffffff,1.35);
   frontLight.position.set(0,-8,2.5);
   scenePreview.add(frontLight);

   // Цветной акцент остаётся едва заметным до наведения.
   const accentLight=new THREE.DirectionalLight(
    genderKey==="male"?0x368fff:0xff65ad,.22
   );
   accentLight.position.set(genderKey==="male"?-4:4,2,1);
   scenePreview.add(accentLight);

   const state={
    scene:scenePreview,
    camera:previewCamera,
    renderer:previewRenderer,
    pivot:null,
    model:null,
    hovered:false,
    angle:0,
    direction:genderKey==="male"?1:-1,
    materials:[],
    color:new THREE.Color(genderKey==="male"?0x4c9fff:0xff6eae)
   };
   previewStates.push(state);

   const setHoverAppearance=()=>{
    state.materials.forEach(({material,originalColor,originalEmissive})=>{
     if(material.color){
      material.color.copy(state.hovered?originalColor.clone().lerp(state.color,.48):originalColor);
     }
     if(material.emissive){
      material.emissive.copy(state.hovered?state.color.clone().multiplyScalar(.12):originalEmissive);
     }
    });
   };
   card.addEventListener("mouseenter",()=>{
    state.hovered=true;
    setHoverAppearance();
   });
   card.addEventListener("mouseleave",()=>{
    state.hovered=false;
    setHoverAppearance();
   });

   loader.load("src/models/"+files[genderKey].full,gltf=>{
    // Вращаем отдельный pivot, а не саму модель: так тело вращается
    // вокруг собственного центра и не описывает дугу вокруг сцены.
    const bounds=new THREE.Box3().setFromObject(gltf.scene);
    const center=bounds.getCenter(new THREE.Vector3());
    const dimensions=bounds.getSize(new THREE.Vector3());
    const maxDimension=Math.max(dimensions.x,dimensions.y,dimensions.z);

    const pivot=new THREE.Group();
    const model=gltf.scene;
    model.position.sub(center);
    pivot.add(model);
    scenePreview.add(pivot);
    state.pivot=pivot;
    state.model=model;

    model.traverse(object=>{
     if(!object.isMesh)return;
     object.material=Array.isArray(object.material)
      ?object.material.map(source=>source.clone())
      :object.material.clone();
     const materials=Array.isArray(object.material)?object.material:[object.material];
     materials.forEach(material=>{
      material.side=THREE.DoubleSide;
      state.materials.push({
       material,
       originalColor:material.color?material.color.clone():new THREE.Color(0xffffff),
       originalEmissive:material.emissive?material.emissive.clone():new THREE.Color(0x000000)
      });
     });
    });
    // Мужская модель остаётся лицом к камере.
    // Женскую разворачиваем на 180° вокруг вертикальной оси Z.
    // Дальнейшее вращение продолжается от этого стартового положения.
    state.angle=genderKey==="female"?Math.PI:0;
    pivot.rotation.set(0,0,state.angle);

    // Мягкое белое свечение под стопами. Sprite находится чуть ниже модели,
    // поэтому его не перекрывает геометрия тела.
    const glowCanvas=document.createElement("canvas");
    glowCanvas.width=glowCanvas.height=128;
    const glowContext=glowCanvas.getContext("2d");
    const glowGradient=glowContext.createRadialGradient(64,64,2,64,64,62);
    glowGradient.addColorStop(0,"rgba(255,255,255,0.78)");
    glowGradient.addColorStop(0.28,"rgba(255,255,255,0.38)");
    glowGradient.addColorStop(1,"rgba(255,255,255,0)");
    glowContext.fillStyle=glowGradient;
    glowContext.fillRect(0,0,128,128);
    const glowTexture=new THREE.CanvasTexture(glowCanvas);
    const groundGlow=new THREE.Sprite(new THREE.SpriteMaterial({
     map:glowTexture,
     color:0xffffff,
     transparent:true,
     opacity:0.82,
     depthWrite:false,
     blending:THREE.AdditiveBlending
    }));
    groundGlow.position.set(0,0,-dimensions.z/2-dimensions.z*0.025);
    groundGlow.scale.set(dimensions.x*2.8,dimensions.x*1.15,1);
    groundGlow.renderOrder=0;
    pivot.add(groundGlow);
    if(state.hovered)setHoverAppearance();

    const distance=maxDimension/(2*Math.tan(THREE.MathUtils.degToRad(previewCamera.fov/2)))*1.28;
    previewCamera.position.set(0,-distance,0);
    previewCamera.lookAt(0,0,0);
    previewCamera.near=Math.max(.01,maxDimension/10000);
    previewCamera.far=maxDimension*30;
    previewCamera.updateProjectionMatrix();
   },undefined,error=>console.error("Preview model load failed:",genderKey,error));
  });

  function animatePreviews(){
   previewStates.forEach(state=>{
    const rect=state.renderer.domElement.getBoundingClientRect();
    const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
    const pixelRatio=state.renderer.getPixelRatio();
    if(state.renderer.domElement.width!==Math.round(width*pixelRatio)||
       state.renderer.domElement.height!==Math.round(height*pixelRatio)){
     state.renderer.setSize(width,height,false);
     state.camera.aspect=width/height;
     state.camera.updateProjectionMatrix();
    }
    if(state.pivot&&!state.hovered){
     state.angle+=.004*state.direction;
     state.pivot.rotation.z=state.angle;
    }
    state.renderer.render(state.scene,state.camera);
   });
   requestAnimationFrame(animatePreviews);
  }
  animatePreviews();
 }

 const files={
  male:{full:"MaleFullBody.glb",torso:"MaleTorso.glb",arm_left:"Arm_Left.glb",arm_right:"Arm_Right.glb",leg_left:"MaleLeg_Left.glb",leg_right:"MaleLeg_Right.glb",head:"GenericHead.glb"},
  female:{full:"FemaleFullBody.glb",torso:"FemaleTorso.glb",arm_left:"FemaleArm_Left.glb",arm_right:"FemaleArm_Right.glb",leg_left:"FemaleLeg_Left.glb",leg_right:"FemaleLeg_Right.glb",head:"GenericHead.glb"}
 };
 const names={full:"FULL BODY",head:"HEAD & NECK",torso:"TORSO",arm_left:"LEFT ARM",arm_right:"RIGHT ARM",leg_left:"LEFT LEG",leg_right:"RIGHT LEG"};

 const partPreviewStates=[];
 let partPreviewGender=null,partPreviewRequest=0;
 function setupPartPreviews(genderKey){
  partPreviewGender=genderKey;
  const request=++partPreviewRequest;
  document.querySelectorAll("[data-part-preview]").forEach(canvas=>{
   let state=partPreviewStates.find(item=>item.canvas===canvas);
   if(!state){
    const previewScene=new THREE.Scene();
    const previewCamera=new THREE.PerspectiveCamera(32,1,.01,10000);
    previewCamera.up.set(0,0,1);
    const previewRenderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    previewRenderer.outputColorSpace=THREE.SRGBColorSpace;
    previewRenderer.toneMapping=THREE.ACESFilmicToneMapping;
    previewRenderer.toneMappingExposure=1.15;
    previewRenderer.setClearColor(0x000000,0);
    previewScene.add(new THREE.HemisphereLight(0xffffff,0x777777,1.8));
    const keyLight=new THREE.DirectionalLight(0xffffff,2.5);
    keyLight.position.set(-3,-5,8);previewScene.add(keyLight);
    const fillLight=new THREE.DirectionalLight(0xffffff,1.15);
    fillLight.position.set(3,4,2);previewScene.add(fillLight);
    state={canvas,scene:previewScene,camera:previewCamera,renderer:previewRenderer,model:null,gender:null,part:null};
    partPreviewStates.push(state);
   }
   const partKey=canvas.dataset.partPreview;
   if(state.model){state.scene.remove(state.model);state.model=null;}
   state.gender=genderKey;state.part=partKey;
   loader.load("src/models/"+files[genderKey][partKey],gltf=>{
    if(request!==partPreviewRequest||state.gender!==genderKey)return;
    const model=gltf.scene;
    // Female arm assets are authored along local Y; rotate them upright for the thumbnail.
    if(genderKey==="female"&&(partKey==="arm_left"||partKey==="arm_right"||partKey==="leg_left")){
     model.rotation.x=Math.PI/2;
    }
    const bounds=new THREE.Box3().setFromObject(model);
    const center=bounds.getCenter(new THREE.Vector3());
    const size=bounds.getSize(new THREE.Vector3());
    model.position.sub(center);
    model.traverse(object=>{
     if(!object.isMesh)return;
     object.material=Array.isArray(object.material)
      ?object.material.map(material=>material.clone())
      :object.material.clone();
     const materials=Array.isArray(object.material)?object.material:[object.material];
     materials.forEach(material=>{
      material.side=THREE.DoubleSide;
      if(material.color)material.color.lerp(new THREE.Color(0x808080),.2);
     });
    });
    state.scene.add(model);state.model=model;
    const rect=canvas.getBoundingClientRect();
    const width=Math.max(80,rect.width),height=Math.max(80,rect.height);
    state.renderer.setSize(width,height,false);
    state.camera.aspect=width/height;
    // Fit the model to both dimensions of the actual canvas. A single max-axis
    // distance made narrow/tall previews look tiny or drift toward an edge.
    const verticalFov=THREE.MathUtils.degToRad(state.camera.fov);
    const horizontalFov=2*Math.atan(Math.tan(verticalFov/2)*state.camera.aspect);
    const depthForHeight=(size.z/2)/Math.tan(verticalFov/2);
    const depthForWidth=(size.x/2)/Math.tan(horizontalFov/2);
    const distance=Math.max(depthForHeight,depthForWidth,Math.max(size.x,size.y)*.55)*1.22;
    state.camera.position.set(0,-distance,0);
    state.camera.lookAt(0,0,0);
    state.camera.near=Math.max(.01,maxDimension/10000);
    state.camera.far=maxDimension*30;
    state.camera.updateProjectionMatrix();
    state.renderer.render(state.scene,state.camera);
   },undefined,error=>console.error("Part preview load failed:",genderKey,partKey,error));
  });
 }
 window.addEventListener("noir:gender-selected",event=>{
  setupPartPreviews(event.detail?.gender||"male");
 });
 window.addEventListener("resize",()=>{
  partPreviewStates.forEach(state=>{
   if(!state.model)return;
   const rect=state.canvas.getBoundingClientRect();
   const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
   state.renderer.setSize(width,height,false);
   state.camera.aspect=width/height;
   state.camera.updateProjectionMatrix();
   state.renderer.render(state.scene,state.camera);
  });
 });
 setupGenderPreviews();
 function init(){
  if(renderer)return;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x101010);
  camera=new THREE.PerspectiveCamera(35,1,0.1,10000);camera.up.set(0,0,1);camera.position.set(0,-4,0);
  renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;stage.appendChild(renderer.domElement);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=.07;
  controls.enableRotate=false;
  controls.enablePan=false;
  controls.enableZoom=false;
  controls.minDistance=.5;
  controls.maxDistance=12;
  scene.add(new THREE.HemisphereLight(0xffffff,0x55483e,2));
  const keyLight=new THREE.DirectionalLight(0xffffff,2.2);keyLight.position.set(3,5,5);scene.add(keyLight);
  const fill=new THREE.DirectionalLight(0xd8bca5,1);fill.position.set(-4,1,-3);scene.add(fill);
  resize();new ResizeObserver(resize).observe(stage);
  renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
 }
 function resize(){if(!renderer)return;const w=stage.clientWidth||1,h=stage.clientHeight||1;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
 function removeDecal(){
  if(decal){
    if(decal.parent) decal.parent.remove(decal);
    decal.geometry.dispose();
    if(decal.material) decal.material.dispose();
    decal=null;
  }
}
 function fitCamera(obj){
  const box=new THREE.Box3().setFromObject(obj),center=box.getCenter(new THREE.Vector3()),dims=box.getSize(new THREE.Vector3());
  obj.position.sub(center);const max=Math.max(dims.x,dims.y,dims.z);
  const dist=max/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.13;
  camera.near=Math.max(0.01,max/10000);
  camera.far=Math.max(10000,max*30);
  camera.position.set(0,-dist,0);
  camera.up.set(0,0,1);
  camera.lookAt(0,0,0);
  camera.updateProjectionMatrix();
  controls.target.set(0,0,0);
  controls.minDistance=Math.max(0.1,max*.15);
  controls.maxDistance=max*5;
  controls.update();
 }
 function loadModel(){
  const thisKey=gender+":"+part;if(key===thisKey&&root)return;key=thisKey;
  if(root){scene.remove(root);root.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());});root=null;}
  removeDecal();loading.style.display="grid";loading.textContent="ЗАГРУЗКА 3D-МОДЕЛИ…";
  $("#fit-model-name").textContent=gender.toUpperCase()+" / "+names[part];
  loader.load("src/models/"+files[gender][part],g=>{
   if(key!==thisKey)return;root=g.scene;
   root.traverse(o=>{if(o.isMesh){
    o.material=o.material.clone();
    o.material.side=THREE.DoubleSide;
    o.frustumCulled=false;
  }});
   scene.add(root);
   root.rotation.z=THREE.MathUtils.degToRad(Number($("#model-rotate-z").value));
   fitCamera(root);
   loading.style.display="none";
   $("#fit-hint").textContent="Татуировка автоматически нанесена. Нажми в другое место модели, чтобы переместить её; размер и угол регулируются ползунками.";
   if(pendingAutoPlacement && texture) placeTattooAutomatically();
  },x=>{if(x.total)loading.textContent="ЗАГРУЗКА "+Math.round(x.loaded/x.total*100)+"%";},e=>{console.error(e);loading.textContent="Не удалось загрузить модель. Проверь папку src/models.";});
 }
 function capturePlacementView(){
  if(!root||!decal) return null;
  root.updateMatrixWorld(true);
  decal.updateMatrixWorld(true);
  const geomBox=decal.geometry.boundingBox|| (decal.geometry.computeBoundingBox(),decal.geometry.boundingBox);
  const decalCenter=geomBox.getCenter(new THREE.Vector3()).applyMatrix4(decal.matrixWorld);
  const box=new THREE.Box3().setFromObject(root);
  const extent=Math.max(...box.getSize(new THREE.Vector3()).toArray());
  // Surface direction from the active placement hit, with a safe fallback.
  let normal=new THREE.Vector3(0,1,0);
  if(chosenHit?.face && chosenMesh){
    normal.copy(chosenHit.face.normal).transformDirection(chosenMesh.matrixWorld).normalize();
  }else{
    normal.copy(camera.position).sub(decalCenter).normalize();
  }
  const tattooBox=new THREE.Box3().setFromObject(decal);
  const tattooSize=tattooBox.getSize(new THREE.Vector3());
  const fitHeight=Math.max(tattooSize.z,tattooSize.y,tattooSize.x)*1.8;
  const aspect=4/3,fov=35;
  const fitWidth=fitHeight/aspect;
  const viewHeight=Math.max(fitHeight,fitWidth);
  const distance=viewHeight/(2*Math.tan(THREE.MathUtils.degToRad(fov/2)))+extent*.12;
  const up=new THREE.Vector3(0,0,1);
  if(Math.abs(normal.dot(up))>.95) up.set(0,1,0);
  up.addScaledVector(normal,-up.dot(normal)).normalize();

  const oldPos=camera.position.clone(),oldQuat=camera.quaternion.clone(),oldUp=camera.up.clone();
  const oldFov=camera.fov,oldAspect=camera.aspect,oldTarget=controls.target.clone();
  const oldSize=stage.getBoundingClientRect();
  camera.fov=fov;camera.aspect=aspect;camera.up.copy(up);
  camera.position.copy(decalCenter).addScaledVector(normal,distance);
  camera.lookAt(decalCenter);camera.updateProjectionMatrix();
  controls.target.copy(decalCenter);
  renderer.setSize(1200,900,false);
  renderer.render(scene,camera);
  let result=null;
  try{result=renderer.domElement.toDataURL("image/png");}catch(err){console.warn("Screenshot export failed",err);}
  camera.position.copy(oldPos);camera.quaternion.copy(oldQuat);camera.up.copy(oldUp);
  camera.fov=oldFov;camera.aspect=oldAspect;camera.updateProjectionMatrix();
  controls.target.copy(oldTarget);controls.update();
  renderer.setSize(oldSize.width||1200,oldSize.height||900,false);
  renderer.render(scene,camera);
  return result;
 }
 window.noirCapturePlacementView=capturePlacementView;
 function open(detail){gender=detail.gender||document.querySelector("[data-gender].is-active")?.dataset.gender||gender;part=detail.modelPart||"full";modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");document.body.style.overflow="hidden";init();loadModel();}
 function close(){modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");document.body.style.overflow="";}
 document.querySelectorAll("[data-fit-close]").forEach(b=>b.addEventListener("click",close));
 window.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.classList.contains("is-open"))close();});
 window.addEventListener("noir:open-fit",e=>open(e.detail));
 window.addEventListener("noir:apply-tattoo",e=>{
   const dataUrl=e.detail?.dataUrl;
   if(!dataUrl)return;
   window.noirTattooDataUrl=dataUrl;
   open(e.detail);
   const image=new Image();
   image.onload=()=>{
     img=image;
     if(texture)texture.dispose();
     texture=new THREE.Texture(image);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;
     pendingAutoPlacement=true;
     if(root) placeTattooAutomatically();
     else $("#fit-hint").textContent="Эскиз загружен. Ждём загрузку модели для автоматического нанесения…";
   };
   image.src=dataUrl;
 });
 genderButtons.forEach(b=>b.addEventListener("click",()=>{gender=b.dataset.gender;genderButtons.forEach(x=>x.classList.toggle("is-active",x===b));key="";loadModel();}));
 function rayHit(e){
  const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));raycaster.setFromCamera(pointer,camera);
  const meshes=[];root?.traverse(o=>{if(o.isMesh)meshes.push(o);});return raycaster.intersectObjects(meshes,false)[0]||null;
 }
 function placeTattooAutomatically(){
  if(!root || !texture) return;
  const box=new THREE.Box3().setFromObject(root);
  const center=box.getCenter(new THREE.Vector3());
  const dims=box.getSize(new THREE.Vector3());
  // Используем наибольшую ось, так как отдельные конечности в GLB ориентированы по-разному.
  const modelExtent=Math.max(dims.x,dims.y,dims.z);
  // Размер по умолчанию — треть габарита выбранной модели/части тела.
  size=1/3;
  $("#tattoo-size").value=String(size);
  const rect=renderer.domElement.getBoundingClientRect();
  pointer.set(0,0);
  raycaster.setFromCamera(pointer,camera);
  const meshes=[];
  root.traverse(o=>{if(o.isMesh)meshes.push(o);});
  const hit=raycaster.intersectObjects(meshes,false)[0];
  if(!hit){
    $("#fit-hint").textContent="Не удалось автоматически найти поверхность. Нажми на модель, чтобы выбрать место.";
    pendingAutoPlacement=false;
    return;
  }
  chosenHit=hit;
  chosenMesh=hit.object;
  putTattoo();
  pendingAutoPlacement=false;
  $("#fit-hint").textContent="Татуировка нанесена автоматически (примерно 1/3 высоты модели). Нажми на другое место, чтобы переместить её; вращай модель для просмотра.";
 }
 function putTattoo(){
  if(!texture||!chosenMesh||!chosenHit){$("#fit-hint").textContent="Сначала загрузи PNG, затем выбери место на модели.";return;}
  removeDecal();
  const normal=chosenHit.face.normal.clone().transformDirection(chosenMesh.matrixWorld).normalize();
  const position=chosenHit.point.clone(),projector=new THREE.Object3D();
  // Small outward offset helps avoid z-fighting and tattoo sinking under skin.
  const modelBoxForOffset=new THREE.Box3().setFromObject(root);
  const modelExtentForOffset=Math.max(...modelBoxForOffset.getSize(new THREE.Vector3()).toArray());
  const surfaceOffset=modelExtentForOffset*0.006;
  projector.position.copy(position).addScaledVector(normal,surfaceOffset);

  // Стабилизируем "верх" эскиза в мировом пространстве.
  // Не используем вращение локальных осей каждой грани: иначе при движении
  // по изгибам тела DecalGeometry меняет roll и рисунок визуально проворачивается.
  let stableUp=new THREE.Vector3(0,0,1);
  if(Math.abs(normal.dot(stableUp))>0.92) stableUp.set(0,1,0);
  stableUp.addScaledVector(normal,-stableUp.dot(normal)).normalize();
  projector.up.copy(stableUp);
  projector.lookAt(position.clone().add(normal));
  projector.rotateZ(THREE.MathUtils.degToRad(rotation));
  const modelBox=new THREE.Box3().setFromObject(root);
  const modelDims=modelBox.getSize(new THREE.Vector3());
  const modelExtent=Math.max(modelDims.x,modelDims.y,modelDims.z);
  const decalHeight=modelExtent*size;
  const decalWidth=decalHeight*(img.naturalWidth/img.naturalHeight);
  // Делаем проекционный объём тонким: большая глубина захватывала
  // противоположную сторону тела и внутренние поверхности модели,
  // из-за чего эскиз выглядел разделённым и дублировался.
  // Чуть увеличиваем глубину проекции, чтобы края эскиза (например, уши)
  // не отсекались на выпуклой поверхности торса, но не захватывали обратную сторону.
  const projectionDepth=Math.max(decalHeight*0.5,modelExtent*0.08);
  const geometry=new DecalGeometry(chosenMesh,projector.position,projector.rotation,new THREE.Vector3(decalWidth,decalHeight,projectionDepth));
  const material=new THREE.MeshStandardMaterial({map:texture,transparent:true,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-8,roughness:1,side:THREE.FrontSide});
  // DecalGeometry создаёт вершины в мировых координатах. Переводим их
  // в локальные координаты модели и делаем тату дочерним объектом root,
  // чтобы она вращалась вместе с телом при любом повороте.
  root.updateMatrixWorld(true);
  const positions=geometry.attributes.position;
  const vertex=new THREE.Vector3();
  for(let i=0;i<positions.count;i++){
    vertex.fromBufferAttribute(positions,i);
    root.worldToLocal(vertex);
    positions.setXYZ(i,vertex.x,vertex.y,vertex.z);
  }
  positions.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  decal=new THREE.Mesh(geometry,material);
  decal.renderOrder=5;
  root.add(decal);
 }
 let pointerStart=null;
 function attachCanvas(){
  const el=renderer.domElement;
  el.style.touchAction="none";
  el.addEventListener("pointerdown",e=>{
    if(!texture || !root) return;
    const hit=rayHit(e);
    if(!hit) return;
    pointerStart={x:e.clientX,y:e.clientY,moved:false};
    chosenHit=hit;
    chosenMesh=hit.object;
    el.setPointerCapture?.(e.pointerId);
    putTattoo();
  });
  el.addEventListener("pointermove",e=>{
    if(!pointerStart || !texture) return;
    const distance=Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y);
    if(distance>2) pointerStart.moved=true;
    if(!pointerStart.moved) return;
    const hit=rayHit(e);
    if(hit){
      chosenHit=hit;
      chosenMesh=hit.object;
      putTattoo();
    }
  });
  const finish=()=>{pointerStart=null;};
  el.addEventListener("pointerup",finish);
  el.addEventListener("pointercancel",finish);
 }
 const observer=new MutationObserver(()=>{if(renderer?.domElement&&!renderer.domElement.dataset.ready){renderer.domElement.dataset.ready="1";attachCanvas();}});
 observer.observe(stage,{childList:true});
 $("#tattoo-size").addEventListener("input",e=>{size=+e.target.value;if(chosenHit)putTattoo();});
 $("#tattoo-rotation").addEventListener("input",e=>{rotation=+e.target.value;if(chosenHit)putTattoo();});
 $("#remove-tattoo").addEventListener("click",removeDecal);
 $("#fit-reset-camera").addEventListener("click",()=>{if(root)fitCamera(root);});
 function syncModelRotation(){
  if(!root)return;
  const z=Number($("#model-rotate-z").value);
  root.rotation.z=THREE.MathUtils.degToRad(z);
  $("#model-rotate-z-value").textContent=`${z}°`;
 }
 $("#model-rotate-z").addEventListener("input",syncModelRotation);
})();
