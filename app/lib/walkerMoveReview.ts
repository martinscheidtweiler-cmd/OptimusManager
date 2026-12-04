import {supabase} from './supabaseClient'
type Decision={id:string;name:string;enabled:boolean;big_box:boolean;suggested:boolean}
export async function reviewWalkerMove(ids:string[],destination:string):Promise<Record<string,boolean>>{
 const r=await supabase.rpc('walker_move_review',{p_horse_ids:ids,p_destination_unit:destination})
 if(r.error)throw Error(r.error.message)
 const rows=(r.data||[]) as Decision[]
 if(!rows.length)return {}
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement('dialog')
  dialog.setAttribute('aria-label','Walker planning after move')
  Object.assign(dialog.style,{width:'min(600px,94vw)',maxHeight:'85vh',overflow:'auto',border:'1px solid #ddd',borderRadius:'12px',padding:'20px',background:'#fff',color:'#191a1c',font:'14px Arial,sans-serif',zIndex:'9999'})
  const title=document.createElement('h2');title.textContent='Walker planning after move';title.style.margin='0 0 10px';dialog.appendChild(title)
  const desc=document.createElement('p');desc.textContent='Should these horses stay on the daily walker planning after moving? Big Box horses are excluded.';dialog.appendChild(desc)
  const selects:Record<string,HTMLSelectElement>={}
  for(const row of rows){const line=document.createElement('label');Object.assign(line.style,{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'12px',padding:'10px 0',borderBottom:'1px solid #eee'});const name=document.createElement('strong');name.textContent=row.name;line.appendChild(name);const select=document.createElement('select');select.setAttribute('aria-label',row.name+' walker decision');Object.assign(select.style,{maxWidth:'220px',padding:'8px',border:'1px solid #ccc',borderRadius:'6px',background:'white',color:'#222'});for(const [v,t] of [['','Choose…'],['yes','Yes – daily walker'],['no','No – remove / exclude']]){const o=document.createElement('option');o.value=v;o.textContent=t;select.appendChild(o)}select.value=row.big_box?'no':'';select.disabled=row.big_box;selects[row.id]=select;line.appendChild(select);dialog.appendChild(line)}
  const footer=document.createElement('div');Object.assign(footer.style,{display:'flex',gap:'8px',flexWrap:'wrap',justifyContent:'flex-end',marginTop:'16px'});const all=document.createElement('button');all.textContent='Use suggested choices';all.type='button';all.onclick=()=>{for(const r of rows)selects[r.id].value=r.big_box?'no':r.suggested?'yes':'no'};footer.appendChild(all)
  const cancel=document.createElement('button');cancel.textContent='Cancel move';cancel.type='button';const go=document.createElement('button');go.textContent='Confirm move';go.type='button';Object.assign(go.style,{background:'#191a1c',color:'#fff'});for(const b of [all,cancel,go])Object.assign(b.style,{padding:'9px 13px',border:'1px solid #bbb',borderRadius:'6px',cursor:'pointer'})
  footer.appendChild(cancel);footer.appendChild(go);dialog.appendChild(footer);const error=document.createElement('p');error.setAttribute('role','alert');error.style.color='#b42328';dialog.appendChild(error)
  function close(){dialog.close();dialog.remove()}
  function abort(){close();reject(Error('Move cancelled'))}
  cancel.onclick=abort;dialog.addEventListener('cancel',e=>{e.preventDefault();abort()})
  go.onclick=()=>{const result:Record<string,boolean>={};for(const row of rows){const s=selects[row.id];if(!s.value){error.textContent='Choose a walker decision for each horse.';s.focus();return}result[row.id]=s.value==='yes'}close();resolve(result)}
  document.body.appendChild(dialog);dialog.showModal()
 })
}
