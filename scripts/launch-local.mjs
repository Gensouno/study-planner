import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

// The first request on the original 5186 socket wakes the local service.
await promisify(execFile)('/usr/bin/open', ['/Applications/学习计划.app'])
