import {createClient} from '@supabase/supabase-js'
import {report,recipient,establishments,type Movement} from '@/app/lib/horseidReport'
export const runtime='nodejs'
export async function POST(req:Request){
 try{
 const auth=req.headers.get('authorization');if(!auth?.startsWith('Bearer '))return Response.json({error:'Login required'},{status:401})
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL||'https://rqcjcikemgcqcgxltjfe.supabase.co',process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||'sb_publishable_SpkBPN3KoZRtGDSn11MfBw_jysgfMj-',{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}})
 const {data:profile,error:profileError}=await db.rpc('optimus_task_my_profile')
 if(profileError||!profile?.active||profile.role!=='admin')return Response.json({error:'Administrator required'},{status:403})
 const body=await req.json();const requestId=body.requestId
 if(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))return Response.json({error:'Invalid movement request'},{status:400})
 const {data:rows,error:rowError}=await db.from('optimus_horseid_outbox').select('id,horse_name,chip_number,from_establishment,to_establishment,movement_at,movement_key,email_sent_at').like('movement_key',requestId+':%').order('id')
 if(rowError)throw new Error(rowError.message)
 const moves=(rows||[]).filter(x=>!x.email_sent_at) as Movement[]
 if(!moves.length)return Response.json({sent:false,reason:(rows||[]).length?'already_sent':'same_establishment'})
 const ids=moves.map(x=>x.id)
 async function failure(message:string){await db.from('optimus_horseid_outbox').update({email_error:message}).in('id',ids);return Response.json({error:message},{status:502})}
 if(moves.some(x=>!establishments.some(e=>e===x.from_establishment)||!establishments.some(e=>e===x.to_establishment)||x.from_establishment===x.to_establishment))return failure('Invalid HorseID establishment mapping')
 const [h,a,s]=await Promise.all([db.from('horses').select('id,name').eq('active',true),db.from('horse_current_places_v2').select('horse_id,site_id').eq('horse_active',true),db.from('sites').select('id,horseid_establishment').eq('active',true)])
 const err=h.error||a.error||s.error;if(err)return failure(err.message)
 const draft=report(moves,h.data||[],a.data||[],s.data||[])
 const apiKey=process.env.RESEND_API_KEY;if(!apiKey)return failure('RESEND_API_KEY missing')
 let result:Response
 try{result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'horseid-test-'+requestId},body:JSON.stringify({from:process.env.HORSEID_EMAIL_FROM||'Optimus Manager <horseid@horse-bidder.be>',to:[recipient],subject:draft.subject,html:draft.html}),signal:AbortSignal.timeout(15000)})}catch{return failure('Resend connection failed')}
 if(!result.ok)return failure('Resend rejected the email ('+result.status+'). Check the sending domain and API key.')
 const sent=await result.json()
 const {error:saveError}=await db.from('optimus_horseid_outbox').update({email_sent_at:new Date().toISOString(),email_provider_id:sent.id,email_error:null,status:'reviewed'}).in('id',ids)
 if(saveError)return Response.json({sent:true,warning:'Email accepted, but delivery history could not be updated',recipient})
 return Response.json({sent:true,recipient})
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Report failed'},{status:500})}
}
