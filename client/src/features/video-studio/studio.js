import { editorial, freeTemplate } from './editorial.js';
import { mountAiGenerator } from './ai-generator.js';
import { editorDirection } from './editor-direction.js';
import { copyStill, drawEditorialFrame, renderEditorialCover } from './verdict.js';

export function mountStudio(root, { api, token }) {
  const catalog = {
   nfl:{
    sport:'NFL', group:'COMODINES DE LA NFC', title:'Packers vs. Cowboys', code:['GB','DAL'], teams:['PACKERS','COWBOYS'], colors:['#bcf178','#9ec1ff'],
    date:'14 de enero de 2024', source:'Packers.com', link:'https://www.packers.com/game-day/2023/post/packers-at-cowboys/',
    end:'48–32', cover:'El 48–32 que engaña'
   },
   soccer:{
    sport:'FÚTBOL', group:'LALIGA · JORNADA 35', title:'Barça vs. Real Madrid', code:['BAR','RMA'], teams:['BARÇA','MADRID'], colors:['#fa8ba5','#c6d3fc'],
    date:'11 de mayo de 2025', source:'LaLiga',link:'https://www.laliga.com/partido/temporada-2024-2025-laliga-ea-sports-fc-barcelona-real-madrid-35',
    end:'4–3', cover:'Tres goles no alcanzaron'
   },
   mlb:{
    sport:'MLB', group:'SERIE MUNDIAL · JUEGO 5',title:'Dodgers vs. Yankees', code:['LAD','NYY'], teams:['DODGERS','YANKEES'], colors:['#81b8ff','#e8eaf0'],
    date:'30 de octubre de 2024', source:'MLB.com',link:'https://www.mlb.com/news/dodgers-win-world-series-2024',
    end:'7–6',cover:'La entrada que cambió todo'
   }
  };
  for(const [key,newEpisode] of Object.entries(editorial))Object.assign(catalog[key],newEpisode,{groupId:key});
  catalog.libre={...freeTemplate};
  let disposed=false, cancelExport=null;
  let isFree=false, lastTake=null, direction={...editorDirection.defaults}, photos=[];
  const $=id=>root.querySelector('#'+id), mode=()=>isFree?'post':root.querySelector('input[name="edition"]:checked').value;
  const selectedKey=()=>isFree?'libre':$('fixture').value;
  const camera=$('camera'), output=$('output'), progress=$('edit-progress');
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
  const ctx=canvas.getContext('2d',{alpha:false});
  const monitor=root.querySelector('.monitor'), promptView=root.querySelector('.prompter');
  let episode, cues, cue=0, cueStart=0, auto, rec, active=false, busy=false, stream, started=0, marks=[], outputUrl, coverUrl;
  const variations={}, generated={};
  let revision=0, generator;
  const controls=[$('fixture'),...root.querySelectorAll('input[name="edition"]'),$('camera-enable'),$('import-take'),$('edit-form').querySelector('button')];
  controls.push($('sports-mode'),$('free-mode'),$('topic-title'),$('topic-form').querySelector('button'),$('direction'),$('direction-form').querySelector('button'),$('photos'),$('use-stats'),$('use-motion'),$('use-photos'),$('more-camera'),$('featured-text'));
  const optionFields={stats:'use-stats',motion:'use-motion',photos:'use-photos',face:'more-camera'};
  const editorialTone=()=>({...direction, photosList:direction.photos?photos.map(p=>p.image):[]});
  function showDirection(){
   for(const [key,field] of Object.entries(optionFields))$(field).checked=direction[key];
   $('featured-text').value=direction.featured;
  }
  function writeStatus(message,error=false){if(disposed)return;$('status').textContent=message;$('status').dataset.error=String(error);}
  function cueWords(text){return text.trim().split(/\s+/).length;}
  function cueSeconds(index){return Math.min(34,Math.max(3,cueWords(cues[index][2])*60/Number($('speed').value)));}
  function timeString(s){const n=Math.max(0,Math.floor(s));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
  function renderCue() {
   const c=cues[cue]; promptView.scrollTop=0; $('cue-text').classList.toggle('long-cue',cueWords(c[2])>33); $('board-teams').textContent=episode.code.join(' · '); $('board-ref').textContent=Number.isFinite(c[3])&&Number.isFinite(c[4])?c[3]+' : '+c[4]+' en este bloque':c[1]; $('cue-label').textContent=c[0];$('cue-text').textContent=c[2];$('cue-position').textContent=(cue+1)+' / '+cues.length;
   $('cue-prev').disabled=cue===0||active||busy;$('cue-next').disabled=cue===cues.length-1||busy;
  }
  function gotoCue(index){
   if(!cues[index]||busy||index===cue)return;
   cue=index;cueStart=performance.now();
   if(active){marks.push({i:cue,t:(cueStart-started)/1000});}
   renderCue();
  }
  function showEpisode(){
   const k=selectedKey()+':'+mode();
   const original=catalog[selectedKey()], draft=generated[k];
   episode=draft ? {...original, title:draft.title, cover:draft.cover, cards:[], preCards:[]} : original;
   cues=(variations[k]||episode[mode()]).map(a=>a.slice());cue=0;cueStart=0;
   $('fixture-meta').textContent=episode.group+' · '+episode.date;
   const sourceLink=(mode()==='pre'&&episode.preLink)||episode.link;
   if(sourceLink)$('fixture-source').href=sourceLink;else $('fixture-source').removeAttribute('href');
   $('fixture-source').textContent='Fuente oficial: '+((mode()==='pre'&&episode.preSource)||episode.source);
   const boxes=cues.map((v,i)=>{const wrapper=document.createElement('div'),l=document.createElement('label'),t=document.createElement('textarea');
   l.htmlFor='line-'+i;l.textContent=v[0];t.id=l.htmlFor;t.value=v[2];t.rows=4;t.maxLength=500;t.required=true;wrapper.append(l,t);return wrapper;});
   $('edit-fields').replaceChildren(...boxes);renderCue();
  }
  function lock() {
   if(disposed)return;
   const locked=active||busy;controls.forEach(e=>e.disabled=locked);
   $('record').disabled=locked||!stream;$('record').hidden=active;
   $('stop').hidden=!active;monitor.dataset.recording=String(active);$('remount').disabled=locked||!lastTake;
   $('photo-list').querySelectorAll('button').forEach(x=>x.disabled=locked);
   generator?.lock();
   renderCue();
  }
  function disposeCamera(){if(disposed)return;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}camera.srcObject=null;$('camera-enable').textContent='Activar cámara';lock();}
  function supportedTypes(){
   const preferred=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4'];
   if(typeof MediaRecorder==='undefined')return [];
   return preferred.filter(t=>MediaRecorder.isTypeSupported(t)).concat(['']);
  }
  function newRecorder(input, bitrate){
   let last;
   for(const type of supportedTypes()){
    try{return new MediaRecorder(input,{...(type?{mimeType:type}:{}),videoBitsPerSecond:bitrate,audioBitsPerSecond:90000});}
    catch(e){last=e;}
   }
   throw last||new Error('Este navegador no permite grabar video.');
  }
  async function enableCamera(){
   if(active||busy)return;
   if(stream){disposeCamera();writeStatus('Cámara apagada. Puedes volver a activarla cuando quieras.');return;}
   if(!navigator.mediaDevices?.getUserMedia){writeStatus('Este navegador no ofrece cámara aquí. Abre el enlace en Chrome o usa un video del teléfono.',true);return;}
   $('camera-enable').disabled=true;
   try{
    const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:720},height:{ideal:1280},frameRate:{ideal:30}},audio:{echoCancellation:true,noiseSuppression:true}});
    if(disposed){opened.getTracks().forEach(t=>t.stop());return;}
    stream=opened;camera.srcObject=stream;await camera.play();if(disposed)return;$('camera-enable').textContent='Apagar cámara';writeStatus('Cámara lista. Cuando toques Grabar, empieza a leer el primer bloque.');
   }catch(e){disposeCamera();writeStatus(e.name==='NotAllowedError'?'La cámara o el micrófono no tienen permiso. Permítelos en el navegador o usa un video del teléfono.':'No pude abrir la cámara. Puedes usar un video del teléfono.',true);}
   finally{lock();}
  }
  function resetResult(){
   output.pause();output.removeAttribute('src');output.load();output.hidden=true;$('download').hidden=true;$('cover').hidden=true;
   if(outputUrl)URL.revokeObjectURL(outputUrl);if(coverUrl)URL.revokeObjectURL(coverUrl);outputUrl=null;coverUrl=null;
  }
  async function recordTake(){
   if(!stream||busy||active)return;
   resetResult();let raw=[];
   try{
    rec=newRecorder(stream,2800000);
    rec.ondataavailable=e=>{if(e.data.size)raw.push(e.data);};
    rec.onstop=()=>{
     const length=(performance.now()-started)/1000, map=marks.slice();
     const rawType=rec.mimeType||raw[0]?.type||'video/webm';
     const blob=new Blob(raw,{type:rawType});rec=null;active=false;clearInterval(auto);auto=null;
     disposeCamera();lock();
     if(!blob.size||length<1.2){writeStatus('La toma quedó demasiado corta. Graba al menos un par de segundos.',true);return;}
     useTake(URL.createObjectURL(blob),{length, timeline:map, revoke:true});
    };
    rec.onerror=()=>{writeStatus('No pude terminar la toma. Puedes reintentar o cargar un video.',true);active=false;clearInterval(auto);disposeCamera();};
    cue=0;started=performance.now();cueStart=started;marks=[{i:0,t:0}];
    rec.start(250);active=true;$('stop').disabled=false;lock();writeStatus('Grabando. El guion avanza automáticamente.');
    auto=setInterval(()=>{
     const t=(performance.now()-started)/1000;
     $('clock').textContent=timeString(t);
     if(t>=90){stopTake();return;}
     const local=(performance.now()-cueStart)/1000, nominal=cueSeconds(cue);
     if(local>=nominal&&cue<cues.length-1)gotoCue(cue+1);
     else if(promptView.scrollHeight>promptView.clientHeight){
      let ratio=Math.min(1,Math.max(0,(local/nominal-.2)/.65));
      promptView.scrollTop=(promptView.scrollHeight-promptView.clientHeight)*ratio;
     }
    },95);
   }catch(e){writeStatus(e.message||'No pude empezar a grabar.',true);lock();}
  }
  function stopTake(){
   if(rec?.state==='recording') {rec.stop();$('stop').disabled=true;}
  }
  function makeCueMap(scripts,duration,provided){
   if(provided?.length)return provided.filter(m=>m.t<duration);
   const weights=scripts.map(e=>Math.max(1,cueWords(e[2]))), total=weights.reduce((a,b)=>a+b,0);
   let t=0;
   return scripts.map((v,i)=>{const result={i,t};t+=duration*weights[i]/total;return result;});
  }
  function mediaReady(v){
   return new Promise((resolve,reject)=>{
    if(v.readyState>=2){resolve();return;}
    let timer=setTimeout(()=>reject(new Error('No se pudo abrir la toma o el formato no es compatible.')),12000);
    v.onloadeddata=()=>{clearTimeout(timer);resolve();};
    v.onerror=()=>{clearTimeout(timer);reject(new Error('No se pudo leer ese video. Prueba un archivo MP4 o WebM.'));};
   });
  }
  function useTake(input, options={}){
   if(disposed||busy||active){if(options.revoke)URL.revokeObjectURL(input);return;}
   const prev=lastTake;
   const snapshot={ep:{...episode},kind:mode(),seq:cues.map(c=>c.slice())};
   lastTake={input,options,snapshot};
   if(prev?.options.revoke)URL.revokeObjectURL(prev.input);
   $('take-label').textContent='Toma local · '+snapshot.ep.title;
   edit(input,{...options,snapshot});
  }
  async function edit(input,{length,timeline,snapshot}={}){
   if(disposed||busy||active)return;
   resetResult();
   if(!canvas.captureStream||!(window.AudioContext||window.webkitAudioContext)||!window.MediaRecorder){writeStatus('Tu navegador no admite este montaje. Prueba abrir el enlace directamente en Chrome o Safari.',true);return;}
   busy=true;lock();progress.value=0;progress.hidden=false;writeStatus('Preparando el montaje. Mantén esta pestaña abierta.');
   let acoustics, v, streamOut, id, watchdog;
   const {ep,kind,seq}=snapshot||{ep:episode,kind:mode(),seq:cues.map(c=>c.slice())};
   const directionSpec=editorialTone();
   try{
    acoustics=new (window.AudioContext||window.webkitAudioContext)();
    const wake=acoustics.resume();
    v=document.createElement('video');v.playsInline=true;v.preload='auto';v.src=input;
    cancelExport=()=>{v.pause();v.removeAttribute('src');v.load();acoustics.close().catch(()=>{});};
    await mediaReady(v);await wake;if(disposed)return;
    const maxLength=Math.min(90,Number.isFinite(v.duration)&&v.duration>0?v.duration:(length||90));
    if(maxLength<1.0)throw Error('La toma dura menos de un segundo.');
    const track=acoustics.createMediaElementSource(v), sink=acoustics.createMediaStreamDestination();track.connect(sink);
    streamOut=canvas.captureStream(30);sink.stream.getAudioTracks().forEach(a=>streamOut.addTrack(a));
    const mr=newRecorder(streamOut,4200000), pieces=[], map=makeCueMap(seq,maxLength,timeline);
    mr.ondataavailable=e=>{if(e.data.size)pieces.push(e.data);};
    const ready=new Promise((resolve,reject)=>{mr.onstop=()=>resolve(new Blob(pieces,{type:mr.mimeType||pieces[0]?.type||'video/webm'}));mr.onerror=()=>reject(new Error('Falló la codificación en este navegador.'));});
    const trimStart=maxLength>4?.14:0,trimEnd=maxLength>.7?.10:0;
    v.currentTime=trimStart;
    drawEditorialFrame(ctx,v,ep,kind,seq[0],{options:directionSpec,index:0,elapsed:0,segment:1,total:seq.length});
    await v.play();if(disposed)return;
    mr.start(260);
    const coverPreview=copyStill(v);
    const finish=()=>{if(mr.state==='recording'){mr.stop();v.pause();}};
    cancelExport=()=>{finish();streamOut.getTracks().forEach(t=>t.stop());};
    watchdog=setTimeout(finish,Math.ceil(maxLength*1000)+9000);
    const paint=()=>{
     if(disposed){finish();return;}
     const now=v.currentTime;
     let at=0;for(let i=0;i<map.length;i++){if(map[i].t<=now)at=i;}
     const current=map[at], next=map[at+1]?.t??maxLength;
     drawEditorialFrame(ctx,v,ep,kind,seq[current.i],{
      options:directionSpec,index:current.i,elapsed:now-current.t,segment:next-current.t,total:seq.length,
     });
     progress.value=Math.min(100,Math.round(now/maxLength*100));
     if(v.ended||now>=maxLength-trimEnd){finish();return;}
     id=requestAnimationFrame(paint);
    };
    v.onended=finish;
    paint();
    const done=await ready;
    if(disposed)return;
    if(done.size<1000||progress.value<85)throw new Error('No se completó el montaje. Vuelve a probar dejando la pestaña abierta.');
    const ext=done.type.toLowerCase().includes('mp4')?'mp4':'webm';
    const basename='HEXA-'+ep.code.join('-')+'-'+kind;
    outputUrl=URL.createObjectURL(done);output.src=outputUrl;output.hidden=false;
    $('download').href=outputUrl;$('download').download=basename+'.'+ext;$('download').hidden=false;$('download').textContent='Descargar '+ext.toUpperCase();
    const cover=await renderEditorialCover(ep,kind,directionSpec.photosList?.[0]||coverPreview);if(disposed)return;if(cover){coverUrl=URL.createObjectURL(cover);$('cover').href=coverUrl;$('cover').download=basename+'-portada.png';$('cover').hidden=false;}
    writeStatus(ext==='mp4'?'Montaje listo: MP4 vertical con cortes y gráficos.':'Montaje listo en WebM. Este navegador no pudo exportar MP4; conviértelo antes de subir si tu plataforma lo requiere.');
    progress.value=100;output.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
   }catch(e){writeStatus(e.message||'No se pudo montar la toma.',true);}
   finally{
    clearTimeout(watchdog);cancelAnimationFrame(id);v?.pause();streamOut?.getTracks().forEach(t=>t.stop());if(acoustics)acoustics.close().catch(()=>{});
    cancelExport=null;busy=false;if(!disposed){progress.hidden=true;$('stop').disabled=false;lock();}
   }
  }
  $('camera-enable').addEventListener('click',enableCamera);
  $('record').addEventListener('click',recordTake);
  $('stop').addEventListener('click',stopTake);
  $('cue-prev').addEventListener('click',()=>gotoCue(cue-1));
  $('cue-next').addEventListener('click',()=>gotoCue(cue+1));
  $('speed').addEventListener('input',()=>{$('speed-value').textContent=$('speed').value+' palabras/min';});
  controls.slice(0,3).forEach(el=>el.addEventListener('change',()=>{revision++;showEpisode();}));
  $('edit-form').addEventListener('submit',event=>{
   event.preventDefault();
   const entries=[...$('edit-fields').querySelectorAll('textarea')].map(x=>x.value.trim());
   if(entries.some(x=>!x))return;
   variations[selectedKey()+':'+mode()]=cues.map((row,i)=>[row[0],row[1],entries[i],...row.slice(3)]);
   showEpisode();writeStatus('Guion actualizado para esta toma.');
  });
  $('import-take').addEventListener('change',event=>{const file=event.target.files?.[0];if(file){
    if(file.size>250*1024*1024){writeStatus('Elige una toma de hasta 250 MB.',true);}
    else useTake(URL.createObjectURL(file),{revoke:true});
   }event.target.value='';});
  function setDesk(free) {
   if(active||busy)return;revision++;isFree=free;
   $('sports-mode').setAttribute('aria-pressed',String(!free));$('free-mode').setAttribute('aria-pressed',String(free));
   $('sports-picker').hidden=free;$('topic-form').hidden=!free;
   showEpisode();
  }
  $('sports-mode').addEventListener('click',()=>setDesk(false));
  $('free-mode').addEventListener('click',()=>setDesk(true));
  $('topic-form').addEventListener('submit',e=>{
   e.preventDefault();const newTitle=$('topic-title').value.trim();if(!newTitle)return;
   revision++;catalog.libre.title=newTitle;catalog.libre.cover=newTitle;
   if(generated['libre:post']) generated['libre:post']={...generated['libre:post'],title:newTitle};
   showEpisode();writeStatus('Título actualizado para la próxima toma.');
  });
  for(const [k,v] of Object.entries(optionFields))$(v).addEventListener('change',()=>{
   direction[k]=$(v).checked;
   $('direction-status').textContent=editorDirection.summarize(direction)+'.';
  });
  $('featured-text').addEventListener('input',()=>{direction.featured=$('featured-text').value.trim().slice(0,95);});
  $('direction-form').addEventListener('submit',e=>{
   e.preventDefault();
   const {result,changes}=editorDirection.parse($('direction').value,direction);
   if(!changes.length){$('direction-status').textContent='No reconocí un cambio. Pide estadísticas, fotos, animación o más/menos cámara.';return;}
   direction=result;showDirection();
   let message='Ajustes listos. '+editorDirection.summarize(direction)+'.';
   if(direction.photos&&!photos.length)message+=' Adjunta tus fotos para poder mostrarlas.';
   if(lastTake)message+=' Toca Volver a montar para ver los cambios.';
   $('direction-status').textContent=message;
  });
  function makePhoto(file){
   return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),image=new Image();
    image.onload=()=>resolve({image,url});image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('No se pudo abrir '+file.name));};
    image.src=url;
   });
  }
  function showPhotos(){
   const nodes=photos.map((p,i)=>{p.image.alt='Foto adjunta '+(i+1);return p.image;});
   if(nodes.length){const b=document.createElement('button');b.className='remove-photos';b.type='button';b.textContent='Quitar fotos';
   b.addEventListener('click',()=>{photos.forEach(p=>URL.revokeObjectURL(p.url));photos=[];showPhotos();});nodes.push(b);}
   $('photo-list').replaceChildren(...nodes);
  }
  $('photos').addEventListener('change',async e=>{
   const files=[...e.target.files].slice(0,3);e.target.value='';
   if(!files.length)return;
   const filtered=files.filter(f=>['image/jpeg','image/webp','image/png'].includes(f.type)&&f.size<=12000000);
   if(!filtered.length){$('direction-status').textContent='Adjunta JPG, PNG o WebP de hasta 12 MB por foto.';return;}
   const results=await Promise.allSettled(filtered.map(makePhoto));
   const next=results.filter(x=>x.status==='fulfilled').map(x=>x.value);
   if(disposed){next.forEach(p=>URL.revokeObjectURL(p.url));return;}
   if(!next.length){$('direction-status').textContent='No pude abrir esas fotos. Prueba JPG o PNG.';return;}
   photos.forEach(p=>URL.revokeObjectURL(p.url));photos=next;
   direction.photos=true;showDirection();showPhotos();
   $('direction-status').textContent=photos.length+' foto(s) lista(s) para la siguiente edición.';
  });
  $('remount').addEventListener('click',()=>{if(lastTake)edit(lastTake.input,{...lastTake.options,snapshot:lastTake.snapshot});});
  function dispose() {
   if (disposed) return;
   disposed=true;
   generator?.dispose();
   window.removeEventListener('pagehide', onPageHide);
   clearInterval(auto);
   if (rec) {
    rec.onstop=rec.onerror=rec.ondataavailable=null;
    if (rec.state!=='inactive') rec.stop();
   }
   cancelExport?.();
   stream?.getTracks().forEach(track=>track.stop());
   camera.srcObject=null;
   output.pause();
   output.removeAttribute('src');
   output.load();
   for (const url of [lastTake?.input, outputUrl, coverUrl, ...photos.map(p=>p.url)]) {
    if(url) URL.revokeObjectURL(url);
   }
   root.replaceChildren();
  }
  const onPageHide=event=>{if(!event.persisted)dispose();};
  window.addEventListener('pagehide', onPageHide);
  showEpisode();showDirection();
  generator=mountAiGenerator(root,{
   api,token,isLocked:()=>busy||active,
   context:()=>{
    const kind=mode(), fixture=catalog[selectedKey()];
    const source=kind==='pre'?(fixture.preLink||fixture.link):fixture.link;
    return {
     selection:selectedKey()+':'+kind, revision,
     mode:isFree?'libre':kind==='pre'?'previa':'pospartido',
     defaultTopic:isFree?'':fixture.title,
     sourceContext:isFree?'':[
      fixture.title+' · '+fixture.date,
      source?'Fuente editorial: '+source:'',
      ...fixture[kind].map(beat=>beat[2]),
     ].join('\n'),
    };
   },
   apply:draft=>{
    const key=selectedKey()+':'+mode();
    generated[key]=draft;
    variations[key]=draft.beats.map(beat=>[beat.label,beat.headline,beat.line]);
    if(isFree)$('topic-title').value=draft.title;
    revision++;showEpisode();
   },
  });
  lock();
  return dispose;
}
