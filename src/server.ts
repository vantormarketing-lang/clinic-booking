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
// Render terminates TLS and forwards the client IP in one trusted proxy hop.
app.set("trust proxy",1);
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'","data:"],connectSrc:["'self'",...(authOrigin?[authOrigin]:[])],objectSrc:["'none'"],frameAncestors:["'none'"],baseUri:["'self'"]}}}));
const origins=(process.env.CORS_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean);
app.use(cors({origin(o,cb){if(!o||origins.includes(o))return cb(null,true);cb(new Error("origin denied"));},methods:["GET","POST","PATCH"],allowedHeaders:["Content-Type","Authorization"]}));
app.use(express.json({limit:"30kb"}));
app.use("/api/public",rateLimit({windowMs:60000,max:60,standardHeaders:true,legacyHeaders:false}));
app.get("/api/config",(_q,r)=>{const authUrl=process.env.NEON_AUTH_BASE_URL;if(!authUrl)return r.status(503).json({error:"auth_unconfigured"});r.json({neonAuthBaseUrl:authUrl});});
app.use("/api",api);
app.use(express.static("public"));
app.get("/health",(_q,r)=>r.json({ok:true}));
app.get("/health/db",async(_q,r)=>{try{await pool.query("SELECT 1");r.json({ok:true,database:true});}catch{r.status(503).json({ok:false,database:false});}});
app.use((e:any,_q:any,r:any,_n:any)=>{console.error("Request error",e?.message);r.status(500).json({error:"internal_error"});});
const port=Number(process.env.PORT||3000);
// Apply the additive doctor-location schema migration to the DATABASE_URL this service actually uses.
// This avoids the app crashing when Railway points to a database branch missing the column.
async function start(){
  try{
    await pool.query("ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS address text");
    const identity=await pool.query("SELECT current_database() AS db, current_schema() AS schema, EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='doctors' AND column_name='address') AS doctor_address_column");
    console.log("DB startup migration ok",identity.rows[0]);
  }catch(e:any){
    console.error("DB startup migration failed",e?.code||e?.message);
  }
  app.listen(port,()=>console.log("Clinic API on "+port));
}
void start();
