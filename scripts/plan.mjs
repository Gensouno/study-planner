import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

try {
  const [command, file] = process.argv.slice(2)
  if (!['read', 'preview', 'apply'].includes(command) || (command !== 'read' && !file)) {
    throw new Error('用法：npm run plan -- read | preview 修改.json | apply 修改.json')
  }

  const port = Number(process.env.STUDY_PLANNER_API_PORT ?? '5186')
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('STUDY_PLANNER_API_PORT 无效。')
  const credentialFile = join(tmpdir(), `study-planner-api-${process.getuid?.() ?? 'local'}`, `${port}.json`)
  const url = `http://127.0.0.1:${port}/api/local-plan`
  // A launchd socket can start a fresh service with a new token on this very request.
  try {
    await fetch(`${url}/status`, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw new Error('本地服务未启动。请检查按需服务，或运行 npm run local。')
  }
  const { token } = JSON.parse(await readFile(credentialFile, 'utf8'))
  const headers = { authorization: `Bearer ${token}` }
  let response
  try {
    if (command === 'read') {
      response = await fetch(url, { headers })
    } else {
      const input = JSON.parse(await readFile(file, 'utf8'))
      response = await fetch(`${url}/batch`, {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ ...input, preview: command === 'preview' }),
      })
    }
  } catch (error) {
    if (error instanceof TypeError && error.message === 'fetch failed') throw new Error('本机接口未运行。请先运行 npm run local。')
    throw error
  }
  const result = await response.json()
  const output = JSON.stringify(result, null, 2)
  if (response.ok) console.log(output)
  else { console.error(output); process.exitCode = 1 }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
