import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { accountSettings, requireAccount } from '../services/auth.js';
import { createAdminRouter } from '../routes/admin.js';
import { flows, openapi } from '../services/engineeringDocs.js';

const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const student = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
async function start(t, configured, guest = false) {
  const app = express();
  const settings = accountSettings(guest ? {} : { SUPABASE_URL:'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY:'public' });
  app.use('/api/admin', requireAccount(settings, async (_url, options) => {
    const token = options.headers.Authorization;
    if (token === 'Bearer owner') return {ok:true,json:async()=>({id:owner,role:'authenticated'})};
    if (token === 'Bearer student') return {ok:true,json:async()=>({id:student,role:'authenticated'})};
    return {ok:false,status:401};
  }), createAdminRouter({FAHHEM_ADMIN_USER_ID:configured}));
  const server=app.listen(0);
  await once(server,'listening');
  t.after(()=>server.close());
  return (path, token, spoof = false)=>fetch(`http://127.0.0.1:${server.address().port}/api/admin/${path}${spoof?'?accountId='+owner:''}`,{headers:{...(token?{Authorization:'Bearer '+token}:{}),...(spoof?{'X-User-Id':owner}:{})}});
}
test('owner-only routes require a verified account ID and do not trust spoofed IDs',async t=>{
  const request=await start(t,owner.toUpperCase());
  for (const path of ['access','explorer']) {
    assert.equal((await request(path)).status,401);
    assert.equal((await request(path,'forged',true)).status,401);
    const denied=await request(path,'student',true);
    assert.equal(denied.status,403);
    assert.equal(denied.headers.get('cache-control'),'private, no-store');
  }
  const access=await request('access','owner');
  assert.deepEqual(await access.json(),{allowed:true});
  const docs=await request('explorer','owner');
  assert.equal(docs.status,200);
  assert.equal(docs.headers.get('cache-control'),'private, no-store');
  const body=await docs.json();
  assert.deepEqual(body,{flows,openapi});
  assert.ok(!JSON.stringify(body).includes(owner));
});
test('unset or malformed owner config and guest mode fail closed',async t=>{
  for(const id of ['', 'student@example.com','not-a-uuid']) {
    const request=await start(t,id);
    assert.equal((await request('access','owner')).status,403);
    assert.equal((await request('explorer','owner')).status,403);
  }
  const guest=await start(t,owner,true);
  assert.equal((await guest('explorer','owner',true)).status,401);
});
test('OpenAPI covers all Express routes and differentiates direct Supabase and uncached flows',()=>{
  const expect=['/api/health','/api/explain','/api/questions','/api/exam','/api/ask','/api/audio','/api/admin/access','/api/admin/explorer'];
  assert.deepEqual(Object.keys(openapi.paths).sort(),expect.sort());
  assert.equal(openapi.paths['/api/health'].get.security.length,0);
  assert.equal(openapi.paths['/api/ask'].post.responses[200].headers,undefined);
  for (const path of ['/api/explain','/api/questions','/api/exam','/api/audio']) assert.ok(openapi.paths[path].post.responses[200].headers['X-Fahhem-Cache']);
  for (const item of flows.filter(f=>f.kind==='direct')) assert.ok(!item.path.includes('/api/'));
  assert.equal(new Set(flows.map(f=>f.id)).size,flows.length);
  const walk=value=>{
    if(!value||typeof value!=='object')return;
    if(value.$ref) assert.ok(openapi.components.schemas[value.$ref.split('/').at(-1)]);
    Object.values(value).forEach(walk);
  };
  walk(openapi);
});
