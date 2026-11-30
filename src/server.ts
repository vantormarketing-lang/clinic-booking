import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { api } from "./routes.js";
import { pool } from "./db.js";

const app=express();
const authOrigin=(()=>{try{return process.env.NEON_AUTH_BASE_URL?new URL(process.env.NEON_AUTH_BASE_URL).origin:null;}catch{return null;}})();
app.disable("x-powered-by");
app.set("trust proxy",1);
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'","data:"],connectSrc:["'self'",...(authOrigin?[authOrigin]:[])],objectSrc:["'none'"],frameAncestors:["'none'"],baseUri:["'self'"]}}}));
const origins=(process.env.CORS_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean);
app.use(cors({origin(o,cb){if(!o||origins.includes(o))return cb(null,true);cb(new Error("origin denied"));},methods:["GET","POST","PATCH","PUT"],allowedHeaders:["Content-Type","Authorization","Idempotency-Key"]}));
app.use(express.json({limit:"30kb"}));
app.use("/api/public",rateLimit({windowMs:60000,max:60,standardHeaders:true,legacyHeaders:false}));
app.get("/api/config",(_q,r)=>{const authUrl=process.env.NEON_AUTH_BASE_URL;if(!authUrl)return r.status(503).json({error:"auth_unconfigured"});r.set("Cache-Control","no-store").json({neonAuthBaseUrl:authUrl});});
app.use("/api",api);
app.use(express.static("public"));
app.get("/health",(_q,r)=>r.json({ok:true}));
app.get("/health/db",async(_q,r)=>{
  try{
    const {rows}=await pool.query(`
      SELECT
        to_regclass('public.doctor_staff_links') IS NOT NULL AS doctor_staff_links,
      to_regclass('public.booking_idempotency') IS NOT NULL AS booking_idempotency,
      to_regclass('public.audit_events') IS NOT NULL AS audit_events,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='booking_idempotency' AND column_name='request_hash') AS idempotency_request_hash,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='doctors' AND column_name='address'
        ) AS doctor_address,
        EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname='doctors_id_clinic_unique'
            AND conrelid='public.doctors'::regclass
        ) AS doctor_clinic_unique
    `);
    const checks=rows[0];
    const schemaReady=Boolean(checks?.doctor_staff_links&&checks?.doctor_address&&checks?.doctor_clinic_unique&&checks?.booking_idempotency&&checks?.audit_events&&checks?.idempotency_request_hash);
    return r.status(schemaReady?200:503).json({ok:schemaReady,database:true,schema:schemaReady,checks});
  }catch{
    return r.status(503).json({ok:false,database:false,schema:false});
  }
});
app.use((e:any,_q:any,r:any,_n:any)=>{
  console.error("Request error",e?.message);
  r.status(e?.message==="origin denied"?403:500).json({error:e?.message==="origin denied"?"origin_denied":"internal_error"});
});

const port=Number(process.env.PORT||3000);

async function verifySchema(){
  const {rows}=await pool.query(`
    SELECT
      to_regclass('public.doctor_staff_links') IS NOT NULL AS doctor_staff_links,
      to_regclass('public.booking_idempotency') IS NOT NULL AS booking_idempotency,
      to_regclass('public.audit_events') IS NOT NULL AS audit_events,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='booking_idempotency' AND column_name='request_hash') AS idempotency_request_hash,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='doctors' AND column_name='address'
      ) AS doctor_address,
      EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname='doctors_id_clinic_unique'
          AND conrelid='public.doctors'::regclass
      ) AS doctor_clinic_unique
  `);
  const ready=rows[0];
  if(!ready?.doctor_staff_links||!ready?.doctor_address||!ready?.doctor_clinic_unique||!ready?.booking_idempotency||!ready?.audit_events||!ready?.idempotency_request_hash){
    throw new Error("required_database_schema_missing");
  }
  console.log("Database schema ready",ready);
}

async function start(){
  await verifySchema();
  app.listen(port,()=>console.log("Clinic API on "+port));
}
void start().catch(async(error:any)=>{
  console.error("Clinic API startup blocked by database schema check",error?.code||error?.message);
  await pool.end();
  process.exitCode=1;
});
