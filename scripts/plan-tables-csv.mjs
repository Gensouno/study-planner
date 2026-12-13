// Shared by the local data store and the in-app paste/import preview.
export const columns = {
  科目: ['科目'],
  目标: ['目标ID', '目标名称', '期望完成日', '截止日期', '说明', '优先级', '归档'],
  任务组: ['任务组ID', '任务组名称', '科目', '目标ID', '前置组ID', '备注', '归档', '优先级', '截止日期'],
  任务: ['任务ID', '任务名称', '科目', '任务组ID', '目标ID', '计划日期', '预计分钟', '前置任务ID', '进度', '顺序', '备注', '锁定', '截止日期'],
  学习记录: ['记录ID', '任务ID', '日期', '分钟', '来源', '计入统计', '创建时间'],
}

export function parseRows(text, delimiter = ',', name = '表格') {
  const rows = []
  let row = [], value = '', quoted = false, closed = false
  text = text.replace(/^\uFEFF/, '')
  if (text.includes('\uFFFD') || text.includes('\0')) throw new Error(name + ' 请保存为 UTF-8')
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === undefined) throw new Error(name + ' 第 ' + (rows.length + 1) + ' 行引号没有闭合')
      if (ch !== '"') value += ch
      else if (text[i + 1] === '"') { value += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (ch === undefined || ch === delimiter || ch === '\r' || ch === '\n') {
      row.push(value)
      value = ''
      closed = false
      if (ch === delimiter) continue
      if (ch === '\r' && text[i + 1] === '\n') i++
      if (row.some(x => x.trim())) rows.push(row)
      row = []
    } else if (ch === '"' && !value && !closed) quoted = true
    else {
      if (closed || ch === '"') throw new Error(name + ' 第 ' + (rows.length + 1) + ' 行引号有误')
      value += ch
    }
  }
  return rows
}
