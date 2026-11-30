import {NextRequest} from 'next/server'
export async function GET(req:NextRequest){
 const p=req.nextUrl.searchParams
 const z=Number(p.get('z')),x=Number(p.get('x')),y=Number(p.get('y'))
 if(!['z','x','y'].every(k=>/^\d+$/.test(p.get(k)||''))||![z,x,y].every(Number.isInteger)||z<0||z>21||x<0||y<0||x>=2**z||y>=2**z)return new Response('Invalid tile',{status:400})
 const url='https://geo.api.vlaanderen.be/OMWRGBMRVL/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=omwrgbmrvl&STYLE=&FORMAT=image/png&TILEMATRIXSET=GoogleMapsVL&TILEMATRIX='+z+'&TILEROW='+y+'&TILECOL='+x
 try{
 const r=await fetch(url,{signal:AbortSignal.timeout(15000)})
 const type=r.headers.get('content-type')||''
 if(!r.ok||!type.startsWith('image/'))return new Response('Tile unavailable',{status:502,headers:{'Cache-Control':'no-store'}})
 return new Response(await r.arrayBuffer(),{headers:{'Content-Type':type,'Cache-Control':'public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400'}})
 }catch{return new Response('Tile unavailable',{status:503,headers:{'Cache-Control':'no-store'}})}
}
