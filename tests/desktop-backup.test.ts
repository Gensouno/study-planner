import { expect, it, vi } from 'vitest'
import { buildBlankState } from '../src/lib/seed'
import { SCHEMA_VERSION } from '../src/types'
import { normalizeReplacement, validateBackup } from '../src/platform/backup'

vi.mock('../src/platform/desktop', () => ({desktop:true}))

it('rejects unsupported, partial, ambiguous and credential-bearing input before replacement', () => {
  const state = buildBlankState()
  for (const patch of [
    { schemaVersion: SCHEMA_VERSION + 1 }, { assignments: undefined },
    { taskGroups:[{ id:'same' },{ id:'same' }] }, { timer:{ assignmentId:'gone' } },
    { access_token:'not-a-session' },
  ]) expect(validateBackup({...state,...patch}, 'json').success).toBe(false)
  expect(validateBackup({version: 9,taskGroups:[]}, 'json').success).toBe(true)
})

it('keeps complete history across both preview and restore, without appending duplicates', () => {
  const plan = buildBlankState()
  const snapshot = JSON.stringify(plan)
  plan.conflictBackups = [snapshot,snapshot,snapshot,snapshot]
  plan.replanHistory = Array.from({length:12}, (_, index) => ({
    id:String(index),createdAt:plan.updatedAt,label:'合成版本',mode:'repair',moveCount:0,snapshot,
  }))
  const preview = normalizeReplacement(validateBackup(plan, 'json').data!)
  const restored = normalizeReplacement(preview)
  expect(restored.replanHistory).toEqual(plan.replanHistory)
  expect(restored.conflictBackups).toEqual(plan.conflictBackups)
  expect(normalizeReplacement(restored).replanHistory).toHaveLength(12)
})
