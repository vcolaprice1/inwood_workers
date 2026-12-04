const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let network,map,markers,visibleNodes=[],visibleEdges=[],strength={},selectedSources={};
if(MAP_MODE){
 map=L.map('view').setView([46.5,20],5);map.createPane('historical');map.getPane('historical').style.zIndex=350;map.getPane('historical').style.pointerEvents='none';
 const natural=L.maplibreGL({style:new URL('natural-style.json',document.currentScript.src).href,attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · © OpenMapTiles · © OpenStreetMap contributors'}).addTo(map);
 const standard=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19});
 const historical=L.geoJSON(json_Europe_1900,{pane:'historical',interactive:false,style:{color:'#111',weight:1.15,fillColor:'#fff',fillOpacity:.08}}).addTo(map);
 L.control.layers({'OSM natural features — white':natural,'OpenStreetMap standard':standard},{'Europe in 1900':historical},{collapsed:false}).addTo(map);
 markers=L.layerGroup().addTo(map);
}else{
 network=new vis.Network($('view'),{nodes:[],edges:[]},{nodes:{shape:'dot',font:{size:16,strokeWidth:3,strokeColor:'#fff'}},edges:{arrows:'to',smooth:{type:'dynamic'},color:{opacity:.38}},physics:{solver:'forceAtlas2Based',forceAtlas2Based:{gravitationalConstant:-100,centralGravity:.01,springLength:150},stabilization:{iterations:180}},interaction:{hover:true,navigationButtons:true}});
 network.on('click',p=>{if(p.nodes.length)detail(p.nodes[0])});
}
function detail(id){const n=DATA.nodes.find(n=>n.id===id);if(!n)return;const es=visibleEdges.filter(e=>e.from===id||e.to===id);
 $('detail').innerHTML='<strong>'+esc(n.label)+'</strong> · '+esc(n.country||'Country unresolved')+'<br>Corpora: '+esc((selectedSources[id]||n.sources).join(', '))+' · Status: '+esc(n.status)+'<br>Weighted strength (all selected evidence, including unlocated endpoints): '+(strength[id]||0)+' · Distinct neighbours: '+new Set(es.map(e=>e.from===id?e.to:e.from)).size+'<br>Original forms: '+esc(n.aliases.join('; '))+'<br>Evidence references: '+esc(n.refs.slice(0,20).join('; '))+(n.refs.length>20?' …':'');
 if(MAP_MODE){const m=markers.getLayers().find(m=>m.placeId===id);if(m){map.setView(m.getLatLng(),8);m.openPopup()}}else{network.focus(id,{scale:1.1,animation:true});network.selectNodes([id])}}
function colour(n){return n.status==='uncertain'?'#dca044':(selectedSources[n.id]||[]).length>1?'#467db0':'#40503d'}
function update(){
 const corpus=$('corpus').value,rel=$('relation').value,unc=$('uncertain').checked,loops=$('loops').checked;
 const eligible=new Set(DATA.nodes.filter(n=>unc||n.status!=='uncertain').map(n=>n.id));
 let es=DATA.edges.filter(e=>(corpus==='all'||e.source===corpus)&&(rel==='all'||(rel==='primary'?['birth_to_death','origin_to_workplace_or_residence'].includes(e.relation):e.relation===rel))&&(loops||e.from!==e.to)&&eligible.has(e.from)&&eligible.has(e.to));
 strength={};const sourceSets={};es.forEach(e=>{[e.from,e.to].forEach(id=>{strength[id]=(strength[id]||0)+e.weight;(sourceSets[id]??=new Set()).add(e.source)})});selectedSources=Object.fromEntries(Object.entries(sourceSets).map(([id,s])=>[id,[...s]]));
 const ids=new Set(es.flatMap(e=>[e.from,e.to]));const allNodes=DATA.nodes.filter(n=>ids.has(n.id));visibleEdges=es;
 const unmapped=allNodes.filter(n=>!n.coords);visibleNodes=MAP_MODE?allNodes.filter(n=>n.coords):allNodes;
 $('stats').textContent=allNodes.length+' places · '+es.length+' typed links · '+es.reduce((s,e)=>s+e.weight,0)+' attestations'+(MAP_MODE?' | '+visibleNodes.length+' mapped · '+unmapped.length+' awaiting coordinates':'');
 $('places').innerHTML=visibleNodes.map(n=>'<option value="'+esc(n.label)+'">').join('');
 const top=[...allNodes].sort((a,b)=>(strength[b.id]||0)-(strength[a.id]||0)).slice(0,10);
 $('rank').innerHTML=top.map(n=>'<li><button data-id="'+n.id+'">'+esc(n.label)+' ('+(strength[n.id]||0)+')'+(MAP_MODE&&!n.coords?' — unlocated':'')+'</button></li>').join('');$('rank').querySelectorAll('button').forEach(b=>b.onclick=()=>detail(b.dataset.id));
 if($('unmapped'))$('unmapped').textContent=unmapped.map(n=>n.label).join('; ')||'All selected places have coordinates.';
 if(MAP_MODE){
  markers.clearLayers();const byId=Object.fromEntries(visibleNodes.map(n=>[n.id,n]));
  es.forEach(e=>{const a=byId[e.from],b=byId[e.to];if(a&&b)L.polyline([a.coords,b.coords],{color:'#627462',weight:Math.min(7,1+Math.sqrt(e.weight)),opacity:.3,interactive:false}).addTo(markers)});
  const topIds=new Set(top.slice(0,8).map(n=>n.id));
  [...visibleNodes].sort((a,b)=>strength[a.id]-strength[b.id]).forEach(n=>{
   const r=Math.min(32,4+1.5*Math.sqrt(strength[n.id]||1));
   const m=L.circleMarker(n.coords,{radius:r,color:'#253327',weight:(selectedSources[n.id]||[]).length>1?2.5:1,fillColor:colour(n),fillOpacity:.82}).bindTooltip(esc(n.label),{permanent:topIds.has(n.id),direction:'top',className:'place-label'}).bindPopup('<strong>'+esc(n.label)+'</strong><br>Weighted strength: '+strength[n.id]+'<br>'+esc((selectedSources[n.id]||[]).join(', ')));
   m.placeId=n.id;m.on('click',()=>detail(n.id));m.addTo(markers);
  });
 }else network.setData({nodes:visibleNodes.map(n=>({id:n.id,label:n.label,value:strength[n.id]||1,title:esc(n.label+' | '+(selectedSources[n.id]||[]).join(', ')),color:colour(n),borderWidth:(selectedSources[n.id]||[]).length>1?3:1})),edges:es.map((e,i)=>({id:i,from:e.from,to:e.to,value:e.weight,title:esc(e.source+': '+e.relation+'; '+e.weight+' attestations'),dashes:e.uncertain}))});
}
['corpus','relation','uncertain','loops'].forEach(id=>$(id).onchange=update);
$('find').onclick=()=>{const n=visibleNodes.find(n=>n.label.toLowerCase()===$('search').value.toLowerCase());if(n)detail(n.id)};
$('fit').onclick=()=>{if(MAP_MODE){const pts=visibleNodes.map(n=>n.coords);if(pts.length)map.fitBounds(pts,{padding:[40,40],maxZoom:7})}else network.fit({animation:true})};
update();
