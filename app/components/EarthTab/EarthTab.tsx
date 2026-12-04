'use client'
import {useEffect,useMemo,useRef,useState} from 'react'
import type {PointerEvent as ReactPointerEvent} from 'react'
import {reviewWalkerMove} from '@/app/lib/walkerMoveReview'
import {supabase} from '@/app/lib/supabaseClient'
import {sendHorseIdAfterMove} from '@/app/lib/horseidDelivery'
import './EarthTab.css'
type Point=[number,number]
type Site={id:string;name:string;slug:string;city:string|null;horseid_establishment:string|null}
type Unit={id:string;site_id:string;name:string;unit_type:string;capacity:number;sort_order:number;map_points:unknown}
type Horse={horse_id:string;horse_name:string;site_id:string;unit_id:string|null;horse_active:boolean|null}
type Geometry={type:'Polygon';coordinates:Point[][]}
const R=20037508.342789244
const initial:Point=project([4.59,51.135])
const centers:Record<string,Point>={"shelter-2":[4.626555555555556,51.17704722222222],"shelter-3":[4.624766666666667,51.177902777777774],"shelter-4":[4.626105555555556,51.18102777777778],"shelter-5":[4.628375,51.181549999999994],"shelter-6":[4.62645,51.18187777777778],"shelter-7":[4.617105555555556,51.182566666666666],"shelter-1":[4.625341666666667,51.175530555555554],"goossens":[4.612730555555555,51.181688888888885],"50":[4.625619444444444,51.18279166666667],"serre":[4.620102777777778,51.1824],"vremde":[4.552658333333333,51.17092777777778],"sint-katelijne-waver":[4.508783333333333,51.06570555555556],"bevel":[4.664125,51.14678055555556],"broechem":[4.6221,51.18103888888889],"oostmalle":[4.627752777777778,51.17711388888889],"paddock-paradise":[4.611036111111111,51.17731111111111],"ranst":[4.55865,51.17690555555555]}
function project(p:Point):Point{return [p[0]*R/180,Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,p[1]))*Math.PI/360))*R/Math.PI]}
function unproject(p:Point):Point{return [p[0]*180/R,(2*Math.atan(Math.exp(p[1]*Math.PI/R))-Math.PI/2)*180/Math.PI]}
function ring(u:Unit):Point[]{const g=u.map_points as Geometry|null;return g?.type==='Polygon'&&Array.isArray(g.coordinates?.[0])?g.coordinates[0].filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)):[]}
function middle(p:Point[]):Point{return [p.reduce((n,v)=>n+v[0],0)/p.length,p.reduce((n,v)=>n+v[1],0)/p.length]}
export default function EarthTab(){
 const [sites,setSites]=useState<Site[]>([]),[units,setUnits]=useState<Unit[]>([]),[horses,setHorses]=useState<Horse[]>([])
 const [center,setCenter]=useState<Point>(initial),[zoom,setZoom]=useState(12),[size,setSize]=useState({w:900,h:650})
 const [query,setQuery]=useState(''),[siteId,setSiteId]=useState(''),[unitId,setUnitId]=useState('')
 const [selected,setSelected]=useState<string[]>([]),[destination,setDestination]=useState(''),[preview,setPreview]=useState(''),[destinationOpen,setDestinationOpen]=useState(false),[destinationQuery,setDestinationQuery]=useState('')
 const [drawMode,setDrawMode]=useState<'polygon'|'rectangle'>('polygon')
 const [drawing,setDrawing]=useState(false),[draft,setDraft]=useState<Point[]>([]),[busy,setBusy]=useState(false)
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(true)
 const [editing,setEditing]=useState(false),[photo,setPhoto]=useState(true),[expanded,setExpanded]=useState(false),[newName,setNewName]=useState(''),[newType,setNewType]=useState('pasture')
 const viewport=useRef<HTMLDivElement>(null),layer=useRef<HTMLDivElement>(null),frame=useRef<number|null>(null),drag=useRef<{x:number;y:number;center:Point;moved:boolean;scale:number}|null>(null),skipClick=useRef(false)
 const rectDrag=useRef<{kind:'new'|'resize'|'move'|'rotate';start:Point;original:Point[];corner?:number}|null>(null)
 const scale=2*R/(256*2**zoom)
 const toScreen=(p:Point):Point=>[(p[0]-center[0])/scale+size.w/2,(center[1]-p[1])/scale+size.h/2]
 const fromScreen=(x:number,y:number):Point=>[center[0]+(x-size.w/2)*scale,center[1]-(y-size.h/2)*scale]
 async function refresh(){
  const [s,u,h]=await Promise.all([supabase.from('sites').select('id,name,slug,city,horseid_establishment').eq('active',true).order('name'),supabase.from('place_units').select('id,site_id,name,unit_type,capacity,sort_order,map_points').eq('active',true).order('sort_order'),supabase.from('horse_current_places_v2').select('horse_id,horse_name,site_id,unit_id,horse_active')])
  if(s.error||u.error||h.error)throw new Error(s.error?.message||u.error?.message||h.error?.message)
  setSites(s.data||[]);setUnits(u.data||[]);setHorses((h.data||[]).filter(x=>x.horse_active!==false))
 }
 useEffect(()=>{void refresh().catch(e=>setError(e.message)).finally(()=>setLoading(false));const ch=supabase.channel('earth-live').on('postgres_changes',{event:'*',schema:'public',table:'horse_place_assignments'},()=>void refresh().catch(e=>setError(e.message))).on('postgres_changes',{event:'*',schema:'public',table:'place_units'},()=>void refresh().catch(e=>setError(e.message))).subscribe();return()=>{void supabase.removeChannel(ch)}},[])
 useEffect(()=>{const el=viewport.current;if(!el)return;const ro=new ResizeObserver(()=>setSize({w:Math.max(1,el.clientWidth),h:Math.max(1,el.clientHeight)}));ro.observe(el);return()=>ro.disconnect()},[])
 useEffect(()=>{const el=viewport.current;if(!el)return;let timer:ReturnType<typeof setTimeout>|undefined;let delta=0;const wheel=(e:WheelEvent)=>{e.preventDefault();if(drag.current||rectDrag.current)return;delta+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1);if(timer)clearTimeout(timer);timer=setTimeout(()=>{if(Math.abs(delta)>3){const step=Math.sign(delta)*Math.min(2,Math.max(1,Math.round(Math.abs(delta)/180)));setZoom(z=>Math.max(8,Math.min(21,z-step)))}delta=0},100)};el.addEventListener('wheel',wheel,{passive:false});return()=>{el.removeEventListener('wheel',wheel);if(timer)clearTimeout(timer);if(frame.current!==null)cancelAnimationFrame(frame.current)}},[])
 useEffect(()=>{if('serviceWorker' in navigator)void navigator.serviceWorker.register('/earth-cache.js').catch(()=>{})},[])
 const mapped=useMemo(()=>units.filter(u=>ring(u).length>=3),[units])
 const current=units.find(u=>u.id===unitId)
 const previewUnit=units.find(u=>u.id===(preview||destination))
 const previewSite=sites.find(s=>s.id===previewUnit?.site_id)
 const previewTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
 useEffect(()=>()=>{if(previewTimer.current)clearTimeout(previewTimer.current)},[])
 function showDestination(u:Unit){if(previewTimer.current)clearTimeout(previewTimer.current);setPreview(u.id);previewTimer.current=setTimeout(()=>{const p=ring(u);const s=sites.find(s=>s.id===u.site_id);if(p.length>=3){setCenter(project(middle(p)));setZoom(19)}else if(s&&centers[s.slug]){setCenter(project(centers[s.slug]));setZoom(s.slug==='serre'?19:17)}},180)}
 function clearPreview(){if(previewTimer.current)clearTimeout(previewTimer.current);setPreview('')}
 const broechemSites=sites.filter(s=>s.horseid_establishment==='Broechem')
 const broechemPoints=broechemSites.flatMap(s=>centers[s.slug]?[project(centers[s.slug])]:[])
 const broechemCenter:Point=broechemPoints.length?[(Math.min(...broechemPoints.map(p=>p[0]))+Math.max(...broechemPoints.map(p=>p[0])))/2,(Math.min(...broechemPoints.map(p=>p[1]))+Math.max(...broechemPoints.map(p=>p[1])))/2]:project(centers.broechem)
 function focusBroechem(){closeEditor();setSiteId('');setUnitId('');setCenter(broechemCenter);setZoom(15)}
 const filtered=units.filter(u=>u.site_id===siteId)
 const matching=horses.filter(h=>query.trim()&&h.horse_name.toLowerCase().includes(query.trim().toLowerCase())).slice(0,30)
 const counts=(id:string)=>horses.filter(h=>h.unit_id===id)
 const siteHorses=horses.filter(h=>h.site_id===siteId)
 const shownHorses=current?counts(current.id):siteHorses
 const activeSite=sites.find(s=>s.id===siteId)
 const occupancyLabel=(name:string,hs:Horse[])=>name+' – '+(hs.length===1?hs[0].horse_name:hs.length+' horses')
 function closeEditor(){setEditing(false);setDrawing(false);setDraft([])}
 function focusSite(s:Site){closeEditor();setSiteId(s.id);setUnitId('');const points=mapped.filter(u=>u.site_id===s.id).flatMap(ring);if(points.length){setCenter(project(middle(points)));setZoom(s.slug==='serre'?19:17)}else if(centers[s.slug]){setCenter(project(centers[s.slug]));setZoom(s.slug==='serre'?19:17);setNotice(s.slug==='serre'?'Serre – bevestigde GPS-positie. Boxgrenzen nog intekenen.':'Bevestigde GPS-positie. Terreingrenzen nog intekenen.')}else setNotice('Deze locatie heeft nog geen geografische positie. Zoek het terrein op de kaart en teken het in.')}
 function focusUnit(u:Unit){setDrawing(false);setDraft([]);setSiteId(u.site_id);setUnitId(u.id);const p=ring(u);if(p.length){setCenter(project(middle(p)));setZoom(19)}else{const s=sites.find(s=>s.id===u.site_id);if(s&&centers[s.slug]){setCenter(project(centers[s.slug]));setZoom(s.slug==='serre'?19:17)}}}
 function focusHorse(h:Horse){const u=units.find(u=>u.id===h.unit_id);if(u)focusUnit(u);else{const s=sites.find(s=>s.id===h.site_id);if(s)focusSite(s)}setSelected([h.horse_id]);setQuery('')}
 function rectangle(a:Point,b:Point):Point[]{const corners:Point[]=[[a[0],a[1]],[b[0],a[1]],[b[0],b[1]],[a[0],b[1]]];return corners.map(unproject)}
 function pointerPoint(e:{clientX:number;clientY:number}):Point{const r=viewport.current!.getBoundingClientRect();return fromScreen(e.clientX-r.left,e.clientY-r.top)}
 function beginRectangle(e:ReactPointerEvent<SVGElement>,kind:'resize'|'move'|'rotate',corner?:number){if(!drawing||drawMode!=='rectangle'||draft.length!==4||busy||e.button!==0)return;e.stopPropagation();e.preventDefault();rectDrag.current={kind,start:pointerPoint(e),original:draft.map(project),corner};viewport.current?.setPointerCapture(e.pointerId)}
 function updateRectangle(q:Point){const d=rectDrag.current;if(!d)return;
  if(d.kind==='new'){setDraft(rectangle(d.start,q));return}
  const p=d.original;
  if(d.kind==='move'){setDraft(p.map(v=>unproject([v[0]+q[0]-d.start[0],v[1]+q[1]-d.start[1]])));return}
  if(d.kind==='rotate'){const m=middle(p),angle=Math.atan2(q[1]-m[1],q[0]-m[0])-Math.atan2(d.start[1]-m[1],d.start[0]-m[0]);const co=Math.cos(angle),si=Math.sin(angle);setDraft(p.map(v=>unproject([m[0]+(v[0]-m[0])*co-(v[1]-m[1])*si,m[1]+(v[0]-m[0])*si+(v[1]-m[1])*co])));return}
  const i=d.corner??0,op=p[(i+2)%4],next=p[(i+1)%4],prev=p[(i+3)%4];
  const u:Point=[next[0]-op[0],next[1]-op[1]],v:Point=[prev[0]-op[0],prev[1]-op[1]];
  const ul=Math.hypot(...u),vl=Math.hypot(...v);if(!ul||!vl)return;
  const ux=u[0]/ul,uy=u[1]/ul,vx=v[0]/vl,vy=v[1]/vl;
  const du=Math.max(scale*3,(q[0]-op[0])*ux+(q[1]-op[1])*uy),dv=Math.max(scale*3,(q[0]-op[0])*vx+(q[1]-op[1])*vy);
  const a:Point=[op[0]+du*ux,op[1]+du*uy],b:Point=[op[0]+dv*vx,op[1]+dv*vy];const result=[...p];result[i]=[a[0]+b[0]-op[0],a[1]+b[1]-op[1]];result[(i+1)%4]=a;result[(i+3)%4]=b;setDraft(result.map(unproject))
 }
 function startDrawing(mode:'polygon'|'rectangle'){setDrawMode(mode);setDrawing(true);setDraft([]);setDestinationOpen(false);clearPreview();rectDrag.current=null}
 function down(e:ReactPointerEvent<HTMLDivElement>){if(drawing&&drawMode==='rectangle'&&!busy&&!e.shiftKey&&e.button===0){const p=pointerPoint(e);rectDrag.current={kind:'new',start:p,original:[]};e.currentTarget.setPointerCapture(e.pointerId);setDraft(rectangle(p,p));return}if(e.button!==0||drag.current)return;skipClick.current=false;drag.current={x:e.clientX,y:e.clientY,center,moved:false,scale}}
 function move(e:ReactPointerEvent<HTMLDivElement>){if(rectDrag.current){updateRectangle(pointerPoint(e));return}const d=drag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.moved&&Math.abs(dx)+Math.abs(dy)>5){d.moved=true;e.currentTarget.setPointerCapture(e.pointerId)}if(d.moved){if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(()=>{if(layer.current)layer.current.style.transform='translate3d('+dx+'px,'+dy+'px,0)';frame.current=null})}}
 function cancelDrag(){rectDrag.current=null;drag.current=null;if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null}if(layer.current)layer.current.style.transform=''}
 function up(e:ReactPointerEvent<HTMLDivElement>){if(rectDrag.current){updateRectangle(pointerPoint(e));rectDrag.current=null;return}const d=drag.current;cancelDrag();if(!d)return;if(d.moved){skipClick.current=true;setCenter([d.center[0]-(e.clientX-d.x)*d.scale,d.center[1]+(e.clientY-d.y)*d.scale]);return}if(!drawing||drawMode!=='polygon')return;const rect=e.currentTarget.getBoundingClientRect();setDraft(p=>[...p,unproject(fromScreen(e.clientX-rect.left,e.clientY-rect.top))])}
 async function saveGeometry(){if(!current||draft.length<3||busy)return;const points=draft.map(project);const area=Math.abs(points.reduce((sum,p,i)=>{const a=points[0],q=points[(i+1)%points.length];return sum+(p[0]-a[0])*(q[1]-a[1])-(q[0]-a[0])*(p[1]-a[1])},0))/2;if(area<0.01){setError('Draw a shape with a valid area first.');return}setBusy(true);setError('');try{const geometry={type:'Polygon',coordinates:[[...draft,draft[0]]]};const {data,error}=await supabase.from('place_units').update({map_points:geometry}).eq('id',current.id).select('id').single();if(error||!data)throw new Error(error?.message||'Geen schrijfrechten');setDrawing(false);setDraft([]);await refresh();setNotice('Terrein opgeslagen.')}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 async function removeUnit(){
  if(!current||busy||counts(current.id).length)return;
  const target=current;
  if(!window.confirm('Remove '+target.name+' from the map? Its history will be preserved.'))return;
  setBusy(true);setError('');setNotice('');
  try{
   const {error}=await supabase.rpc('optimus_archive_place_unit',{p_unit_id:target.id});
   if(error)throw new Error(error.message);
   setUnits(prev=>prev.filter(u=>u.id!==target.id));setUnitId('');setDrawing(false);setDraft([]);
   setDestination(prev=>prev===target.id?'':prev);
   setNotice(target.name+' removed.');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 async function addUnit(){if(!siteId||!newName.trim())return;setBusy(true);setError('');try{const {data,error}=await supabase.from('place_units').insert({site_id:siteId,name:newName.trim(),unit_type:newType,capacity:0,active:true,sort_order:filtered.length+1}).select('id').single();if(error||!data)throw new Error(error?.message||'Geen schrijfrechten');await refresh();setUnitId(data.id);setNewName('');startDrawing(newType==='stable'?'rectangle':'polygon')}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 async function transfer(){const u=units.find(u=>u.id===destination);if(!u||!selected.length||busy)return;setBusy(true);setError('');try{const requestId=crypto.randomUUID();const decisions=await reviewWalkerMove(selected,u.id);const {data,error}=await supabase.rpc('optimus_move_group_walker',{p_horse_ids:selected,p_destination_unit:u.id,p_request_id:requestId,p_walker_choices:decisions});if(error)throw new Error(error.message);const mailNotice=await sendHorseIdAfterMove(requestId);setSelected([]);setDestination('');setDestinationOpen(false);clearPreview();await refresh();setNotice(String(data??0)+' paard(en) verplaatst.'+mailNotice)}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 const tiles=useMemo(()=>{
  const tileSize=256,span=tileSize*scale
  const left=center[0]-size.w*scale/2,top=center[1]+size.h*scale/2
  const out:{key:string;url:string;x:number;y:number;size:number;priority:number}[]=[]
  // Parent tiles provide a low-resolution background while detailed images load.
  const levels=photo?[Math.max(0,zoom-2),zoom]:[zoom]
  for(const z of levels){
   const ratio=2**(zoom-z),s=span*ratio,display=tileSize*ratio,n=2**z
   const margin=z===zoom?64:0
   for(let x=Math.floor((left+R-margin*scale)/s);x<=Math.floor((left+(size.w+margin)*scale+R)/s);x++)
    for(let y=Math.floor((R-top-margin*scale)/s);y<=Math.floor((R-top+(size.h+margin)*scale)/s);y++){
     if(x<0||y<0||x>=n||y>=n)continue
     const a=x*s-R,b=R-(y+1)*s
     const url=photo?'/api/earth-tile?z='+z+'&x='+x+'&y='+y:'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png'
     const px=(a-left)/scale,py=(top-(b+s))/scale
     out.push({key:z+'/'+x+'/'+y+'/'+(z===zoom?'detail':'base'),url,x:px,y:py,size:display,priority:(z===zoom?1e9:0)+Math.hypot(px+display/2-size.w/2,py+display/2-size.h/2)})
    }
  }
  return out.sort((a,b)=>a.priority-b.priority)
 },[center,size,zoom,scale,photo])
 return <section className={'earth-shell'+(expanded?' earth-expanded':'')}>
 <header className="earth-head"><div><small>STAL OPTIMUS / GEOGRAPHIC MANAGEMENT</small><h1>Optimus Earth</h1></div><div className="earth-actions"><button onClick={()=>{const s=sites.find(s=>s.slug==='serre');if(s)focusSite(s);else{setCenter(project(centers.serre));setZoom(19)}}}>Naar Serre</button><button onClick={()=>{closeEditor();setSiteId('');setUnitId('');setCenter(initial);setZoom(12)}}>Regio</button><button onClick={()=>setPhoto(p=>!p)}>{photo?'Stratenkaart':'Luchtfoto'}</button><button onClick={()=>setExpanded(p=>!p)}>{expanded?'Sluiten':'Volledig scherm'}</button></div></header>
 {error&&<p role="alert" className="earth-error">{error}</p>}{notice&&<p role="status" className="earth-note">{notice}<button onClick={()=>setNotice('')}>×</button></p>}
 <div className="earth-grid"><div className="earth-map" ref={viewport} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancelDrag} onPointerLeave={()=>{if(drag.current&&!drag.current.moved)cancelDrag()}}>
 <div ref={layer} style={{position:'absolute',inset:0,willChange:'transform'}}>
 {tiles.map(t=><img key={t.key+(photo?'p':'s')} src={t.url} alt="" draggable={false} decoding="async" onError={e=>{e.currentTarget.style.visibility="hidden"}} onLoad={e=>{e.currentTarget.style.visibility="visible"}} style={{position:'absolute',left:t.x,top:t.y,width:t.size,height:t.size,pointerEvents:'none',userSelect:'none'}}/>)}
 <svg width={size.w} height={size.h} className="earth-overlay">
 {zoom>=15&&mapped.map(u=>{const p=ring(u).map(v=>toScreen(project(v)));const m=middle(p);return <g key={u.id}><polygon points={p.map(v=>v.join(',')).join(' ')} className={u.id===unitId?'earth-poly active':'earth-poly'} style={selected.length>0&&u.id===previewUnit?.id?{fill:'#ffd54f88',stroke:'#ffcf33',strokeWidth:3}:undefined} onPointerEnter={()=>{if(selected.length&&!drawing&&!drag.current)setPreview(u.id)}} onPointerLeave={()=>{if(!destinationOpen)setPreview('')}} onClick={()=>{if(!drawing&&!skipClick.current){closeEditor();setSiteId(u.site_id);setUnitId(u.id);if(selected.length){setDestination(u.id);setDestinationOpen(false);clearPreview()}}}}/>{zoom>=18&&<text x={m[0]} y={m[1]} textAnchor="middle" style={{fontSize:zoom>=19?13:11}}>{occupancyLabel(u.name,counts(u.id))}</text>}</g>})}
 {drawing&&draft.length>0&&<g>
 {drawMode==='polygon'?<><polyline points={draft.map(p=>toScreen(project(p)).join(',')).join(' ')} fill="none" stroke="#ffd666" strokeWidth="3"/>{draft.map((p,i)=>{const v=toScreen(project(p));return <circle key={i} cx={v[0]} cy={v[1]} r="5" fill="#ffd666"/>})}</>:draft.length===4&&(()=>{
 const p=draft.map(v=>toScreen(project(v))),m=middle(p),edge:Point=[(p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2],len=Math.hypot(edge[0]-m[0],edge[1]-m[1])||1,handle:Point=[edge[0]+(edge[0]-m[0])*24/len,edge[1]+(edge[1]-m[1])*24/len];
 return <g><polygon points={p.map(v=>v.join(',')).join(' ')} fill="#ffd66644" stroke="#ffd666" strokeWidth="2" style={{pointerEvents:'auto',cursor:'move'}} onPointerDown={e=>beginRectangle(e,'move')}/>
 <line x1={edge[0]} y1={edge[1]} x2={handle[0]} y2={handle[1]} stroke="#ffd666" strokeWidth="2"/>
 <circle cx={handle[0]} cy={handle[1]} r="7" fill="#fff" stroke="#111" strokeWidth="2" style={{pointerEvents:'auto',cursor:'grab'}} onPointerDown={e=>beginRectangle(e,'rotate')}/>
 {p.map((v,i)=><rect key={i} x={v[0]-5} y={v[1]-5} width="10" height="10" fill="#fff" stroke="#111" strokeWidth="1.5" style={{pointerEvents:'auto',cursor:'crosshair'}} onPointerDown={e=>beginRectangle(e,'resize',i)}/>)}</g>
 })()}
 </g>}
 </svg>
 {zoom<15&&broechemSites.length>0&&(()=>{const v=toScreen(project(centers.broechem));return <button key="broechem-cluster" className="earth-pin" style={{left:v[0],top:v[1]}} onPointerDown={e=>e.stopPropagation()} onClick={()=>{if(!drawing)focusBroechem()}}>Broechem</button>})()}
 {sites.filter(s=>(zoom>=15||s.horseid_establishment!=='Broechem')&&(zoom<17||!mapped.some(u=>u.site_id===s.id))).map(s=>{const points=mapped.filter(u=>u.site_id===s.id).flatMap(ring);const p=points.length?middle(points):centers[s.slug];if(!p)return null;const v=toScreen(project(p));return <button key={s.id} className="earth-pin" style={{left:v[0],top:v[1]}} onPointerDown={e=>e.stopPropagation()} onClick={()=>{if(!drawing)focusSite(s)}}>{zoom>=18?occupancyLabel(s.name,horses.filter(h=>h.site_id===s.id)):s.name}</button>})}
 </div>
 <div className="earth-zoom" onPointerDown={e=>e.stopPropagation()}><button aria-label="Inzoomen" onClick={()=>setZoom(z=>Math.min(21,z+1))}>+</button><button aria-label="Uitzoomen" onClick={()=>setZoom(z=>Math.max(8,z-1))}>−</button></div>
 {selected.length>0&&previewUnit&&<div style={{position:"absolute",left:12,top:12,maxWidth:"70%",padding:"8px 12px",background:"#171717",color:"white",borderRadius:8,pointerEvents:"none",fontSize:12}}>{previewSite?.name} / {previewUnit.name}{ring(previewUnit).length<3?" · boundaries not mapped":""}</div>}
 <div className="earth-credit">{photo?'© Digitaal Vlaanderen – orthofotomozaïek':'© OpenStreetMap contributors'} · Zoom {zoom}</div></div>
 <aside className="earth-side">
 <label>Location<select aria-label="Location" value={siteId} onChange={e=>{const s=sites.find(x=>x.id===e.target.value);if(s)focusSite(s);else{closeEditor();setSiteId('');setUnitId('');setCenter(initial);setZoom(12)}}}><option value="">All locations ({sites.length})</option>{sites.map(s=><option key={s.id} value={s.id}>{occupancyLabel(s.name,horses.filter(h=>h.site_id===s.id))}</option>)}</select></label>
 <label>Find a horse<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or number"/></label>
 {matching.map(h=><button className="earth-item" key={h.horse_id} onClick={()=>{closeEditor();focusHorse(h)}}>{h.horse_name}</button>)}
 {loading?<p>Loading horses…</p>:!activeSite?<p className="earth-note">Select a location on the map or from the dropdown to see its horses.</p>:<>
 <div style={{borderTop:'1px solid #eee',paddingTop:10,marginTop:6}}><small style={{color:'#777'}}>{current?activeSite.name:'SELECTED LOCATION'}</small><h3 style={{fontSize:21,margin:'4px 0'}}>{current?.name||activeSite.name}</h3><span>{shownHorses.length} {shownHorses.length===1?'horse':'horses'}</span></div>
 {current&&<button onClick={()=>{closeEditor();setUnitId('')}}>← All horses at {activeSite.name}</button>}
 {shownHorses.length===0?<p className="earth-note">No horses registered here.</p>:<>
 <button onClick={()=>setSelected(p=>{const ids=shownHorses.map(h=>h.horse_id);return ids.every(id=>p.includes(id))?p.filter(id=>!ids.includes(id)):[...new Set([...p,...ids])]})}>{shownHorses.every(h=>selected.includes(h.horse_id))?'Deselect all':'Select all horses'}</button>
 {shownHorses.map(h=><label className="earth-check" key={h.horse_id}><input type="checkbox" checked={selected.includes(h.horse_id)} onChange={()=>setSelected(p=>p.includes(h.horse_id)?p.filter(x=>x!==h.horse_id):[...p,h.horse_id])}/><span>{h.horse_name}{!current&&<small style={{display:'block',fontWeight:400,color:'#777'}}>{units.find(u=>u.id===h.unit_id)?.name||'No assigned box'}</small>}</span><a href={'/horses/'+h.horse_id+'/edit'}>Profile</a></label>)}</>}
 <button aria-expanded={editing} onClick={()=>{if(editing)closeEditor();else setEditing(true)}} style={{marginTop:12}}>{editing?'− Edit location':'+ Edit location'}</button>
 {editing&&<div className="earth-add">
 <h3>Fields / boxes</h3><select value={unitId} onChange={e=>{const u=units.find(x=>x.id===e.target.value);if(u)focusUnit(u);else{setUnitId('');setDrawing(false);setDraft([])}}}><option value="">Choose field or box</option>{filtered.map(u=><option key={u.id} value={u.id}>{u.name} · {counts(u.id).length} {ring(u).length?'✓':'(not mapped)'}</option>)}</select>
 {current&&<div style={{display:'grid',gap:6}}><button disabled={busy} onClick={()=>startDrawing('polygon')}>Draw lines / polygon</button><button disabled={busy} onClick={()=>startDrawing('rectangle')}>Draw rectangle</button></div>}
 {current&&<><button disabled={busy||counts(current.id).length>0} onClick={()=>void removeUnit()} style={{color:'#a32828',borderColor:'#d9b8b8'}}>Remove {current.name}</button>{counts(current.id).length>0&&<small>Move all horses out before removing this place.</small>}</>}
 {drawing&&<div className="earth-draw"><p>{drawMode==='rectangle'?'Drag on the map to create a rectangle. Drag the corners to resize, the centre to move, or the round handle to rotate. Shift + drag to pan.':'Click the corners on the map. Drag to navigate.'}</p>{drawMode==='polygon'?<button onClick={()=>setDraft(p=>p.slice(0,-1))}>Undo point</button>:<button onClick={()=>setDraft([])}>Reset rectangle</button>}<button disabled={busy||draft.length<3} onClick={()=>void saveGeometry()}>Save boundaries</button><button onClick={()=>{setDrawing(false);setDraft([])}}>Cancel</button></div>}
 <input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="New field or box"/><select value={newType} onChange={e=>setNewType(e.target.value)}><option value="pasture">Field</option><option value="stable">Stable / box</option></select><button disabled={busy||!newName.trim()} onClick={()=>void addUnit()}>Add</button></div>}
 </>}
 {selected.length>0&&<div className="earth-transfer"><h3>{selected.length} selected</h3>
 <button type="button" disabled={busy} aria-expanded={destinationOpen} onClick={()=>{setDestinationOpen(v=>!v);clearPreview()}}>{destination?((sites.find(s=>s.id===units.find(u=>u.id===destination)?.site_id)?.name||'')+' / '+(units.find(u=>u.id===destination)?.name||'')):'Choose destination'} ▾</button>
 {destinationOpen&&<div style={{display:'grid',gap:4}}><input aria-label="Search destinations" placeholder="Search location or field" value={destinationQuery} onChange={e=>{clearPreview();setDestinationQuery(e.target.value)}}/><div style={{maxHeight:260,overflowY:'auto',display:'grid',gap:3}} onPointerLeave={clearPreview}>{sites.map(s=>{const options=units.filter(u=>u.site_id===s.id&&(s.name+' '+u.name).toLowerCase().includes(destinationQuery.trim().toLowerCase()));return options.length?<div key={s.id}><small style={{display:'block',fontWeight:700,padding:'6px 3px'}}>{s.name}</small>{options.map(u=><button type="button" key={u.id} onPointerEnter={()=>showDestination(u)} onFocus={()=>showDestination(u)} onBlur={clearPreview} onClick={()=>{showDestination(u);setDestination(u.id);setDestinationOpen(false)}} style={{display:'block',width:'100%',textAlign:'left',marginBottom:3,background:previewUnit?.id===u.id?'#fff1c1':'white'}}>{u.name}{ring(u).length<3?' · not mapped':''}</button>)}</div>:null})}</div></div>}
 {previewUnit&&<small>{previewSite?.name} / {previewUnit.name}{ring(previewUnit).length<3?' — boundaries not mapped yet':''}</small>}
 <button disabled={!destination||busy} onClick={()=>{if(window.confirm('Verplaats '+selected.length+' paard(en)?'))void transfer()}}>Move horses</button><button onClick={()=>{setSelected([]);setDestination('');setDestinationOpen(false);clearPreview()}}>Clear selection</button></div>}

 </aside></div></section>
}

// Production deployment: Earth tile cache.
