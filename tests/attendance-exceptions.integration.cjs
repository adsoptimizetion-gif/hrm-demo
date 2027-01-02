// Run after npm install --no-save --package-lock=false @electric-sql/pglite\n// Usage: node tests/attendance-exceptions.integration.cjs\n// Embedded database only; no network DB or real data.\nconst assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const req=createRequire(path.resolve(__dirname,'../package.json'));
const ts=req('typescript');
const {PGlite}=req('@electric-sql/pglite');
const root=path.resolve(__dirname,'..');
const compile=(file,overrides={})=>{
  const source=fs.readFileSync(path.join(root,file),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const module={exports:{}};
  const localRequire=(name)=>name in overrides ? overrides[name] : req(name);
  new Function('require','module','exports',js)(localRequire,module,module.exports);
  return module.exports;
};
(async()=>{
const pg = new PGlite();
try{
 await pg.exec(`
 CREATE TABLE branches (id int primary key,branch_name text,is_active boolean);
 CREATE TABLE users (id int primary key, employee_code text,full_name text,branch_id int,role text,is_active boolean);
 CREATE TABLE attendance(user_id int,branch_id int,work_date date,check_in_at timestamptz,check_out_at timestamptz,status text,location_status text);
 CREATE TABLE leave_requests(user_id int,branch_id int,start_date date,end_date date,status text);
 CREATE TABLE holidays(branch_id int,holiday_date date);
 CREATE TABLE hr_shift_assignments (user_id int,branch_id int,work_date date,starts_at time,ends_at time,ends_next_day bool,is_day_off bool,late_grace_minutes int);
 CREATE TABLE hr_work_schedules (user_id int,branch_id int,effective_from date,starts_at time,ends_at time,weekdays int[],late_grace_minutes int);
 CREATE TABLE hr_employment (user_id int,started_on date,ended_on date);
 CREATE TABLE outside_checkin_requests (user_id int,branch_id int,work_date date,state text);
 INSERT INTO branches VALUES (1,'Branch A',true),(2,'Branch B',true);
 INSERT INTO users VALUES
 (10,'A-M','Manager A',1,'branch_manager',true),(20,'O','Owner',null,'owner',true),
 (1,'A-1','Fixture A1',1,'staff',true),(2,'A-2','Fixture A2',1,'staff',true),
 (3,'B-1','Fixture B1',2,'staff',true),(4,'A-3','Fixture A3',1,'staff',true),
 (5,'A-4','New Employee',1,'staff',true),(6,'A-5','Inactive',1,'staff',false);
 INSERT INTO attendance VALUES (1,1,'2027-01-01','2027-01-01T08:36:00+07:00','2027-01-01T17:29:00+07:00','late','in_range');
 INSERT INTO hr_shift_assignments VALUES (1,1,'2027-01-01','08:30','17:30',false,false,5),(2,1,'2027-01-01','08:30','17:30',false,false,5),
 (3,2,'2027-01-01','08:30','17:30',false,false,5),(4,1,'2027-01-01','08:30','17:30',false,false,5);
 INSERT INTO hr_work_schedules VALUES (NULL,1,'2026-12-01','08:30','17:30',ARRAY[1,2,3,4,5,6],5);
 INSERT INTO leave_requests VALUES(4,1,'2027-01-01','2027-01-01','pending');
 INSERT INTO outside_checkin_requests VALUES(2,1,'2027-01-01','pending');
 INSERT INTO hr_employment VALUES(5,'2027-01-02',null);
 `);
 let session=null;
 const auth={getSessionUser:async()=>session,isGlobalAdmin:r=>['owner','admin'].includes(r),isManagerOrHR:r=>['owner','admin','supervisor','branch_manager'].includes(r)};
 const sql=async(strings,...values)=>{
   const query=strings.reduce((a,s,i)=>a+s+(i<values.length?'$'+(i+1):''),'');
   const result=await pg.query(query,values);
   return result.rows;
 };
 const {GET}=compile('src/app/api/hr/attendance-exceptions/route.ts',{'@/lib/auth':auth,'@/lib/db':{sql},'@/lib/helpers':compile('src/lib/helpers.ts'),'@/lib/attendance-exceptions':compile('src/lib/attendance-exceptions.ts')});
 async function get(search='?date=2027-01-01'){
  const res=await GET({nextUrl:new URL('http://example.test'+search)});
  return {status:res.status,body:await res.json(),cache:res.headers.get('cache-control')};
 }
 assert.equal((await get()).status,401);
 session={id:1,role:'owner',branch_id:null}; assert.equal((await get()).status,403);
 session={id:10,role:'owner',branch_id:2}; // cookie stale deliberately; DB current role and branch wins.
 assert.equal((await get('?date=2027-01-01&branch=2')).status,403);
 const a=await get(); if(a.status!==200) throw Error(JSON.stringify(a)); 
 assert.equal(a.cache,'no-store');assert.deepEqual(a.body.branches.map(b=>b.id),[1]);
 assert.ok(a.body.rows.every(r=>r.branch_id===1));assert.ok(!a.body.rows.some(r=>[5,6].includes(r.user_id)));
 assert.deepEqual(a.body.rows.find(r=>r.user_id===1).flags,['late','early']);assert.deepEqual(a.body.rows.find(r=>r.user_id===2).flags,['pending_offsite']);assert.deepEqual(a.body.rows.find(r=>r.user_id===4).flags,['pending_leave']);
 assert.equal((await get('?date=2027-02-31')).status,400); assert.equal((await get('?date=2099-01-01')).status,400);
 session={id:20,role:'staff',branch_id:1};const b=await get('?date=2027-01-01&branch=2');
 assert.equal(b.status,200);assert.deepEqual(b.body.rows.map(r=>r.user_id),[3]);assert.deepEqual(b.body.rows[0].flags,['no_punch']);
 // Missing optional schema never silently assumes a workday.
 await pg.exec('DROP TABLE hr_shift_assignments,hr_work_schedules,hr_employment,outside_checkin_requests');
 const c=await get('?date=2027-01-01&branch=2');assert.equal(c.status,200);assert.deepEqual(c.body.rows[0].flags,['unknown_shift']);
 console.log('PASS: exact GET source + PostgreSQL fixture SQL, unauthenticated 401, staff 403 despite stale cookie, current branch scoping, foreign branch denied, global branch filter, pending approval, employee active/employment dates, day diagnostics, missing optional schema, date validation, no-store');
}finally{await pg.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
