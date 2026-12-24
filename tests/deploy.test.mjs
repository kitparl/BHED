import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, copyFileSync, mkdirSync, statSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {join} from 'node:path'
import { spawnSync } from 'node:child_process'
// This exercises shell ordering and guards on Linux. No actual Docker or VPS calls.
test('mock release, backup, refusal, failure recovery and rollback',{skip:process.platform!=='linux'},t=>{
 const base=mkdtempSync(join(tmpdir(),'bhed-deploy-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 copyFileSync('deploy.sh',join(base,'deploy.sh'))
 const state=join(base,'state'),bin=join(base,'bin'),repo=join(base,'repo')
 mkdirSync(bin);mkdirSync(repo);mkdirSync(join(repo,'scripts'))
 copyFileSync('deploy.sh',join(repo,'deploy.sh'))
 function stub(tool,code){writeFileSync(join(bin,tool),'#!/bin/bash\nset -eu\n'+code,{mode:0o755})}
 stub('docker',`echo "$*" >> "$TRACE"
 case "$*" in
  *"pg_dump "*) if [[ -n "$BAD_BACKUP" ]]; then exit 5; fi; echo fixture;;
  *"pg_restore --list"*) grep fixture;;
  *"run --rm --no-deps migrate"*) if [[ -n "$BAD_MIGRATION" ]]; then exit 6; fi;;
  *"up --help"*) echo "--wait-timeout";;
  *"--network none"*) grep -q fixture;;
 esac
 exit 0`)
 stub('curl','[[ "$BHED_TAG" != "$BAD_TAG" ]]')
 stub('git',`case "$*" in
 'rev-parse --show-toplevel') pwd -P;;
 'rev-parse HEAD') echo "$REV";;
 'status --porcelain') echo "$DIRTY";;
 *) exit 12;;
 esac`)
 const rev='a'.repeat(40),rev2='b'.repeat(40)
 const env={PATH:bin+':'+process.env.PATH,HOME:base,BHED_STATE_DIR:state,TRACE:join(base,'trace'),REV:rev,BAD_TAG:'',DIRTY:'',BAD_BACKUP:'',BAD_MIGRATION:''}
 function run(ok,...args){
  const r=spawnSync('bash',['deploy.sh',...args],{cwd:repo,env,encoding:'utf8'})
  assert.equal(r.status===0,ok,args.join(' ')+' '+r.stderr)
  return r
 }
 run(false,'init','http://example.org')
 run(true,'init','https://game.example.org')
 const config=join(state,'config.env')
 assert.equal(statSync(config).mode&0o777,0o600)
 const saved=readFileSync(config,'utf8')
 run(false,'init','https://other.example.org')
 assert.equal(readFileSync(config,'utf8'),saved)
 run(false,'release')
 writeFileSync(join(repo,'Dockerfile'),'test-only')
 writeFileSync(join(repo,'scripts/verify-release.sh'),'exit 0')
 run(true,'doctor')
 run(false,'update')
 run(true,'release')
 const current=()=>readFileSync(join(state,'current'),'utf8').trim()
 assert.equal(current(),rev)
 env.REV=rev2;env.DIRTY='x';run(false,'update');env.DIRTY=''
 env.BAD_BACKUP='1';run(false,'update');env.BAD_BACKUP=''
 env.BAD_MIGRATION='1';run(false,'update');env.BAD_MIGRATION=''
 assert.equal(current(),rev)
 env.BAD_TAG=rev2
 assert.match(run(false,'update').stdout,/Restored/)
 assert.equal(current(),rev)
 env.BAD_TAG=''
 run(true,'update');assert.equal(current(),rev2)
 assert.ok(readdirSync(join(state,'backups')).some(f=>f.endsWith('.dump')))
 const dump=join(state,'backups',readdirSync(join(state,'backups')).find(f=>f.endsWith('.dump')))
 run(true,'verify-backup',dump)
 run(false,'verify-backup',join(base,'missing.dump'))
 run(true,'update')
 run(true,'rollback');assert.equal(current(),rev)
})
