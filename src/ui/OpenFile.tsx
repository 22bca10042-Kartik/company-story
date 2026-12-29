import { useState, type RefObject } from 'react'
import { SAMPLES } from '../samples'

interface Props {
  ref: RefObject<HTMLDialogElement | null>
  onText: (text: string, name: string) => void
  onFile: (file: File) => Promise<void>
}

export function OpenFile({ ref, onText, onFile }: Props) {
  const [text, setText] = useState('')
  const [over, setOver] = useState(false)

  const finish = () => {
    ref.current?.close()
    setText('')
    history.replaceState(null, '', location.pathname)
    scrollTo(0, 0)
  }
  const take = async (file: File | undefined) => {
    if (!file) return
    await onFile(file)
    finish()
  }

  return (
    <dialog ref={ref} aria-labelledby="open-title" onClick={(event) => event.target === ref.current && ref.current?.close()}>
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id="open-title">Open a filings file</h2>
          <button className="quiet" type="button" onClick={() => ref.current?.close()}>Close</button>
        </div>
        <p>Use a JSON file with the same layout as this company’s. It stays on your device.</p>
        <label
          className={over ? 'drop over' : 'drop'}
          onDragOver={(event) => {
            event.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setOver(false)
            void take(event.dataTransfer.files[0])
          }}
        >
          <span>Choose a file, or drop it here</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              void take(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </label>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            onText(text, 'the text you pasted')
            finish()
          }}
        >
          <label htmlFor="paste">Or paste the text</label>
          <textarea id="paste" rows={3} value={text} spellCheck={false} onChange={(event) => setText(event.target.value)} />
          <button className="button" type="submit" disabled={!text.trim()}>Read this text</button>
        </form>
        <h3>See how the page handles</h3>
        <ul className="samples">
          {SAMPLES.map(({ id, name }) => (
            <li key={id}><a href={`?try=${id}`}>{name}</a></li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}
