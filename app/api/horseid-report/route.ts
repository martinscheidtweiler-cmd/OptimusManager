import {createClient} from '@supabase/supabase-js'
import {report,recipient,establishments,type Movement} from '@/app/lib/horseidReport'
import {createHash} from 'node:crypto'
export const runtime='nodejs'
export async function POST(req:Request){
 try{
 const auth=req.headers.get('authorization');if(!auth?.startsWith('Bearer '))return Response.json({error:'Login required'},{status:401})
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 if(!url||!key)return Response.json({error:'Supabase configuration missing'},{status:503})
 const db=createClient(url,key,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}})
 const {data:profile,error:profileError}=await db.rpc('optimus_task_my_profile')
 if(profileError||!profile?.active||profile.role!=='admin')return Response.json({error:'Administrator required'},{status:403})
 const body=await req.json();const ids=Array.isArray(body.ids)?[...new Set<string>(body.ids.filter((id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id)))].sort():[]
 if(ids.length>300)return Response.json({error:'Too many movements'},{status:400})
 const [h,a,s,m]=await Promise.all([db.from('horses').select('id,name').eq('active',true),db.from('horse_current_places_v2').select('horse_id,site_id').eq('horse_active',true),db.from('sites').select('id,horseid_establishment').eq('active',true),ids.length?db.from('optimus_horseid_outbox').select('id,horse_name,chip_number,from_establishment,to_establishment,movement_at,movement_key').in('id',ids).eq('status','draft'):Promise.resolve({data:[],error:null})])
 const err=h.error||a.error||s.error||m.error;if(err)throw new Error(err.message)
 const moves=(m.data||[]) as Movement[]
 if(moves.length!==ids.length||moves.some(x=>!establishments.some(e=>e===x.from_establishment)||!establishments.some(e=>e===x.to_establishment)||x.from_establishment===x.to_establishment))return Response.json({error:'Selected movements are no longer valid'},{status:409})
 const draft=report(moves,h.data||[],a.data||[],s.data||[])
 const fingerprint=createHash('sha256').update(JSON.stringify({ids,moves,horseRows:(h.data||[]).slice().sort((x,y)=>x.id.localeCompare(y.id)),places:(a.data||[]).slice().sort((x,y)=>x.horse_id.localeCompare(y.horse_id)),sites:(s.data||[]).slice().sort((x,y)=>x.id.localeCompare(y.id))})).digest('hex')
 if(body.action!=='send')return Response.json({...draft,fingerprint})
 if(body.approved!==true||body.fingerprint!==fingerprint)return Response.json({error:'Report changed; preview and approve again.'},{status:409})
 const apiKey=process.env.RESEND_API_KEY;if(!apiKey)return Response.json({error:'RESEND_API_KEY missing'},{status:503})
 const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'horseid-test-'+fingerprint},body:JSON.stringify({from:process.env.HORSEID_EMAIL_FROM||'Optimus Manager <horseid@horse-bidder.be>',to:[recipient],subject:draft.subject,html:draft.html})})
 if(!result.ok)return Response.json({error:'Resend rejected the email ('+result.status+'). Check the sending domain and API key.'},{status:502})
 const sent=await result.json()
 return Response.json({sent:true,id:sent.id,recipient})
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Report failed'},{status:500})}
}
