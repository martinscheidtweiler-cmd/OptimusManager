'use client'
import {useEffect,useRef,useState} from 'react'
import {reviewWalkerMove} from '@/app/lib/walkerMoveReview'
import {supabase} from '@/app/lib/supabaseClient'
import {sendHorseIdAfterMove} from '@/app/lib/horseidDelivery'
import './MoveDialog.css'
type Horse={id:string;name:string;horse_number:string|null;stable_location:string|null}
type Site={id:string;name:string}
type Unit={id:string;site_id:string;name:string;capacity:number|null}
type Assignment={horse_id:string;site_id:string;unit_id:string|null;site_name:string;unit_name:string|null}
export default function MoveDialog({initialHorseId,onClose,onMoved}:{initialHorseId?:string;onClose:()=>void;onMoved:()=>void}){
 const [horses,setHorses]=useState<Horse[]>([]),[sites,setSites]=useState<Site[]>([]),[units,setUnits]=useState<Unit[]>([]),[assignments,setAssignments]=useState<Assignment[]>([])
 const [selected,setSelected]=useState<string[]>(initialHorseId?[initialHorseId]:[]),[query,setQuery]=useState(''),[site,setSite]=useState(''),[unit,setUnit]=useState('')
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('')
 const dialog=useRef<HTMLDialogElement>(null),request=useRef<string|null>(null),lock=useRef(false)
 useEffect(()=>{const d=dialog.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close()}},[])
 useEffect(()=>{let alive=true;async function load(){try{const [h,s,u,a]=await Promise.all([supabase.from('horses').select('id,name,horse_number,stable_location').eq('active',true).order('name'),supabase.from('sites').select('id,name').eq('active',true).order('name'),supabase.from('place_units').select('id,site_id,name,capacity').eq('active',true).order('sort_order'),supabase.from('horse_current_places_v2').select('horse_id,site_id,unit_id,site_name,unit_name')]);const err=h.error||s.error||u.error||a.error;if(err)throw new Error(err.message);if(!alive)return;setHorses(h.data||[]);setSites(s.data||[]);setUnits(u.data||[]);setAssignments(a.data||[]);setSelected(p=>p.filter(id=>(h.data||[]).some(x=>x.id===id)))}catch(e){if(alive)setError(e instanceof Error?e.message:String(e))}finally{if(alive)setLoading(false)}}void load();return()=>{alive=false}},[])
 const chosen=horses.filter(h=>selected.includes(h.id))
 const matches=horses.filter(h=>(h.name+' '+(h.horse_number||'')).toLowerCase().includes(query.trim().toLowerCase()))
 const target=units.find(u=>u.id===unit&&u.site_id===site)
 const occupancy=assignments.filter(a=>a.unit_id===unit).length
 const incoming=chosen.filter(h=>!assignments.some(a=>a.horse_id===h.id&&a.unit_id===unit)).length
 const full=Boolean(target?.capacity&&target.capacity>0&&occupancy+incoming>target.capacity)
 const cross=chosen.some(h=>assignments.some(a=>a.horse_id===h.id&&a.site_id!==site))
 function toggle(id:string){request.current=null;setSelected(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id])}
 async function submit(){if(lock.current||!target||!chosen.length||!incoming||full)return;lock.current=true;setBusy(true);setError('');try{request.current??=crypto.randomUUID();const decisions=await reviewWalkerMove(chosen.map(h=>h.id),target.id);const {data,error}=await supabase.rpc('optimus_move_group_walker',{p_horse_ids:chosen.map(h=>h.id),p_destination_unit:target.id,p_request_id:request.current,p_walker_choices:decisions});if(error)throw new Error(error.message);const mailNotice=await sendHorseIdAfterMove(request.current);setSuccess(String(data??0)+' horse(s) moved to '+(sites.find(s=>s.id===site)?.name||'')+' / '+target.name+mailNotice);onMoved()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{lock.current=false;setBusy(false)}}
 return <dialog ref={dialog} className="om-dialog" onCancel={e=>{e.preventDefault();if(!busy)onClose()}}><div className="om-head"><div><small>OPTIMUS MANAGER</small><h2>Move horses</h2></div><button aria-label="Close" disabled={busy} onClick={onClose}>×</button></div>
 {error&&<p role="alert" className="om-error">{error}</p>}
 {success?<div className="om-success"><h3>Done</h3><p>{success}</p><button onClick={onClose}>Close</button></div>:<>
 <div className="om-content"><section><label htmlFor="om-search">1. Select horses</label><input id="om-search" autoFocus placeholder="Search name or number" value={query} onChange={e=>setQuery(e.target.value)}/><div className="om-chips">{chosen.map(h=><button key={h.id} disabled={busy} onClick={()=>toggle(h.id)}>{h.name} ×</button>)}</div><div className="om-list">{loading?<p>Loading…</p>:matches.length?matches.map(h=>{const a=assignments.find(a=>a.horse_id===h.id);return <label key={h.id}><input type="checkbox" checked={selected.includes(h.id)} disabled={busy} onChange={()=>toggle(h.id)}/><span><strong>{h.name}</strong><small>{a?[a.site_name,a.unit_name].filter(Boolean).join(' / '):h.stable_location?'Unassigned · '+h.stable_location:'Unassigned'}</small></span></label>}):<p>No horses found.</p>}</div></section>
 <section><label htmlFor="om-site">2. Destination</label><select id="om-site" value={site} disabled={busy} onChange={e=>{request.current=null;setSite(e.target.value);setUnit('')}}><option value="">Choose location</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><select aria-label="Field or box" value={unit} disabled={!site||busy} onChange={e=>{request.current=null;setUnit(e.target.value)}}><option value="">Choose field or box</option>{units.filter(u=>u.site_id===site).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select>{site&&!units.some(u=>u.site_id===site)&&<p>No fields or boxes yet. Add one in Optimus Earth.</p>}{full&&<p className="om-error">Destination capacity exceeded.</p>}{target&&chosen.length>0&&!incoming&&<p>Selected horses are already here.</p>}{cross&&target&&<p>If the official HorseID establishment changes, an email is sent automatically.</p>}</section></div>
 <footer><span>{chosen.length} selected</span><button className="om-primary" disabled={loading||busy||!target||!incoming||full} onClick={()=>void submit()}>{busy?'Moving…':'Move '+chosen.length+' horse'+(chosen.length===1?'':'s')}</button></footer></>}
 </dialog>
}