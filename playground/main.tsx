import { CalendarDays } from 'lucide-react'
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { formatHTML } from '../src/html'
import { defaultToolbar, en, id, type ImageUploadContext, ImageUploadError, NulisEditor, type PickedImage, type ToolbarButton } from '../src'
import '../src/style.css'
import './playground.css'

const SAMPLE = `<h2>Packing for a week on Flores</h2>
<p>Boats are small and roads are <strong>very</strong> winding, so one soft bag beats a suitcase. The <a href="https://en.wikipedia.org/wiki/Kelimutu">Kelimutu</a> sunrise is colder than you expect.</p>
<ul><li><p>Light rain jacket</p></li><li><p>Cash in small notes</p></li><li><p>Motion sickness tablets</p></li></ul>
<table><tbody><tr><th><p>Leg</p></th><th><p>By</p></th><th><p>Hours</p></th></tr><tr><td><p>Labuan Bajo to Bajawa</p></td><td><p>Car</p></td><td><p>9</p></td></tr><tr><td><p>Bajawa to Moni</p></td><td><p>Car</p></td><td><p>6</p></td></tr></tbody></table>
<blockquote><p>Ask the driver to stop in Aimere for arak, even if you only want the photo.</p></blockquote>`

let failNext = false

/** Stands in for a real upload endpoint. */
async function fakeUpload(file: File, { signal, onProgress }: ImageUploadContext) {
  if (file.size > 5_000_000) throw new ImageUploadError('Images can be at most 5 MB.', { retry: false })
  for (let step = 1; step <= 12; step++) {
    await new Promise((resolve) => setTimeout(resolve, 130))
    signal.throwIfAborted()
    onProgress(step / 12)
    if (failNext && step === 6) {
      failNext = false
      throw new ImageUploadError('The server is full. Try again in a minute.')
    }
  }
  return URL.createObjectURL(file)
}

const drawing = (sky: string, sea: string, land: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360"><path fill="${sky}" d="M0 0h600v200H0z"/><circle cx="430" cy="110" r="32" fill="#fff1d6"/><path fill="${sea}" d="M0 190h600v170H0z"/><path fill="${land}" d="M0 360V270q120-60 260 10t340-20v100z"/></svg>`)}`

const LIBRARY: PickedImage[] = [
  { src: drawing('#f7c9a4', '#3f7fa8', '#45602f'), alt: 'Bay at dusk' },
  { src: drawing('#bfe0f2', '#2f8f9d', '#7a9a54'), alt: 'Bay in the morning' },
  { src: drawing('#39406b', '#1f2b52', '#141a30'), alt: 'Bay at night' },
]

function Playground() {
  // Stands in for an app's own media library.
  const library = useRef<HTMLDialogElement>(null)
  const answer = useRef<(image: PickedImage | null) => void>(() => {})
  const [ownLibrary, setOwnLibrary] = useState(false)
  const pick = () =>
    new Promise<PickedImage | null>((resolve) => {
      answer.current = resolve
      library.current!.showModal()
    })
  const choose = (image: PickedImage | null) => {
    library.current!.close()
    answer.current(image)
  }

  const [html, setHtml] = useState(SAMPLE)
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark' ? 'dark' : 'light',
  )
  const [indonesian, setIndonesian] = useState(false)
  const [editable, setEditable] = useState(true)

  const today: ToolbarButton = {
    name: 'today',
    label: indonesian ? 'Sisipkan tanggal' : 'Insert date',
    hint: indonesian ? 'Contoh tombol buatan sendiri' : 'An example of your own button',
    icon: <CalendarDays strokeWidth={1.9} />,
    onClick: (editor) => editor.chain().focus().insertContent(new Date().toLocaleDateString(indonesian ? 'id' : 'en', { dateStyle: 'long' })).run(),
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  return (
    <main>
      <header>
        <h1>nulis-editor</h1>
        <div className="options">
          <label><input type="checkbox" checked={theme === 'dark'} onChange={(e) => setTheme(e.target.checked ? 'dark' : 'light')} /> Dark</label>
          <label><input type="checkbox" checked={indonesian} onChange={(e) => setIndonesian(e.target.checked)} /> Bahasa Indonesia</label>
          <label><input type="checkbox" checked={!editable} onChange={(e) => setEditable(!e.target.checked)} /> Read only</label>
          <button type="button" onClick={() => (failNext = true)}>Fail next upload</button>
          <label><input type="checkbox" checked={ownLibrary} onChange={(e) => setOwnLibrary(e.target.checked)} /> Own media library</label>
          <button type="button" onClick={() => setHtml('')}>Empty it</button>
          <button type="button" onClick={() => setHtml(SAMPLE)}>Load sample</button>
        </div>
      </header>
      <div className="split">
        <NulisEditor
          value={html}
          onChange={setHtml}
          onImageUpload={fakeUpload}
          onImagePick={ownLibrary ? pick : undefined}
          toolbar={[...defaultToolbar.slice(0, -1), [today], ['viewSource']]}
          theme={theme}
          labels={indonesian ? id : en}
          editable={editable}
          placeholder={indonesian ? 'Mulai menulis…' : 'Start writing…'}
          minHeight={380}
        />
        <section aria-label="HTML output">
          <h2>What onChange receives</h2>
          <pre>{formatHTML(html) || '(empty string)'}</pre>
        </section>
      </div>
      <dialog
        ref={library}
        className="library"
        aria-label="Media library"
        onCancel={(event) => {
          event.preventDefault()
          choose(null)
        }}
      >
        <h2>Media library</h2>
        <div className="photos">
          {LIBRARY.map((image) => (
            <button key={image.alt} type="button" onClick={() => choose(image)}>
              <img src={image.src} alt="" />
              {image.alt}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => choose(null)}>Cancel</button>
      </dialog>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Playground />
  </StrictMode>,
)
