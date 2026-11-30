import {supabase} from '@/app/lib/supabaseClient'
export async function sendHorseIdAfterMove(requestId:string):Promise<string>{
 try{
 const {data}=await supabase.auth.getSession();const token=data.session?.access_token
 if(!token)return ' | HorseID: login missing; report not sent.'
 const response=await fetch('/api/horseid-report',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({requestId})})
 const result=await response.json()
 if(!response.ok)return ' | HorseID report not sent: '+(result.error||'unknown error')
 return result.sent?' | HorseID test email accepted for delivery.'+(result.warning?' '+result.warning:''):''
 }catch{return ' | HorseID report not sent: connection failed.'}
}
