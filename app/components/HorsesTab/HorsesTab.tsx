'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabaseClient'
import styles from './HorsesTab.module.css'
import {WalkerHorseProfile} from '../Walker/Walker'
import {openMedicalFile} from '../VetTab/secureMedicalFile'

type HorseType = 'Sport horse' | 'Young horse' | 'Foal' | 'Mare' | 'Mare with foal'
type StableStatus = 'active' | 'away' | 'inactive'
type StableLocation = '47B' | '47B Big Box' | '50' | 'Oostm' | 'Serre' | 'Vremde'
type VaccineType = 'flu_tetanus' | 'rhino'

type Horse = {
  id: string
  profile_photo_path: string | null
  name: string
  horse_number: string | null
  registered_name: string | null
  sire_name: string | null
  dam_name: string | null
  damsire_name: string | null
  ueln: string | null
  microchip: string | null
  registered_sex: string | null
  food_chain_status: string | null
  identification_status: string | null
  birth_date: string | null
  active: boolean | null
  horse_type: HorseType | null
  stable_status: StableStatus | null
  left_stable_at: string | null
  returned_stable_at: string | null
  moved_to_location: string | null
  moved_to_detail: string | null
  farrier_name: string | null
  farrier_last_done: string | null
  farrier_interval_weeks: number | null
  stable_location: StableLocation | null
  box_number: string | null
  pasture_name: string | null
  show_in_rider_planning: boolean | null
  show_in_walker_planning: boolean
  show_in_mare_cards: boolean | null
  show_in_tasks: boolean | null
  last_in_heat_date: string | null
  pregnant: boolean | null
  pregnancy_notes: string | null
  notes: string | null
}

type MedicalCase={id:string;complaint:string;complaint_date:string;vet_comment:string|null;required_treatment:string|null;case_status:string|null;is_done:boolean;followup_on:string|null}
type MedicalPlan={id:string;instructions:string;start_date:string;end_date:string;cancelled_at:string|null;authorized_by:string}
type MedicalLab={id:string;test_type:string;sample_taken_on:string;result_status:string;final_file_url:string|null;partial_file_url:string|null;result_file_url:string|null}
type MedicalXray={id:string;taken_on:string|null;note:string|null;xray_url:string|null;report_url:string|null;needs_surgery:boolean;surgery_done:boolean}
type MedicalDoc={id:string;filename:string;category:string;object_path:string;created_at:string}
type MedicalData={cases:MedicalCase[];plans:MedicalPlan[];labs:MedicalLab[];xrays:MedicalXray[];docs:MedicalDoc[]}
const emptyMedical:MedicalData={cases:[],plans:[],labs:[],xrays:[],docs:[]}
const profileTabs=['Overview','Health','Farrier','Training','Documents','Breeding']
const healthTabs=[['Veterinary','health'],['Vaccinations','syringe'],['Deworming','worm'],['Treatments','pill'],['Laboratory','lab'],['X-rays & reports','layers']]
type HorseEditValues = Pick<Horse, 'name' | 'registered_name' | 'horse_number' | 'horse_type' | 'notes' | 'ueln' | 'microchip' | 'registered_sex' | 'birth_date' | 'sire_name' | 'dam_name' | 'damsire_name'>

type Vaccination = {
  id: string
  horse_id: string
  vaccine_type: VaccineType
  administered_on: string
  next_due_on: string | null
  product_name: string | null
  notes: string | null
  created_at: string
}

type DewormingRecord = {
  id: string
  horse_id: string
  administered_on: string
  next_due_on: string | null
  product_name: string | null
  notes: string | null
  created_at: string
}

type FarrierVisit = {
  id: string
  horse_id: string | null
  horse_name: string | null
  farrier_name: string | null
  visit_date: string | null
  visit_type: string | null
  interval_weeks: number | null
  notes: string | null
  created_at: string | null
}

type QuickCareMenu = 'Vaccinations' | 'Deworming' | 'Visits' | 'Farrier'

export default function HorsesTab({
  onVetQuickAction,
  onMoveHorse,
}: {
  onMoveHorse?: (id:string)=>void
  onVetQuickAction?: (menu: QuickCareMenu, horseId: string, vaccineType?: VaccineType) => void
}) {

  const [horses, setHorses] = useState<Horse[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<'All' | 'Active' | 'Inactive'>('Active')
  const [selectedHorseId, setSelectedHorseId] = useState<string | null>(null)
  const [editingHorse, setEditingHorse] = useState<Horse | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [noteEditing, setNoteEditing] = useState(false)
  const [noteSaving, setNoteSaving] = useState(false)
  const [noteFeedback, setNoteFeedback] = useState('')
  const [showAllActivity, setShowAllActivity] = useState(false)
  const [archivingHorseId, setArchivingHorseId] = useState<string | null>(null)
  const [listFeedback, setListFeedback] = useState('')
  const [planningSaving,setPlanningSaving]=useState<string|null>(null)
  const [planningOnly,setPlanningOnly]=useState(false),[walkerOnly,setWalkerOnly]=useState(false)
  const [locationFilter,setLocationFilter]=useState('All'),[typeFilter,setTypeFilter]=useState('All')
  const [profileTab,setProfileTab]=useState('Overview')
  const [healthTab,setHealthTab]=useState('Veterinary')
  const [trainingTab,setTrainingTab]=useState('Activities')
  function navigateProfile(tab:string){if(healthTabs.some(([name])=>name===tab)){setHealthTab(tab);setProfileTab('Health')}else{setProfileTab(tab);if(tab==='Training')setTrainingTab('Activities')}}
  const [page,setPage]=useState(0),[pageSize,setPageSize]=useState(25),[photoBusy,setPhotoBusy]=useState(false),[photoUrl,setPhotoUrl]=useState('')
  const [photoError,setPhotoError]=useState('')
  useEffect(()=>{setPage(0)},[search,activeFilter,locationFilter,typeFilter,planningOnly,pageSize])
  async function uploadHorsePhoto(horse:Horse,file:File){
    if(photoBusy)return
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){setPhotoError('Choose a JPG, PNG or WebP image up to 10 MB.');return}
    setPhotoBusy(true);setPhotoError('')
    const path=horse.id+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg')
    try{const u=await supabase.storage.from('optimus-horse-photos').upload(path,file,{contentType:file.type,upsert:false});if(u.error)throw u.error
    const r=await supabase.from('horses').update({profile_photo_path:path}).eq('id',horse.id).select('id').single()
    if(r.error){await supabase.storage.from('optimus-horse-photos').remove([path]);throw r.error}
    setHorses(prev=>prev.map(h=>h.id===horse.id?{...h,profile_photo_path:path}:h))
    }catch(e){setPhotoError(typeof e==='object'&&e&&'message'in e?String(e.message):String(e))}finally{setPhotoBusy(false)}
  }
  const [medical,setMedical]=useState<MedicalData>(emptyMedical),[medicalLoading,setMedicalLoading]=useState(false),[medicalError,setMedicalError]=useState('')
  const [adding,setAdding]=useState(false),[newName,setNewName]=useState(''),[newNumber,setNewNumber]=useState(''),[newType,setNewType]=useState<HorseType|' >'>(' >'),[addBusy,setAddBusy]=useState(false)
  async function loadMedical(id:string){
    setMedicalLoading(true);setMedicalError('');setMedical(emptyMedical)
    const r=await Promise.all([supabase.from('vet_visit_items').select('id,complaint,complaint_date,vet_comment,required_treatment,case_status,is_done,followup_on').eq('horse_id',id).order('complaint_date',{ascending:false}),supabase.from('vet_treatment_plans').select('id,instructions,start_date,end_date,cancelled_at,authorized_by').eq('horse_id',id),supabase.from('horse_lab_results').select('id,test_type,sample_taken_on,result_status,final_file_url,partial_file_url,result_file_url').eq('horse_id',id),supabase.from('horse_xray_records').select('id,taken_on,note,xray_url,report_url,needs_surgery,surgery_done').eq('horse_id',id),supabase.from('vet_case_documents').select('id,filename,category,object_path,created_at').eq('horse_id',id)])
    const err=r.find(x=>x.error)?.error
    if(err)setMedicalError(err.message)
    else setMedical({cases:r[0].data as MedicalCase[],plans:r[1].data as MedicalPlan[],labs:r[2].data as MedicalLab[],xrays:r[3].data as MedicalXray[],docs:r[4].data as MedicalDoc[]})
    setMedicalLoading(false)
  }
  async function createHorse(e:FormEvent<HTMLFormElement>){e.preventDefault();if(addBusy||!newName.trim())return;setAddBusy(true);setListFeedback('');try{const {error}=await supabase.from('horses').insert({name:newName.trim(),registered_name:newName.trim(),horse_number:newNumber.trim()||null,horse_type:newType===' >'?null:newType,active:true,stable_status:'active',show_in_rider_planning:false});if(error)throw error;setAdding(false);setNewName('');setNewNumber('');setNewType(' >');await loadHorses();setListFeedback('Horse added.')}catch(e){setListFeedback(typeof e==='object'&&e&&'message'in e?String(e.message):String(e))}finally{setAddBusy(false)}}


  const [vaccinations, setVaccinations] = useState<Vaccination[]>([])
  const [vaccinationsLoading, setVaccinationsLoading] = useState(false)

  const [dewormingRecords, setDewormingRecords] = useState<DewormingRecord[]>([])
  const [dewormingLoading, setDewormingLoading] = useState(false)

  const [farrierHistory, setFarrierHistory] = useState<FarrierVisit[]>([])
  const [farrierHistoryLoading, setFarrierHistoryLoading] = useState(false)


  const loadHorses = async () => {
    setLoading(true)

    try {
      const { data, error } = await supabase
        .from('horses')
        .select(`
          id,
          profile_photo_path,
          name,
          horse_number,
          registered_name,
          sire_name,
          dam_name,
          damsire_name,
          ueln,
          microchip,
          registered_sex,
          food_chain_status,
          identification_status,
          birth_date,
          active,
          horse_type,
          stable_status,
          left_stable_at,
          returned_stable_at,
          moved_to_location,
          moved_to_detail,
          farrier_name,
          farrier_last_done,
          farrier_interval_weeks,
          stable_location,
          box_number,
          pasture_name,
          show_in_rider_planning,
          show_in_walker_planning,
          show_in_mare_cards,
          show_in_tasks,
          last_in_heat_date,
          pregnant,
          pregnancy_notes,
          notes
        `)
        .order('name', { ascending: true })

      if (error) {
        console.error('Error loading horses:', error)
        setHorses([])
        return
      }

      setHorses((data || []) as Horse[])
    } catch (err) {
      console.error('Unexpected error loading horses:', err)
      setHorses([])
    } finally {
      setLoading(false)
    }
  }

  const loadVaccinations = async (horseId: string) => {
    setVaccinationsLoading(true)

    try {
      const { data, error } = await supabase
        .from('vaccination_records')
        .select(`
          id,
          horse_id,
          vaccine_type,
          administered_on,
          next_due_on,
          product_name,
          notes,
          created_at
        `)
        .eq('horse_id', horseId)
        .order('administered_on', { ascending: false })

      if (error) {
        console.error('Error loading vaccinations:', error)
        setVaccinations([])
        return
      }

      setVaccinations((data || []) as Vaccination[])
    } catch (err) {
      console.error('Unexpected error loading vaccinations:', err)
      setVaccinations([])
    } finally {
      setVaccinationsLoading(false)
    }
  }

  const loadDeworming = async (horseId: string) => {
    setDewormingLoading(true)

    try {
      const { data, error } = await supabase
        .from('deworming_records')
        .select(`
          id,
          horse_id,
          administered_on,
          next_due_on,
          product_name,
          notes,
          created_at
        `)
        .eq('horse_id', horseId)
        .order('administered_on', { ascending: false })

      if (error) {
        console.error('Error loading deworming:', error)
        setDewormingRecords([])
        return
      }

      setDewormingRecords((data || []) as DewormingRecord[])
    } catch (err) {
      console.error('Unexpected error loading deworming:', err)
      setDewormingRecords([])
    } finally {
      setDewormingLoading(false)
    }
  }

  const loadFarrierHistory = async (horseId: string) => {
    setFarrierHistoryLoading(true)

    try {
      const { data, error } = await supabase
        .from('farrier_visits')
        .select(`
          id,
          horse_id,
          horse_name,
          farrier_name,
          visit_date,
          visit_type,
          interval_weeks,
          notes,
          created_at
        `)
        .eq('horse_id', horseId)
        .order('visit_date', { ascending: false })

      if (error) {
        console.error('Error loading farrier history:', error)
        setFarrierHistory([])
        return
      }

      setFarrierHistory((data || []) as FarrierVisit[])
    } catch (err) {
      console.error('Unexpected error loading farrier history:', err)
      setFarrierHistory([])
    } finally {
      setFarrierHistoryLoading(false)
    }
  }

  useEffect(() => {
    loadHorses()
  }, [])

  const filteredHorses = useMemo(() => {
    return horses.filter((horse) => {
      const matchesSearch = [horse.name, horse.registered_name, horse.horse_number, horse.ueln, horse.microchip, horse.sire_name, horse.dam_name, horse.damsire_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase())

      const matchesActive =
        activeFilter === 'All'
          ? true
          : activeFilter === 'Active'
            ? horse.active !== false
            : horse.active === false

      return matchesSearch && matchesActive && (!planningOnly || horse.show_in_rider_planning===true) && (!walkerOnly || horse.show_in_walker_planning===true) && (locationFilter==='All'||(horse.moved_to_location||horse.stable_location||'Unknown')===locationFilter) && (typeFilter==='All'||(horse.horse_type||'Unknown')===typeFilter)
    })
  }, [horses, search, activeFilter, planningOnly,walkerOnly,locationFilter,typeFilter])

  const selectedHorse = useMemo(() => {
    return horses.find((horse) => horse.id === selectedHorseId) || null
  }, [horses, selectedHorseId])

  const pageCount=Math.max(1,Math.ceil(filteredHorses.length/pageSize))
  const safePage=Math.min(page,pageCount-1)
  const visibleHorses=filteredHorses.slice(safePage*pageSize,(safePage+1)*pageSize)
  const photoHorse=selectedHorse
  useEffect(()=>{let current=true;setPhotoUrl('');if(photoHorse?.profile_photo_path){void supabase.storage.from('optimus-horse-photos').createSignedUrl(photoHorse.profile_photo_path,3600).then(r=>{if(current&&!r.error)setPhotoUrl(r.data?.signedUrl||'')})}return()=>{current=false}},[photoHorse?.profile_photo_path])
  const photoCard=(horse:Horse)=><div className={styles.photoCard}>{photoUrl?<img src={photoUrl} alt={getHorseDisplayName(horse)}/>:<div className={styles.photoEmpty}><HorseIcon kind="horse"/><span>No photo yet</span></div>}<label className={styles.photoUpload}><HorseIcon kind="camera"/>{photoBusy?'Uploading…':'Upload photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={e=>{const f=e.target.files?.[0];if(f)void uploadHorsePhoto(horse,f);e.target.value=''}}/></label>{photoError&&<small className={styles.photoError}>{photoError}</small>}</div>
  const togglePlanning=async(horse:Horse)=>{setPlanningSaving(horse.id);setListFeedback('');const value=horse.show_in_rider_planning!==true;try{const {data,error}=await supabase.from('horses').update({show_in_rider_planning:value}).eq('id',horse.id).select('id').single();if(error||!data)throw Error(error?.message||'No permission');setHorses(current=>current.map(h=>h.id===horse.id?{...h,show_in_rider_planning:value}:h));setListFeedback(value?'Added to planning board.':'Removed from planning selection; existing activities are preserved.')}catch(e){setListFeedback(e instanceof Error?e.message:'Could not save planning selection')}finally{setPlanningSaving(null)}}
  const toggleWalker=async(horse:Horse)=>{setPlanningSaving(horse.id);setListFeedback('');try{const enabled=!horse.show_in_walker_planning;const r=await supabase.rpc('walker_set_enabled',{p_horse:horse.id,p_enabled:enabled});if(r.error)throw Error(r.error.message);setHorses(prev=>prev.map(h=>h.id===horse.id?{...h,show_in_walker_planning:enabled}:h));setListFeedback(enabled?'Added to daily walker planning.':'Removed from walker planning; previous sessions are retained.')}catch(e){setListFeedback(e instanceof Error?e.message:String(e))}finally{setPlanningSaving(null)}}
  const openHorseEdit = (horse: Horse) => setEditingHorse(horse)

  const saveHorseEdits = async (horse: Horse, values: HorseEditValues) => {
    const { error } = await supabase.from('horses').update(values).eq('id', horse.id)
    if (error) {
      console.error('Error updating horse:', error)
      return 'Could not save the horse. Please try again.'
    }

    setHorses((current) => current.map((item) => item.id === horse.id ? { ...item, ...values } : item))
    setListFeedback(`${values.registered_name || values.name} was updated.`)
    setEditingHorse(null)
    return null
  }

  const fluVaccinations = useMemo(() => {
    return vaccinations.filter((v) => v.vaccine_type === 'flu_tetanus')
  }, [vaccinations])

  const rhinoVaccinations = useMemo(() => {
    return vaccinations.filter((v) => v.vaccine_type === 'rhino')
  }, [vaccinations])

  const latestFlu = fluVaccinations[0] || null
  const latestRhino = rhinoVaccinations[0] || null
  const latestDeworming = dewormingRecords[0] || null

  const openHorse = async (horse: Horse) => {
    setSelectedHorseId(horse.id)
    setProfileTab('Overview')
    setHealthTab('Veterinary');setTrainingTab('Activities')
    void loadMedical(horse.id)
    setNoteDraft(horse.notes || '')
    setNoteEditing(false)
    setNoteFeedback('')
    setShowAllActivity(false)
    setFarrierHistory([])

    await Promise.all([
      loadVaccinations(horse.id),
      loadDeworming(horse.id),
      loadFarrierHistory(horse.id),
    ])
  }

  const closeHorse = () => {
    setSelectedHorseId(null)
    setNoteEditing(false)
    setNoteFeedback('')
    setVaccinations([])
    setDewormingRecords([])
    setFarrierHistory([])
  }

  const formatDate = (value: string | null) => {
    if (!value) return '—'
    const date = new Date(`${value.slice(0, 10)}T12:00:00`)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleDateString(document.documentElement.lang || 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  const getStatusLabel = (horse: Horse) => {
    if (horse.stable_status === 'away') return 'Away'
    if (horse.stable_status === 'inactive' || horse.active === false) return 'Inactive'
    return 'Active'
  }

  const getStatusClass = (horse: Horse) => {
    if (horse.stable_status === 'away') return styles.awayTag
    if (horse.stable_status === 'inactive' || horse.active === false) return styles.inactiveTag
    return styles.activeTag
  }

  const getStableLocationLabel = (horse: Horse) => {
    if (horse.moved_to_location) return [horse.moved_to_location,horse.moved_to_detail].filter(Boolean).join(' · ')
    if (!horse.stable_location) return '—'

    if (horse.box_number) {
      return `${horse.stable_location} · Box ${horse.box_number}`
    }

    if (horse.pasture_name) {
      return `${horse.stable_location} · ${horse.pasture_name}`
    }

    return horse.stable_location
  }

  const getHorseDisplayName = (horse: Horse) => {
    const registeredName = horse.registered_name?.trim()
    if (registeredName) return registeredName

    const legacyName = (horse.name || '').replace(/^\d+\s*/, '').trim()
    if (legacyName && legacyName !== horse.name) return legacyName
    if (/^\d+$/.test((horse.name || '').trim())) return 'Name to confirm'
    return horse.name || 'Unnamed horse'
  }

  const getMovementLabel = (horse: Horse) => {
    if (!horse.moved_to_location && !horse.moved_to_detail) return '—'
    if (horse.moved_to_location && horse.moved_to_detail) {
      return `${horse.moved_to_location} · ${horse.moved_to_detail}`
    }
    return horse.moved_to_location || horse.moved_to_detail || '—'
  }

  const getCareStatus = (dueDate: string | null) => {
    if (!dueDate) return { label: 'No date', tone: styles.statusMissing }
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const due = new Date(`${dueDate.slice(0, 10)}T12:00:00`)
    const daysLeft = Math.round((Date.UTC(due.getFullYear(),due.getMonth(),due.getDate())-Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()))/86_400_000)
    if (daysLeft < 0) return { label: 'Overdue', tone: styles.statusOverdue }
    if (daysLeft <= 30) return { label: 'Due soon', tone: styles.statusDueSoon }
    return { label: 'Scheduled', tone: styles.statusScheduled }
  }

  const getNextFarrierDateValue = (horse: Horse) => {
    if (!horse.farrier_last_done || !horse.farrier_interval_weeks) return null
    const date = new Date(`${horse.farrier_last_done.slice(0, 10)}T12:00:00`)
    if (Number.isNaN(date.getTime())) return null
    date.setDate(date.getDate() + horse.farrier_interval_weeks * 7)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  const saveHorseNote = async () => {
    if (!selectedHorse) return
    setNoteSaving(true)
    setNoteFeedback('')
    const value = noteDraft.trim() || null
    const { error } = await supabase.from('horses').update({ notes: value }).eq('id', selectedHorse.id)
    if (error) {
      setNoteFeedback('Could not save note. Please try again.')
    } else {
      setHorses((current) => current.map((horse) => horse.id === selectedHorse.id ? { ...horse, notes: value } : horse))
      setNoteEditing(false)
      setNoteFeedback('Note saved.')
    }
    setNoteSaving(false)
  }

  const archiveHorse = async (horse: Horse) => {
    const name = getHorseDisplayName(horse)
    const confirmed = window.confirm(
      `Remove ${name} from the active horse list? Its care and medical history will be kept. You can find it again by selecting “Inactive only”.`
    )
    if (!confirmed) return

    setArchivingHorseId(horse.id)
    setListFeedback('')
    const { error } = await supabase
      .from('horses')
      .update({ active: false, stable_status: 'inactive' })
      .eq('id', horse.id)

    if (error) {
      console.error('Error archiving horse:', error)
      setListFeedback(`Could not remove ${name}. Please try again.`)
    } else {
      setHorses((current) => current.map((item) => item.id === horse.id
        ? { ...item, active: false, stable_status: 'inactive' }
        : item))
      if (selectedHorseId === horse.id) closeHorse()
      setListFeedback(`${name} was removed from the active list. Its history is preserved.`)
    }
    setArchivingHorseId(null)
  }

  const restoreHorse = async (horse: Horse) => {
    setArchivingHorseId(horse.id)
    setListFeedback('')
    const { error } = await supabase.from('horses').update({ active: true, stable_status: 'active' }).eq('id', horse.id)
    if (error) {
      console.error('Error restoring horse:', error)
      setListFeedback(`Could not restore ${getHorseDisplayName(horse)}. Please try again.`)
    } else {
      setHorses((current) => current.map((item) => item.id === horse.id ? { ...item, active: true, stable_status: 'active' } : item))
      setListFeedback(`${getHorseDisplayName(horse)} is active again.`)
    }
    setArchivingHorseId(null)
  }

  const yesNo = (value: boolean | null) => {
    if (value === true) return 'Yes'
    if (value === false) return 'No'
    return '—'
  }

  if (selectedHorse) {
    const careRows = [
      { id: 'flu_tetanus', historyKey: 'flu_tetanus' as const, label: 'Flu + tetanus', last: latestFlu?.administered_on || null, due: latestFlu?.next_due_on || null, menu: 'Vaccinations' as const, vaccineType: 'flu_tetanus' as const, history: fluVaccinations.map((item) => ({ id: item.id, date: item.administered_on, due: item.next_due_on, detail: item.product_name || 'Product not specified', notes: item.notes })) },
      { id: 'rhino', historyKey: 'rhino' as const, label: 'Rhino', last: latestRhino?.administered_on || null, due: latestRhino?.next_due_on || null, menu: 'Vaccinations' as const, vaccineType: 'rhino' as const, history: rhinoVaccinations.map((item) => ({ id: item.id, date: item.administered_on, due: item.next_due_on, detail: item.product_name || 'Product not specified', notes: item.notes })) },
      { id: 'deworming', historyKey: 'deworming' as const, label: 'Deworming', last: latestDeworming?.administered_on || null, due: latestDeworming?.next_due_on || null, menu: 'Deworming' as const, vaccineType: undefined, history: dewormingRecords.map((item) => ({ id: item.id, date: item.administered_on, due: item.next_due_on, detail: item.product_name || 'Product not specified', notes: item.notes })) },
      { id: 'farrier', historyKey: 'farrier' as const, label: selectedHorse.farrier_name ? `Farrier · ${selectedHorse.farrier_name}` : 'Farrier', last: selectedHorse.farrier_last_done, due: getNextFarrierDateValue(selectedHorse), menu: 'Farrier' as const, vaccineType: undefined, history: farrierHistory.map((item) => ({ id: item.id, date: item.visit_date, due: null, detail: item.farrier_name || 'Farrier not specified', notes: item.notes || item.visit_type })) },
    ]
    const recentActivity = [
      ...medical.cases.map(item=>({id:item.id,date:item.complaint_date,title:'Veterinary · '+item.complaint,detail:item.vet_comment||'Concern recorded'})),
      ...medical.labs.map(item=>({id:item.id,date:item.sample_taken_on,title:'Laboratory · '+item.test_type,detail:item.result_status})),
      ...vaccinations.map((item) => ({ id: item.id, date: item.administered_on, title: `Vaccination recorded · ${item.vaccine_type === 'rhino' ? 'Rhino' : 'Flu + tetanus'}`, detail: item.product_name || 'Product not specified' })),
      ...dewormingRecords.map((item) => ({ id: item.id, date: item.administered_on, title: 'Deworming recorded', detail: item.product_name || 'Product not specified' })),
      ...(farrierHistory.length ? farrierHistory.map((item) => ({ id: item.id, date: item.visit_date, title: 'Farrier visit recorded', detail: item.farrier_name || 'Farrier not specified' })) : selectedHorse.farrier_last_done ? [{ id: `farrier-${selectedHorse.id}`, date: selectedHorse.farrier_last_done, title: 'Farrier visit recorded', detail: selectedHorse.farrier_name || 'Farrier not specified' }] : []),
      ...(selectedHorse.stable_status === 'away' && selectedHorse.left_stable_at ? [{ id: `left-${selectedHorse.id}`, date: selectedHorse.left_stable_at, title: 'Left stable', detail: getMovementLabel(selectedHorse) }] : []),
      ...(selectedHorse.returned_stable_at ? [{ id: `returned-${selectedHorse.id}`, date: selectedHorse.returned_stable_at, title: 'Returned to stable', detail: 'Horse returned to stable.' }] : []),
    ].filter((item): item is { id: string; date: string; title: string; detail: string } => Boolean(item.date))
      .sort((a, b) => b.date.localeCompare(a.date))

    const todayDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Brussels',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
    const alerts: {id:string;title:string;detail:string;tab:string;urgent:boolean}[]=[]
    for(const row of careRows){if((row.menu==='Vaccinations'&&vaccinationsLoading)||(row.menu==='Deworming'&&dewormingLoading)||(row.menu==='Farrier'&&farrierHistoryLoading))continue;const status=getCareStatus(row.due);if(status.label==='Overdue'||status.label==='Due soon')alerts.push({id:row.id,title:row.label+' · '+status.label,detail:formatDate(row.due),tab:row.menu,urgent:status.label==='Overdue'})}
    if(!medicalLoading&&!medicalError){
      const open=medical.cases.filter(x=>!x.is_done);if(open.length)alerts.push({id:'cases',title:open.length+' open medical '+(open.length===1?'case':'cases'),detail:'Veterinary follow-up',tab:'Veterinary',urgent:open.some(x=>!!x.followup_on&&x.followup_on<=todayDate)})
      const plans=medical.plans.filter(p=>!p.cancelled_at&&p.start_date<=todayDate&&(!p.end_date||p.end_date>=todayDate));if(plans.length)alerts.push({id:'plans',title:plans.length+' active treatment '+(plans.length===1?'plan':'plans'),detail:'Check treatment instructions',tab:'Treatments',urgent:false})
      const surgery=medical.xrays.filter(x=>x.needs_surgery&&!x.surgery_done);if(surgery.length)alerts.push({id:'surgery',title:'Surgery pending',detail:surgery.length+' record(s) require follow-up',tab:'X-rays & reports',urgent:true})
    }
    const isMare=['Mare','Mare with foal'].includes(selectedHorse.horse_type||'')||['mare','female','merrie','f'].includes((selectedHorse.registered_sex||'').toLowerCase());const tiles=[['Health','health'],['Farrier','shoe'],['Training','walker'],['Documents','document'],...(isMare?[['Breeding','dna']]:[])];const detailTab=profileTab==='Health'?healthTab:profileTab
    return (
      <section className={`${styles.panel} ${styles.profilePage} ${styles.simpleProfile}`}>
        <div className={`${styles.detailTopBar} ${styles.noPrint}`}>
          <button className={styles.backButton} onClick={closeHorse}>
            ← Back to horses
          </button>

          <div className={styles.profilePhoto}>{photoCard(selectedHorse)}</div><div className={styles.profileIdentity}>
            <span className={styles.profileKicker}>Horse profile</span>
            <h1>{getHorseDisplayName(selectedHorse)}</h1>
            <div className={styles.identitySubline}>
              {selectedHorse.horse_number ? <span className={styles.numberBadge}>No. {selectedHorse.horse_number}</span> : null}
            </div>
            <div className={styles.profileFacts}>
              <span>{selectedHorse.horse_type || 'Type not set'}</span>{selectedHorse.birth_date&&<span>{selectedHorse.birth_date.slice(0,4)}</span>}
              <span>{getStableLocationLabel(selectedHorse)}</span>
              <span className={`${styles.profileStatus} ${getStatusClass(selectedHorse)}`}>
                {getStatusLabel(selectedHorse)}
              </span>
            </div>
          </div>

          <div className={styles.identityRegistration}>{[['Microchip',selectedHorse.microchip],['UELN',selectedHorse.ueln]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value||'—'}</strong></div>)}</div><div className={styles.identityRegistration}>{[['Sire',selectedHorse.sire_name],['Dam',selectedHorse.dam_name],['Dam’s sire',selectedHorse.damsire_name]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value||'—'}</strong></div>)}</div>
          <div className={styles.profileActions}>
            <button className={styles.profileAddButton} onClick={() => onVetQuickAction?.('Visits', selectedHorse.id)}>+ Add record</button>
            <button className={styles.printButton} onClick={() => onMoveHorse?.(selectedHorse.id)}>↔ Move horse</button>
            <button className={styles.primaryButton} onClick={() => openHorseEdit(selectedHorse)}>Edit horse</button><button className={styles.printButton} onClick={()=>{setProfileTab('Overview');setNoteEditing(true);setNoteFeedback('')}}>+ Add note</button>
            {selectedHorse.active === false ? <button type="button" className={styles.archiveButton} onClick={() => void restoreHorse(selectedHorse)} disabled={archivingHorseId === selectedHorse.id}>{archivingHorseId === selectedHorse.id ? 'Restoring…' : 'Restore horse'}</button> : <button type="button" className={styles.archiveButton} onClick={() => void archiveHorse(selectedHorse)} disabled={archivingHorseId === selectedHorse.id}>{archivingHorseId === selectedHorse.id ? 'Removing…' : 'Remove horse'}</button>}
          </div>
        </div>

        {listFeedback ? <div className={styles.listFeedback} role="status" aria-live="polite">{listFeedback}</div> : null}

        {profileTab!=='Overview'&&<nav className={styles.profileTabs}>{profileTabs.filter(t=>t!=='Breeding'||isMare).map(t=><button key={t} className={profileTab===t?styles.tabActive:''} onClick={()=>navigateProfile(t)}>{t}</button>)}</nav>}
        {medicalError&&<div className={styles.listFeedback}>Medical records could not be loaded: {medicalError}</div>}
        {medicalLoading&&<small>Loading medical records…</small>}
        {profileTab==='Overview'&&<><nav className={styles.profileTiles} aria-label="Horse records">{tiles.map(([tab,kind])=><button type="button" key={tab} onClick={()=>navigateProfile(tab)}><HorseIcon kind={kind}/><span>{tab}</span><span aria-hidden="true" className={styles.tileArrow}>→</span></button>)}</nav>{alerts.length>0&&<section className={styles.attentionBar} aria-label="Needs attention"><h2><HorseIcon kind="warning"/>{alerts.length} {alerts.length===1?'attention point':'attention points'}</h2><div>{alerts.sort((a,b)=>Number(b.urgent)-Number(a.urgent)).map(a=><button type="button" key={a.id} onClick={()=>navigateProfile(a.tab)} className={a.urgent?styles.alertUrgent:styles.alertSoon}><strong>{a.title}</strong><small>{a.detail}</small><span aria-hidden="true">→</span></button>)}</div></section>}{(vaccinationsLoading||dewormingLoading||farrierHistoryLoading)&&<small>Updating care records…</small>}</>}
        {profileTab!=='Overview'&&<section className={styles.profilePanel}><div className={styles.profilePanelHeading}><h3>{profileTab}</h3><button className={styles.rowActionButton} onClick={()=>setProfileTab('Overview')}>Overview</button></div>
        {profileTab==='Health'&&<nav className={styles.healthNav} aria-label="Health categories">{healthTabs.map(([name,kind])=><button type="button" className={healthTab===name?styles.healthSelected:''} key={name} onClick={()=>setHealthTab(name)}><HorseIcon kind={kind}/>{name==='Treatments'?'Medication & treatments':name}</button>)}</nav>}
        {profileTab==='Training'&&<><nav className={styles.healthNav}>{['Activities','Horse Walker'].map(t=><button key={t} className={trainingTab===t?styles.healthSelected:''} onClick={()=>setTrainingTab(t)}>{t}</button>)}</nav>{trainingTab==='Activities'?<HorseTrainingHistory key={selectedHorse.id} horseId={selectedHorse.id}/>:<WalkerHorseProfile horseId={selectedHorse.id}/>}</>}
        {detailTab==='Veterinary'&&<><button className={styles.profileAddButton} onClick={()=>onVetQuickAction?.('Visits',selectedHorse.id)}>+ Add concern</button>{medical.cases.map(x=><div className={styles.medicalRow} key={x.id}><strong>{x.complaint}</strong><small>{formatDate(x.complaint_date)} · {x.is_done?'Resolved':x.case_status||'Open'}</small><p>{x.vet_comment}</p><p>{x.required_treatment}</p><small>Follow-up: {formatDate(x.followup_on)}</small></div>)}{!medical.cases.length&&!medicalLoading&&<p>No medical cases recorded.</p>}</>}
        {['Vaccinations','Deworming','Farrier'].includes(detailTab)&&careRows.filter(r=>detailTab==='Vaccinations'?r.menu==='Vaccinations':r.menu===detailTab).map(r=><div className={styles.careRecordCard} key={r.id}><div className={styles.careRecordHeader}><div><h3>{r.label}</h3><small>Last recorded: {formatDate(r.last)}</small></div><div><small>Next due</small><strong className={getCareStatus(r.due).tone}>{formatDate(r.due)}</strong></div><button className={styles.rowActionButton} onClick={()=>onVetQuickAction?.(r.menu,selectedHorse.id,r.vaccineType)}>+ Add record</button></div><h4>History</h4>{r.history.length?<div className={styles.historyTable}><table><thead><tr><th>Date</th><th>Product / provider</th><th>Notes</th></tr></thead><tbody>{r.history.map(x=><tr key={x.id}><td>{formatDate(x.date)}</td><td>{x.detail}</td><td>{x.notes||'—'}</td></tr>)}</tbody></table></div>:<p className={styles.emptyActivity}>No history recorded yet.</p>}</div>)}
        {detailTab==='Treatments'&&medical.plans.map(x=><div className={styles.medicalRow} key={x.id}><strong>{x.instructions}</strong><small>{formatDate(x.start_date)} – {formatDate(x.end_date)} · {x.authorized_by} · {x.cancelled_at?'Stopped':'Prescribed'}</small></div>)}
        {detailTab==='Laboratory'&&medical.labs.map(x=><div className={styles.medicalRow} key={x.id}><strong>{x.test_type} · {x.result_status}</strong><small>{formatDate(x.sample_taken_on)}</small>{[x.partial_file_url,x.final_file_url||x.result_file_url].filter((v):v is string=>!!v).map((v,i)=><button key={v} className={styles.rowActionButton} onClick={()=>void openMedicalFile('horse-lab-results',v).catch(e=>alert(String(e)))}>Open result {i+1}</button>)}</div>)}
        {detailTab==='X-rays & reports'&&medical.xrays.map(x=><div className={styles.medicalRow} key={x.id}><strong>{formatDate(x.taken_on)}</strong><p>{x.note}</p>{x.needs_surgery&&<small>{x.surgery_done?'Surgery recorded':'Surgery pending'}</small>}{[x.xray_url,x.report_url].filter((v):v is string=>!!v).map((v,i)=><button key={v} className={styles.rowActionButton} onClick={()=>void openMedicalFile('horse-xrays',v).catch(e=>alert(String(e)))}>Open file {i+1}</button>)}</div>)}
        {detailTab==='Documents'&&medical.docs.map(x=><div className={styles.medicalRow} key={x.id}><strong>{x.filename}</strong><small>{x.category} · {formatDate(x.created_at)}</small><button className={styles.rowActionButton} onClick={()=>void openMedicalFile('vet-case-documents',x.object_path).catch(e=>alert(String(e)))}>Open document</button></div>)}
        {detailTab==='Breeding'&&<div className={styles.emptyActivity}>No breeding records yet.</div>}
        {((detailTab==='Treatments'&&!medical.plans.length)||(detailTab==='Laboratory'&&!medical.labs.length)||(detailTab==='X-rays & reports'&&!medical.xrays.length)||(detailTab==='Documents'&&!medical.docs.length))&&!medicalLoading&&!medicalError&&<p>No records available.</p>}
        </section>}
        <div className={styles.printSheet}>
          <div className={styles.printSheetHeader}>
            <h1>{getHorseDisplayName(selectedHorse)}</h1>
            <h2>{selectedHorse.horse_number ? `No. ${selectedHorse.horse_number}` : ''}</h2>
            <h2>{selectedHorse.horse_type || 'Horse'} · {getStableLocationLabel(selectedHorse)}</h2>
            <p>Sire: {selectedHorse.sire_name || '—'} · Dam: {selectedHorse.dam_name || '—'} · Dam’s sire: {selectedHorse.damsire_name || '—'}</p>
          </div>
          <table className={styles.printCareTable}><thead><tr><th>Care</th><th>Last done</th><th>Next due</th><th>Status</th></tr></thead><tbody>{careRows.map((row) => <tr key={row.id}><td>{row.label}</td><td>{formatDate(row.last)}</td><td>{formatDate(row.due)}</td><td>{getCareStatus(row.due).label}</td></tr>)}</tbody></table>
        </div>

        {profileTab==='Overview'&&<>
        {(selectedHorse.stable_status === 'away' || selectedHorse.returned_stable_at) && (
          <div className={styles.movementNotice}><strong>{selectedHorse.stable_status === 'away' ? 'Away from stable' : 'Last returned'}</strong><span>{selectedHorse.stable_status === 'away' ? `${formatDate(selectedHorse.left_stable_at)}${getMovementLabel(selectedHorse) !== '—' ? ` · ${getMovementLabel(selectedHorse)}` : ''}` : formatDate(selectedHorse.returned_stable_at)}</span></div>
        )}

        <div className={`${styles.profileLowerGrid} ${styles.cleanLowerGrid}`}>
          <section className={styles.profilePanel}>
            <div className={styles.profilePanelHeading}><div><h3>Last recorded</h3></div>{recentActivity.length > 4 ? <button type="button" className={styles.textAction} onClick={() => setShowAllActivity((current) => !current)}>{showAllActivity ? 'Show less' : 'View all'}</button> : <span className={styles.subtleLabel}>Latest records</span>}</div>
            {recentActivity.length ? <div className={styles.activityList}>{(showAllActivity ? recentActivity : recentActivity.slice(0, 4)).map((item) => <div className={styles.activityItem} key={item.id}><div><strong>{item.title}</strong><small>{item.detail}</small></div><time>{formatDate(item.date)}</time></div>)}</div> : <p className={styles.emptyActivity}>No care activity recorded yet.</p>}
          </section>

          <section className={styles.profilePanel}>
            <div className={styles.profilePanelHeading}><div><h3>Basic information</h3></div><button type="button" className={styles.textAction} onClick={() => openHorseEdit(selectedHorse)}>Edit horse</button></div>
            <dl className={styles.detailFacts}>
              <div><dt>Type</dt><dd>{selectedHorse.horse_type || '—'}</dd></div>
              <div><dt>Stable number</dt><dd>{selectedHorse.horse_number || '—'}</dd></div>
              <div><dt>Registered name</dt><dd>{selectedHorse.registered_name || '—'}</dd></div><div><dt>Sire</dt><dd>{selectedHorse.sire_name||'—'}</dd></div><div><dt>Dam</dt><dd>{selectedHorse.dam_name||'—'}</dd></div><div><dt>Dam’s sire</dt><dd>{selectedHorse.damsire_name||'—'}</dd></div>
              <div><dt>UELN</dt><dd>{selectedHorse.ueln || '—'}</dd></div>
              <div><dt>Microchip</dt><dd>{selectedHorse.microchip || '—'}</dd></div>
              <div><dt>Registered sex</dt><dd>{selectedHorse.registered_sex || '—'}</dd></div>
              <div><dt>Date of birth</dt><dd>{formatDate(selectedHorse.birth_date)}</dd></div>
              <div><dt>Food chain</dt><dd>{selectedHorse.food_chain_status || '—'}</dd></div>
              <div><dt>Identification</dt><dd>{selectedHorse.identification_status || '—'}</dd></div>
              <div><dt>Location</dt><dd>{getStableLocationLabel(selectedHorse)}</dd></div>
              <div><dt>Status</dt><dd><span className={`${styles.profileStatus} ${getStatusClass(selectedHorse)}`}>{getStatusLabel(selectedHorse)}</span></dd></div>
              {selectedHorse.show_in_mare_cards && <><div><dt>Pregnant</dt><dd>{yesNo(selectedHorse.pregnant)}</dd></div><div><dt>Last in heat</dt><dd>{formatDate(selectedHorse.last_in_heat_date)}</dd></div>{selectedHorse.pregnancy_notes ? <div><dt>Breeding notes</dt><dd>{selectedHorse.pregnancy_notes}</dd></div> : null}</>}
              <div className={styles.notesFact}><dt>Notes</dt><dd>{noteEditing ? <div className={styles.noteEditor}><textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} rows={3} autoFocus /><div><button type="button" onClick={() => { setNoteEditing(false); setNoteDraft(selectedHorse.notes || '') }}>Cancel</button><button type="button" className={styles.quickPrimary} onClick={() => void saveHorseNote()} disabled={noteSaving}>{noteSaving ? 'Saving…' : 'Save note'}</button></div></div> : <button type="button" className={styles.noteValue} onClick={() => setNoteEditing(true)}>{selectedHorse.notes?.trim() || 'No notes yet'}</button>}{noteFeedback ? <small className={styles.noteFeedback}>{noteFeedback}</small> : null}</dd></div>
            </dl>
          </section>
        </div>
        </>}
        {editingHorse ? <HorseEditDialog horse={editingHorse} onClose={() => setEditingHorse(null)} onSave={saveHorseEdits} /> : null}
      </section>
    )
  }

  return (
    <section className={styles.panel+" "+styles.directory}>
      <div className={styles.header}>
        <div>
          <span className={styles.kicker}>Stable horses</span>
          <h2>Horse List</h2>
          <p>Click any horse to open its full profile.</p>
        </div>

        <div className={styles.countGrid}>{[['Visible horses',filteredHorses.length],['Planning horses',horses.filter(h=>h.active!==false&&h.show_in_rider_planning).length],['Mares',horses.filter(h=>h.active!==false&&['Mare','Mare with foal'].includes(h.horse_type||'')).length],['Foals / young horses',horses.filter(h=>h.active!==false&&['Foal','Young horse'].includes(h.horse_type||'')).length]].map(([label,n],i)=><div className={styles.countBox} key={label}><div className={styles.metricLabel}><HorseIcon kind={['horse','calendar','mare','young'][i]}/><span>{label}</span></div><strong>{n}</strong></div>)}</div>
      </div>

      {listFeedback ? <div className={styles.listFeedback} role="status" aria-live="polite">{listFeedback}</div> : null}

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}><HorseIcon kind="search"/>
          <input
            className={styles.search}
            placeholder="Search horse, number or pedigree..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className={styles.filters}><div className={styles.selectIcon}><HorseIcon kind="pin"/><select className={styles.filter} value={locationFilter} onChange={e=>setLocationFilter(e.target.value)}><option value="All">All locations</option>{Array.from(new Set(horses.map(h=>h.moved_to_location||h.stable_location||'Unknown'))).sort().map(v=><option key={v}>{v}</option>)}</select></div><div className={styles.selectIcon}><HorseIcon kind="horse"/><select className={styles.filter} value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="All">All types</option>{Array.from(new Set(horses.map(h=>h.horse_type||'Unknown'))).sort().map(v=><option key={v}>{v}</option>)}</select></div><label className={styles.planningSwitch}><input type="checkbox" checked={planningOnly} onChange={e=>setPlanningOnly(e.target.checked)}/> Planning only ({horses.filter(h=>h.show_in_rider_planning===true&&h.active!==false).length})</label><label className={styles.planningSwitch}><input type="checkbox" checked={walkerOnly} onChange={e=>{setWalkerOnly(e.target.checked);setPage(0)}}/> Walker only ({horses.filter(h=>h.show_in_walker_planning&&h.active!==false).length})</label>
          <div className={styles.selectIcon}><HorseIcon kind="layers"/><select
            className={styles.filter}
            value={activeFilter}
            onChange={(e) =>
              setActiveFilter(e.target.value as 'All' | 'Active' | 'Inactive')
            }
          >
            <option value="All">All horses</option>
            <option value="Active">Active only</option>
            <option value="Inactive">Inactive only</option>
          </select></div><button className={styles.profileAddButton} onClick={()=>setAdding(true)}><HorseIcon kind="plus"/> Add horse</button>
        </div>
      </div>

      <div className={styles.listLayout}><div className={styles.tableCard}>
        <div className={styles.tableHead}>
          <div>Horse / number</div>
          <div>Pedigree</div>
          <div>Type</div>
          <div>Status</div>
          <div>Location</div>
          <div>Actions</div>
        </div>

        <div className={styles.tableBody}>
          {loading && <div className={styles.emptyState}>Loading horses...</div>}

          {!loading &&
            visibleHorses.map((horse) => (
              <div
                key={horse.id}
                className={styles.row} onClick={()=>void openHorse(horse)}
              >
                <div className={styles.nameCell}>
                  <button type="button" className={styles.nameOpenButton} onClick={e=>{e.stopPropagation();void openHorse(horse)}} title="Open horse profile" aria-label={`Open profile for ${getHorseDisplayName(horse)}`}>{getHorseDisplayName(horse)} <span className={styles.profileArrow} aria-hidden="true">↗</span></button>
                  <div className={styles.nameMetadata}>
                    {horse.horse_number ? <span className={styles.numberBadge}>No. {horse.horse_number}</span> : null}
                  </div>
                </div>

                <button type="button" className={styles.pedigreeCell} onClick={e=>{e.stopPropagation();openHorseEdit(horse)}} aria-label={`Edit pedigree for ${getHorseDisplayName(horse)}`}>{horse.sire_name || horse.dam_name || horse.damsire_name ? <><strong>{horse.sire_name || '—'} × {horse.damsire_name || '—'}</strong>{horse.dam_name && <small>Dam: {horse.dam_name}</small>}</> : <span>+ Add pedigree</span>}</button>
                <div className={styles.tableMuted}>{horse.horse_type || '—'}</div>

                <div>
                  <span className={`${styles.statusPill} ${getStatusClass(horse)}`}>
                    {getStatusLabel(horse)}
                  </span>
                </div>

                <div className={styles.locationCell}><HorseIcon kind="pin"/>{getStableLocationLabel(horse)}</div>

                <div className={styles.rowActions} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
                  <button type="button" className={styles.iconAction+' '+(horse.show_in_rider_planning===true?styles.planningOn:styles.planningOff)} aria-pressed={horse.show_in_rider_planning===true} title={horse.show_in_rider_planning===true?'Remove from planning':'Add to planning'} aria-label={horse.show_in_rider_planning===true?'Remove from planning':'Add to planning'} disabled={planningSaving!==null||horse.active===false} onClick={()=>void togglePlanning(horse)}><HorseIcon kind={horse.show_in_rider_planning===true?'calendar-check':'calendar-plus'}/></button>
                  <button type="button" className={styles.iconAction+' '+(horse.show_in_walker_planning?styles.planningOn:styles.planningOff)} aria-pressed={horse.show_in_walker_planning} title={horse.show_in_walker_planning?'Remove from daily walker planning':'Add to daily walker planning'} aria-label={horse.show_in_walker_planning?'Remove from walker planning':'Add to walker planning'} disabled={planningSaving!==null||horse.active===false} onClick={()=>void toggleWalker(horse)}><HorseIcon kind="walker"/></button>
                  <button type="button" className={styles.iconAction} title="Move horse" aria-label="Move horse" onClick={()=>onMoveHorse?.(horse.id)}><HorseIcon kind="move"/></button>
                  <button type="button" className={styles.iconAction} title="Edit horse" aria-label="Edit horse" onClick={()=>openHorseEdit(horse)}><HorseIcon kind="edit"/></button>
                  <button type="button" className={styles.iconAction+' '+(horse.active===false?styles.planningOn:styles.removeAction)} title={horse.active===false?'Restore horse':'Remove from active list'} aria-label={horse.active===false?'Restore horse':'Remove from active list'} disabled={archivingHorseId===horse.id} onClick={()=>void(horse.active===false?restoreHorse(horse):archiveHorse(horse))}><HorseIcon kind={horse.active===false?'restore':'trash'}/></button>
                </div>
              </div>
            ))}

          {!loading && filteredHorses.length === 0 && (
            <div className={styles.emptyState}>No horses found.</div>
          )}
        </div>
        <div className={styles.pagination}><span>{filteredHorses.length?safePage*pageSize+1:0}–{Math.min((safePage+1)*pageSize,filteredHorses.length)} of {filteredHorses.length} horses</span><div><button disabled={safePage===0} onClick={()=>setPage(safePage-1)}>‹</button>{Array.from({length:pageCount},(_,i)=><button key={i} className={i===safePage?styles.pageActive:''} onClick={()=>setPage(i)}>{i+1}</button>)}<button disabled={safePage+1>=pageCount} onClick={()=>setPage(safePage+1)}>›</button></div><label>Rows <select value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}>{[25,50,100].map(n=><option key={n}>{n}</option>)}</select></label></div>
      </div>
      </div>
      {adding&&<div className={styles.editOverlay}><form className={styles.editDialog} onSubmit={createHorse}><h2>Add horse</h2><label className={styles.editField}>Official name<input required value={newName} onChange={e=>setNewName(e.target.value)}/></label><label className={styles.editField}>Number<input value={newNumber} onChange={e=>setNewNumber(e.target.value)}/></label><label className={styles.editField}>Type<select value={newType} onChange={e=>setNewType(e.target.value as HorseType|' >')}><option value=" >">Select type</option>{['Sport horse','Young horse','Foal','Mare','Mare with foal'].map(t=><option key={t}>{t}</option>)}</select></label>{listFeedback&&<p>{listFeedback}</p>}<div className={styles.editDialogActions}><button type="button" className={styles.rowActionButton} onClick={()=>setAdding(false)} disabled={addBusy}>Cancel</button><button className={styles.profileAddButton} disabled={addBusy}>Save horse</button></div></form></div>}
      {editingHorse ? <HorseEditDialog horse={editingHorse} onClose={() => setEditingHorse(null)} onSave={saveHorseEdits} /> : null}
    </section>
  )
}

function HorseIcon({kind}:{kind:string}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind==='health'?<><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/><path d="M4 12h4l2-4 3 8 2-4h5"/></>:kind==='syringe'?<><path d="m18 2 4 4M16 4l4 4M15 5l4 4L9 19l-4-4L15 5ZM5 15l-2 2 4 4 2-2M3 21l-1 1M11 9l4 4"/></>:kind==='worm'?<path d="M3 18c-2-5 5-7 6-2s7 5 7-1-8-4-8-9 10-6 10 0c0 3-3 3-3 3"/>:kind==='shoe'?<><path d="M7 3 4 5C-3 19 10 26 19 18c5-5 3-10 1-13l-3-2-2 3c5 7 0 13-3 13S4 13 9 6L7 3Z"/></>:kind==='pill'?<><rect x="3" y="7" width="18" height="10" rx="5" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/></>:kind==='lab'?<><path d="M9 3h6M10 3v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 16h10"/></>:kind==='document'?<><path d="M5 3h9l5 5v13H5Z M14 3v6h5M8 13h8M8 17h8"/></>:kind==='dna'?<><path d="M6 3c0 9 12 9 12 18M18 3c0 9-12 9-12 18M8 5h8M8 19h8M9 10h6M9 14h6"/></>:kind==='warning'?<><path d="M12 3 2 21h20L12 3Z M12 9v5M12 17v.1"/></>:kind==='search'?<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>:kind==='pin'?<><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>:kind==='calendar-check'||kind==='calendar-plus'?<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>{kind==='calendar-check'?<path d="m8 15 3 3 5-6"/>:<path d="M12 12v6M9 15h6"/>}</>:kind==='walker'?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7m9 2h-7m-2 2v7M3 12h7"/></>:kind==='move'?<path d="M3 8h18m-5-5 5 5-5 5M21 16H3m5-5-5 5 5 5"/>:kind==='edit'?<><path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14Z"/></>:kind==='trash'?<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>:kind==='restore'?<><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/></>:kind==='calendar'?<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></>:kind==='mare'?<><circle cx="12" cy="8" r="5"/><path d="M12 13v9m-4-4h8"/></>:kind==='layers'?<><path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5"/></>:kind==='plus'?<path d="M12 5v14M5 12h14"/>:kind==='camera'?<><path d="M3 7h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/></>:<><path d="M5 21v-8l5-8V2l5 4 3-1 3 8-4 3-5-3-3 8H5Z"/><circle cx="15.5" cy="9" r=".7"/>{kind==='young'&&<path d="m18 18 2 2 2-2"/>}</>}</svg>}
function HorseEditDialog({
  horse,
  onClose,
  onSave,
}: {
  horse: Horse
  onClose: () => void
  onSave: (horse: Horse, values: HorseEditValues) => Promise<string | null>
}) {
  const initialName = horse.registered_name?.trim() || (/^\d+$/.test(horse.name.trim()) ? '' : horse.name)
  const [name, setName] = useState(initialName)
  const [number, setNumber] = useState(horse.horse_number || '')
  const [type, setType] = useState<HorseType | ''>(horse.horse_type || '')
  const [notes, setNotes] = useState(horse.notes || '')
  const [ueln, setUeln] = useState(horse.ueln || '')
  const [microchip, setMicrochip] = useState(horse.microchip || '')
  const [registeredSex, setRegisteredSex] = useState(horse.registered_sex || '')
  const [birthDate, setBirthDate] = useState(horse.birth_date?.slice(0, 10) || '')
  const [sire,setSire]=useState(horse.sire_name || '')
  const [dam,setDam]=useState(horse.dam_name || '')
  const [damsire,setDamsire]=useState(horse.damsire_name || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, saving])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Enter the horse’s official name.')
      return
    }
    setSaving(true)
    setError('')
    const result = await onSave(horse, {
      name: name.trim() === initialName ? horse.name : name.trim(),
      registered_name: name.trim() === initialName ? horse.registered_name : name.trim(),
      horse_number: number.trim() || null,
      horse_type: type || null,
      notes: notes.trim() || null,
      ueln: ueln.trim() || null,
      microchip: microchip.trim() || null,
      registered_sex: registeredSex.trim() || null,
      birth_date: birthDate || null,
      sire_name: sire.trim() || null,
      dam_name: dam.trim() || null,
      damsire_name: damsire.trim() || null,
    })
    if (result) setError(result)
    setSaving(false)
  }

  return (
    <div className={styles.editOverlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <section className={styles.editDialog} role="dialog" aria-modal="true" aria-labelledby="horse-edit-title">
        <div className={styles.editDialogHeader}>
          <div><span className={styles.kicker}>Horse details</span><h2 id="horse-edit-title">Edit horse</h2><p>Change the main details here. Use Move to record a new location.</p></div>
          <button type="button" className={styles.editCloseButton} aria-label="Close" onClick={onClose} disabled={saving}>×</button>
        </div>
        <form onSubmit={(event) => void submit(event)}>
          <div className={styles.editFormGrid}>
            <label className={styles.editField}>Official horse name<input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required /></label>
            <label className={styles.editField}>Horse number<input value={number} onChange={(event) => setNumber(event.target.value)} maxLength={32} /></label>
            <label className={styles.editField}>Type<select value={type} onChange={(event) => setType(event.target.value as HorseType | '')}><option value="">Choose type</option>{(['Sport horse', 'Young horse', 'Foal', 'Mare', 'Mare with foal'] as HorseType[]).map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
            <label className={`${styles.editField} ${styles.editNotes}`}>Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={5000} /></label>
          </div>
          <div className={styles.pedigreeEdit}><h3>Pedigree</h3><div className={styles.editFormGrid}><label className={styles.editField}>Sire<input value={sire} onChange={e=>setSire(e.target.value)} placeholder="Father" maxLength={160}/></label><label className={styles.editField}>Dam’s sire<input value={damsire} onChange={e=>setDamsire(e.target.value)} placeholder="Mother’s father" maxLength={160}/></label><label className={`${styles.editField} ${styles.editNotes}`}>Dam<input value={dam} onChange={e=>setDam(e.target.value)} placeholder="Mother" maxLength={160}/></label></div></div>
          <details className={styles.editExtra}><summary>Identification details</summary><div className={styles.editFormGrid}><label className={styles.editField}>UELN<input value={ueln} onChange={(event) => setUeln(event.target.value)} maxLength={64} /></label><label className={styles.editField}>Microchip<input value={microchip} onChange={(event) => setMicrochip(event.target.value)} maxLength={64} /></label><label className={styles.editField}>Registered sex<input value={registeredSex} onChange={(event) => setRegisteredSex(event.target.value)} maxLength={40} /></label><label className={styles.editField}>Date of birth<input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label></div></details>
          {error ? <p className={styles.editError} role="alert">{error}</p> : null}
          <div className={styles.editDialogActions}><button type="button" className={styles.rowActionButton} onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className={styles.quickPrimary} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
        </form>
      </section>
    </div>
  )
}

type TrainingRow={id:string;day:string;activity:string;person_id:string|null;state:string;started_at:string|null;finished_at:string|null;remark:string|null}
function HorseTrainingHistory({horseId}:{horseId:string}){
 const [rows,setRows]=useState<TrainingRow[]>([]),[people,setPeople]=useState<Record<string,string>>({}),[error,setError]=useState(''),[loading,setLoading]=useState(true),[filter,setFilter]=useState('All'),[limit,setLimit]=useState(50)
 useEffect(()=>{let active=true;async function load(){setLoading(true);setError('');try{const [r,p]=await Promise.all([supabase.from('stable_board_items').select('id,day,activity,person_id,state,started_at,finished_at,remark').eq('horse_id',horseId).eq('published',true).eq('state','done').in('activity',['Flatwork','Jumping','Lunging','Walker','Hack','Handwalk','Competition','Other']).order('day',{ascending:false}).order('finished_at',{ascending:false}).limit(limit),supabase.rpc('stable_board_staff')]);if(!active)return;if(r.error)throw r.error;setRows((r.data||[]) as TrainingRow[]);if(!p.error)setPeople(Object.fromEntries(((p.data||[]) as {id:string;name:string}[]).map(x=>[x.id,x.name])))}catch(e){if(active)setError(typeof e==='object'&&e&&'message'in e?String(e.message):String(e))}finally{if(active)setLoading(false)}}void load();return()=>{active=false}},[horseId,limit])
 const visible=rows.filter(r=>filter==='All'||r.activity===filter)
 return <div className={styles.trainingHistory}><div className={styles.careRecordHeader}><div><h3>Completed training</h3><small>Recorded on the Stable Board. Dedicated walker sessions are under Horse Walker.</small></div><select aria-label="Filter training activity" value={filter} onChange={e=>setFilter(e.target.value)}>{['All','Flatwork','Jumping','Lunging','Walker','Hack','Handwalk','Competition','Other'].map(a=><option key={a}>{a}</option>)}</select></div>{error&&<p role="alert">{error}</p>}{loading?<p>Loading training history…</p>:visible.length?<div className={styles.historyTable}><table><thead><tr><th>Date</th><th>Activity</th><th>Rider / staff</th><th>Duration</th><th>Remark</th></tr></thead><tbody>{visible.map(r=>{const minutes=r.started_at&&r.finished_at?Math.round((Date.parse(r.finished_at)-Date.parse(r.started_at))/60000):null;return <tr key={r.id}><td>{r.day}</td><td><strong>{r.activity}</strong></td><td>{r.person_id?people[r.person_id]||'—':'—'}</td><td>{minutes!==null&&minutes>0?minutes+' min':'—'}</td><td>{r.remark||'—'}</td></tr>})}</tbody></table></div>:<p className={styles.emptyActivity}>No completed training recorded.</p>}{rows.length===limit&&<button className={styles.rowActionButton} onClick={()=>setLimit(n=>n+50)}>Load more</button>}</div>
}
