(() => {
const $=s=>document.querySelector(s), modal=$("#tattoo-modal"), partLabel=$("#selected-part"), canvas=$("#editor-canvas"),ctx=canvas.getContext("2d"),holder=$("#canvas-holder"),frame=$("#crop-frame"),hint=$("#editor-hint"),status=$("#image-status");
let image=null,base=null,tool="crop",crop={x:.08,y:.08,w:.84,h:.84},drag=null,lasso=[],drawing=false,converted=false,lassoApplied=false;
let selectedModelPart="full",selectedModelLabel="Вся модель",selectedGender="male",preparedTattooUrl=null;
const buttons=[...document.querySelectorAll("[data-tool]")];
function openModal(part){partLabel.textContent=part;modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");document.body.style.overflow="hidden";setTimeout(()=>$("#image-upload").focus(),50)}
function closeModal(){modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");document.body.style.overflow=""}
document.querySelectorAll("[data-gender-card]").forEach(card=>card.addEventListener("click",()=>{
        selectedGender=card.dataset.genderCard;
        $("#body-part-picker").dataset.gender=selectedGender;
        window.dispatchEvent(new CustomEvent("noir:gender-selected",{detail:{gender:selectedGender}}));
        document.querySelectorAll("[data-gender-card]").forEach(c=>c.classList.toggle("is-selected",c===card));
        $("#body-part-picker").hidden=false;
        $("#body-grid").hidden=false;
        $("#parts-heading").hidden=false;
        $("#chosen-gender-label").textContent=selectedGender==="male"?"МУЖСКАЯ МОДЕЛЬ":"ЖЕНСКАЯ МОДЕЛЬ";
        $("#body-part-picker").scrollIntoView({behavior:"smooth",block:"nearest"});
    }));
document.querySelectorAll(".body-part").forEach(b=>b.addEventListener("click",()=>{
        if(!selectedGender)return;
        selectedModelPart=b.dataset.modelPart||"full";
        selectedModelLabel=b.dataset.part||"Вся модель";
        document.querySelectorAll("#body-part-picker .body-part").forEach(button=>button.classList.toggle("is-active",button===b));
        openModal(selectedModelLabel);
    }));
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeModal));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.classList.contains("is-open"))closeModal()});
function setTool(t){tool=t;buttons.forEach(b=>b.classList.toggle("is-active",b.dataset.tool===t));frame.hidden=!(image&&t==="crop");hint.textContent=!image?"Сначала загрузи эскиз.":t==="crop"?"Тяни за белые грани или углы рамки, чтобы изменить область обрезки.":"Зажми и обведи область эскиза. Чёрная линия показывает контур на белом фоне.";renderOverlay()}
buttons.forEach(b=>b.addEventListener("click",()=>setTool(b.dataset.tool)));
$("#image-upload").addEventListener("change",()=>{const f=$("#image-upload").files?.[0];if(!f)return;const url=URL.createObjectURL(f),im=new Image();im.onload=()=>{image=im;canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;ctx.drawImage(im,0,0);base=ctx.getImageData(0,0,canvas.width,canvas.height);holder.style.display="block";$("#empty-state").style.display="none";$("#apply-crop").disabled=$("#convert-png").disabled=$("#reset-editor").disabled=$("#download-png").disabled=false;crop={x:.06,y:.06,w:.88,h:.88};lasso=[];converted=false;lassoApplied=false;preparedTattooUrl=null;$("#apply-to-model").disabled=true;status.textContent=`${canvas.width} × ${canvas.height} PX`;setTool("crop");URL.revokeObjectURL(url)};im.onerror=()=>{hint.textContent="Не удалось открыть изображение.";URL.revokeObjectURL(url)};im.src=url});
function renderOverlay(){if(!image)return;if(tool==="crop"){frame.hidden=false;frame.style.left=(crop.x*100)+"%";frame.style.top=(crop.y*100)+"%";frame.style.width=(crop.w*100)+"%";frame.style.height=(crop.h*100)+"%";drawLasso();}else{frame.hidden=true;drawLasso()}}
function drawLasso(){
  ctx.putImageData(base,0,0);
  if(lasso.length){
    const r=canvas.getBoundingClientRect(),scale=canvas.width/(r.width||canvas.width);
    ctx.save();ctx.strokeStyle="#080808";ctx.lineWidth=Math.max(2,2.2*scale);
    ctx.lineJoin="round";ctx.lineCap="round";ctx.beginPath();
    ctx.moveTo(lasso[0].x,lasso[0].y);
    lasso.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));
    // The closing segment is a direct straight line from the last point to the start:
    // this is the shortest possible route between the endpoints.
    if(!drawing && lasso.length>2) ctx.closePath();
    ctx.stroke();ctx.restore();
  }
}
function applyLassoMask(){
  if(lasso.length<3)return false;
  const mask=document.createElement("canvas");
  mask.width=canvas.width;mask.height=canvas.height;
  const m=mask.getContext("2d");
  m.fillStyle="#fff";m.beginPath();m.moveTo(lasso[0].x,lasso[0].y);
  lasso.slice(1).forEach(p=>m.lineTo(p.x,p.y));
  m.closePath();m.fill();
  const pixels=base.data.slice();
  const maskPixels=m.getImageData(0,0,canvas.width,canvas.height).data;
  for(let i=0;i<pixels.length;i+=4) pixels[i+3]=Math.round(pixels[i+3]*maskPixels[i]/255);
  base=new ImageData(pixels,canvas.width,canvas.height);
  ctx.putImageData(base,0,0);
  lassoApplied=true;
  return true;
}
function canvasPoint(clientX,clientY){const r=canvas.getBoundingClientRect();return{x:(clientX-r.left)*canvas.width/r.width,y:(clientY-r.top)*canvas.height/r.height}}
function frameRect(){const r=canvas.getBoundingClientRect();return{x:(crop.x* r.width),y:(crop.y*r.height),w:crop.w*r.width,h:crop.h*r.height}}
function localToCanvasRect(){return{x:Math.round(crop.x*canvas.width),y:Math.round(crop.y*canvas.height),w:Math.round(crop.w*canvas.width),h:Math.round(crop.h*canvas.height)}}
let activeHandle=null;
frame.querySelectorAll("[data-handle]").forEach(el=>{el.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();activeHandle=el.dataset.handle;frame.setPointerCapture?.(e.pointerId);drag={startX:e.clientX,startY:e.clientY,initial:{...crop}};el.setPointerCapture(e.pointerId)});el.addEventListener("pointermove",e=>{if(!drag||!activeHandle)return;const r=canvas.getBoundingClientRect(),dx=(e.clientX-drag.startX)/r.width,dy=(e.clientY-drag.startY)/r.height,o=drag.initial,min=.025;let left=o.x,top=o.y,right=o.x+o.w,bottom=o.y+o.h;const h=activeHandle;if(h.includes("w"))left=Math.max(0,Math.min(right-min,o.x+dx));if(h.includes("e"))right=Math.min(1,Math.max(left+min,o.x+o.w+dx));if(h.includes("n"))top=Math.max(0,Math.min(bottom-min,o.y+dy));if(h.includes("s"))bottom=Math.min(1,Math.max(top+min,o.y+o.h+dy));if(h==="n"||h==="s"){left=o.x;right=o.x+o.w}if(h==="e"||h==="w"){top=o.y;bottom=o.y+o.h}crop={x:left,y:top,w:right-left,h:bottom-top};renderOverlay()});const end=()=>{drag=null;activeHandle=null};el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end)});
canvas.addEventListener("pointerdown",e=>{if(tool!=="lasso"||!image)return;e.preventDefault();drawing=true;lasso=[canvasPoint(e.clientX,e.clientY)];canvas.setPointerCapture(e.pointerId);drawLasso()});
canvas.addEventListener("pointermove",e=>{if(!drawing)return;const p=canvasPoint(e.clientX,e.clientY),last=lasso[lasso.length-1],dx=p.x-last.x,dy=p.y-last.y;if(dx*dx+dy*dy>16)lasso.push(p);drawLasso()});
function finishLasso(){
  if(!drawing)return;
  drawing=false;
  if(lasso.length>2){
    // Close automatically on pointer release. closePath joins the endpoints directly.
    applyLassoMask();
    hint.textContent="Контур замкнут кратчайшим прямым сегментом. Всё снаружи выделения уже прозрачно. Нажми «Конвертировать в PNG» для удаления белого фона.";
  }else{
    hint.textContent="Слишком короткий контур. Обведи область ещё раз.";
  }
  drawLasso();
}canvas.addEventListener("pointerup",finishLasso);canvas.addEventListener("pointercancel",finishLasso);
$("#apply-crop").addEventListener("click",()=>{if(!image)return;const r=localToCanvasRect();if(r.w<4||r.h<4)return;const tmp=document.createElement("canvas");tmp.width=r.w;tmp.height=r.h;tmp.getContext("2d").drawImage(canvas,r.x,r.y,r.w,r.h,0,0,r.w,r.h);canvas.width=r.w;canvas.height=r.h;ctx.drawImage(tmp,0,0);base=ctx.getImageData(0,0,r.w,r.h);crop={x:0,y:0,w:1,h:1};lasso=[];status.textContent=`${r.w} × ${r.h} PX`;setTool("lasso");hint.textContent="Обрезка применена. Теперь обведи контур татуировки или конвертируй белый фон в прозрачный PNG."});
$("#convert-png").addEventListener("click",()=>{
  if(!image)return;

  // Убираем контур-подсказку с холста: он не должен попасть в итоговый PNG.
  ctx.putImageData(base,0,0);

  // Удаляем фон, который касается внешних краёв изображения.
  // Поддерживаем белый и светлый тёплый (кожеподобный) фон.
  const tattoo=ctx.getImageData(0,0,canvas.width,canvas.height);
  const d=tattoo.data, w=canvas.width, h=canvas.height, total=w*h;
  const background=new Uint8Array(total);
  const queue=new Uint32Array(total);
  let head=0, tail=0;

  const isBackground=(i)=>{
    const r=d[i*4], g=d[i*4+1], b=d[i*4+2];
    const nearWhite=Math.min(r,g,b)>178;
    const warmSkin=r>125 && g>78 && b>48 && r>g*1.035 && g>b*1.035 && (r-b)>22 && (r-g)<105;
    return nearWhite || warmSkin;
  };
  const addSeed=(pixel)=>{
    if(pixel<0 || pixel>=total || background[pixel] || !isBackground(pixel)) return;
    background[pixel]=1;
    queue[tail++]=pixel;
  };

  // Запускаем flood-fill только с периметра, чтобы не вырезать светлые детали внутри рисунка.
  for(let x=0;x<w;x++){ addSeed(x); addSeed((h-1)*w+x); }
  for(let y=1;y<h-1;y++){ addSeed(y*w); addSeed(y*w+w-1); }

  while(head<tail){
    const p=queue[head++], x=p%w, y=(p/w)|0;
    if(x>0) addSeed(p-1);
    if(x<w-1) addSeed(p+1);
    if(y>0) addSeed(p-w);
    if(y<h-1) addSeed(p+w);
  }

  // Убираем найденный фон и мягко ослабляем светлые пиксели на границе.
  for(let p=0;p<total;p++){
    const i=p*4;
    if(background[p]) d[i+3]=0;
    else {
      const whiteness=Math.min(d[i],d[i+1],d[i+2]);
      const whiteScore=Math.min(1,Math.max(0,(whiteness-232)/23));
      const lowSat=Math.max(0,1-Math.abs(d[i]-d[i+1])/35)*
                   Math.max(0,1-Math.abs(d[i+1]-d[i+2])/35);
      d[i+3]=Math.round(d[i+3]*(1-whiteScore*lowSat));
    }
  }

  // Отдельный прозрачный PNG передаём в 3D-проекцию.
        const transparentCanvas=document.createElement("canvas");
        transparentCanvas.width=canvas.width; transparentCanvas.height=canvas.height;
        transparentCanvas.getContext("2d").putImageData(tattoo,0,0);
        preparedTattooUrl=transparentCanvas.toDataURL("image/png");
        $("#apply-to-model").disabled=false;

        // Подкладываем текстуру кожи под рисунок только для предпросмотра.
  const skin=new Image();
  skin.onload=()=>{
    const composite=document.createElement("canvas");
    composite.width=canvas.width;
    composite.height=canvas.height;
    const c=composite.getContext("2d");

    // Масштаб cover: текстура заполняет весь холст без пустых полос.
    const scale=Math.max(composite.width/skin.naturalWidth,composite.height/skin.naturalHeight);
    const sw=skin.naturalWidth*scale, sh=skin.naturalHeight*scale;
    c.drawImage(skin,(composite.width-sw)/2,(composite.height-sh)/2,sw,sh);

    const tattooLayer=document.createElement("canvas");
    tattooLayer.width=canvas.width;
    tattooLayer.height=canvas.height;
    tattooLayer.getContext("2d").putImageData(tattoo,0,0);
    c.drawImage(tattooLayer,0,0);

    canvas.width=composite.width;
    canvas.height=composite.height;
    ctx.drawImage(composite,0,0);
    base=ctx.getImageData(0,0,canvas.width,canvas.height);
    lasso=[];
    converted=true;
    status.textContent=`${canvas.width} × ${canvas.height} PX · PNG`;
    hint.textContent="Готово: внешний белый/телесный фон удалён. Для примерки передаётся PNG с прозрачностью; текстура кожи показана только в предпросмотре."
  };
  skin.onerror=()=>{hint.textContent="Не удалось загрузить текстуру кожи. Проверь файл src/assets/skin-texture.png.";};
  skin.src="src/assets/skin-texture.png";
});
$("#apply-to-model").addEventListener("click",()=>{
        if(!preparedTattooUrl){hint.textContent="Сначала загрузи эскиз и нажми «Конвертировать в PNG».";return;}
        closeModal();
        window.dispatchEvent(new CustomEvent("noir:apply-tattoo",{detail:{dataUrl:preparedTattooUrl,modelPart:selectedModelPart,part:selectedModelLabel,gender:selectedGender}}));
    });
    $("#reset-editor").addEventListener("click",()=>{if(!image)return;canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;ctx.drawImage(image,0,0);base=ctx.getImageData(0,0,canvas.width,canvas.height);crop={x:.06,y:.06,w:.88,h:.88};lasso=[];converted=false;lassoApplied=false;preparedTattooUrl=null;$("#apply-to-model").disabled=true;status.textContent=`${canvas.width} × ${canvas.height} PX`;setTool("crop");hint.textContent="Изменения сброшены."});
$("#download-png").addEventListener("click",()=>{const a=document.createElement("a");a.download="noir-tattoo.png";a.href=canvas.toDataURL("image/png");a.click()});
})();