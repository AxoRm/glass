'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy, FileText, Mic, Plus, Search, Trash2, X } from 'lucide-react'
import { createPreset, deletePreset, getPresets, updatePreset, type PromptPreset } from '@/utils/api'
import styles from './library.module.css'

type Entry = Pick<PromptPreset, 'id' | 'title' | 'prompt' | 'is_default'>
const empty = { id: '', title: '', prompt: '', is_default: 0 } as const
const order = (a: Entry, b: Entry) => a.title.localeCompare(b.title)

export default function Instructions() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [current, setCurrent] = useState<Entry>(empty)
  const [draft, setDraft] = useState<Entry>(empty)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline' | 'saving'>('loading')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [removing, setRemoving] = useState(false)
  const editor = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLInputElement>(null)
  const dirty = draft.title !== current.title || draft.prompt !== current.prompt
  const saving = status === 'saving'
  const template = Boolean(current.is_default)
  const valid = Boolean(draft.title.trim() && draft.prompt.trim())
  const filtered = entries.filter(p => (p.title + ' ' + p.prompt).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))

  function select(entry: Entry, copy = false, focus = true) {
    if (saving || (dirty && !window.confirm('Discard your unsaved changes?'))) return
    const base = copy ? empty : entry
    setCurrent(base)
    setDraft(copy ? { ...empty, title: (entry.title + ' copy').slice(0, 100), prompt: entry.prompt } : entry)
    setError('')
    setMessage('')
    setRemoving(false)
    if (focus) requestAnimationFrame(() => {
      if (window.innerWidth < 850) editor.current?.scrollIntoView({ block: 'start' })
      if (!base.is_default) title.current?.focus({ preventScroll: true })
      else editor.current?.focus({ preventScroll: true })
    })
  }

  async function load() {
    setStatus('loading')
    try {
      const data = await getPresets()
      setEntries(data)
      select(data.find(p => p.id === 'live-answers') || data[0] || empty, false, false)
      setStatus('ready')
    } catch { setStatus('offline') }
  }

  useEffect(() => { void load() }, [])
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save() {
    if (!valid || template || saving || !dirty) return
    setStatus('saving')
    setError('')
    const data = { title: draft.title.trim(), prompt: draft.prompt.trim() }
    try {
      let id = current.id
      if (id) await updatePreset(id, data)
      else id = (await createPreset(data)).id
      const entry = { ...empty, ...data, id }
      setEntries(prev => [...prev.filter(p => p.id !== id), entry])
      setCurrent(entry)
      setDraft(entry)
      setQuery('')
      setMessage('Saved')
    } catch { setError('Could not save. Keep Glass open and try again. Your draft is still here.') }
    finally { setStatus('ready') }
  }

  async function remove() {
    if (saving || template || !current.id) return
    setStatus('saving')
    try {
      await deletePreset(current.id)
      const other = entries.filter(p => p.id !== current.id)
      setEntries(other)
      const next = other.find(p => !p.is_default) || other[0] || empty
      setCurrent(next)
      setDraft(next)
      setRemoving(false)
      setMessage('Deleted')
      setQuery('')
      setError('')
    } catch { setError('Could not delete this instruction. Reopen Glass and try again.') }
    finally { setStatus('ready') }
  }

  function group(label: string, defaults: boolean) {
    const list = filtered.filter(p => Boolean(p.is_default) === defaults).sort(order)
    if (!list.length) return null
    return <section aria-label={label}>
      <h2>{label}<span>{list.length}</span></h2>
      {list.map(p => <button key={p.id} className={styles.item} aria-pressed={p.id === current.id}
        disabled={saving} onClick={() => select(p)} title={p.title}>
        {p.id === 'live-answers' ? <Mic size={17}/> : <FileText size={17}/>}
        <span>{p.title}</span>
        {current.id === p.id && <Check size={16}/>}
      </button>)}
    </section>
  }

  return <div className={styles.library}>
    <header>
      <div><h1>Instructions</h1><p>Choose an instruction in Ask settings or before you start Listen.</p></div>
      <button className={styles.primary} onClick={() => select(empty)} disabled={status !== 'ready'}>
        <Plus size={18}/> New instruction
      </button>
    </header>
    {status === 'loading' ? <p role="status">Loading instructions…</p>
      : status === 'offline' ? <div role="alert">Cannot reach your library. Keep Glass open while you edit.
        <button onClick={load}>Try again</button></div>
      : <div className={styles.workspace}>
        <div className={styles.list}>
          <div className={styles.search}>
            <Search size={18}/>
            <input aria-label="Search instructions" placeholder="Search instructions" value={query} onChange={e => setQuery(e.target.value)}/>
            {query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={16}/></button>}
          </div>
          {group('Your instructions', false)}
          {group('Templates', true)}
          {!filtered.length && <p>{query ? 'No matching instructions.' : 'Create your first instruction.'}</p>}
        </div>
        <div ref={editor} className={styles.editor} tabIndex={-1}
          onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void save() } }}>
          <div className={styles.bar}>
            <strong>{template ? 'Template' : current.id ? 'Your instruction' : 'New instruction'}</strong>
            <span role="status">{saving ? 'Saving…' : dirty ? 'Unsaved changes' : message}</span>
            {current.id && <button onClick={() => select(draft, true)} disabled={saving || dirty}>
              <Copy size={16}/> {template ? 'Use a copy' : 'Duplicate'}
            </button>}
          </div>
          {template ? <><h3>{current.title}</h3><div className={styles.prompt} tabIndex={0}>{current.prompt}</div></>
            : <fieldset disabled={saving || removing}>
              <label>Name<input ref={title} value={draft.title} placeholder="Example: Short answers" maxLength={100}
                onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
              <label>Instruction<textarea value={draft.prompt} rows={10} maxLength={20000}
                placeholder="When you hear a question, answer it in two sentences. Finish even if I start speaking."
                onChange={e => setDraft({ ...draft, prompt: e.target.value })}/></label>
            </fieldset>}
          {error && <p role="alert">{error}</p>}
          {template ? <footer>Use a copy to edit this template.</footer>
            : removing ? <footer>
              <span>Delete this instruction?</span>
              <button onClick={() => setRemoving(false)} disabled={saving}>Keep</button>
              <button className={styles.danger} onClick={remove} disabled={saving}>Confirm delete</button>
            </footer> : <footer>
              {current.id && <button className={styles.danger} onClick={() => setRemoving(true)} disabled={saving}><Trash2 size={16}/> Delete</button>}
              <span/>
              <button disabled={saving || (!dirty && !!current.id)} onClick={() => {
                const reset = current.id ? current : entries[0] || empty
                setCurrent(reset); setDraft(reset); setError(''); setMessage('')
              }}>Cancel</button>
              <button className={styles.primary} disabled={!valid || saving || !dirty} onClick={save}>Save</button>
            </footer>}
        </div>
      </div>}
  </div>
}
