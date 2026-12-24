import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync, symlinkSync, existsSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
const read = path => readFileSync(path,'utf8')
const json = path => JSON.parse(read(path))
function sandbox(t){
 const base=mkdtempSync(join(tmpdir(),'bhed kit '))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 for(const file of ['start.sh','update.sh','deploy.sh','scripts/lifeos.mjs','prompts/build.md','prompts/update.md']){
  mkdirSync(dirname(join(base,file)),{recursive:true});copyFileSync(file,join(base,file))
 }
 return base
}
test('70 arcs cover 350 distinct briefs and 35 bosses',()=>{
 const arcs=json('design/arcs.json')
 const rows=read('design/campaign.csv').trim().split(/\r?\n/).slice(1)
 assert.equal(arcs.length,70); assert.equal(rows.length,350)
 assert.equal(new Set(arcs.map(a=>a.title)).size,70)
 const ids=new Set()
 for(const [index,line] of rows.entries()){
  const arc=arcs[Math.floor(index/5)], n=index%50+1
  const id='GNPDTMU'[Math.floor(index/50)]+String(n).padStart(2,'0')
  assert.equal(line.split(',')[0],id)
  assert.ok(line.includes(','+arc.arc+','))
  assert.ok(line.includes(','+(n===50?'final':n%10===0?'boss':'normal')+','))
  ids.add(id)
 }
 assert.equal(ids.size,350)
 assert.equal(rows.filter(row=>/,(boss|final),/.test(row)).length,35)
})
test('paired starter strings have matching placeholders',()=>{
 for(const [key,pair] of Object.entries(json('design/copy.json'))){
  assert.equal(pair.length,2)
  const names=s=>(s.match(/\{\w+\}/g)||[]).sort()
  assert.ok(pair.every(text=>text.trim()),key)
  assert.deepEqual(names(pair[0]),names(pair[1]),key)
 }
})
test('internal README links exist',()=>{
 for(const [,target] of read('README.md').matchAll(/\]\(([^)]+)\)/g))assert.ok(existsSync(target),target)
})
test('read-only scan filters values and ignores symlinks',t=>{
 const base=sandbox(t),source=join(base,'fake lifeos')
 mkdirSync(source)
 const contents='{"scripts":{"deploy":"NEVER_PRINT"},"dependencies":{"react":"HIDDEN"}}'
 writeFileSync(join(source,'package.json'),contents)
 writeFileSync(join(source,'.env'),'SECRET_VALUE')
 writeFileSync(join(source,'update.sh'),'# NEVER_PRINT\ndocker compose up --wait\ntouch DO_NOT_RUN')
 symlinkSync(join(source,'.env'),join(source,'Dockerfile'))
 const result=spawnSync(process.execPath,['scripts/lifeos.mjs',source],{cwd:base,encoding:'utf8'})
 assert.equal(result.status,0,result.stderr)
 const out=read(join(base,'.local/lifeos-summary.json'))
 assert.doesNotMatch(out+result.stdout,/SECRET_VALUE|NEVER_PRINT|HIDDEN|Dockerfile/)
 assert.match(out,/readiness/);assert.doesNotMatch(out,/DO_NOT_RUN/);assert.equal(existsSync(join(base,'DO_NOT_RUN')),false)
 assert.match(out,/react/);assert.match(out,/deploy/)
 assert.equal(read(join(source,'package.json')),contents)
 assert.equal(read(join(source,'.env')),'SECRET_VALUE')
})
test('launch and update send a single prompt, no eval',t=>{
 const base=sandbox(t)
 writeFileSync(join(base,'claude'),'#!/bin/sh\ntest "$#" = 1 || exit 2\nprintf "%s" "$1"\n',{mode:0o755})
 const opts={cwd:base,encoding:'utf8',env:{...process.env,PATH:base+':'+process.env.PATH,LIFEOS_PATH:join(base,'absent')}}
 const a=spawnSync('bash',['start.sh'],opts)
 assert.equal(a.status,0,a.stderr);assert.match(a.stdout,/Build BHED/)
 const value='Slow motion $(touch NEVER) "0.5x"'
 const b=spawnSync('bash',['update.sh',value],opts)
 assert.equal(b.status,0,b.stderr);assert.ok(b.stdout.endsWith(value))
 assert.equal(existsSync(join(base,'NEVER')),false)
 assert.equal(spawnSync('bash',['update.sh'],opts).status,2)
})
