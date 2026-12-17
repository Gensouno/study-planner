import { createServer } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const vite = await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
const {buildBlankState} = await vite.ssrLoadModule('/src/lib/seed.ts')
const {prepareLocalPlanBatch} = await vite.ssrLoadModule('/src/lib/local-plan-batch.ts')
const {createPlanVersion} = await vite.ssrLoadModule('/src/lib/versions.ts')
await vite.close()
const before = buildBlankState()
const today = before.settings.startDate
const {next} = prepareLocalPlanBatch(before, {
  revision:'fixture', groups:[{id:'unit',title:'合成单元'}],
  tasks:[{id:'lesson',groupId:'unit',title:'合成练习',estimatedMinutes:25,scheduledDate:today}],
  goals:[{title:'合成目标',linkedTaskGroupIds:['unit']}],
})
const event = {id:'change',type:'future-replanning',action:'repair',title:'合成调整',description:'',
  affectedDates:[today],affectedGoalIds:[],affectedGroupIds:['unit'],affectedAssignmentIds:['lesson'],createdAt:new Date().toISOString()}
next.planVersions = [createPlanVersion(before,next,event,'合成版本')]
next.conflictBackups = [JSON.stringify(before)]
const worker = readdirSync('dist-desktop/assets').find(name=>name.startsWith('proposal.worker-'))
const probe = readFileSync('scripts/wk-probe.js','utf8')
const edited = '验收-' + randomUUID().slice(0,8)
const profile = randomUUID().replaceAll('-', '').slice(0, 16)
for (const restart of [false,true]) {
  const input = '(' + probe + ')(' + JSON.stringify({next,event,edited,worker,restart}) + ')'
  const run = spawnSync('src-tauri/target/release/examples/wk',[],{
    input, encoding:'utf8', timeout:55000, env:{ ...process.env, XUJIN_WK_TEST_PROFILE:profile },
  })
  console.log(run.status,run.stdout,run.stderr)
  if(run.status!==0 || !run.stdout.startsWith('PASS | ')) process.exit(1)
}
