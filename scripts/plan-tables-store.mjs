import { randomUUID } from 'node:crypto'
import {
  linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync,
  rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'

const revisionFile = '.版本.json'
const raw = '迁移前原始数据.json'
const compressed = '完整数据.json.gz'
const validId = /^[a-f0-9-]{36}$/
const stat = path => lstatSync(path, { bigint: true, throwIfNoEntry: false })
const dir = path => mkdirSync(path, { mode: 0o700 })
const put = (path, data) => writeFileSync(path, data, { mode: 0o600, flag: 'wx', flush: true })
const fail = (message, status = 422, revision) => { throw Object.assign(new Error(message), { status, revision }) }
const conflict = () => fail('本地表格已变化，请重新读取后再保存。', 409)

function checkDir(path) {
  if (!stat(path)?.isDirectory()) fail('不是本地数据文件夹：' + path)
}

function read(path) {
  if (!stat(path)?.isFile()) fail('找不到普通文件：' + path)
  return readFileSync(path)
}

function json(path) {
  return JSON.parse(read(path).toString('utf8'))
}

// File identity survives the rename into the transaction log. Atomic editor
// replacements change the inode; in-place writes change mtime or size.
function stamp(path) {
  const info = stat(path)
  if (!info) return null
  if (!info.isFile()) fail('请使用普通文件：' + path)
  return [info.dev, info.ino, info.size, info.mtimeNs].join(':')
}

function snapshot(path, state, info, initial = false) {
  dir(path)
  const data = JSON.stringify(state)
  put(join(path, initial ? raw : compressed), initial ? data : gzipSync(data, { level: 1 }))
  put(join(path, '信息.json'), JSON.stringify(info))
}

export function diskStore(directory, { names, encode, decode, validateState, updateGoalAndGroupLifecycle }) {
  const root = resolve(directory)
  const backups = join(root, '历史备份')
  const lock = join(root, '.写入锁')
  const pending = join(root, '.正在提交')
  const committed = join(root, '.已提交')
  const path = name => join(root, name)
  const all = [...names, revisionFile]
  const stamps = () => Object.fromEntries(all.map(name => [name, stamp(path(name))]))
  const matches = (expected, current) => all.every(name => current[name] === expected[name])

  function inspect() {
    const files = stamps()
    const external = 'edit:' + all.map(name => files[name] ?? '-').join(',')
    if (!files[revisionFile]) return { files, revision: external }
    let manifest
    try { manifest = json(path(revisionFile)) }
    catch { return { files, revision: external } }
    if (!validId.test(manifest?.id) || !manifest.files) return { files, revision: external }
    const dirty = names.some(name => files[name] !== manifest.files[name])
    return { files, manifest, dirty, revision: dirty ? external : manifest.id }
  }

  // The journal changes name in a single rename (commit point). On restart a
  // pending journal rolls back; a committed one only needs archival/cleanup.
  function finalize() {
    if (!stat(committed)) return
    checkDir(committed)
    const { id, keepOriginals } = json(join(committed, '事务.json'))
    if (!validId.test(id)) fail('无法识别待归档的事务')
    const saved = join(committed, '备份')
    if (stat(saved)) {
      checkDir(backups)
      const old = join(committed, '旧')
      if (keepOriginals && stat(old)) renameSync(old, join(saved, '恢复前原件'))
      renameSync(saved, join(backups, id))
    }
    rmSync(committed, { recursive: true })
  }

  function rollback() {
    if (!stat(pending)) return
    checkDir(pending)
    const { installed } = json(join(pending, '事务.json'))
    let interrupted = false
    for (const name of all) {
      if (!installed[name]) continue
      const original = join(pending, '旧', name)
      if (stamp(path(name)) === installed[name]) unlinkSync(path(name))
      if (stat(original)) {
        // Never overwrite an editor save arriving during recovery.
        if (stat(path(name))) interrupted = true
        else renameSync(original, path(name))
      }
    }
    if (interrupted) {
      const target = join(backups, '并发原件-' + randomUUID())
      renameSync(pending, target)
      fail('检测到同时编辑，保留了外部修改。冲突原件：' + target, 409)
    }
    rmSync(pending, { recursive: true })
  }

  function exclusive(action) {
    checkDir(root)
    try { symlinkSync(String(process.pid), lock) }
    catch (error) {
      if (error.code !== 'EEXIST') throw error
      let owner
      try { owner = Number(readlinkSync(lock)) }
      catch (error) {
        if (error.code === 'ENOENT') return exclusive(action)
        throw error
      }
      if (!Number.isSafeInteger(owner) || owner <= 0) fail('无法确认表格锁，已暂停写入。')
      try {
        process.kill(owner, 0)
        throw Object.assign(new Error('另一窗口正在提交表格。'), { status: 409, code: 'TABLE_BUSY' })
      }
      catch (e) {
        if (e.code !== 'ESRCH') throw e
        unlinkSync(lock)
        symlinkSync(String(process.pid), lock)
      }
    }
    try {
      finalize()
      rollback()
      return action()
    } finally {
      unlinkSync(lock)
    }
  }

  function publish(before, input, reason, migration, commit = action => action()) {
    const info = migration ?? { id: randomUUID(), createdAt: new Date().toISOString(), reason, taskCount: input.assignments.length }
    const data = encode(input)
    // Validate the actual representation before touching any live table.
    const state = decode(data)
    const stage = path('.暂存-' + info.id)
    const installed = {}
    const after = { ...before.files }
    if (!stat(backups)) dir(backups)
    checkDir(backups)
    dir(stage)
    try {
      dir(join(stage, '旧'))
      dir(join(stage, '新'))
      if (!migration) snapshot(join(stage, '备份'), state, info)
      for (const name of all) {
        // An external edit is already in the CSV. Persist the resulting
        // metadata (status history etc.), without rewriting the user's files.
        if (reason === '表格修改' && name.endsWith('.csv')) continue
        const staged = join(stage, '新', name)
        put(staged, name === revisionFile ? JSON.stringify({ id: info.id, files: after }) : data[name])
        installed[name] = after[name] = stamp(staged)
      }
      put(join(stage, '事务.json'), JSON.stringify({ id: info.id, installed, keepOriginals: reason === '恢复备份' }))
      // Preparing and compressing a large snapshot is private to this
      // writer. Hold the shared lock only for CAS + the journaled install.
      return commit(() => {
        if (!matches(before.files, stamps())) conflict()
        renameSync(stage, pending)
        try {
          for (const [name, expected] of Object.entries(installed)) {
            if (before.files[name]) {
              const old = join(pending, '旧', name)
              renameSync(path(name), old)
              if (stamp(old) !== before.files[name]) conflict()
            }
            // No-clobber installation. An editor creating the same path in the
            // meantime wins and the rest of this transaction is rolled back.
            linkSync(join(pending, '新', name), path(name))
            if (stamp(path(name)) !== expected) conflict()
          }
          if (!matches(after, stamps())) conflict()
          renameSync(pending, committed)
        } catch (error) {
          rollback()
          if (error.code === 'EEXIST' || error.code === 'ENOENT') conflict()
          throw error
        }
        finalize()
        return { revision: info.id, state }
      })
    } finally {
      if (stat(stage)) rmSync(stage, { recursive: true })
    }
  }

  function load(knownRevision, current = inspect()) {
    if (!current.manifest) fail('数据目录为空或缺少有效版本，请检查表格或从历史备份恢复。', 422, current.revision)
    if (!current.dirty && current.revision === knownRevision) return { revision: current.revision }
    try {
      const files = Object.fromEntries(names.map(name => [name, read(path(name)).toString('utf8')]))
      const state = decode(files)
      if (!matches(current.files, stamps())) conflict()
      if (!current.dirty) return { revision: current.revision, state }
      const updated = updateGoalAndGroupLifecycle(state)
      updated.dataRevision = (updated.dataRevision ?? 0) + 1
      updated.updatedAt = new Date().toISOString()
      return publish(current, updated, '表格修改')
    } catch (error) {
      if (error.status === 409) throw error
      if (!matches(current.files, stamps())) conflict()
      fail(error.message, 422, current.revision)
    }
  }

  return {
    read(knownRevision) {
      if (!stat(root)) return { missing: true }
      // A no-change poll needs only small metadata reads. No writes or
      // decompression of multi-megabyte plan history are necessary.
      checkDir(root)
      // A clean snapshot is read-only and its file stamps are verified
      // after decoding. Only recovery or adopting external edits needs a lock.
      if (!stat(lock) && !stat(pending) && !stat(committed)) {
        const current = inspect()
        if (current.manifest && !current.dirty) return load(knownRevision, current)
      }
      return exclusive(() => load(knownRevision))
    },

    initialize(state) {
      if (stat(root)) conflict()
      validateState(state)
      if (!state.assignments.length || ['demo', 'tutorial'].includes(state.templateKind)) fail('不能从空计划或演示数据初始化。')
      dir(root)
      return exclusive(() => {
        const info = { id: randomUUID(), createdAt: new Date().toISOString(), reason: '迁移前', taskCount: state.assignments.length }
        dir(backups)
        // First durable write is the unmodified full IndexedDB snapshot.
        snapshot(join(backups, info.id), state, info, true)
        const before = inspect()
        if (all.some(name => before.files[name])) conflict()
        return publish(before, state, info.reason, info)
      })
    },

    write(revision, state) {
      if (!stat(root)) conflict()
      const current = stat(lock) || stat(pending) || stat(committed) ? exclusive(inspect) : inspect()
      if (!current.manifest || current.dirty || revision !== current.revision) conflict()
      if (!state?.assignments?.length || ['demo', 'tutorial'].includes(state.templateKind))
        fail('不能用空计划或演示数据覆盖已有表格。')
      return publish(current, state, '应用保存', undefined, exclusive)
    },

    history() {
      if (!stat(root)) return []
      return exclusive(() => {
        if (!stat(backups)) return []
        checkDir(backups)
        return readdirSync(backups).filter(id => validId.test(id)).flatMap(id => {
          const folder = join(backups, id)
          if (!stat(folder)?.isDirectory() || !stat(join(folder, '信息.json'))?.isFile()) return []
          const info = json(join(folder, '信息.json'))
          return [{ id, createdAt: info.createdAt, taskCount: info.taskCount, reason: info.reason }]
        }).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      })
    },

    restore(revision, id) {
      if (typeof id !== 'string' || !validId.test(id)) fail('无效的备份编号')
      return exclusive(() => {
        const current = inspect()
        if (revision !== current.revision) conflict()
        checkDir(backups)
        const folder = join(backups, id)
        checkDir(folder)
        const state = stat(join(folder, raw)) ? json(join(folder, raw))
          : JSON.parse(gunzipSync(read(join(folder, compressed))).toString('utf8'))
        return publish(current, state, '恢复备份')
      })
    },
  }
}
