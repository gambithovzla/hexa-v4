'use strict';
export const editorDirection = (()=>{
 const defaults={stats:true,motion:true,photos:false,face:false,featured:''};
 const choices={
   stats:/\b(?:estadisticas?|laminas?|cifras?|datos?|graficos?|marcadores?)\b/,
   photos:/\b(?:fotos?|fotografias?|imagenes)(?:\s+reales)?\b/,
   motion:/\b(?:animacion(?:es)?|anima(?:dos?|das?|r|lo)?|movimiento|transiciones)\b/,
   face:/\b(?:camara|cara|rostro|pantalla)\b/
 };
 const subheading={stats:'láminas',motion:'animación',photos:'fotos',face:'más cámara'};
 function parse(line, from){
   const result={...from}, changes=[];
   const wording=String(line||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   for(const part of wording.split(/[,;.!?\n]+|\s+y\s+|\s+pero\s+/)){
     for(const key of Object.keys(choices)){
       const match=choices[key].exec(part); if(!match)continue;
       if(key==='face'&&!/(menos|mas|tiempo|mant[eé]n|evita|sin|quita|prioriza|salga)/.test(part))continue;
       const before=part.slice(0,match.index).trim().split(/\s+/).slice(-7).join(' ');
       const after=part.slice(match.index+match[0].length).trim().split(/\s+/).slice(0,4).join(' ');
       const all=before+' '+after;
       result[key]=!/\b(?:sin|menos|quita|quitar|elimina|evita|no|fuera)\b/.test(all);
       if(!changes.includes(key))changes.push(key);
     }
   }
   return {result,changes};
 }
 function summarize(state){return ['stats','photos','motion','face'].map(k=>subheading[k]+': '+(state[k]?'sí':'no')).join(' · ');}
 return Object.freeze({defaults,parse,summarize});
})();
