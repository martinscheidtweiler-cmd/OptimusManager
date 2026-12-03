'use client'

import { useEffect, useMemo, useState, useRef } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { openMedicalFile } from './secureMedicalFile'
import { useLocale } from '../LanguageProvider'
import styles from './XraysTab.module.css'
import SurgeryRegister from './SurgeryRegister'

type XrayType = 'general' | '2yo' | '6yo' | 'mri' | 'ultrasound' | 'ct' | 'other'

type Horse = {
  id: string
  name: string
  horse_number: string | null
  registered_name: string | null
  active: boolean | null
  horse_type: string | null
  birth_date: string | null
  profile_photo_path:string|null
  stable_location:string|null
  moved_to_location:string|null
  moved_to_detail:string|null
  box_number:string|null
  sire_name:string|null
  dam_name:string|null
  registered_sex:string|null
  stable_status:string|null
}

type XrayRecord = {
  id: string
  horse_id: string
  xray_type: XrayType | null
  xray_url: string | null
  report_url: string | null
  note: string | null
  taken_on: string | null
  recheck_on: string | null
  created_at: string
  needs_surgery: boolean | null
  surgery_done: boolean | null
}

type Props = {
  onBack: () => void
  onNavigate?: (tab:string,horseId:string)=>void
}

function todayISO() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

function errorMessage(err: unknown) {
  if (err instanceof Error) return err.message
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message?: unknown }).message)
  }
  return String(err)
}

export default function XraysTab({ onNavigate }: Props) {
  useLocale()

  const [horses, setHorses] = useState<Horse[]>([])
  const [records, setRecords] = useState<XrayRecord[]>([])
  const [selectedHorseId, setSelectedHorseId] = useState('')
  const [search, setSearch] = useState('')

  const [takenOn, setTakenOn] = useState(todayISO())
  const [recheckOn, setRecheckOn] = useState('')
  const [xrayType, setXrayType] = useState<XrayType>('general')
  const [note, setNote] = useState('')
  const [needsSurgery, setNeedsSurgery] = useState(false)

  const [xrayFile, setXrayFile] = useState<File | null>(null)
  const [reportFile, setReportFile] = useState<File | null>(null)

  const [xrayLink, setXrayLink] = useState('')
  const [reportLink, setReportLink] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [recordId,setRecordId]=useState('')
  const [typeFilter,setTypeFilter]=useState('all'),[statusFilter,setStatusFilter]=useState('all'),[horseFilter,setHorseFilter]=useState('records')
  const [innerTab,setInnerTab]=useState('Imaging'),[preview,setPreview]=useState<{url:string;kind:string}|null>(null),[portrait,setPortrait]=useState(''),[thumbs,setThumbs]=useState<Record<string,string>>({})
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[surgeryCount,setSurgeryCount]=useState<number|null>(null)
  const formRef=useRef<HTMLElement|null>(null)
  const [dragging,setDragging]=useState(false),[editingId,setEditingId]=useState('')


  const loadData = async () => {
    setLoading(true)

    try {
      const [{ data: horsesData, error: horsesError }, { data: recordsData, error: recordsError }] =
        await Promise.all([
          supabase
            .from('horses')
            .select('id, name, horse_number, registered_name, active, horse_type, birth_date, profile_photo_path, stable_location, moved_to_location, moved_to_detail, box_number, sire_name, dam_name, registered_sex, stable_status')
                        .order('name', { ascending: true }),

          supabase
            .from('horse_xray_records')
            .select(
              'id, horse_id, xray_type, xray_url, report_url, note, taken_on, recheck_on, created_at, needs_surgery, surgery_done'
            )
            .order('created_at', { ascending: false }),
        ])

      if (horsesError) throw horsesError
      if (recordsError) throw recordsError

      setHorses((horsesData || []) as Horse[])
      setRecords((recordsData || []) as XrayRecord[])
      const count=await supabase.from('horse_surgery_records').select('id',{count:'exact',head:true}).neq('status','cancelled');setSurgeryCount(count.error?null:count.count)
    } catch (err) {
      console.error('XRAY LOAD ERROR:', err)
      setError(`Could not load records: ${errorMessage(err)}`)
      setHorses([])
      setRecords([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadData() }, [])

  const getHorseDisplayName = (horse: Horse) => horse.registered_name?.trim() || horse.name || 'Unnamed horse'

  const filteredHorses = useMemo(() => {
    const query = search.trim().toLowerCase()
    return horses
      .filter((horse) => [horse.registered_name, horse.name, horse.horse_number,horse.sire_name,horse.dam_name].some((value) => (value || '').toLowerCase().includes(query)))
      .filter(horse=>horseFilter==='all'||query||records.some(r=>r.horse_id===horse.id))
      .sort((a, b) => {
        const priority = (horse: Horse) => records.some((record) => record.horse_id === horse.id && record.needs_surgery && !record.surgery_done) ? 3 : records.some((record) => record.horse_id === horse.id) ? 2 : 0
        return priority(b) - priority(a) || getHorseDisplayName(a).localeCompare(getHorseDisplayName(b))
      })
  }, [horses, records, search,horseFilter])

  const selectedHorse = useMemo(() => {
    return filteredHorses.find((horse) => horse.id === selectedHorseId) || filteredHorses[0] || null
  }, [filteredHorses, selectedHorseId])

  const selectedRecords = useMemo(() => {
    return records.filter(record=>record.horse_id===selectedHorse?.id).sort((a,b)=>(b.taken_on||b.created_at).localeCompare(a.taken_on||a.created_at))
  },[records,selectedHorse?.id])

  const getAge = (horse: Horse) => {
    if (!horse.birth_date) return null

    const today = new Date()
    const birth = new Date(horse.birth_date)

    if (Number.isNaN(birth.getTime())) return null

    let age = today.getFullYear() - birth.getFullYear()
    const monthDiff = today.getMonth() - birth.getMonth()

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--
    }

    return age
  }

  const getAgeXrayAlert = (horse: Horse) => {
    const age = getAge(horse)
    if (age === null) return null

    const horseRecords = records.filter((record) => record.horse_id === horse.id)
    const has2yo = horseRecords.some((record) => record.xray_type === '2yo')
    const has6yo = horseRecords.some((record) => record.xray_type === '6yo')

    if (age >= 6 && !has6yo) return '6yo'
    if (age >= 2 && !has2yo) return '2yo'

    return null
  }

  const horseNeedsSurgery = (horseId: string) => {
    return records.some(
      (record) =>
        record.horse_id === horseId &&
        record.needs_surgery === true &&
        record.surgery_done !== true
    )
  }

  const horseNeedsRecheck = (horseId: string) => {
    return records.some((record) => {
      if (record.horse_id !== horseId || !record.recheck_on) return false

      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const recheck = new Date(record.recheck_on)
      recheck.setHours(0, 0, 0, 0)

      return recheck <= today
    })
  }

  const uploadFile = async (file: File, horseId: string, type: 'xray' | 'report') => {
    if(file.size>50*1024*1024)throw Error('Maximum file size is 50 MB.');
    const ext = file.name.split('.').pop()?.toLowerCase() || 'file'
    const cleanName =
      file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[^a-zA-Z0-9-_]/g, '-')
        .replace(/-+/g, '-')
        .toLowerCase() || 'file'

    const path = `${horseId}/${type}-${crypto.randomUUID()}-${cleanName}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('horse-xrays')
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined,
      })

    if (uploadError) {
      console.error('XRAY UPLOAD ERROR:', uploadError)
      throw new Error(`Could not upload ${type}: ${uploadError.message}`)
    }

    const { data } = supabase.storage.from('horse-xrays').getPublicUrl(path)

    if (!data.publicUrl) {
      throw new Error(`No public URL was returned for ${type}.`)
    }

    return data.publicUrl
  }

  const saveRecord = async () => {
    if (!selectedHorse) {
      alert('Choose a horse first.')
      return
    }

    if (!takenOn) {
      alert('Choose an Examination date.')
      return
    }

    if (
      !editingId && !xrayLink.trim() &&
      !reportLink.trim() &&
      !xrayFile &&
      !reportFile &&
      !note.trim() &&
      !needsSurgery &&
      !recheckOn
    ) {
      alert('Voeg minstens een link, bestand, opmerking, surgery of recheck toe.')
      return
    }

    setSaving(true)

    try {
      let xrayUrl: string | null = editingId?records.find(r=>r.id===editingId)?.xray_url||null:null
      let reportUrl: string | null = editingId?records.find(r=>r.id===editingId)?.report_url||null:null
      if([xrayLink,reportLink].some(s=>s.trim()&&!s.trim().startsWith('https://')))throw Error('Use HTTPS links only.');

      if (xrayLink.trim()) {
        xrayUrl = xrayLink.trim()
      } else if (xrayFile) {
        xrayUrl = await uploadFile(xrayFile, selectedHorse.id, 'xray')
      }

      if (reportLink.trim()) {
        reportUrl = reportLink.trim()
      } else if (reportFile) {
        reportUrl = await uploadFile(reportFile, selectedHorse.id, 'report')
      }

      const payload = {
        horse_id: selectedHorse.id,
        xray_type: xrayType,
        xray_url: xrayUrl,
        report_url: reportUrl,
        note: note.trim() || null,
        taken_on: takenOn || null,
        recheck_on: recheckOn || null,
        needs_surgery: needsSurgery,
        surgery_done: editingId?records.find(r=>r.id===editingId)?.surgery_done||false:false,
      }


      const { error } = editingId?await supabase.from('horse_xray_records').update(payload).eq('id',editingId).eq('horse_id',selectedHorse.id):await supabase.from('horse_xray_records').insert(payload)

      if (error) {
        console.error('XRAY INSERT ERROR:', error)
        throw new Error(error.message)
      }

      setEditingId('');setNotice('Imaging record saved.');setError('');setXrayFile(null)
      setReportFile(null)
      setXrayLink('')
      setReportLink('')
      setNote('')
      setTakenOn(todayISO())
      setRecheckOn('')
      setXrayType('general')
      setNeedsSurgery(false)

      const xrayInput = document.getElementById('xray-file') as HTMLInputElement | null
      const reportInput = document.getElementById('report-file') as HTMLInputElement | null

      if (xrayInput) xrayInput.value = ''
      if (reportInput) reportInput.value = ''

      await loadData()
    } catch (err) {
      console.error('XRAY SAVE ERROR:', err)
      setError(`Could not save: ${errorMessage(err)}`)
    } finally {
      setSaving(false)
    }
  }

  const toggleSurgeryDone = async (record: XrayRecord) => {
    const { error } = await supabase
      .from('horse_xray_records')
      .update({ surgery_done: !record.surgery_done })
      .eq('id', record.id)

    if (error) {
      console.error('XRAY SURGERY UPDATE ERROR:', error)
      alert(`Could not update: ${error.message}`)
      return
    }

    await loadData()
  }

  const deleteRecord = async (id: string) => {
    if (!confirm('Delete this X-ray record?')) return

    const { error } = await supabase.from('horse_xray_records').delete().eq('id', id)

    if (error) {
      console.error('XRAY DELETE ERROR:', error)
      alert(`Could not delete: ${error.message}`)
      return
    }

    await loadData()
  }

  const formatDate = (value: string | null) => {
    if (!value) return '—'

    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return '—'

    return date.toLocaleDateString(typeof document === 'undefined' ? 'en-GB' : document.documentElement.lang || 'en-GB')
  }

  const formatXrayType = (type: XrayType | null) => {
    if (type === 'mri') return 'MRI'
    if (type === 'ultrasound') return 'Ultrasound'
    if (type === 'ct') return 'CT'
    if (type === 'other') return 'Other imaging'
    if (type === '2yo') return '2Y X-ray'
    if (type === '6yo') return '6Y X-ray'
    return 'General X-ray'
  }


  const statusOf=(r:XrayRecord)=>r.needs_surgery&&!r.surgery_done?'Surgery needed':r.recheck_on?'Follow-up':'No open action'
  const filteredRecords=selectedRecords.filter(r=>(typeFilter==='all'||(r.xray_type||'general')===typeFilter)&&(statusFilter==='all'||statusOf(r)===statusFilter)&&(innerTab!=='Follow-up'||statusOf(r)!=='No open action'))
  const selectedRecord=filteredRecords.find(r=>r.id===recordId)||filteredRecords[0]
  const selectedPath=selectedRecord?.xray_url||selectedRecord?.report_url||null
  useEffect(()=>{let valid=true;setPortrait('');if(selectedHorse?.profile_photo_path)void supabase.storage.from('optimus-horse-photos').createSignedUrl(selectedHorse.profile_photo_path,3600).then(r=>{if(valid)setPortrait(r.data?.signedUrl||'')});return()=>{valid=false}},[selectedHorse?.profile_photo_path])
  useEffect(()=>{let valid=true;const list=filteredHorses.slice(0,40).filter(h=>h.profile_photo_path);if(list.length)void supabase.storage.from('optimus-horse-photos').createSignedUrls(list.map(h=>h.profile_photo_path!),3600).then(r=>{if(valid&&r.data)setThumbs(Object.fromEntries(r.data.filter(x=>x.signedUrl).map(x=>[x.path||'',x.signedUrl||''])))});return()=>{valid=false}},[filteredHorses])
  useEffect(()=>{let valid=true;setPreview(null);if(!selectedPath)return;void (async()=>{try{let path=selectedPath;const marker='/storage/v1/object/public/horse-xrays/';if(path.startsWith('http')){const u=new URL(path),own=new URL(supabase.storage.from('horse-xrays').getPublicUrl('test').data.publicUrl);if(u.origin!==own.origin||!u.pathname.includes(marker))return;path=decodeURIComponent(u.pathname.split(marker)[1])}const kind=/\.(jpe?g|png|webp|gif|bmp)$/i.test(path)?'image':/\.pdf$/i.test(path)?'pdf':'';if(!kind)return;const r=await supabase.storage.from('horse-xrays').createSignedUrl(path,600);if(valid&&r.data?.signedUrl)setPreview({url:r.data.signedUrl,kind})}catch{} })();return()=>{valid=false}},[selectedPath])
  function chooseHorse(id:string){if(saving)return;setSelectedHorseId(id);setRecordId('');setInnerTab('Imaging');setEditingId('');setXrayFile(null);setReportFile(null);setXrayLink('');setReportLink('');setNote('');setNeedsSurgery(false);setRecheckOn('');setTakenOn(todayISO());setXrayType('general')}
  function editRecord(r:XrayRecord){setEditingId(r.id);setXrayType(r.xray_type||'general');setTakenOn(r.taken_on||todayISO());setRecheckOn(r.recheck_on||'');setNote(r.note||'');setNeedsSurgery(!!r.needs_surgery);setXrayFile(null);setReportFile(null);setXrayLink('');setReportLink('');formRef.current?.scrollIntoView({behavior:'smooth',block:'center'})}
  function openFile(url:string){void openMedicalFile('horse-xrays',url).catch(e=>setError(errorMessage(e)))}
  const followupCount=records.filter(r=>statusOf(r)!=='No open action').length
  const metrics=[{kind:'image',label:'Imaging records',count:records.filter(r=>r.xray_url).length,filter:'all'},{kind:'file',label:'Reports',count:records.filter(r=>r.report_url).length,filter:'all'},{kind:'surgery',label:'Surgeries',count:surgeryCount,filter:'surgery'},{kind:'heart',label:'Follow-up needed',count:followupCount,filter:'follow'},{kind:'check',label:'No open action',count:records.length-followupCount,filter:'No open action'}]
  return <section className={styles.dx}>
    {error&&<div className={styles.dxError} role="alert">{error}</div>}{notice&&<div className={styles.dxNotice}>{notice}</div>}
    <div className={styles.dxMetrics}>{metrics.map(m=><button type="button" className={styles.dxMetric+' '+(m.kind==='heart'?styles.dxRed:m.kind==='check'?styles.dxGreen:'')} key={m.kind} onClick={()=>{if(m.filter==='surgery'){onNavigate?.('Surgery',selectedHorse?.id||'');return}if(m.filter==='follow'){setInnerTab('Follow-up');setStatusFilter('all');return}setInnerTab('Imaging');setStatusFilter(m.filter)}}><DxIcon kind={m.kind}/><div><strong>{loading?'—':m.count??'—'}</strong><span>{m.label}</span></div></button>)}</div>
    <div className={styles.dxLayout}>
      <aside className={styles.dxSidebar}>
        <div className={styles.dxSearch}><DxIcon kind="search"/><input disabled={saving} placeholder="Search horse, number or pedigree…" value={search} onChange={e=>{setSearch(e.target.value);setEditingId('');setXrayFile(null);setReportFile(null);setNote('');setXrayLink('');setReportLink('')}}/></div>
        <div className={styles.dxListHeading}><span>HORSES WITH IMAGING</span><select aria-label="Horse list" value={horseFilter} disabled={saving} onChange={e=>{setHorseFilter(e.target.value);setEditingId('');setXrayFile(null);setReportFile(null);setNote('')}}><option value="records">With records</option><option value="all">All horses</option></select></div>
        <div className={styles.dxHorseList}>{filteredHorses.map(h=>{const count=records.filter(r=>r.horse_id===h.id).length;const age=getAge(h);return <button key={h.id} type="button" className={styles.dxHorse+' '+(selectedHorse?.id===h.id?styles.dxSelected:'')} disabled={saving} onClick={()=>chooseHorse(h.id)}><span className={styles.dxAvatar}>{h.profile_photo_path&&thumbs[h.profile_photo_path]?<img src={thumbs[h.profile_photo_path]} alt=""/>:<DxIcon kind="horse"/>}</span><div><strong>{getHorseDisplayName(h)}</strong><small>{h.horse_number?'No. '+h.horse_number+' · ':''}{age!==null?age+'y · ':''}{count} records</small><span className={styles.dxFlags}>{horseNeedsSurgery(h.id)&&<b>Surgery</b>}{horseNeedsRecheck(h.id)&&<b>Recheck</b>}{getAgeXrayAlert(h)&&<b>{getAgeXrayAlert(h)==='2yo'?'2Y due':'6Y due'}</b>}</span></div><DxIcon kind="right"/></button>})}{!filteredHorses.length&&<p>{loading?'Loading horses…':'No matching horses'}</p>}</div>
      </aside>
      <main className={styles.dxMain}>{selectedHorse?<><header className={styles.dxProfile}><div className={styles.dxPortrait}>{portrait?<img src={portrait} alt={getHorseDisplayName(selectedHorse)}/>:<><DxIcon kind="horse"/><small>No photo</small></>}</div><div className={styles.dxIdentity}><h2>{getHorseDisplayName(selectedHorse)}</h2><div className={styles.dxFacts}><b>No. {selectedHorse.horse_number||'—'}</b><span>{selectedHorse.horse_type||'Horse'}</span><span>{selectedHorse.registered_sex||''}</span><span className={styles.dxPill+' '+(selectedHorse.active===false?styles.dxNeutral:selectedHorse.stable_status==='away'?styles.dxAmber:styles.dxGreen)}>{selectedHorse.active===false?'Inactive':selectedHorse.stable_status==='away'?'Away':'Active'}</span></div><div className={styles.dxFacts}><span><DxIcon kind="calendar"/> {formatDate(selectedHorse.birth_date)} {getAge(selectedHorse)!==null?'('+getAge(selectedHorse)+'y)':''}</span><span><DxIcon kind="pin"/> {[selectedHorse.moved_to_location||selectedHorse.stable_location,selectedHorse.moved_to_location?selectedHorse.moved_to_detail:selectedHorse.box_number?'Box '+selectedHorse.box_number:null].filter(Boolean).join(' · ')||'—'}</span><span><DxIcon kind="tree"/> {selectedHorse.sire_name||'—'} × {selectedHorse.dam_name||'—'}</span></div></div><button onClick={()=>onNavigate?.('Medical history',selectedHorse.id)}>Medical profile →</button></header>
      <nav className={styles.dxTabs}>{[['Imaging','image'],['Surgery','surgery'],['Treatments','pill'],['Laboratory','lab'],['Follow-up','calendar']].map(([label,icon])=><button key={label} className={innerTab===label?styles.dxTabActive:''} onClick={()=>setInnerTab(label)}><DxIcon kind={icon}/>{label==='Imaging'?'X-rays & reports':label}</button>)}</nav>
      {innerTab==='Surgery'?<SurgeryRegister horses={horses.map(h=>({...h,active:h.active!==false}))} horseId={selectedHorse.id} onChanged={()=>void loadData()}/>:innerTab==='Treatments'||innerTab==='Laboratory'?<HorseRelatedRecords horseId={selectedHorse.id} tab={innerTab} onNavigate={onNavigate}/>:<><div className={styles.dxSectionHead}><h3><DxIcon kind="image"/> {innerTab==='Follow-up'?'Follow-up':'X-rays & reports'}</h3><div><select aria-label="Imaging type" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="all">All types</option>{(['general','2yo','6yo','mri','ultrasound','ct','other'] as XrayType[]).map(t=><option key={t} value={t}>{formatXrayType(t)}</option>)}</select><select aria-label="Status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All status</option>{['Surgery needed','Follow-up','No open action'].map(t=><option key={t}>{t}</option>)}</select><button className={styles.dxPrimary} onClick={()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'center'})}>+ Add record</button></div></div>
      <div className={styles.dxHistoryGrid}><div className={styles.dxTimeline}>{filteredRecords.map(r=><article key={r.id} className={styles.dxTimelineRow+' '+(selectedRecord?.id===r.id?styles.dxSelected:'')}><span className={styles.dxDot+' '+(statusOf(r)==='No open action'?styles.dxDotGreen:styles.dxDotAmber)}/><button className={styles.dxRecordButton} onClick={()=>setRecordId(r.id)}><time>{formatDate(r.taken_on)}</time><div><strong>{formatXrayType(r.xray_type)}</strong><small>{r.note||'No findings recorded'}</small>{r.recheck_on&&<small>Recheck: {formatDate(r.recheck_on)}</small>}</div><div className={styles.dxRecordStatus}><span className={styles.dxPill+' '+(statusOf(r)==='No open action'?styles.dxGreen:styles.dxAmber)}>{statusOf(r)}</span><small>{r.xray_url?'Images ':''}{r.report_url?'Report':''}</small></div><DxIcon kind="right"/></button></article>)}{!filteredRecords.length&&<div className={styles.dxEmpty}>No matching imaging records.</div>}</div>
      <div className={styles.dxViewer}>{selectedRecord?<><div className={styles.dxPreview}>{preview?.kind==='image'?<button onClick={()=>selectedPath&&openFile(selectedPath)}><img src={preview.url} alt="Medical image preview"/><span>Open full image ↗</span></button>:preview?.kind==='pdf'?<iframe title="Medical report preview" src={preview.url}/>:<div className={styles.dxEmpty}><DxIcon kind={selectedPath?'file':'image'}/><strong>{selectedPath?'File available':'No file attached'}</strong><small>{selectedPath?'Open the original file to view it.':'Upload an image or report below.'}</small></div>}</div><div className={styles.dxFileActions}>{selectedRecord.xray_url&&<button onClick={()=>openFile(selectedRecord.xray_url!)}><DxIcon kind="image"/> Images</button>}{selectedRecord.report_url&&<button onClick={()=>openFile(selectedRecord.report_url!)}><DxIcon kind="file"/> Report</button>}<button onClick={()=>editRecord(selectedRecord)}>Edit</button><button onClick={()=>void deleteRecord(selectedRecord.id)}>Delete</button></div>{selectedRecord.needs_surgery&&<div className={styles.dxSurgery}><span>{selectedRecord.surgery_done?'Surgery done':'Surgery needed'}</span><button onClick={()=>void toggleSurgeryDone(selectedRecord)}>{selectedRecord.surgery_done?'Mark not done':'Mark done'}</button></div>}</>:<div className={styles.dxEmpty}><DxIcon kind="image"/>Select or add a record</div>}</div></div></>}
      <section ref={formRef} className={styles.dxUpload}><div className={styles.dxDrop+' '+(dragging?styles.dxDragging:'')} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);const f=e.dataTransfer.files[0];if(f)setXrayFile(f)}}><DxIcon kind="upload"/><h3>{editingId?'Update imaging record':'Add new imaging or report'}</h3><p>Upload an image or PDF, or attach a link.</p><label className={styles.dxPrimary}>{xrayFile?xrayFile.name:'Select imaging file'}<input type="file" accept="image/*,.pdf" onChange={e=>setXrayFile(e.target.files?.[0]||null)}/></label><small>or drag and drop here</small><label className={styles.dxReportUpload}>{reportFile?reportFile.name:'Select report PDF or image'}<input type="file" accept="image/*,.pdf" onChange={e=>setReportFile(e.target.files?.[0]||null)}/></label><details><summary>Attach external links</summary><input type="url" placeholder="Imaging HTTPS link" value={xrayLink} onChange={e=>setXrayLink(e.target.value)}/><input type="url" placeholder="Report HTTPS link" value={reportLink} onChange={e=>setReportLink(e.target.value)}/></details></div><div className={styles.dxForm}><div className={styles.dxFormGrid}><label>Type<select value={xrayType} onChange={e=>setXrayType(e.target.value as XrayType)}>{(['general','2yo','6yo','mri','ultrasound','ct','other'] as XrayType[]).map(t=><option key={t} value={t}>{formatXrayType(t)}</option>)}</select></label><label>Examination date<input type="date" value={takenOn} onChange={e=>setTakenOn(e.target.value)}/></label><label>Recheck date<input type="date" value={recheckOn} onChange={e=>setRecheckOn(e.target.value)}/></label></div><label>Findings / anatomical region<textarea placeholder="Region, examination findings and follow-up…" value={note} onChange={e=>setNote(e.target.value)}/></label><div className={styles.dxSaveRow}><label><input type="checkbox" checked={needsSurgery} onChange={e=>setNeedsSurgery(e.target.checked)}/> Surgery or procedure needed</label>{editingId&&<button onClick={()=>chooseHorse(selectedHorse.id)}>Cancel edit</button>}<button className={styles.dxPrimary} disabled={saving} onClick={()=>void saveRecord()}>{saving?'Saving…':'Save record'}</button></div></div></section>
      </>:<div className={styles.dxEmpty}>Search and select a horse to add a record.</div>}</main>
    </div>
  </section>
}

function DxIcon({kind}:{kind:string}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind==='image'?<><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-5 4 4 4-6 4 5"/></>:kind==='file'?<path d="M5 2h10l4 4v16H5Z M14 2v5h5M8 11h8m-8 4h8m-8 4h5"/>:kind==='surgery'?<path d="m4 20 4-1L21 6l-3-3L5 16Z M14 7l3 3"/>:kind==='heart'?<path d="M12 21 3 12C-2 3 8 0 12 7c4-7 14-4 9 5Z M3 12h5l2-4 3 8 2-4h6"/>:kind==='check'?<><circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/></>:kind==='search'?<><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></>:kind==='right'?<path d="m9 5 7 7-7 7"/>:kind==='calendar'?<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></>:kind==='pin'?<><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2"/></>:kind==='tree'?<><rect x="9" y="2" width="6" height="5"/><path d="M12 7v5M5 16v-4h14v4"/><rect x="2" y="16" width="6" height="6"/><rect x="16" y="16" width="6" height="6"/></>:kind==='upload'?<path d="M5 17a6 6 0 1 1 1-12 7 7 0 0 1 13 3 5 5 0 0 1 0 10M12 22V10m-5 5 5-5 5 5"/>:kind==='lab'?<path d="M9 2h6m-5 0v7L4 20h16L14 9V2M7 15h10"/>:kind==='pill'?<><rect x="7" y="2" width="10" height="20" rx="5" transform="rotate(45 12 12)"/><path d="m8 8 8 8"/></>:<><path d="M5 21v-8l5-8V2l5 4 3-1 3 8-4 3-5-3-3 8H5Z"/><circle cx="15.5" cy="9" r=".7"/></>}</svg>}
function HorseRelatedRecords({horseId,tab,onNavigate}:{horseId:string;tab:string;onNavigate?:Props['onNavigate']}){const [rows,setRows]=useState<{id:string;title:string;detail:string;file?:string}[]>([]),[error,setError]=useState('');useEffect(()=>{let live=true;setRows([]);setError('');void(async()=>{if(tab==='Laboratory'){const r=await supabase.from('horse_lab_results').select('id,test_type,sample_taken_on,result_status,final_file_url,partial_file_url').eq('horse_id',horseId).order('sample_taken_on',{ascending:false});if(!live)return;if(r.error)setError(r.error.message);else setRows((r.data||[]).map(x=>({id:x.id,title:x.test_type,detail:x.sample_taken_on+' · '+x.result_status,file:x.final_file_url||x.partial_file_url||undefined})))}else{const r=await supabase.from('vet_treatment_plans').select('id,instructions,start_date,end_date,cancelled_at').eq('horse_id',horseId);if(!live)return;if(r.error)setError(r.error.message);else setRows((r.data||[]).map(x=>({id:x.id,title:x.instructions,detail:x.start_date+' – '+x.end_date+(x.cancelled_at?' · Stopped':'')})))}})();return()=>{live=false}},[horseId,tab]);return <div className={styles.dxRelated}><h3>{tab}</h3>{error&&<p>{error}</p>}{rows.map(r=><div key={r.id}><strong>{r.title}</strong><small>{r.detail}</small>{r.file&&<button onClick={()=>void openMedicalFile('horse-lab-results',r.file!).catch(e=>setError(errorMessage(e)))}>Open result</button>}</div>)}{!rows.length&&!error&&<p>No records found.</p>}<button onClick={()=>onNavigate?.(tab,horseId)}>Open {tab} register →</button></div>}
