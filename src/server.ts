import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { api } from "./routes.js";
import { pool } from "./db.js";

const app=express();
const authOrigin=(()=>{try{return process.env.NEON_AUTH_BASE_URL?new URL(process.env.NEON_AUTH_BASE_URL).origin:null;}catch{return null;}})();
app.disable("x-powered-by");
app.set("trust proxy",1);
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'","data:"],connectSrc:["'self'",...(authOrigin?[authOrigin]:[])],objectSrc:["'none'"],frameAncestors:["'none'"],baseUri:["'self'"]}}}));
const origins=(process.env.CORS_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean);
app.use(cors({origin(o,cb){if(!o||origins.includes(o))return cb(null,true);cb(new Error("origin denied"));},methods:["GET","POST","PATCH"],allowedHeaders:["Content-Type","Authorization"]}));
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
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='doctors' AND column_name='address'
        ) AS doctor_address
    `);
    const schemaReady=Boolean(rows[0]?.doctor_staff_links&&rows[0]?.doctor_address);
    return r.status(schemaReady?200:503).json({ok:schemaReady,database:true,schema:schemaReady,checks:rows[0]});
  }catch{
    return r.status(503).json({ok:false,database:false,schema:false});
  }
});
app.use((e:any,_q:any,r:any,_n:any)=>{
  console.error("Request error",e?.message);
  r.status(e?.message==="origin denied"?403:500).json({error:e?.message==="origin denied"?"origin_denied":"internal_error"});
});

const port=Number(process.env.PORT||3000);
const migrationFiles=[
  "001_booking_indexes.sql",
  "002_operational_indexes.sql",
  "003_doctor_staff_links.sql",
  "004_doctor_locations.sql"
];

async function runMigrations(){
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",["orvana-schema-migrations"]);
    for(const filename of migrationFiles){
      const sql=await readFile(resolve(process.cwd(),"migrations",filename),"utf8");
      await client.query(sql);
    }
    const verification=await client.query(`
      SELECT
        to_regclass('public.doctor_staff_links') IS NOT NULL AS doctor_staff_links,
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
    const ready=verification.rows[0];
    if(!ready?.doctor_staff_links||!ready?.doctor_address||!ready?.doctor_clinic_unique){
      throw new Error("required_database_schema_missing");
    }
    await client.query("COMMIT");
    console.log("Database migrations ready",ready);
  }catch(error){
    try{await client.query("ROLLBACK")}catch{}
    throw error;
  }finally{
    client.release();
  }
}

async function start(){
  await runMigrations();
  app.listen(port,()=>console.log("Clinic API on "+port));
}
void start().catch(async(error:any)=>{
  console.error("Clinic API startup blocked by database migration",error?.code||error?.message);
  await pool.end();
  process.exitCode=1;
});
