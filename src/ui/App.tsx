import { useEffect, useRef } from 'react'
import { Chart } from './Chart'
import { Filings } from './Filings'
import { Hero } from './Hero'
import { Message } from './Message'
import { OpenFile } from './OpenFile'
import { Problems } from './Problems'
import { Timeline } from './Timeline'
import { useCompany } from './useCompany'

export function App() {
  const { state, loadDefault, openText, openFile } = useCompany()
  const dialog = useRef<HTMLDialogElement>(null)
  const showDialog = () => dialog.current?.showModal()
  const view = state.status === 'ready' && state.result.ok ? state.result.view : null

  useEffect(() => {
    if (!view) return
    document.title = `Company story: ${view.company}`
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [view])

  return (
    <>
      <header className="bar">
        <div className="bar-inner">
          <a className="brand" href="./">Company story</a>
          {view && view.filings.length > 0 && (
            <nav aria-label="On this page">
              {view.story.chart.length > 0 && <a href="#numbers">Numbers</a>}
              <a href="#years">Years</a>
              <a href="#problems">Problems</a>
              <a href="#filings">Filings</a>
            </nav>
          )}
          <button className="quiet" type="button" onClick={showDialog}>Open a file</button>
        </div>
      </header>

      <main id="top">
        {state.status === 'loading' && (
          <div className="loading" role="status">
            <span className="visually-hidden">Reading the filings</span>
            <i /><i /><i />
          </div>
        )}
        {state.status === 'offline' && (
          <Message title="The filings did not load" detail="Check your internet connection, then try again.">
            <button className="button" type="button" onClick={() => void loadDefault()}>Try again</button>
          </Message>
        )}
        {state.status === 'ready' && !state.result.ok && (
          <Message {...state.result.problem}>
            <button className="button" type="button" onClick={showDialog}>Open another file</button>
            <a href="./">Show Tarangini Packaging</a>
          </Message>
        )}
        {state.status === 'ready' && view && (
          <div key={view.source}>
            {state.name && (
              <p className="notice">
                You are looking at {state.name}. <a href="./">Back to Tarangini Packaging</a>
              </p>
            )}
            <Hero view={view} />
            {view.filings.length === 0 ? (
              <EmptyCompany rejected={view.issues[0]?.found} onOpen={showDialog} />
            ) : (
              <>
                {view.story.chart.length > 0 && <Chart rows={view.story.chart} />}
                <Timeline story={view.story} issues={view.issues} />
                <Problems company={view.company} issues={view.issues} filings={view.filings} />
                <Filings view={view} />
              </>
            )}
          </div>
        )}
      </main>

      <footer>
        <p>
          {!(state.status === 'ready' && state.name) && 'Tarangini Packaging and all its figures are made up. '}
          This page was built as a take-home project for FileSure.
        </p>
      </footer>
      <OpenFile ref={dialog} onText={openText} onFile={openFile} />
    </>
  )
}

function EmptyCompany({ rejected, onOpen }: { rejected?: string; onOpen: () => void }) {
  return (
    <section className="empty">
      <h2>{rejected ? 'None of the records could be read' : 'There is no story to tell yet'}</h2>
      <p>{rejected ?? 'This company has no filings in the file. Its story will start with its first form.'}</p>
      <button className="button" type="button" onClick={onOpen}>Open another file</button>
    </section>
  )
}
