import { describe, expect, it } from 'vitest'
import { goalProgress } from '../src/lib/goals'
import {
  buildIntakeCsvTemplate, editImportRow, intakeDraftSignature, intakeSummary,
  parsePastedText, parseTableRows, readIntakeFile,
} from '../src/lib/intake'
import { appendIntakeDraft, createIntakeBatchRecord } from '../src/lib/intake-batches'
import { prepareBatch } from '../src/lib/prepare-intake'
import { buildBlankState, normalizeState } from '../src/lib/seed'
import { validateStateInput } from '../src/lib/state-schema'

function stage(text: string, state = buildBlankState()) {
  const parsed = parsePastedText(text)
  expect(parsed.issues).toEqual([])
  const now = '2026-12-13T08:00:00.000Z'
  const batch = createIntakeBatchRecord('新内容', now)
  for (const draft of parsed.drafts) appendIntakeDraft(batch, draft, 'paste', now)
  state.intakeBatches.push(batch)
  return { batch, state, preview: (ids?: string[]) => prepareBatch(state, batch.id, ids, true) }
}

describe('original intake page → local task tables', () => {
  it('treats a lecture or question range as one action, keeping ordinals and subsection numbers', async () => {
    const text = '观看第 3 节网课 45 分钟\n做选择题 1-20 25 分钟\n3.1.8 栈的应用\n408 第 2 章习题'
    const pasted = parsePastedText(text)
    expect(pasted.drafts.map(d => d.title)).toEqual(['观看第 3 节网课', '做选择题 1-20', '3.1.8 栈的应用', '408 第 2 章习题'])
    expect(pasted.drafts.every(d => d.kind === 'single')).toBe(true)
    expect((await readIntakeFile(new File([text], '任务.txt'))).drafts).toEqual(pasted.drafts)
    const { state, createdGroupIds } = stage(text).preview()
    expect(createdGroupIds).toEqual([])
    expect(state.assignments.map(t => t.estimatedMinutes)).toEqual([45, 25, 30, 30])
    expect(state.assignments.every(t => t.groupId === '' && t.standalone && !t.scheduledDate)).toBe(true)
    expect(state.goals).toHaveLength(0)
  })

  it('uses distinct task/group columns in either order and only creates the named unit once', () => {
    const { state, batch, preview } = stage([
      '任务组名称,任务名称,预计分钟,计划日期,科目,备注,目标名称',
      '栈与队列,观看第 3 节网课,45,2026-12-15,数据结构,课程A,数据结构第一轮',
      '栈与队列,做选择题 1–20,30,2026-12-16,数据结构,,',
      ',日语复习,15,,日语,独立笔记,数据结构第一轮',
    ].join('\n'))
    expect(intakeSummary(batch.taskGroups)).toEqual({ assignmentCount: 3, groupCount: 1, goalCount: 1, minutes: 90 })
    const result = preview()
    expect(state.assignments).toEqual([])
    expect(state.taskGroups).toEqual([])
    expect(state.goals).toEqual([])
    expect(result.createdGroupIds).toHaveLength(1)
    const [group] = result.state.taskGroups
    expect(group).toMatchObject({ title: '栈与队列', subject: '数据结构', quantity: 2 })
    const [video, questions, words] = result.state.assignments
    expect(video).toMatchObject({ groupId: group.id, index: 1, title: '观看第 3 节网课', estimatedMinutes: 45, scheduledDate: '2026-12-15', locked: false, notes: '课程A' })
    expect(questions).toMatchObject({ groupId: group.id, index: 2, title: '做选择题 1–20', estimatedMinutes: 30, scheduledDate: '2026-12-16' })
    expect(words).toMatchObject({ groupId: '', subject: '日语', notes: '独立笔记' })
    expect(result.state.goals).toHaveLength(1)
    expect(result.state.goals[0]).toMatchObject({ latestDate: '', linkedTaskGroupIds: [], linkedAssignmentIds: [video.id, words.id] })

    const next = stage('任务名称,任务组,目标\n栈与队列,,\n订正错题,栈与队列,数据结构第一轮', result.state).preview()
    expect(next.createdGroupIds).toEqual([])
    expect(next.state.assignments.at(-1)).toMatchObject({ title: '订正错题', groupId: group.id, index: 3 })
    expect(next.state.goals).toHaveLength(1)
  })

  it('persists mixed definitions through reload, supports forward references, and de-duplicates goal work', () => {
    const { state, batch, preview } = stage([
      '类型,名称,所属任务组,目标名称,最晚完成日',
      '任务,做题,栈与队列,完成一轮,',
      '任务,听课,栈与队列,,',
      '任务组,栈与队列,,完成一轮,',
      '目标,完成一轮,,,2027-01-31',
    ].join('\n'))
    expect(() => preview([batch.taskGroups[0].id])).toThrow('同时勾选任务组')
    const validation = validateStateInput(JSON.parse(JSON.stringify(state)), 'json')
    expect(validation.issues).toEqual([])
    const next = prepareBatch(normalizeState(validation.data!), batch.id, undefined, true).state
    expect(next.assignments).toHaveLength(2)
    expect(next.taskGroups).toHaveLength(1)
    expect(next.goals).toHaveLength(1)
    const [goal] = next.goals
    expect(goal).toMatchObject({ title: '完成一轮', latestDate: '2027-01-31', linkedTaskGroupIds: [next.taskGroups[0].id], linkedAssignmentIds: [next.assignments[0].id] })
    next.assignments[0].status = 'done'
    expect(goalProgress(next, goal)).toMatchObject({ requiredCount: 2, completedCount: 1 })
    expect(next.intakeBatches[0].status).toBe('applied')
  })

  it('keeps an empty unit and an outcome out of the calendar; a task deadline alone is not a goal', () => {
    const definitions = stage('任务组：线性表\n目标：掌握线性表')
    expect(definitions.preview().state.assignments).toHaveLength(0)
    const result = stage('任务名称,截止日期,备注\n做本节习题,2026-12-30,选做', definitions.preview().state).preview()
    expect(result.state.taskGroups).toHaveLength(1)
    expect(result.state.taskGroups[0]).toMatchObject({ title: '线性表', quantity: 0 })
    expect(result.state.goals.map(g => g.title)).toEqual(['掌握线性表'])
    expect(result.state.assignments[0]).toMatchObject({ deadline: '2026-12-30', notes: '选做' })
  })

  it('preserves legacy group generation, explicit tasks and the downloadable mixed template', async () => {
    const csv = '任务组名称,数量,单项分钟,录入类型,所属任务组\n套卷,2,90,,\n第三章,1,30,空任务组,\n网课,1,45,任务,第三章'
    const { state } = stage(csv).preview()
    expect(state.assignments.map(t => t.title)).toEqual(['套卷 01', '套卷 02', '网课'])
    expect(state.assignments[2].groupId).toBe(state.taskGroups[1].id)
    const template = buildIntakeCsvTemplate()
    const file = await readIntakeFile(new File([template], '模板.csv'))
    expect(file.issues).toEqual([])
    const result = stage(template).preview()
    expect(intakeSummary(file.drafts)).toMatchObject({ assignmentCount: 7, groupCount: 2, goalCount: 1 })
    expect(result.createdAssignmentIds).toHaveLength(7)
    expect(result.createdGroupIds).toHaveLength(2)
  })

  it('does not hide errors when editing another cell or skip different dates as duplicates', () => {
    const result = parseTableRows([['任务名称', '计划日期'], ['背单词', '2026-12-14'], ['背单词', '2026-12-15'], ['读课文', '错']])
    expect(new Set(result.drafts.map(intakeDraftSignature)).size).toBe(2)
    const row = editImportRow(result.reviewRows![2], { subject: '日语' })
    expect(row.issues).toHaveLength(1)
    expect(editImportRow(row, { preferredDate: '2026-12-16' }).issues).toEqual([])
  })

  it('rejects ambiguous parent names and never attaches to an archived group', () => {
    const first = stage('任务组名称\n第一章').preview().state
    first.taskGroups.push({ ...first.taskGroups[0], id: 'same-name' })
    const attempt = stage('任务名称,所属任务组\n做题,第一章', first)
    expect(() => attempt.preview()).toThrow('多个任务组')
    first.taskGroups.forEach(g => { g.status = 'archived' })
    const next = attempt.preview()
    expect(next.createdGroupIds).toHaveLength(1)
    expect(next.state.assignments[0].groupId).toBe(next.createdGroupIds[0])
  })
})
