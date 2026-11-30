import {Router} from "express";import {timingSafeEqual,createHash} from "node:crypto";import {pool} from "./db.js";import {requireIdentity,requireStaff,requireRole} from "./auth.js";import {z} from "zod";export const api=Router();const uuid=z.string().uuid();const transitions:Record<string,string[]>={booked:["confirmed","cancelled","no_show","arrived"],confirmed:["arrived","cancelled","no_show"],arrived:["in_progress","cancelled","no_show"],in_progress:["done"],done:[],cancelled:[],no_show:[]};const booking=z.object({clinicId:uuid,doctorId:uuid,fullName:z.string().trim().min(2).max(120),phone:z.string().regex(/^01[0-9]{9}$/),startsAt:z.string().datetime(),visitType:z.enum(["checkup","consultation","followup"])});const scheduleEntry=z.object({weekday:z.number().int().min(0).max(6),startTime:z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),endTime:z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)});const scheduleList=z.object({schedules:z.array(scheduleEntry).max(28)}).superRefine((value,ctx)=>{const byDay=new Map<number,{startTime:string;endTime:string;index:number}[]>();value.schedules.forEach((item,index)=>{if(item.startTime>=item.endTime){ctx.addIssue({code:z.ZodIssueCode.custom,path:["schedules",index,"endTime"],message:"invalid_interval"});}const list=byDay.get(item.weekday)||[];list.push({...item,index});byDay.set(item.weekday,list);});for(const list of byDay.values()){list.sort((a,b)=>a.startTime.localeCompare(b.startTime));for(let i=1;i<list.length;i++){if(list[i].startTime<list[i-1].endTime){ctx.addIssue({code:z.ZodIssueCode.custom,path:["schedules",list[i].index],message:"overlapping_intervals"});}}}});api.get("/public/:slug",async(req,res)=>{const {rows}=await pool.query("SELECT c.id,c.slug,c.name,c.phone,c.address,c.whatsapp_number,c.timezone,b.primary_color,b.secondary_color,b.logo_url,b.welcome_message FROM clinics c LEFT JOIN clinic_branding b ON b.clinic_id=c.id WHERE c.slug=$1",[req.params.slug]);if(!rows[0])return res.status(404).json({error:"clinic_not_found"});res.json(rows[0]);});api.get("/public/:slug/doctors",async(req,res)=>{const {rows}=await pool.query("SELECT d.id,d.name,d.specialty,d.slot_minutes,d.fee,d.address FROM doctors d JOIN clinics c ON c.id=d.clinic_id WHERE c.slug=$1 AND d.is_active ORDER BY d.name",[req.params.slug]);res.json(rows);});api.get("/public/:slug/schedules",async(req,res)=>{const {rows}=await pool.query("SELECT s.doctor_id,s.weekday,s.start_time,s.end_time,d.slot_minutes FROM schedules s JOIN doctors d ON d.id=s.doctor_id JOIN clinics c ON c.id=d.clinic_id WHERE c.slug=$1 AND d.is_active ORDER BY s.doctor_id,s.weekday,s.start_time",[req.params.slug]);res.json(rows);});api.get("/public/:slug/busy",async(req,res)=>{const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(req.query.date),doctor=uuid.safeParse(req.query.doctorId);if(!date.success||!doctor.success)return res.status(400).json({error:"invalid_query"});const clinic=await pool.query("SELECT id,timezone FROM clinics WHERE slug=$1",[req.params.slug]);if(!clinic.rows[0])return res.status(404).json({error:"clinic_not_found"});const validDoctor=await pool.query("SELECT id FROM doctors WHERE id=$1 AND clinic_id=$2 AND is_active",[doctor.data,clinic.rows[0].id]);if(!validDoctor.rowCount)return res.status(400).json({error:"doctor_unavailable"});const {rows}=await pool.query("WITH bounds AS (SELECT (($2::date)::timestamp AT TIME ZONE timezone) start_at, ((($2::date+1)::timestamp) AT TIME ZONE timezone) end_at FROM clinics WHERE slug=$1) SELECT a.starts_at,a.ends_at FROM appointments a,bounds b WHERE a.clinic_id=$3 AND a.doctor_id=$4 AND a.starts_at < b.end_at AND a.ends_at > b.start_at AND a.status NOT IN ('cancelled','no_show') UNION ALL SELECT t.starts_at,t.ends_at FROM time_off t,bounds b WHERE t.doctor_id=$4 AND t.starts_at < b.end_at AND t.ends_at > b.start_at",[req.params.slug,date.data,clinic.rows[0].id,doctor.data]);res.json(rows);});api.post("/public/:slug/bookings",async(req,res)=>{const rawKey=req.header("idempotency-key")||"";if(!/^[A-Za-z0-9-]{16,128}$/.test(rawKey))return res.status(400).json({error:"idempotency_key_required"});const keyHash=createHash("sha256").update(rawKey).digest("hex");const parsed=booking.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"invalid_booking",details:parsed.error.flatten()});const b=parsed.data,client=await pool.connect();try{await client.query("BEGIN");const c=await client.query("SELECT id FROM clinics WHERE slug=$1 AND id=$2",[req.params.slug,b.clinicId]);if(!c.rowCount){await client.query("ROLLBACK");return res.status(400).json({error:"clinic_mismatch"});}const idem=await client.query("INSERT INTO public.booking_idempotency(clinic_id,key_hash) VALUES($1,$2) ON CONFLICT(clinic_id,key_hash) DO NOTHING RETURNING key_hash",[b.clinicId,keyHash]);if(!idem.rowCount){const prior=await client.query("SELECT response_json FROM public.booking_idempotency WHERE clinic_id=$1 AND key_hash=$2",[b.clinicId,keyHash]);await client.query("ROLLBACK");if(prior.rows[0]?.response_json)return res.status(200).json(prior.rows[0].response_json);return res.status(409).json({error:"idempotency_in_progress"});}const d=await client.query("SELECT id,slot_minutes FROM doctors WHERE clinic_id=$1 AND id=$2 AND is_active",[b.clinicId,b.doctorId]);if(!d.rowCount){await client.query("ROLLBACK");return res.status(400).json({error:"doctor_unavailable"});}const start=new Date(b.startsAt);if(start<=new Date()){await client.query("ROLLBACK");return res.status(400).json({error:"past_time"});}const end=new Date(start.getTime()+Number(d.rows[0].slot_minutes)*60000);const scheduled=await client.query("SELECT 1 FROM clinics c JOIN schedules s ON s.doctor_id=$2 JOIN doctors d ON d.id=s.doctor_id WHERE c.id=$1 AND EXTRACT(DOW FROM ($3::timestamptz AT TIME ZONE c.timezone))::int=s.weekday AND ($3::timestamptz AT TIME ZONE c.timezone)::time >= s.start_time AND ($4::timestamptz AT TIME ZONE c.timezone)::time <= s.end_time AND EXTRACT(SECOND FROM ($3::timestamptz AT TIME ZONE c.timezone))=0 AND mod(EXTRACT(EPOCH FROM (($3::timestamptz AT TIME ZONE c.timezone)::time-s.start_time)),d.slot_minutes*60)=0",[b.clinicId,b.doctorId,start.toISOString(),end.toISOString()]);if(!scheduled.rowCount){await client.query("ROLLBACK");return res.status(400).json({error:"outside_schedule"});}const blocked=await client.query("SELECT 1 FROM time_off WHERE doctor_id=$1 AND starts_at<$3 AND ends_at>$2 LIMIT 1",[b.doctorId,start.toISOString(),end.toISOString()]);if(blocked.rowCount){await client.query("ROLLBACK");return res.status(409).json({error:"doctor_time_off"});}const p=await client.query("INSERT INTO patients(clinic_id,full_name,phone) VALUES($1,$2,$3) ON CONFLICT(clinic_id,phone) DO UPDATE SET full_name=EXCLUDED.full_name RETURNING id",[b.clinicId,b.fullName,b.phone]);const a=await client.query("INSERT INTO appointments(clinic_id,doctor_id,patient_id,starts_at,ends_at,visit_type,status) VALUES($1,$2,$3,$4,$5,$6,'booked') RETURNING id,starts_at,ends_at,manage_token",[b.clinicId,b.doctorId,p.rows[0].id,start.toISOString(),end.toISOString(),b.visitType]);const response={booking:a.rows[0]};await client.query("UPDATE public.booking_idempotency SET response_json=$3,booking_id=$4 WHERE clinic_id=$1 AND key_hash=$2",[b.clinicId,keyHash,response,a.rows[0].id]);await client.query("INSERT INTO public.audit_events(clinic_id,actor_type,event_type,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5,$6)",[b.clinicId,"public","booking.created","appointment",a.rows[0].id,JSON.stringify({doctorId:b.doctorId,visitType:b.visitType})]);await client.query("COMMIT");res.status(201).json(response);}catch(e:any){await client.query("ROLLBACK");if(e?.code==="23P01")return res.status(409).json({error:"slot_taken"});console.error("booking failure",e?.code||e?.message);res.status(500).json({error:"booking_failed"});}finally{client.release();}});api.get("/staff/me",requireStaff,async(req,res)=>{const user=await pool.query('SELECT name,email FROM neon_auth."user" WHERE id::text=$1 LIMIT 1',[req.staff!.userId]);res.set("Cache-Control","no-store").json({staff:{...req.staff,name:user.rows[0]?.name??null,email:user.rows[0]?.email??null}});});api.get("/staff/appointments",requireStaff,requireRole("owner","receptionist","doctor"),async(req,res)=>{const from=z.string().datetime().safeParse(req.query.from),to=z.string().datetime().safeParse(req.query.to);if(!from.success||!to.success)return res.status(400).json({error:"from_and_to_required"});let doctorId:string|undefined;
if(req.staff!.role==="doctor"){const link=await pool.query("SELECT doctor_id FROM public.doctor_staff_links WHERE user_id=$1 AND clinic_id=$2",[req.staff!.userId,req.staff!.clinicId]);if(!link.rows[0])return res.status(403).json({error:"doctor_not_linked"});doctorId=link.rows[0].doctor_id;}
const {rows}=await pool.query("SELECT a.id,a.starts_at,a.ends_at,a.status,a.visit_type,a.queue_number,p.full_name,p.phone,d.name doctor_name FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id WHERE a.clinic_id=$1 AND a.starts_at >=$2 AND a.starts_at <$3 AND ($4::uuid IS NULL OR a.doctor_id=$4) ORDER BY a.starts_at LIMIT 500",[req.staff!.clinicId,from.data,to.data,doctorId||null]);res.json(rows);});async function recordStaffAudit(clinicId:string,userId:string,eventType:string,entityType:string,entityId:string,details:Record<string,unknown>){try{await pool.query("INSERT INTO public.audit_events(clinic_id,actor_user_id,actor_type,event_type,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5,$6,$7)",[clinicId,userId,"staff",eventType,entityType,entityId,JSON.stringify(details)]);}catch(error:any){console.error("audit write failed",error?.code||error?.message);}}\napi.patch("/staff/appointments/:id/status",requireStaff,requireRole("owner","receptionist","doctor"),async(req,res)=>{const id=uuid.safeParse(req.params.id),status=z.enum(["confirmed","cancelled","no_show","arrived","in_progress","done"]).safeParse(req.body?.status);if(!id.success||!status.success)return res.status(400).json({error:"invalid_request"});
if(req.staff!.role==="doctor"){
 if(!["arrived","in_progress","done"].includes(status.data))return res.status(403).json({error:"doctor_status_forbidden"});
 const link=await pool.query("SELECT doctor_id FROM public.doctor_staff_links WHERE user_id=$1 AND clinic_id=$2",[req.staff!.userId,req.staff!.clinicId]);
 if(!link.rows[0])return res.status(403).json({error:"doctor_not_linked"});
 const current=await pool.query("SELECT status FROM appointments WHERE id=$1 AND clinic_id=$2 AND doctor_id=$3",[id.data,req.staff!.clinicId,link.rows[0].doctor_id]);
 if(!current.rows[0])return res.status(404).json({error:"appointment_not_found"});
 if(current.rows[0].status===status.data)return res.json({id:id.data,status:status.data});if(!transitions[current.rows[0].status]?.includes(status.data))return res.status(409).json({error:"invalid_status_transition"});
 const {rows}=await pool.query("UPDATE appointments SET status=$1 WHERE id=$2 AND clinic_id=$3 AND doctor_id=$4 AND status=$5 RETURNING id,status",[status.data,id.data,req.staff!.clinicId,link.rows[0].doctor_id,current.rows[0].status]);
 if(!rows[0])return res.status(409).json({error:"status_conflict"});void recordStaffAudit(req.staff!.clinicId,req.staff!.userId,"appointment.status_changed","appointment",id.data,{from:current.rows[0].status,to:status.data});return res.json(rows[0]);
}
const current=await pool.query("SELECT status FROM appointments WHERE id=$1 AND clinic_id=$2",[id.data,req.staff!.clinicId]);if(!current.rows[0])return res.status(404).json({error:"appointment_not_found"});if(current.rows[0].status===status.data)return res.json({id:id.data,status:status.data});if(!transitions[current.rows[0].status]?.includes(status.data))return res.status(409).json({error:"invalid_status_transition"});const {rows}=await pool.query("UPDATE appointments SET status=$1 WHERE id=$2 AND clinic_id=$3 AND status=$4 RETURNING id,status",[status.data,id.data,req.staff!.clinicId,current.rows[0].status]);if(!rows[0])return res.status(409).json({error:"status_conflict"});void recordStaffAudit(req.staff!.clinicId,req.staff!.userId,"appointment.status_changed","appointment",id.data,{from:current.rows[0].status,to:status.data});res.json(rows[0]);});api.get("/staff/audit",requireStaff,requireRole("owner"),async(req,res)=>{const limit=z.coerce.number().int().min(1).max(100).default(50).safeParse(req.query.limit);if(!limit.success)return res.status(400).json({error:"invalid_limit"});const {rows}=await pool.query("SELECT id,actor_user_id,actor_type,event_type,entity_type,entity_id,details,created_at FROM public.audit_events WHERE clinic_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2",[req.staff!.clinicId,limit.data]);res.set("Cache-Control","no-store").json(rows);});\napi.get("/staff/doctors",requireStaff,async(req,res)=>{const linkedUserColumn=req.staff!.role==="owner"?"l.user_id linked_user_id":"NULL::text linked_user_id";const {rows}=await pool.query("SELECT d.id,d.name,d.specialty,d.slot_minutes,d.fee,d.address,d.is_active,"+linkedUserColumn+" FROM doctors d LEFT JOIN public.doctor_staff_links l ON l.doctor_id=d.id AND l.clinic_id=d.clinic_id WHERE d.clinic_id=$1 ORDER BY d.name",[req.staff!.clinicId]);res.json(rows);});api.get("/staff/doctors/:id/details",requireStaff,async(req,res)=>{const id=uuid.safeParse(req.params.id);if(!id.success)return res.status(400).json({error:"invalid_doctor_id"});if(req.staff!.role==="doctor"){const link=await pool.query("SELECT doctor_id FROM public.doctor_staff_links WHERE user_id=$1 AND clinic_id=$2",[req.staff!.userId,req.staff!.clinicId]);if(!link.rows[0]||link.rows[0].doctor_id!==id.data)return res.status(403).json({error:"doctor_scope_forbidden"});}const {rows}=await pool.query("SELECT d.id,d.name,d.specialty,d.slot_minutes,d.fee,d.address,d.is_active,d.created_at,CASE WHEN $3='owner' THEN l.user_id ELSE NULL END AS linked_user_id FROM public.doctors d LEFT JOIN public.doctor_staff_links l ON l.doctor_id=d.id AND l.clinic_id=d.clinic_id WHERE d.id=$1 AND d.clinic_id=$2",[id.data,req.staff!.clinicId,req.staff!.role]);if(!rows[0])return res.status(404).json({error:"doctor_not_found"});const schedules=await pool.query("SELECT weekday,to_char(start_time,'HH24:MI') AS start_time,to_char(end_time,'HH24:MI') AS end_time FROM public.schedules WHERE doctor_id=$1 ORDER BY weekday,start_time",[id.data]);res.set("Cache-Control","no-store").json({doctor:rows[0],schedules:schedules.rows});});api.post("/staff/doctors/:id/link",requireStaff,requireRole("owner"),async(req,res)=>{const id=uuid.safeParse(req.params.id),body=z.object({userId:z.string().trim().min(1).max(200)}).safeParse(req.body);if(!id.success||!body.success)return res.status(400).json({error:"invalid_request"});const doctor=await pool.query("SELECT id FROM doctors WHERE id=$1 AND clinic_id=$2",[id.data,req.staff!.clinicId]);if(!doctor.rowCount)return res.status(404).json({error:"doctor_not_found"});const targetStaff=await pool.query("SELECT role FROM public.staff WHERE user_id=$1 AND clinic_id=$2",[body.data.userId,req.staff!.clinicId]);if(!targetStaff.rowCount)return res.status(404).json({error:"staff_user_not_found"});if(targetStaff.rows[0].role!=="doctor")return res.status(400).json({error:"staff_user_not_doctor"});const existingUser=await pool.query("SELECT doctor_id FROM public.doctor_staff_links WHERE user_id=$1 AND clinic_id=$2",[body.data.userId,req.staff!.clinicId]);if(existingUser.rowCount&&existingUser.rows[0].doctor_id!==id.data)return res.status(409).json({error:"user_already_linked"});const existingDoctor=await pool.query("SELECT user_id FROM public.doctor_staff_links WHERE doctor_id=$1 AND clinic_id=$2",[id.data,req.staff!.clinicId]);if(existingDoctor.rowCount&&existingDoctor.rows[0].user_id!==body.data.userId)return res.status(409).json({error:"doctor_already_linked"});try{const {rows}=await pool.query("INSERT INTO public.doctor_staff_links(user_id,clinic_id,doctor_id) VALUES($1,$2,$3) ON CONFLICT(user_id,clinic_id) DO UPDATE SET doctor_id=EXCLUDED.doctor_id RETURNING user_id,doctor_id",[body.data.userId,req.staff!.clinicId,id.data]);res.json(rows[0]);}catch(e:any){if(e?.code==="23505")return res.status(409).json({error:"link_conflict"});console.error("doctor link failure",e?.code||e?.message);res.status(500).json({error:"link_failed"});}});api.patch("/staff/doctors/:id/address",requireStaff,requireRole("owner"),async(req,res)=>{const id=uuid.safeParse(req.params.id),body=z.object({address:z.string().trim().max(400)}).safeParse(req.body);if(!id.success||!body.success)return res.status(400).json({error:"invalid_request"});const {rows}=await pool.query("UPDATE doctors SET address=$1 WHERE clinic_id=$2 AND id=$3 RETURNING id,address",[body.data.address||null,req.staff!.clinicId,id.data]);if(!rows[0])return res.status(404).json({error:"doctor_not_found"});res.json(rows[0]);});api.post("/staff/doctors",requireStaff,requireRole("owner"),async(req,res)=>{const body=z.object({name:z.string().trim().min(2).max(120),specialty:z.string().trim().min(2).max(120).nullable().optional(),slotMinutes:z.number().int().min(5).max(240).default(20),fee:z.number().finite().min(0).max(1000000).nullable().optional(),address:z.string().trim().max(400).nullable().optional(),isActive:z.boolean().default(true),schedules:z.array(scheduleEntry).max(28).default([])}).strict().safeParse(req.body);if(!body.success)return res.status(400).json({error:"invalid_request",details:body.error.flatten()});const checked=scheduleList.safeParse({schedules:body.data.schedules});if(!checked.success)return res.status(400).json({error:"invalid_schedule",details:checked.error.flatten()});if(body.data.isActive&&!body.data.schedules.length)return res.status(400).json({error:"schedule_required_for_active_doctor"});const client=await pool.connect();try{await client.query("BEGIN");const {rows}=await client.query("INSERT INTO public.doctors(clinic_id,name,specialty,slot_minutes,fee,address,is_active) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,name,specialty,slot_minutes,fee,address,is_active",[req.staff!.clinicId,body.data.name,body.data.specialty??null,body.data.slotMinutes,body.data.fee??null,body.data.address||null,body.data.isActive]);const doctor=rows[0];for(const interval of body.data.schedules){await client.query("INSERT INTO public.schedules(doctor_id,weekday,start_time,end_time) VALUES($1,$2,$3,$4)",[doctor.id,interval.weekday,interval.startTime,interval.endTime]);}await client.query("COMMIT");return res.status(201).json({...doctor,schedule_count:body.data.schedules.length});}catch(error:any){await client.query("ROLLBACK");console.error("doctor create failed",error?.code||error?.message);return res.status(500).json({error:"doctor_create_failed"});}finally{client.release();}});api.get("/staff/doctors/:id/schedules",requireStaff,requireRole("owner"),async(req,res)=>{const id=uuid.safeParse(req.params.id);if(!id.success)return res.status(400).json({error:"invalid_doctor_id"});const doctor=await pool.query("SELECT id FROM public.doctors WHERE id=$1 AND clinic_id=$2",[id.data,req.staff!.clinicId]);if(!doctor.rowCount)return res.status(404).json({error:"doctor_not_found"});const {rows}=await pool.query("SELECT id,weekday,to_char(start_time,'HH24:MI') AS start_time,to_char(end_time,'HH24:MI') AS end_time FROM public.schedules WHERE doctor_id=$1 ORDER BY weekday,start_time",[id.data]);res.json(rows);});
api.put("/staff/doctors/:id/schedules",requireStaff,requireRole("owner"),async(req,res)=>{const id=uuid.safeParse(req.params.id),body=scheduleList.safeParse(req.body);if(!id.success||!body.success)return res.status(400).json({error:"invalid_schedule",details:body.success?undefined:body.error.flatten()});const client=await pool.connect();try{await client.query("BEGIN");const doctor=await client.query("SELECT id,is_active FROM public.doctors WHERE id=$1 AND clinic_id=$2 FOR UPDATE",[id.data,req.staff!.clinicId]);if(!doctor.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"doctor_not_found"});}if(doctor.rows[0].is_active&&!body.data.schedules.length){await client.query("ROLLBACK");return res.status(400).json({error:"schedule_required_for_active_doctor"});}await client.query("DELETE FROM public.schedules WHERE doctor_id=$1",[id.data]);for(const interval of body.data.schedules){await client.query("INSERT INTO public.schedules(doctor_id,weekday,start_time,end_time) VALUES($1,$2,$3,$4)",[id.data,interval.weekday,interval.startTime,interval.endTime]);}await client.query("COMMIT");res.json({doctorId:id.data,scheduleCount:body.data.schedules.length});}catch(error:any){await client.query("ROLLBACK");console.error("schedule update failed",error?.code||error?.message);res.status(500).json({error:"schedule_update_failed"});}finally{client.release();}});
api.patch("/staff/doctors/:id",requireStaff,requireRole("owner"),async(req,res)=>{const id=uuid.safeParse(req.params.id),body=z.object({isActive:z.boolean().optional(),name:z.string().trim().min(2).max(120).optional(),specialty:z.string().trim().min(2).max(120).nullable().optional(),slotMinutes:z.number().int().min(5).max(240).optional(),fee:z.number().finite().min(0).max(1000000).nullable().optional()}).strict().refine(v=>Object.keys(v).length>0).safeParse(req.body);if(!id.success||!body.success)return res.status(400).json({error:"invalid_request",details:body.success?undefined:body.error.flatten()});const assignments:string[]=[],values:any[]=[];const add=(column:string,value:any)=>{values.push(value);assignments.push(column+"=$"+values.length)};if("isActive" in body.data)add("is_active",body.data.isActive);if("name" in body.data)add("name",body.data.name);if("specialty" in body.data)add("specialty",body.data.specialty);if("slotMinutes" in body.data)add("slot_minutes",body.data.slotMinutes);if("fee" in body.data)add("fee",body.data.fee);values.push(req.staff!.clinicId);const clinicParam=values.length;values.push(id.data);const idParam=values.length;const {rows}=await pool.query("UPDATE public.doctors SET "+assignments.join(",")+" WHERE clinic_id=$"+clinicParam+" AND id=$"+idParam+" RETURNING id,name,specialty,slot_minutes,fee,address,is_active",values);if(!rows[0])return res.status(404).json({error:"doctor_not_found"});res.json(rows[0]);});
 
// Public status lets the setup screen know whether first-owner bootstrap is still available.
api.get("/public/:slug/bootstrap-status", async (req, res) => {
  const clinic = await pool.query("SELECT id FROM clinics WHERE slug=$1", [req.params.slug]);
  if (!clinic.rows[0]) return res.status(404).json({ error: "clinic_not_found" });
  const count = await pool.query("SELECT count(*)::int AS count FROM public.staff WHERE clinic_id=$1", [clinic.rows[0].id]);
  res.set("Cache-Control", "no-store").json({ available: Number(count.rows[0].count) === 0, bootstrapConfigured: Boolean(process.env.OWNER_BOOTSTRAP_TOKEN) });
});

// First owner can be assigned once only, after email/password sign-up and JWT verification.
api.post("/staff/bootstrap-owner", requireIdentity, async (req, res) => {
  const submitted = typeof req.body?.bootstrapToken === "string" ? req.body.bootstrapToken : "";
  const expected = process.env.OWNER_BOOTSTRAP_TOKEN || "";
  if (!expected || !submitted) return res.status(503).json({ error: "owner_bootstrap_not_configured" });

  const actualBuffer = Buffer.from(submitted);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    return res.status(403).json({ error: "invalid_bootstrap_token" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["orvana-first-owner"]);
    const clinic = await client.query("SELECT id FROM public.clinics WHERE slug=$1", ["demo-clinic"]);
    if (!clinic.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "clinic_not_found" });
    }
    const user = await client.query('SELECT id FROM neon_auth."user" WHERE id::text=$1 LIMIT 1', [req.authUserId]);
    if (!user.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(401).json({ error: "auth_user_not_found" });
    }
    const count = await client.query("SELECT count(*)::int AS count FROM public.staff WHERE clinic_id=$1", [clinic.rows[0].id]);
    if (Number(count.rows[0].count) > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "owner_already_initialized" });
    }
    await client.query(
      "INSERT INTO public.staff(user_id,clinic_id,role) VALUES($1,$2,'owner')",
      [req.authUserId, clinic.rows[0].id]
    );
    await client.query("COMMIT");
    return res.status(201).json({ role: "owner", clinicId: clinic.rows[0].id });
  } catch (error: any) {
    await client.query("ROLLBACK");
    console.error("owner bootstrap failed", error?.code || error?.message);
    return res.status(500).json({ error: "owner_bootstrap_failed" });
  } finally {
    client.release();
  }
});

// Team accounts must already exist in Neon Auth. Only the owner can grant clinic roles.
api.get("/staff/team", requireStaff, requireRole("owner"), async (req, res) => {
  const { rows } = await pool.query(
    'SELECT s.user_id,u.name,u.email,s.role,l.doctor_id,d.name AS doctor_name,s.created_at FROM public.staff s LEFT JOIN neon_auth."user" u ON u.id::text=s.user_id LEFT JOIN public.doctor_staff_links l ON l.user_id=s.user_id AND l.clinic_id=s.clinic_id LEFT JOIN public.doctors d ON d.id=l.doctor_id AND d.clinic_id=s.clinic_id WHERE s.clinic_id=$1 ORDER BY s.created_at,s.user_id',
    [req.staff!.clinicId]
  );
  res.json(rows);
});

api.post("/staff/team", requireStaff, requireRole("owner"), async (req, res) => {
  const body = z.object({
    email: z.string().trim().email().max(256),
    role: z.enum(["doctor", "receptionist"]),
    doctorId: uuid.optional(),
  }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "invalid_request" });
  if (body.data.role === "doctor" && !body.data.doctorId) {
    return res.status(400).json({ error: "doctor_id_required" });
  }
  if (body.data.role === "receptionist" && body.data.doctorId) {
    return res.status(400).json({ error: "doctor_id_not_allowed" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query(
      'SELECT id FROM neon_auth."user" WHERE lower(email)=lower($1) LIMIT 1',
      [body.data.email]
    );
    if (!user.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "auth_user_not_found" });
    }

    if (body.data.role === "doctor") {
      const doctor = await client.query(
        "SELECT id FROM public.doctors WHERE id=$1 AND clinic_id=$2",
        [body.data.doctorId, req.staff!.clinicId]
      );
      if (!doctor.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "doctor_not_found" });
      }
    }

    const added = await client.query(
      "INSERT INTO public.staff(user_id,clinic_id,role) VALUES($1,$2,$3) ON CONFLICT(user_id,clinic_id) DO NOTHING RETURNING user_id,role",
      [user.rows[0].id.toString(), req.staff!.clinicId, body.data.role]
    );
    if (!added.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "staff_already_exists" });
    }

    if (body.data.role === "doctor") {
      await client.query(
        "INSERT INTO public.doctor_staff_links(user_id,clinic_id,doctor_id) VALUES($1,$2,$3)",
        [user.rows[0].id.toString(), req.staff!.clinicId, body.data.doctorId]
      );
    }
    await client.query("COMMIT");
    return res.status(201).json({ userId: user.rows[0].id.toString(), role: body.data.role });
  } catch (error: any) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") return res.status(409).json({ error: "doctor_already_linked" });
    console.error("staff create failed", error?.code || error?.message);
    return res.status(500).json({ error: "staff_create_failed" });
  } finally {
    client.release();
  }
});
