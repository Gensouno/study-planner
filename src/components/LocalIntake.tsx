import { useRef, useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { useApp } from '../AppContext'
import { previewLocalIntake, readLocalIntakeFile, taskHeader } from '../lib/local-intake'

export function LocalIntake() {
  const { state, applyLocalBatch } = useApp()
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof previewLocalIntake>>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const stale = result && result.base !== state
  const updates = result?.preview.filter(row => row.original !== undefined).length ?? 0

  function reset(value: string) {
    setText(value)
    setResult(undefined)
    setNotice('')
    setError('')
  }

  function preview(value: string) {
    reset(value)
    try { setResult(previewLocalIntake(state, value)) }
    catch (error) { setError(error instanceof Error ? error.message : '无法读取表格。') }
  }

  async function choose(file: File) {
    setLoading(true)
    try { preview(await readLocalIntakeFile(file)) }
    catch { setError('文件读取失败，请选择 UTF-8 文本或 XLSX 工作簿。') }
    finally { setLoading(false) }
  }

  function save() {
    if (!result || stale) return
    try {
      applyLocalBatch(result.body)
      reset('')
      setNotice('已录入 ' + result.preview.length + ' 条' + result.table + '。')
    } catch (error) { setError(error instanceof Error ? error.message : '未能录入。') }
  }

  return <section className="le">
    <div className="le-summary le-intake">
      <header>
        <h2>批量录入</h2>
        <input ref={fileInput} hidden type="file" accept=".csv,.tsv,.txt,.xlsx" onChange={e => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) void choose(file)
        }} />
        <button className="secondary-button" disabled={loading} onClick={() => fileInput.current?.click()}>
          <FileSpreadsheet size={17}/>{loading ? '正在读取…' : '选择文件'}
        </button>
      </header>
      <p>每行写一个任务，或粘贴带表头的任务、任务组或目标表。支持 CSV、TSV、TXT 和 XLSX 首个工作表。</p>
      <textarea rows={7} aria-label="粘贴任务或表格" disabled={loading} value={text} onChange={e => reset(e.target.value)}
        placeholder={'任务名称,科目,计划日期,预计分钟\n线性表 · 听课,数据结构,,45\n线性表 · 选择题,数据结构,,20'} />
      <div className="le-tools">
        <button className="text-button" disabled={loading || Boolean(text)} onClick={() => reset(taskHeader.join(',') + '\n')}>插入任务表头</button>
        <button className="primary-button le-end" disabled={loading || !text.trim()} onClick={() => preview(text)}>预览录入</button>
      </div>
      <p>相同 ID 更新原记录，省略 ID 则新增。更新时请去掉不想修改的列，日期或关联列留空会清除原值。多项 ID 用分号隔开。</p>
      {error && <p role="alert" className="le-error">{error}</p>}
      {notice && <strong role="status">{notice}</strong>}
    </div>
    {result && <div className="le-summary le-intake">
      <header>
        <h2>{result.table} · 新增 {result.preview.length - updates} 条，匹配 {updates} 条</h2>
        <button className="primary-button" disabled={stale || !result.changed || loading} onClick={save}>{result.changed ? '确认录入' : '没有变化'}</button>
      </header>
      {stale && <p role="alert" className="le-error">计划已更新，请重新预览后再录入。</p>}
      <div className="le-table">
        <table><thead><tr><th>操作</th>{result.header.map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{result.preview.map(row => <tr key={row.id}>
            <td>{row.original === undefined ? '新增' : '更新：' + row.original}</td>
            {row.values.map((value, i) => <td key={i}>{value || '—'}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </div>}
  </section>
}
