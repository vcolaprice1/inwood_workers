const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let network,map,markers,visibleNodes=[],visibleEdges=[],strength={},selectedSources={},nodeRoles={};
const RELATION_LABELS={birth_to_death:'Place of birth → place of death',birth_to_residence:'Place of birth → recorded residence',residence_to_death:'Recorded residence → place of death',origin_to_workplace_or_residence:'Place of origin → workplace or residence'};
function relationLabel(key){return RELATION_LABELS[key]||key.replaceAll('_',' ')}
function highlightPlace(id){
 if(!MAP_MODE)return;
 const neighbours=new Set(id?[id]:[]);
 if(id)visibleEdges.forEach(e=>{if(e.from===id||e.to===id){neighbours.add(e.from);neighbours.add(e.to)}});
 markers.getLayers().forEach(layer=>{
  if(layer.relationEvidence){const e=layer.relationEvidence,active=id&&(e.from===id||e.to===id);layer.setStyle(id?{color:active?'#243e2a':'#627462',weight:active?layer.baseStyle.weight+2:layer.baseStyle.weight,opacity:active?.95:.035}:layer.baseStyle);if(active)layer.bringToFront()}
  else if(layer.placeId){const active=!id||neighbours.has(layer.placeId);layer.setStyle(id?{...layer.baseStyle,fillOpacity:active?.95:.16,opacity:active?1:.25,weight:layer.placeId===id?4:layer.baseStyle.weight}:layer.baseStyle)}
 });
 markers.getLayers().forEach(layer=>{if(layer.placeId&&(!id||neighbours.has(layer.placeId)))layer.bringToFront()});
}
if(MAP_MODE){
 map=L.map('view').setView([46.5,20],5);map.createPane('historical');map.getPane('historical').style.zIndex=350;map.getPane('historical').style.pointerEvents='none';
 const natural=L.maplibreGL({style:new URL('natural-style.json',document.currentScript.src).href,attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · © OpenMapTiles · © OpenStreetMap contributors'}).addTo(map);
 const standard=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19});
 const historical=L.geoJSON(json_Europe_1900,{pane:'historical',interactive:false,style:{color:'#111',weight:1.15,fillColor:'#fff',fillOpacity:.12}}).addTo(map);
 map.createPane('empire');map.getPane('empire').style.zIndex=360;map.getPane('empire').style.pointerEvents='none';
 const empire=L.geoJSON(json_AustriaHungary_Lands,{pane:'empire',interactive:false,style:{color:'#40503d',weight:1.3,fillColor:'#e1e7de',fillOpacity:1}}).addTo(map);
 L.control.layers({'OSM natural features — white':natural,'OpenStreetMap standard':standard},{'Europe in 1900':historical,'Austria-Hungary: crown lands (1910)':empire},{collapsed:false}).addTo(map);
 markers=L.layerGroup().addTo(map);
 map.on('click',()=>highlightPlace(null));map.on('popupclose',()=>highlightPlace(null));
}else{
 network=new vis.Network($('view'),{nodes:[],edges:[]},{nodes:{shape:'dot',shadow:{enabled:true,size:5,x:1,y:2},font:{face:'Arial',size:16,color:'#111',strokeWidth:4,strokeColor:'#fff'},scaling:{min:6,max:40}},edges:{arrows:{to:{enabled:true,scaleFactor:.55}},smooth:{type:'continuous'},color:{color:'#555',highlight:'#111',opacity:.65},scaling:{min:.6,max:6}},physics:{solver:'forceAtlas2Based',forceAtlas2Based:{gravitationalConstant:-100,centralGravity:.01,springLength:170},stabilization:{iterations:220,fit:true}},interaction:{hover:true,navigationButtons:true,dragNodes:true}});
 network.on('click',p=>{if(p.nodes.length)detail(p.nodes[0]);else if(p.edges.length){const e=visibleEdges[p.edges[0]],a=DATA.nodes.find(n=>n.id===e.from),b=DATA.nodes.find(n=>n.id===e.to);$('detail').innerHTML='<strong>'+esc(relationLabel(e.relation))+'</strong><br>'+esc(a.label)+' → '+esc(b.label)+'<br>Source corpus: '+esc(e.source)+' · Documentary attestations: '+e.weight+'<br>Evidence references: '+esc(e.refs.join('; '))}});
}
function detail(id){const n=DATA.nodes.find(n=>n.id===id);if(!n)return;const es=visibleEdges.filter(e=>e.from===id||e.to===id);
 $('detail').innerHTML='<strong>'+esc(n.label)+'</strong> · '+esc(n.country||'Country unresolved')+'<br>Corpora: '+esc((selectedSources[id]||n.sources).join(', '))+' · Status: '+esc(n.status)+'<br>Weighted strength (all selected evidence, including unlocated endpoints): '+(strength[id]||0)+' · Distinct neighbours: '+new Set(es.map(e=>e.from===id?e.to:e.from)).size+'<br>Original forms: '+esc(n.aliases.join('; '))+'<br>Evidence references: '+esc(n.refs.slice(0,20).join('; '))+(n.refs.length>20?' …':'');
 if(MAP_MODE){const m=markers.getLayers().find(m=>m.placeId===id);if(m){m.openPopup();highlightPlace(id)}}else{network.focus(id,{scale:1.1,animation:true});network.selectNodes([id])}}
function colour(n){return n.status==='uncertain'?'#dca044':nodeRoles[n.id]==='both'?'#7A5195':nodeRoles[n.id]==='origin'?'#8DB9F4':nodeRoles[n.id]==='destination'?'#D65F5F':'#B0B0B0'}
function update(){
 const corpus=$('corpus').value,rel=$('relation').value,unc=$('uncertain').checked,loops=$('loops').checked;
 const eligible=new Set(DATA.nodes.filter(n=>unc||n.status!=='uncertain').map(n=>n.id));
 let es=DATA.edges.filter(e=>(corpus==='all'||e.source===corpus)&&(rel==='all'||(rel==='primary'?['birth_to_death','origin_to_workplace_or_residence'].includes(e.relation):e.relation===rel))&&(loops||e.from!==e.to)&&eligible.has(e.from)&&eligible.has(e.to));
 strength={};const sourceSets={},out=new Set(),incoming=new Set();es.forEach(e=>{out.add(e.from);incoming.add(e.to);[e.from,e.to].forEach(id=>{strength[id]=(strength[id]||0)+e.weight;(sourceSets[id]??=new Set()).add(e.source)})});selectedSources=Object.fromEntries(Object.entries(sourceSets).map(([id,s])=>[id,[...s]]));nodeRoles=Object.fromEntries(Object.keys(sourceSets).map(id=>[id,out.has(id)&&incoming.has(id)?'both':out.has(id)?'origin':'destination']));
 const ids=new Set(es.flatMap(e=>[e.from,e.to]));const allNodes=DATA.nodes.filter(n=>ids.has(n.id));visibleEdges=es;
 const unmapped=allNodes.filter(n=>!n.coords);visibleNodes=MAP_MODE?allNodes.filter(n=>n.coords):allNodes;
 $('stats').textContent=allNodes.length+' places · '+es.length+' typed links · '+es.reduce((s,e)=>s+e.weight,0)+' attestations'+(MAP_MODE?' | '+visibleNodes.length+' mapped · '+unmapped.length+' awaiting coordinates':'');
 $('places').innerHTML=visibleNodes.map(n=>'<option value="'+esc(n.label)+'">').join('');
 const top=[...allNodes].sort((a,b)=>(strength[b.id]||0)-(strength[a.id]||0)).slice(0,10);
 $('rank').innerHTML=top.map(n=>'<li><button data-id="'+n.id+'">'+esc(n.label)+' ('+(strength[n.id]||0)+')'+(MAP_MODE&&!n.coords?' — unlocated':'')+'</button></li>').join('');$('rank').querySelectorAll('button').forEach(b=>b.onclick=()=>detail(b.dataset.id));
 if($('unmapped'))$('unmapped').textContent=unmapped.map(n=>n.label).join('; ')||'All selected places have coordinates.';
 if(MAP_MODE){
  markers.clearLayers();const byId=Object.fromEntries(visibleNodes.map(n=>[n.id,n]));
  es.forEach(e=>{const a=byId[e.from],b=byId[e.to];if(a&&b){const style={color:'#627462',weight:Math.min(7,1+Math.sqrt(e.weight)),opacity:.3,interactive:false};const line=L.polyline([a.coords,b.coords],style);line.relationEvidence=e;line.baseStyle=style;line.addTo(markers)}});
  const topIds=new Set(top.slice(0,8).map(n=>n.id));
  [...visibleNodes].sort((a,b)=>strength[a.id]-strength[b.id]).forEach(n=>{
   const r=Math.min(32,4+1.5*Math.sqrt(strength[n.id]||1));
   const style={radius:r,color:'#253327',weight:(selectedSources[n.id]||[]).length>1?2.5:1,fillColor:colour(n),fillOpacity:.82,opacity:1,bubblingMouseEvents:false};
   const m=L.circleMarker(n.coords,style).bindTooltip(esc(n.label),{permanent:false,direction:'top',className:'place-label'}).bindPopup('<strong>'+esc(n.label)+'</strong><br>Weighted strength: '+strength[n.id]+'<br>'+esc((selectedSources[n.id]||[]).join(', ')));
   m.baseStyle=style;
   m.placeId=n.id;m.on('click',()=>detail(n.id));m.addTo(markers);
  });
 }else{
  network.setOptions({physics:{enabled:true}});
  network.once('stabilized',()=>network.setOptions({physics:{enabled:false}}));
  network.once('stabilizationIterationsDone',()=>{network.stopSimulation();network.setOptions({physics:{enabled:false}})});
  network.setData({nodes:visibleNodes.map(n=>({id:n.id,label:n.label,value:strength[n.id]||1,title:esc(n.label+' | '+(selectedSources[n.id]||[]).join(', ')),color:{background:colour(n),border:nodeRoles[n.id]==='both'?'#4B2E5D':nodeRoles[n.id]==='origin'?'#2E6FB8':'#8B2E2E'},font:{size:strength[n.id]>=15?22:16},borderWidth:(selectedSources[n.id]||[]).length>1?3:1})),edges:es.map((e,i)=>({id:i,from:e.from,to:e.to,value:e.weight,title:esc(relationLabel(e.relation)+' | Source: '+e.source+' | '+e.weight+' documentary attestations'),dashes:e.uncertain}))});
  network.stabilize(220);
 }
}
['corpus','relation','uncertain','loops'].forEach(id=>$(id).onchange=update);
$('find').onclick=()=>{const n=visibleNodes.find(n=>n.label.toLowerCase()===$('search').value.toLowerCase());if(n)detail(n.id)};
$('fit').onclick=()=>{if(MAP_MODE){const pts=visibleNodes.map(n=>n.coords);if(pts.length)map.fitBounds(pts,{padding:[40,40],maxZoom:7})}else network.fit({animation:true})};
update();
