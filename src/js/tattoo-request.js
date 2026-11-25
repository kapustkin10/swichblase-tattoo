(() => {
  const $ = s => document.querySelector(s);
  const modal=$("#request-modal"), status=$("#request-status"), preview=$("#request-preview");
  const telegramChat="https://t.me/Lilbopeee";
  function capture(){
    if(window.noirCapturePlacementView){
      const screenshot=window.noirCapturePlacementView();
      if(screenshot) window.noirPlacementScreenshot=screenshot;
    }
  }
  const open=()=>{
    if(!window.noirTattooDataUrl){status.textContent="Сначала подготовь эскиз и примерь его на модели.";return;}
    capture();
    preview.replaceChildren();
    const image=document.createElement("img");image.alt="Эскиз татуировки";image.src=window.noirTattooDataUrl;preview.append(image);
    if(window.noirPlacementScreenshot){
      const second=document.createElement("img");second.alt="Татуировка на 3D-модели";second.src=window.noirPlacementScreenshot;preview.append(second);
    }
    modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");
  };
  const close=()=>{modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");};
  $("#open-request-form")?.addEventListener("click",open);
  modal.querySelectorAll("[data-request-close]").forEach(el=>el.addEventListener("click",close));
  async function fileFrom(data,name){
    const blob=await (await fetch(data)).blob();return new File([blob],name,{type:"image/png"});
  }
  function downloadFile(file){
    const url=URL.createObjectURL(file),a=document.createElement("a");
    a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  document.querySelectorAll("[data-share]").forEach(btn=>btn.addEventListener("click",async()=>{
    if(!window.noirTattooDataUrl){status.textContent="Сначала подготовь эскиз.";return;}
    capture();
    try{
      const files=[await fileFrom(window.noirTattooDataUrl,"noir-tattoo.png")];
      if(window.noirPlacementScreenshot) files.push(await fileFrom(window.noirPlacementScreenshot,"noir-tattoo-on-model.png"));
      files.forEach(downloadFile);
      // Open the artist's direct Telegram chat; the browser/OS may offer the installed app.
      window.open(telegramChat,"_blank","noopener");
      status.textContent="Сохрани оба изображения и прикрепи их в открывшемся чате. Место нанесения напиши там.";
    }catch(err){status.textContent="Не удалось подготовить изображения. Попробуй ещё раз.";}
  }));
})();
