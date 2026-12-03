import {supabase} from '@/app/lib/supabaseClient'
export async function openMedicalFile(bucket:string,stored:string){
 const marker='/storage/v1/object/public/'+bucket+'/'
 const signedMarker='/storage/v1/object/sign/'+bucket+'/'
 let path=stored
 if(stored.startsWith('http')){
  const own=supabase.storage.from(bucket).getPublicUrl('test').data.publicUrl
  const url=new URL(stored),origin=new URL(own).origin
  if(url.origin!==origin||(!url.pathname.includes(marker)&&!url.pathname.includes(signedMarker))){
   if(url.protocol!=='https:')throw Error('Invalid document link')
   window.open(url.href,'_blank','noopener,noreferrer');return
  }
  path=decodeURIComponent(url.pathname.split(url.pathname.includes(marker)?marker:signedMarker)[1])
 }
 const {data,error}=await supabase.storage.from(bucket).createSignedUrl(path,120)
 if(error||!data?.signedUrl)throw Error(error?.message||'Document unavailable')
 window.open(data.signedUrl,'_blank','noopener,noreferrer')
}
