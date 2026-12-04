'use client'
import {useCallback,useEffect,useMemo,useState} from 'react'
import {supabase} from '@/app/lib/supabaseClient'
import './StockTab.css'

type Medicine={id:string;name:string;active_substance:string|null;category:string|null;form:string|null}
type Stock={id:string;name:string;current_stock:number;next_expiry_date:string|null}
type Batch={id:string;medicine_id:string;medicine_name:string;lot_number:string|null;expiry_date:string|null;remaining_quantity:number;stock_source:string|null}
type Entry={id:string;entry_type:'issuance'|'usage';medicine_name:string;entry_date:string;quantity:number;lot_number:string|null;notes:string|null}
type Threshold={medicine_id:string;minimum_quantity:number}
type Horse={id:string;name:string}
const errorText=(e:unknown)=>e instanceof Error?e.message:typeof e==='object'&&e!==null&&'message'in e?String(e.message):String(e)
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
export default function StockTab(){
 const [panel,setPanel]=useState<''|'consume'|'receive'|'threshold'|'product'>('')
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[view,setView]=useState<'stock'|'history'>('stock'),[expanded,setExpanded]=useState('')
 const [medicines,setMedicines]=useState<Medicine[]>([])
 const [stock,setStock]=useState<Stock[]>([])
 const [batches,setBatches]=useState<Batch[]>([])
 const [entries,setEntries]=useState<Entry[]>([])
 const [thresholds,setThresholds]=useState<Threshold[]>([])
 const [horses,setHorses]=useState<Horse[]>([])
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 const [newName,setNewName]=useState(''),[newSubstance,setNewSubstance]=useState(''),[newCategory,setNewCategory]=useState('')
 const [receivedId,setReceivedId]=useState(''),[receivedQty,setReceivedQty]=useState('1'),[lot,setLot]=useState(''),[expiry,setExpiry]=useState(''),[storage,setStorage]=useState(''),[receivedNotes,setReceivedNotes]=useState('')
 const [batchId,setBatchId]=useState(''),[usedQty,setUsedQty]=useState('1'),[reason,setReason]=useState(''),[horseId,setHorseId]=useState(''),[authorizedBy,setAuthorizedBy]=useState(''),[action,setAction]=useState<'use'|'dispose'>('use')
 const [thresholdId,setThresholdId]=useState(''),[minimum,setMinimum]=useState('0')
 const load=useCallback(async()=>{
  const [m,s,b,e,t,h]=await Promise.all([
   supabase.from('medicines').select('id,name,active_substance,category,form').order('name'),
   supabase.from('medicine_stock_view').select('id,name,current_stock,next_expiry_date').order('name'),
   supabase.from('medicine_batch_stock_view').select('id,medicine_id,medicine_name,lot_number,expiry_date,remaining_quantity,stock_source').order('expiry_date',{ascending:true}),
   supabase.from('medicine_register_view').select('id,entry_type,medicine_name,entry_date,quantity,lot_number,notes').order('entry_date',{ascending:false}).limit(100),
   supabase.from('optimus_medicine_thresholds').select('medicine_id,minimum_quantity'),
   supabase.from('horses').select('id,name').eq('active',true).order('name')
  ])
  if(m.error)throw m.error
  if(s.error)throw s.error
  if(b.error)throw b.error
  if(t.error||e.error)setError([t.error&&'Stock thresholds: '+errorText(t.error),e.error&&'Movement history: '+errorText(e.error)].filter(Boolean).join(' · '))
  if(h.error)throw h.error
  setMedicines((m.data||[]) as Medicine[])
  setStock((s.data||[]) as Stock[])
  setBatches((b.data||[]) as Batch[])
  setEntries((e.data||[]) as Entry[])
  setThresholds((t.data||[]) as Threshold[])
  setHorses((h.data||[]) as Horse[])
 },[])
 useEffect(()=>{let live=true;void load().catch(e=>{if(live)setError(errorText(e))}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[load])
 async function admin(){
  const {data:profile,error:profileError}=await supabase.rpc('optimus_task_my_profile')
  if(profileError||!profile?.active||profile.role!=='admin')throw new Error('Een actief beheerdersaccount is vereist.')
 }
 async function attempt(work:()=>Promise<void>){
  if(busy)return
  setBusy(true);setError('');setMessage('')
  try{await admin();await work();await load();setPanel('')}catch(e){setError(errorText(e))}finally{setBusy(false)}
 }
 function validQuantity(value:string){
  const n=Number(value)
  if(!Number.isInteger(n)||n<1||n>100000)throw new Error('Aantal moet een geheel getal tussen 1 en 100.000 zijn.')
  return n
 }
 function createProduct(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  void attempt(async()=>{
   if(!newName.trim())throw new Error('Productnaam ontbreekt.')
   const {error:insertError}=await supabase.from('medicines').insert({
    name:newName.trim(),active_substance:newSubstance.trim()||null,category:newCategory.trim()||null
   })
   if(insertError)throw insertError
   setNewName('');setNewSubstance('');setNewCategory('');setMessage('Product toegevoegd aan het bestaande medicatieregister.')
  })
 }
 function receive(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  void attempt(async()=>{
   if(!receivedId)throw new Error('Kies eerst een product.')
   const {error:insertError}=await supabase.from('medicine_issuances').insert({
    medicine_id:receivedId,issue_date:today(),quantity:validQuantity(receivedQty),
    stock_source:'issuance',lot_number:lot.trim()||null,expiry_date:expiry||null,
    storage_location:storage.trim()||null,notes:receivedNotes.trim()||null,
    horse_scope:'all',horse_ids:[],horse_names:[]
   })
   if(insertError)throw insertError
   setReceivedQty('1');setLot('');setExpiry('');setStorage('');setReceivedNotes('')
   setMessage('Ontvangst opgeslagen in het bestaande medicatieregister.')
  })
 }
 function consume(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  void attempt(async()=>{
   if(!batchId||!reason.trim())throw new Error('Kies een lot en geef een reden op.')
   const chosen=availableBatches.find(b=>b.id===batchId)
   if(!chosen||validQuantity(usedQty)>Number(chosen.remaining_quantity))throw new Error('Onvoldoende voorraad in dit lot.')
   if(action==='use'&&chosen.expiry_date&&chosen.expiry_date<today())throw new Error('Dit lot is vervallen. Registreer afvoer, geen gebruik.')
   const {data,rpcError}=await (async()=>{
    const {data,error}=await supabase.rpc('optimus_use_medicine_batch',{
      p_issuance_id:batchId,p_quantity:validQuantity(usedQty),p_reason:reason.trim(),
      p_horse_id:horseId||null,p_authorized_by:authorizedBy.trim()||null,
      p_action:action,p_request_id:crypto.randomUUID()
    })
    return {data,rpcError:error}
   })()
   if(rpcError)throw rpcError
   setUsedQty('1');setReason('');setHorseId('');setAuthorizedBy('')
   setMessage(`Gebruik/afvoer geregistreerd. Nog ${data} in dit lot.`)
  })
 }
 function saveThreshold(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  void attempt(async()=>{
   if(!thresholdId||!Number.isInteger(Number(minimum))||Number(minimum)<0)throw new Error('Vul een geldig minimum in.')
   const {error:saveError}=await supabase.from('optimus_medicine_thresholds').upsert({
    medicine_id:thresholdId,minimum_quantity:Number(minimum),updated_at:new Date().toISOString()
   },{onConflict:'medicine_id'})
   if(saveError)throw saveError
   setMessage('Minimumvoorraad opgeslagen.')
  })
 }
 const limits=useMemo(()=>new Map(thresholds.map(x=>[x.medicine_id,Number(x.minimum_quantity)])),[thresholds])
 const availableBatches=batches.filter(x=>Number(x.remaining_quantity)>0)

 const horizon=new Date();horizon.setDate(horizon.getDate()+90)
 const soonDate=String(horizon.getFullYear())+'-'+String(horizon.getMonth()+1).padStart(2,'0')+'-'+String(horizon.getDate()).padStart(2,'0')
 const expired=availableBatches.filter(b=>b.expiry_date&&b.expiry_date<today())
 const soon=availableBatches.filter(b=>b.expiry_date&&b.expiry_date>=today()&&b.expiry_date<=soonDate)
 const rows=stock.map(item=>{
  const lots=availableBatches.filter(b=>b.medicine_id===item.id)
  const med=medicines.find(m=>m.id===item.id)
  const expiredQty=lots.filter(b=>b.expiry_date&&b.expiry_date<today()).reduce((sum,b)=>sum+Number(b.remaining_quantity),0)
  return {...item,lots,med,expiredQty,usable:Number(item.current_stock)-expiredQty,soon:lots.some(b=>soon.some(x=>x.id===b.id)),unknown:lots.some(b=>!b.expiry_date)}
 })
 const filtered=rows.filter(r=>[r.name,r.med?.active_substance,r.med?.category,...r.lots.map(b=>b.lot_number)].join(' ').toLowerCase().includes(query.toLowerCase().trim())&&(filter==='all'||filter==='expired'&&r.expiredQty>0||filter==='soon'&&r.soon||filter==='low'&&limits.has(r.id)&&r.usable<=Number(limits.get(r.id))||filter==='empty'&&r.usable<=0||filter==='unknown'&&r.unknown))
 const lowUsable=rows.filter(r=>limits.has(r.id)&&r.usable<=Number(limits.get(r.id)))
 const show=(p:typeof panel)=>{setError('');setMessage('');setPanel(p)}
 const openUse=(id:string,a:'use'|'dispose')=>{setAction(a);setBatchId(id);setUsedQty('1');setReason('');setHorseId('');setAuthorizedBy('');show('consume')}
 const format=(d:string|null)=>d?d.split('-').reverse().join('/'):'—'
 return <section className="stock-page stock-v2">
 <header className="stock-heading"><div><span>OPTIMUS · INVENTORY</span><h1>Medicine stock</h1><p>Manage stock, batch expiry dates and recorded movements.</p></div><div className="stock-tools"><button onClick={()=>show('product')}>+ Product</button><button onClick={()=>{setReceivedId('');show('receive')}}>+ Delivery</button><button className="stock-primary" onClick={()=>openUse('','use')}>Register use / disposal</button></div></header>
 {error&&<p role="alert" className="stock-error">{error}</p>}{message&&<p role="status" className="stock-success">{message}</p>}
 <div className="stock-kpis stock-kpis-v2">
 {([{key:'all',count:medicines.length,label:'Products'},{key:'expired',count:expired.length,label:'Expired batches'},{key:'soon',count:soon.length,label:'Expiring within 90 days'},{key:'low',count:lowUsable.length,label:'Low stock'}]).map(k=><button key={k.key} aria-pressed={filter===k.key&&view==='stock'} className={'stock-stat '+(filter===k.key&&view==='stock'?'selected ':'')+(k.key==='expired'&&k.count?'danger':k.key==='soon'&&k.count?'amber':'')} onClick={()=>{setView('stock');setFilter(k.key)}}><strong>{loading?'—':k.count}</strong><span>{k.label}</span></button>)}
 </div>
 <div className="stock-dashboard-grid"><div className="stock-card stock-table-card"><h2>{view==='stock'?'Inventory':'Movement history'}</h2>
 <div className="stock-view-tabs"><button className={view==='stock'?'selected':''} onClick={()=>{setView('stock');setQuery('')}}>Inventory</button><button className={view==='history'?'selected':''} onClick={()=>{setView('history');setQuery('')}}>Movement history</button></div>
 <div className="stock-toolbar"><input aria-label="Search stock" placeholder="Search product, substance or lot…" value={query} onChange={e=>setQuery(e.target.value)}/>{view==='stock'&&<select aria-label="Filter inventory" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All products</option><option value="expired">Expired batches</option><option value="soon">Expiring in 90 days</option><option value="low">Low stock</option><option value="empty">No usable stock</option><option value="unknown">Unknown expiry</option></select>}<button onClick={()=>{setError('');void load().catch(e=>setError(e.message||String(e)))}}>Refresh</button></div>
 {loading?<p className="stock-empty">Loading…</p>:view==='stock'?<><p className="stock-count">{filtered.length} of {stock.length} products · {availableBatches.length} batches with stock</p><div className="stock-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>In stock</th><th>Not expired</th><th>Next expiry</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map(item=><StockProductRow key={item.id} item={item} expanded={expanded===item.id} onExpand={()=>setExpanded(expanded===item.id?'':item.id)} format={format} today={today()} soonDate={soonDate} minimum={limits.get(item.id)} onUse={openUse} onReceive={()=>{setReceivedId(item.id);show('receive')}} onMinimum={()=>{setThresholdId(item.id);setMinimum(String(limits.get(item.id)??0));show('threshold')}} />)}</tbody></table>{!filtered.length&&<p className="stock-empty">No matching products.</p>}</div></>:<><p className="stock-count">Latest 100 register entries</p><div className="stock-scroll"><table><thead><tr><th>Date</th><th>Product</th><th>Movement</th><th>Quantity</th><th>Lot</th><th>Notes</th></tr></thead><tbody>{entries.filter(e=>[e.medicine_name,e.lot_number,e.notes,e.entry_date].join(' ').toLowerCase().includes(query.toLowerCase())).map(e=><tr key={e.entry_type+'-'+e.id}><td>{format(e.entry_date)}</td><td><strong>{e.medicine_name}</strong></td><td>{e.entry_type==='usage'?'Outgoing':'Incoming'}</td><td>{e.entry_type==='usage'?'−':'+'}{e.quantity}</td><td>{e.lot_number||'—'}</td><td>{e.notes||'—'}</td></tr>)}</tbody></table></div></>}
 </div>
<aside className="stock-dashboard-side"><section className="stock-card"><h2>Low stock ({lowUsable.length})</h2>{lowUsable.slice(0,6).map(r=><div className="stock-summary-row" key={r.id}><b>{r.name}</b><span>{r.usable} / {limits.get(r.id)}</span><button onClick={()=>{setReceivedId(r.id);show('receive')}}>Delivery</button></div>)}{!lowUsable.length&&<p>No low-stock products with configured minimums.</p>}</section><section className="stock-card"><h2>Expiry dates</h2>{[...expired,...soon].slice(0,6).map(b=><div key={b.id} className="stock-summary-row"><b>{b.medicine_name}</b><span>{format(b.expiry_date)}</span><button onClick={()=>{setView('stock');setFilter(b.expiry_date&&b.expiry_date<today()?'expired':'soon');setQuery(b.medicine_name);setExpanded(b.medicine_id)}}>Open</button></div>)}{!expired.length&&!soon.length&&<p>No known expiry alerts.</p>}</section></aside></div><section className="stock-card"><h2>Recent movements</h2>{entries.slice(0,5).map(e=><div className="stock-summary-row" key={e.entry_type+e.id}><span>{format(e.entry_date)}</span><b>{e.medicine_name}</b><span>{e.entry_type==='usage'?'−':'+'}{e.quantity}</span><small>{e.notes||''}</small></div>)}<button onClick={()=>{setView('history');setQuery('')}}>View history →</button></section>
 {panel&&<div className="stock-overlay" onClick={()=>{if(!busy)setPanel('')}}><div className="stock-dialog" role="dialog" aria-modal="true" aria-label="Stock action" onClick={e=>e.stopPropagation()}><button className="stock-close" aria-label="Close" disabled={busy} onClick={()=>setPanel('')}>×</button>{error&&<p role="alert" className="stock-error">{error}</p>}
     {panel==='consume'&&<form className="stock-card" onSubmit={e=>consume(e)}><h2>Gebruik of afvoer</h2>
     <div className="stock-direction"><button type="button" className={action==='use'?'active':''} onClick={()=>{setAction('use');setBatchId('')}}>Gebruikt</button><button type="button" className={action==='dispose'?'active':''} onClick={()=>{setAction('dispose');setBatchId('')}}>Afgevoerd</button></div>
     <label>Lot<select required value={batchId} onChange={e=>setBatchId(e.target.value)}><option value="">Kies een beschikbaar lot</option>{availableBatches.filter(b=>action==='dispose'||!b.expiry_date||b.expiry_date>=today()).map(b=><option key={b.id} value={b.id}>{b.medicine_name} · {b.lot_number||'geen lotnummer'} · {b.remaining_quantity} beschikbaar</option>)}</select></label>
     <label>Aantal<input type="number" required min="1" step="1" value={usedQty} onChange={e=>setUsedQty(e.target.value)}/></label>
     <label>Reden<input required value={reason} onChange={e=>setReason(e.target.value)} placeholder="Behandeling of reden voor afvoer"/></label>
     <label>Paard (optioneel)<select value={horseId} onChange={e=>setHorseId(e.target.value)}><option value="">Geen specifiek paard</option>{horses.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
     <label>Goedgekeurd door<input value={authorizedBy} onChange={e=>setAuthorizedBy(e.target.value)} placeholder="Dierenarts of verantwoordelijke"/></label>
     <button disabled={busy||!batchId||!reason.trim()}>Registreer {action==='use'?'gebruik':'afvoer'}</button>
    </form>}
    {panel==='receive'&&<form className="stock-card" onSubmit={e=>receive(e)}><h2>Nieuwe levering</h2>
     <label>Product<select required value={receivedId} onChange={e=>setReceivedId(e.target.value)}><option value="">Kies een product</option>{medicines.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
     <label>Aantal<input required type="number" min="1" step="1" value={receivedQty} onChange={e=>setReceivedQty(e.target.value)}/></label>
     <label>Lotnummer<input value={lot} onChange={e=>setLot(e.target.value)}/></label>
     <label>Vervaldatum<input type="date" value={expiry} onChange={e=>setExpiry(e.target.value)}/></label>
     <label>Bewaarplaats<input value={storage} onChange={e=>setStorage(e.target.value)}/></label>
     <label>Notities<input value={receivedNotes} onChange={e=>setReceivedNotes(e.target.value)}/></label>
     <button disabled={busy||!receivedId}>Registreer ontvangst</button>
    </form>}
    {panel==='threshold'&&<form className="stock-card" onSubmit={e=>saveThreshold(e)}><h2>Minimumvoorraad</h2>
     <label>Product<select required value={thresholdId} onChange={e=>{setThresholdId(e.target.value);setMinimum(String(limits.get(e.target.value)??0))}}><option value="">Kies een product</option>{medicines.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
     <label>Waarschuw vanaf<input required type="number" min="0" step="1" value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>
     <button disabled={busy||!thresholdId}>Bewaar grens</button>
    </form>}
    {panel==='product'&&<form className="stock-card" onSubmit={e=>createProduct(e)}><h2>Nieuw product</h2>
     <label>Naam<input required value={newName} onChange={e=>setNewName(e.target.value)}/></label>
     <label>Werkzame stof<input value={newSubstance} onChange={e=>setNewSubstance(e.target.value)}/></label>
     <label>Categorie<input value={newCategory} onChange={e=>setNewCategory(e.target.value)}/></label>
     <button disabled={busy||!newName.trim()}>Product toevoegen</button>
    </form>}

 </div></div>}
 </section>
}
function StockProductRow({item,expanded,onExpand,format,today,soonDate,minimum,onUse,onReceive,onMinimum}:{item:Stock&{lots:Batch[];med?:Medicine;expiredQty:number;usable:number;soon:boolean;unknown:boolean};expanded:boolean;onExpand:()=>void;format:(d:string|null)=>string;today:string;soonDate:string;minimum?:number;onUse:(id:string,a:'use'|'dispose')=>void;onReceive:()=>void;onMinimum:()=>void}){
 const low=minimum!==undefined&&item.usable<=minimum
 return <><tr><td><button className="stock-name" aria-expanded={expanded} onClick={onExpand}>{expanded?'▾':'▸'} {item.name}</button><small>{item.med?.active_substance||item.med?.form||''}</small></td><td>{item.med?.category||'—'}</td><td><b>{item.current_stock}</b></td><td><b>{item.usable}</b>{item.expiredQty>0&&<small className="stock-danger-text">{item.expiredQty} expired</small>}</td><td>{format(item.next_expiry_date)}</td><td><div className="stock-tags">{item.expiredQty>0&&<span className="stock-tag danger">Expired</span>}{item.soon&&<span className="stock-tag amber">Expiring</span>}{low&&<span className="stock-tag amber">Low</span>}{item.unknown&&<span className="stock-tag">Unknown expiry</span>}{item.usable<=0&&<span className="stock-tag">Empty</span>}{!item.expiredQty&&!item.soon&&!low&&!item.unknown&&item.usable>0&&<span className="stock-tag">OK</span>}</div></td><td><div className="stock-row-actions"><button onClick={onExpand}>Lots ({item.lots.length})</button><button onClick={onReceive}>+ Delivery</button><button onClick={onMinimum}>Min.</button></div></td></tr>
 {expanded&&<tr className="stock-batch-row"><td colSpan={7}><div className="stock-batch-list">{item.lots.length?item.lots.map(b=><div key={b.id} className="stock-batch"><div><b>Lot {b.lot_number||'Unknown'}</b><small>Expiry {format(b.expiry_date)} · {b.stock_source||'Stock'}</small></div><strong>{b.remaining_quantity} units</strong><span className={'stock-tag '+(b.expiry_date&&b.expiry_date<today?'danger':b.expiry_date&&b.expiry_date<=soonDate?'amber':'')}>{!b.expiry_date?'Unknown expiry':b.expiry_date<today?'Expired':b.expiry_date<=soonDate?'Expiring':'OK'}</span><div className="stock-row-actions"><button disabled={!!b.expiry_date&&b.expiry_date<today} onClick={()=>onUse(b.id,'use')}>Use</button><button onClick={()=>onUse(b.id,'dispose')}>Dispose</button></div></div>):<p>No batches with stock.</p>}</div></td></tr>}</>
}
