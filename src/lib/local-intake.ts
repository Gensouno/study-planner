import { columns, parseRows } from '../../scripts/plan-tables-csv.mjs'
import type { AppState } from '../types'
import { parseLocalPlanBatch, prepareLocalPlanBatch } from './local-plan-batch'
import { uid } from './id'

export const taskHeader = ['任务ID', '任务名称', '科目', '计划日期', '预计分钟', '顺序', '前置任务ID', '任务组ID', '目标ID', '备注']

type Table = '任务' | '任务组' | '目标'
const keys = { 任务: 'tasks', 任务组: 'groups', 目标: 'goals' }
const aliases: Record<string, string> = {
  任务: '任务名称', 名称: '任务名称', 标题: '任务名称', 分类: '科目', 日期: '计划日期',
  分钟: '预计分钟', 单项分钟: '预计分钟', 预计时长: '预计分钟', 固定排期日: '计划日期', 偏好排期日: '计划日期',
  最晚完成日: '截止日期', 前置任务组ID: '前置组ID', 进度百分比: '进度',
}

function readCell(field: string, raw: string, table: Table): [string, unknown] {
  const value = raw.trim()
  const ids = () => value.split(/[,，;；|\s]+/).filter(Boolean)
  switch (field) {
    case table + 'ID': return ['id', value || uid(keys[table].slice(0, -1))]
    case table + '名称': return ['title', value]
    case '科目': return ['subject', value || undefined]
    case '说明': return ['description', raw]
    case '备注': return ['notes', raw]
    case '任务组ID': return ['groupId', value]
    case '目标ID': return ['goalIds', ids()]
    case '前置任务ID': return ['prerequisiteTaskIds', ids()]
    case '前置组ID': return ['prerequisiteGroupIds', ids()]
    case '计划日期': return ['scheduledDate', value || null]
    case '期望完成日': return ['desiredDate', value || null]
    case '截止日期': return [table === '目标' ? 'latestDate' : 'deadline', value || null]
    case '锁定':
    case '归档': {
      if (!/^(是|否|true|false|1|0)?$/i.test(value)) throw new Error(field + '请写“是”或“否”。')
      return [field === '锁定' ? 'locked' : 'archived', value ? /^(是|true|1)$/i.test(value) : undefined]
    }
    case '预计分钟': return ['estimatedMinutes', value ? Number(value) : undefined]
    case '进度': return ['progress', value ? Number(value.replace(/%$/, '')) : undefined]
    case '顺序': return ['index', value ? Number(value) : undefined]
    case '优先级': return ['priority', value ? Number(value) : undefined]
    default: throw new Error('无法识别列：' + field)
  }
}

export function worksheetText(rows: unknown[][]) {
  return rows.map(row => row.map(cell => {
    const text = cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? '')
    return '"' + text.replaceAll('"', '""') + '"'
  }).join(',')).join('\n')
}

export async function readLocalIntakeFile(file: File) {
  if (!/\.xlsx$/i.test(file.name)) return file.text()
  const { readSheet } = await import('read-excel-file/browser')
  return worksheetText(await readSheet(file))
}

export function previewLocalIntake(state: AppState, text: string) {
  const delimiter = text.split(/[\r\n]/, 1)[0].includes('\t') ? '\t' : ','
  const rows = parseRows(text, delimiter, '录入表')
  if (!rows.length) throw new Error('请先粘贴任务或选择表格。')
  let header = rows[0].map(name => aliases[name.trim()] ?? name.trim())
  let table: Table
  let firstRow = 2
  if (header.includes('任务名称') || header.includes('任务ID')) table = '任务'
  else if (header.includes('任务组名称') || header.includes('任务组ID')) table = '任务组'
  else if (header.includes('目标名称') || header.includes('目标ID')) table = '目标'
  else if (rows.every(row => row.length === 1)) {
    table = '任务'
    header = ['任务名称']
    firstRow = 1
  } else throw new Error('请在首行写明列名，例如：任务名称,科目,计划日期,预计分钟。')

  if (firstRow === 2) rows.shift()
  if (!rows.length) throw new Error('表头下没有可录入的数据。')
  if (new Set(header).size !== header.length) throw new Error('列名重复，请检查表头。')
  const supported = [...columns[table], '优先级']
  const unknown = header.filter(name => !supported.includes(name))
  if (unknown.length) throw new Error(table + '表不支持以下列：' + unknown.join('、') + '。请按示例表头整理。')

  const source = table === '任务' ? state.assignments : table === '任务组' ? state.taskGroups : state.goals
  const known = new Map<string, string>(source.map(row => [row.id, row.title] as const))
  const inputs = rows.map((row, i) => {
    try {
      if (row.length !== header.length) throw new Error('列数和表头不一致。')
      const values = Object.fromEntries(header.map((field, j) => readCell(field, row[j], table)).filter(([, value]) => value !== undefined))
      values.id ??= uid(keys[table].slice(0, -1))
      return values
    } catch (error) {
      throw new Error('第 ' + (i + firstRow) + ' 行：' + (error instanceof Error ? error.message : '格式错误。'))
    }
  })
  const body = { [keys[table]]: inputs }
  const parsed = parseLocalPlanBatch({ ...body, revision: 'intake-preview', preview: true })
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const [, row, field] = issue.path
    const column = header.find(name => readCell(name, '', table)[0] === field)
    const where = typeof row === 'number' ? '第 ' + (row + firstRow) + ' 行' : ''
    throw new Error(where + (column || '') + '格式错误。' + (column?.includes('日期') || column === '期望完成日' ? '请使用 YYYY-MM-DD。' : issue.message))
  }
  // Exercise the same reference and cycle checks as the actual save, without committing.
  const { summary } = prepareLocalPlanBatch(state, parsed.data)
  const preview = inputs.map((input, i) => {
    const id = String(input.id)
    return { id, original: known.get(id), values: rows[i] }
  })
  return { base: state, body, table, header, preview, changed: summary.changed }
}
