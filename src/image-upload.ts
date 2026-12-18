import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { insertPoint } from '@tiptap/pm/transform'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import type { Labels } from './labels.js'

export interface ImageUploadContext {
  /** Aborted when the person cancels the upload or deletes the spot it was meant for. */
  signal: AbortSignal
  /** Optional. Call with a number from 0 to 1 to show real progress. */
  onProgress: (fraction: number) => void
}

export type ImageUploadHandler = (file: File, context: ImageUploadContext) => Promise<string>

/**
 * Throw this from `onImageUpload` to tell people what went wrong in your own
 * words. Other errors show a general message, since theirs are for developers.
 */
export class ImageUploadError extends Error {
  override readonly name = 'ImageUploadError'
  /** Whether to offer "Try again". Turn it off when the same file can only fail again. */
  readonly retry: boolean

  constructor(message: string, { retry = true }: { retry?: boolean } = {}) {
    super(message)
    this.retry = retry
  }
}

export interface ImageUploadOptions {
  /** Read at upload time, so the latest prop is always the one used. */
  getHandler: () => ImageUploadHandler | undefined
  getLabels: () => Labels
  onError: (error: unknown, file: File) => void
}

/** Where an upload will land. Lower ids were picked first. */
interface Place {
  id: number
  pos: number
}

type Meta = { add: Place[] } | { insert: number } | { remove: number[] }

const key = new PluginKey<Place[]>('nulisImageUpload')
let nextId = 0

function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((file) => file.type.startsWith('image/'))
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text) node.textContent = text
  return node
}

/**
 * The card that holds the spot while a file uploads. It is a decoration, not a
 * node: it moves with the text while the person keeps typing, and can never end
 * up in the saved HTML.
 */
class UploadCard {
  readonly id = nextId++
  readonly dom = element('span', 'nulis-upload')
  private readonly body = element('span', 'nulis-upload-body')
  private readonly actions = element('span', 'nulis-upload-actions')
  private readonly preview: string | undefined
  private abort = new AbortController()

  constructor(
    readonly file: File,
    readonly alt: string,
    private readonly options: ImageUploadOptions,
    private readonly finish: (card: UploadCard, src: string) => void,
    private readonly discard: (card: UploadCard) => void,
  ) {
    this.dom.contentEditable = 'false'
    const thumb = element('span', 'nulis-upload-thumb')
    this.preview = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined
    if (this.preview) {
      const image = element('img', '')
      image.src = this.preview
      image.alt = ''
      thumb.append(image)
    }
    this.dom.append(thumb, this.body, this.actions)
    this.start()
  }

  private button(label: string, className: string, onClick: () => void, text = label) {
    const button = element('button', className, text)
    button.type = 'button'
    button.setAttribute('aria-label', label)
    button.addEventListener('click', onClick)
    this.actions.append(button)
  }

  private start() {
    const labels = this.options.getLabels()
    this.abort = new AbortController()
    const { signal } = this.abort
    const bar = element('span', 'nulis-upload-bar')
    const fill = element('span', 'nulis-upload-fill')
    bar.setAttribute('role', 'progressbar')
    bar.setAttribute('aria-label', `${labels.uploading} ${this.file.name}`)
    bar.append(fill)
    delete this.dom.dataset.failed
    this.body.replaceChildren(element('span', 'nulis-upload-name', this.file.name), bar)
    this.actions.replaceChildren()
    this.button(`${labels.cancelUpload}: ${this.file.name}`, 'nulis-upload-close', () => this.discard(this), '×')

    const onProgress = (fraction: number) => {
      const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100)
      fill.style.width = `${percent}%`
      bar.dataset.measured = ''
      bar.setAttribute('aria-valuenow', String(percent))
    }

    const handler = this.options.getHandler()
    if (!handler) return this.discard(this)
    // The async wrapper also catches a handler that throws synchronously.
    ;(async () => handler(this.file, { signal, onProgress }))().then(
      (src) => !signal.aborted && this.finish(this, src),
      (error: unknown) => {
        if (signal.aborted) return
        this.fail(error)
        this.options.onError(error, this.file)
      },
    )
  }

  private fail(error: unknown) {
    const labels = this.options.getLabels()
    // By name, because an app can end up with two copies of this package.
    const known = error instanceof Error && error.name === 'ImageUploadError' ? (error as ImageUploadError) : null
    this.dom.dataset.failed = ''
    const message = element('span', 'nulis-upload-error', known?.message || labels.uploadFailed)
    message.setAttribute('role', 'alert')
    this.body.replaceChildren(element('span', 'nulis-upload-name', this.file.name), message)
    this.actions.replaceChildren()
    if (known?.retry !== false) this.button(labels.retryUpload, 'nulis-action', () => this.start())
    this.button(`${labels.cancel}: ${this.file.name}`, 'nulis-upload-close', () => this.discard(this), '×')
  }

  destroy() {
    this.abort.abort()
    if (this.preview) URL.revokeObjectURL(this.preview)
  }
}

/** The gap between two top-level blocks closest to the pointer. */
function nearestGap(view: EditorView, clientY: number): { pos: number; y: number } {
  let best = { pos: 0, y: 0 }
  let distance = Infinity
  const consider = (pos: number, y: number) => {
    const d = Math.abs(clientY - y)
    if (d < distance) [best, distance] = [{ pos, y }, d]
  }
  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset)
    if (!(dom instanceof HTMLElement)) return
    const rect = dom.getBoundingClientRect()
    consider(offset, rect.top - 7)
    consider(offset + node.nodeSize, rect.bottom + 7)
  })
  return best
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    nulisImageUpload: {
      /** Upload files with the `onImageUpload` handler and insert them at the cursor. */
      uploadImages: (files: File[], alt?: string) => ReturnType
      /** Stop every upload that has not been inserted yet. */
      cancelImageUploads: () => ReturnType
    }
  }
}

export const ImageUpload = Extension.create<ImageUploadOptions, { cards: Map<number, UploadCard> }>({
  name: 'nulisImageUpload',

  addStorage() {
    return { cards: new Map() }
  },

  addCommands() {
    const { cards } = this.storage
    return {
      uploadImages:
        (files, alt = '') =>
        ({ view, state, dispatch }) => {
          if (!this.options.getHandler() || !files.length) return false
          if (dispatch) {
            const pos = state.selection.to
            // Wait for the current transaction to land before starting our own.
            queueMicrotask(() => upload(view, files, pos, alt, this.options, cards))
          }
          return true
        },
      cancelImageUploads:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch && cards.size) tr.setMeta(key, { remove: [...cards.keys()] } satisfies Meta)
          return true
        },
    }
  },

  addProseMirrorPlugins() {
    const { options } = this
    const { cards } = this.storage

    return [
      new Plugin<Place[]>({
        key,
        state: {
          init: () => [],
          apply(tr, places) {
            const meta = tr.getMeta(key) as Meta | undefined
            const landed = meta && 'insert' in meta ? places.find((place) => place.id === meta.insert) : undefined
            const next = places.flatMap((place) => {
              if (place === landed || (meta && 'remove' in meta && meta.remove.includes(place.id))) return []
              // Files picked earlier stay in front of one that finished sooner.
              const stay = landed && place.pos === landed.pos && place.id < landed.id
              const mapped = tr.mapping.mapResult(place.pos, stay ? -1 : 1)
              return mapped.deletedAcross ? [] : [{ id: place.id, pos: mapped.pos }]
            })
            return meta && 'add' in meta ? [...next, ...meta.add] : next
          },
        },
        view() {
          return {
            // Deleting the text around an upload also stops it.
            update(view) {
              const alive = new Set(key.getState(view.state)!.map((place) => place.id))
              for (const [id, card] of cards) {
                if (alive.has(id)) continue
                card.destroy()
                cards.delete(id)
              }
            },
            destroy() {
              cards.forEach((card) => card.destroy())
              cards.clear()
            },
          }
        },
        props: {
          decorations(state: EditorState) {
            const widgets = key.getState(state)!.flatMap(({ id, pos }) => {
              const card = cards.get(id)
              return card ? [Decoration.widget(pos, () => card.dom, { key: `upload-${id}`, side: id, stopEvent: () => true, ignoreSelection: true })] : []
            })
            return DecorationSet.create(state.doc, widgets)
          },
          handlePaste(view, event) {
            const files = imageFiles(event.clipboardData?.files)
            // Word and Sheets put a picture of the selection next to the HTML.
            // The HTML is what the person wants, so it wins.
            if (!files.length || event.clipboardData?.getData('text/html') || !options.getHandler()) return false
            upload(view, files, view.state.selection.to, '', options, cards)
            return true
          },
          handleDrop(view, event, _slice, moved) {
            const files = imageFiles(event.dataTransfer?.files)
            if (moved || !files.length || !options.getHandler()) return false
            event.preventDefault()
            upload(view, files, nearestGap(view, event.clientY).pos, '', options, cards)
            return true
          },
        },
      }),
      dropHint(options),
    ]
  },
})

function upload(view: EditorView, files: File[], cursor: number, alt: string, options: ImageUploadOptions, cards: Map<number, UploadCard>) {
  if (!options.getHandler()) return
  // The cursor may be somewhere an image cannot go, such as in a code block.
  const pos = insertPoint(view.state.doc, cursor, view.state.schema.nodes.image!) ?? cursor

  const finish = (card: UploadCard, src: string) => {
    if (view.isDestroyed) return
    const place = key.getState(view.state)!.find((item) => item.id === card.id)
    if (!place) return
    const { schema, tr } = view.state
    const image = schema.nodes.image!.create({ src, alt: card.alt })
    const inText = tr.doc.resolve(place.pos).parent.inlineContent
    if (inText) tr.replaceRangeWith(place.pos, place.pos, image)
    else tr.insert(place.pos, schema.nodes.paragraph!.create(null, image))
    view.dispatch(tr.setMeta(key, { insert: card.id } satisfies Meta))
  }
  const discard = (card: UploadCard) => {
    if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, { remove: [card.id] } satisfies Meta))
  }

  const added = files.map((file) => {
    const card = new UploadCard(file, alt, options, finish, discard)
    cards.set(card.id, card)
    return { id: card.id, pos }
  })
  view.dispatch(view.state.tr.setMeta(key, { add: added } satisfies Meta))
}

/** The line that shows where a dragged image file will land. */
function dropHint(options: ImageUploadOptions) {
  let hint: HTMLElement | undefined
  const hide = () => {
    hint?.parentElement?.removeAttribute('data-file-drag')
    hint?.remove()
    hint = undefined
  }
  return new Plugin({
    view: () => ({ destroy: hide }),
    props: {
      handleDOMEvents: {
        dragover(view, event) {
          const container = view.dom.parentElement
          if (!container || !view.editable || !options.getHandler() || !event.dataTransfer?.types.includes('Files')) return false
          if (!hint) {
            hint = element('div', 'nulis-drop')
            hint.append(element('span', 'nulis-drop-label', options.getLabels().dropImage))
            container.append(hint)
            container.setAttribute('data-file-drag', '')
          }
          hint.style.top = `${nearestGap(view, event.clientY).y - container.getBoundingClientRect().top}px`
          return false
        },
        dragleave(view, event) {
          if (!view.dom.contains(event.relatedTarget as Node | null)) hide()
          return false
        },
        drop() {
          hide()
          return false
        },
      },
    },
  })
}
