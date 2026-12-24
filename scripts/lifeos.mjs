// Read only a short allowlist of filenames and known dependency names and deployment conventions.
// No arbitrary text, command strings, paths, package versions or secret values leave the scan.
import {lstatSync, readFileSync, realpathSync, mkdirSync, writeFileSync, constants, existsSync} from 'node:fs'
import {resolve, join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)))
function kind(p,type){
 try{const s=lstatSync(p);return !s.isSymbolicLink() && (type==='dir'?s.isDirectory():s.isFile()&&s.size<=524288)}catch{return false}
}
const supplied=process.argv[2]||process.env.LIFEOS_PATH
const choices=supplied?[resolve(supplied)]:['LifeOS','lifeos','life-os'].map(n=>resolve(root,'..',n))
const candidate=choices.find(c=>kind(c,'dir')&&realpathSync(c)!==root)
const report={available:Boolean(candidate),markers:[],packages:[],workflow:[]}
if(candidate){
 const base=realpathSync(candidate)
 const markers=['pnpm-lock.yaml','package-lock.json','yarn.lock','bun.lock','turbo.json','compose.yaml','docker-compose.yml','docker-compose.yaml','compose.yml','Dockerfile','Caddyfile','deploy.sh','update.sh','scripts/deploy.sh','scripts/update.sh','.github/workflows/deploy.yml','prisma/schema.prisma','tsconfig.json','Makefile']
 function allowed(path){
  const parts=path.split('/');let p=base
  for(const part of parts.slice(0,-1)){p=join(p,part);if(!kind(p,'dir'))return false}
  return kind(join(base,path),'file')
 }
 report.markers=markers.filter(allowed)
 // Classify known operations in standard maintenance entry points.
 // Emit fixed labels only. A match may be a comment, so it is only a signal.
 const patterns=[
   ['compose',/docker[ -]compose/],['git-fetch',/git\s+fetch/],['git-pull',/git\s+pull/],
   ['fast-forward-only',/--ff-only/],['backup',/pg_dump|backup/],['migration',/migrat/],
   ['readiness',/health|readiness|--wait/],['rollback',/rollback|roll_back/],
   ['proxy',/caddy/],['process-manager',/pm2|systemctl/],['build',/--build|run build/]
 ]
 for(const file of ['deploy.sh','update.sh','scripts/deploy.sh','scripts/update.sh']){
  if(!allowed(file))continue
  try{
   const program=readFileSync(join(base,file),'utf8')
   report.workflow.push({file,signals:patterns.filter(([,pattern])=>pattern.test(program)).map(([label])=>label)})
  }catch{report.workflow.push({file,unreadable:true})}
 }
 const known=['react','next','vite','typescript','tailwindcss','@nestjs/core','express','fastify','pg','prisma','@prisma/client','drizzle-orm','typeorm','vitest','jest','@playwright/test','zod','i18next','eslint','prettier']
 for(const dir of ['','apps/web/','apps/api/','frontend/','backend/','web/','server/','client/']){
  const path=dir+'package.json'
  if(!allowed(path))continue
  try{
   const data=JSON.parse(readFileSync(join(base,path),'utf8'))
   report.packages.push({manifest:path,tools:known.filter(k=>Object.hasOwn(data.dependencies||{},k)||Object.hasOwn(data.devDependencies||{},k)),tasks:['dev','build','start','lint','test','migrate','deploy','update'].filter(k=>Object.hasOwn(data.scripts||{},k))})
  }catch{report.packages.push({manifest:path,unreadable:true})}
 }
}
const local=join(root,'.local')
if(!existsSync(local))mkdirSync(local,{mode:0o700})
if(!kind(local,'dir'))throw Error('Unsafe .local directory')
const out=join(local,'lifeos-summary.json')
if(existsSync(out)&&(!kind(out,'file')||lstatSync(out).nlink!==1))throw Error('Unsafe summary path')
writeFileSync(out,JSON.stringify(report,null,2),{flag:constants.O_WRONLY|constants.O_CREAT|constants.O_TRUNC|constants.O_NOFOLLOW,mode:0o600})
console.log(report.available?'LifeOS conventions summarized in .local/lifeos-summary.json':'No local LifeOS checkout detected. Continuing with BHED defaults.')
