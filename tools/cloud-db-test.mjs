import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const db=new PGlite()
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222'
try{
 await db.exec(`create role authenticated;create role anon;create schema auth;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 grant usage on schema auth to authenticated;`)
 await db.exec(await readFile(new URL('../supabase/migrations/001_workspace.sql',import.meta.url),'utf8'))
 await db.exec('create publication supabase_realtime')
 const realtime=await readFile(new URL('../supabase/migrations/20270101092434_workspace_realtime.sql',import.meta.url),'utf8')
 await db.exec(realtime)
 await db.exec(realtime)
 assert.equal((await db.query("select * from pg_publication_tables where pubname='supabase_realtime' and tablename='campus_workspaces'")).rows.length,1)
 await db.exec(await readFile(new URL('../supabase/migrations/20270101092836_connection_check.sql',import.meta.url),'utf8'))
 async function verifyExample(){
  assert.deepEqual((await db.query('select title from public.todos')).rows,[{title:'Check the CampusRelay connection'}])
  for(const sql of ["insert into public.todos values ('unexpected')","update public.todos set title='changed'","delete from public.todos"]){
   await assert.rejects(db.query(sql),/permission denied/)
  }
 }
 await db.exec('set role anon')
 await verifyExample()
 await assert.rejects(db.query('select * from campus_workspaces'),/permission denied/)
 await db.exec(`set role authenticated;set test.uid='${a}'`)
 await verifyExample()
 const insert="insert into campus_workspaces(snapshot) values ('{}') returning revision"
 const revision=(await db.query(insert)).rows[0].revision
 const update="update campus_workspaces set snapshot='{}' where revision=$1 returning revision"
 assert.notEqual((await db.query(update,[revision])).rows[0].revision,revision)
 assert.equal((await db.query(update,[revision])).rows.length,0)
 await db.exec(`set test.uid='${b}'`)
 assert.equal((await db.query('select * from campus_workspaces')).rows.length,0)
 assert.equal((await db.query("update campus_workspaces set snapshot='{}' returning *")).rows.length,0)
 assert.equal((await db.query('delete from campus_workspaces returning *')).rows.length,0)
 await db.query(insert)
 console.log('Local PostgreSQL passed read-only sample, anonymous backup denial, two owners, isolation, version change and stale write checks')
}finally{await db.close()}
