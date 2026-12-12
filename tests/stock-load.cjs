// Run only against disposable local PostgreSQL. Requires Node and pg.
const {Client}=require('pg'),fs=require('fs'),assert=require('node:assert/strict');
const conf={host:'127.0.0.1',port:5461,user:'postgres',database:'postgres'};
const sql=prefix=>fs.readFileSync('supabase/migrations/'+fs.readdirSync('supabase/migrations').find(x=>x.startsWith(prefix)),'utf8');
async function main(){
 const root=new Client(conf);await root.connect();
 const db='cgpt_'+Date.now();await root.query('create database '+db);
 const c=new Client({...conf,database:db});await c.connect();const clients=[];
 try{
 await c.query(`do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if; end$$;
 create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('cgpt.user',true)::uuid$$;
 grant usage on schema auth to authenticated;create publication supabase_realtime;`);
 await c.query(sql('20261209'));await c.query(sql('20261212'));
 const ids=(await c.query("insert into auth.users select gen_random_uuid(),'cgpt'||i||'@example.invalid','{}' from generate_series(1,51)i returning id")).rows;
 await c.query("update public.profiles set status='approved' where id<>$1",[ids[50].id]);
 await Promise.all(ids.map(async({id},i)=>{const conn=clients[i]=new Client({...conf,database:db});await conn.connect();await conn.query("select set_config('cgpt.user',$1,false)",[id]);await conn.query('set role authenticated')}));
 const run=async(i,p)=>(await clients[i].query('select public.stock_commit($1) result',[p])).rows[0].result;
 const row=(id,l,q,k,w='F')=>({_id:'cgpt'+id,l,d:'2026-12-12',nt:'cgpt',w,q,k});
 const init=(l,q)=>({rows:[row(l,l,q,'입고')],lot:{id:l,rec:{c:'M',u:'kg',n:l}}});
 await assert.rejects(run(50,init('cgptDenied',1)),/DENIED/);
 await assert.rejects(clients[1].query("insert into public.docs(coll,id) values('ledger','cgpt')"),/row-level/);
 for(const n of [30,50]){
 const l='cgpt'+n,first=init(l,100);await run(0,first);assert.equal(await run(0,first),'duplicate');
 const batch=async(tag,q,expected)=>{
 const t=performance.now();const result=await Promise.all(Array.from({length:n},(_,i)=>run(i,{rows:[row(l+tag+i,l,q,'출고')]}).catch(e=>{if(e.message!=='STOCK_SHORT')throw e;return 'blocked'})));
 const saved=result.filter(x=>x==='saved').length;assert.equal(saved,expected);console.log(n,tag,saved,'saved',n-saved,'blocked',Math.round(performance.now()-t),'ms')};
 await batch('valid',-1,n);await batch('over',-5,(100-n)/5);
 const total=(await c.query("select sum((value->>'q')::numeric) q from docs,jsonb_each(data->'tx') where coll='ledger' and value->>'l'=$1",[l])).rows[0].q;
 assert.equal(Number(total),0);await assert.rejects(run(0,{cancel:first.rows[0]._id}),/SHORT/);
 await assert.rejects(run(0,{rows:[row(l+'adj',l,1,'조정')],expected:9}),/STALE/);
 }
 const l='cgptMove';await run(0,init(l,12));
 const a=row('A',l,-3,'이동출고'),b=row('B',l,3,'이동입고','R');a.lk=b._id;b.lk=a._id;
 await run(0,{rows:[a,b]});await run(1,{rows:[row('C',l,-1,'출고','R')]});
 await assert.rejects(run(0,{cancel:a._id}),/SHORT/);
 await run(1,{cancel:'cgptC'});await run(0,{cancel:b._id});assert.equal(await run(1,{cancel:a._id}),'duplicate');
 const raced=init('cgptDouble',6);
 const retries=clients.slice(0,30);
 await Promise.all(retries.map(conn=>conn.query("select set_config('cgpt.user',$1,false)",[ids[0].id])));
 const tries=await Promise.all(retries.map((_,i)=>run(i,raced)));
 await Promise.all(retries.map((conn,i)=>conn.query("select set_config('cgpt.user',$1,false)",[ids[i].id])));
 assert.equal(tries.filter(t=>t==='saved').length,1);
 const future=init('cgptHistory',5);future.rows[0].d='2026-12-14';await run(1,future);
 await assert.rejects(run(2,{rows:[row('past','cgptHistory',-1,'출고')]}),/SHORT/);
 const closed=init('cgptClosed',4);
 await c.query("insert into docs(coll,id) values('closings','2026-12')");
 await assert.rejects(run(1,closed),/CLOSED/);
 const bad=init('cgptFraction',2.5);bad.rows[0].d='2027-01-01';Object.assign(bad.lot.rec,{u:'팩',c:'P'});
 await assert.rejects(run(1,bad),/PACK/);
 assert.equal((await c.query("select count(*) n from docs where coll='lots' and data->'lots' ? 'cgptFraction'")).rows[0].n,'0');
 console.log('PASS concurrent retry x30, past shortage, closed month, partial lot rollback');
 console.log('PASS approval, duplicate, shortage, stale adjustment, movement rollback');
 }finally{await Promise.all(clients.map(x=>x.end()));await c.end();await root.query('drop database '+db);await root.end()}
}
main().catch(e=>{console.error(e.message,e.position,e.where);process.exit(1)})
