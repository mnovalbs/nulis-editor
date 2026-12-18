import type { Editor, Extensions } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { builtIns, type ButtonItem, COMMANDS, defaultToolbar, isPanelItem, type Panel, type ToolbarButton, type ToolbarEntry } from './actions.js'
import { Anchors } from './Anchors.js'
import { createExtensions } from './extensions.js'
import { findUnsupported, formatHTML, getCleanHTML, supportsTag } from './html.js'
import type { ImageUploadHandler } from './image-upload.js'
import { en, type Labels } from './labels.js'
import { Popover, Sheet } from './Overlay.js'
import { BlockMenu, FormatPanel, ImageForm, insertImages, InsertPanel, insertTable, LinkForm, type PickedImage, TablePicker } from './panels.js'
import { SourceView } from './SourceView.js'
import { SourceStrip, Strip } from './Strip.js'
import { Dock, Toolbar, toolbarWidth } from './Toolbar.js'
import { useKeyboardInset, useLayout } from './use-layout.js'

export interface NulisEditorProps {
  /** HTML to show. Pass it together with `onChange` to control the editor. */
  value?: string
  /** HTML to start with when the editor is not controlled. */
  defaultValue?: string
  /** Called with the new HTML after every edit. An empty document is `''`. */
  onChange?: (html: string) => void
  onBlur?: () => void
  /**
   * Store the file and resolve with its URL. Turns on the upload button, and
   * pasting and dropping image files. Without it, images are added by URL only.
   * The second argument has a `signal` and an `onProgress` callback, both optional to use.
   */
  onImageUpload?: ImageUploadHandler
  /**
   * Called when `onImageUpload` rejects. The editor also shows a message with a
   * retry button. Throw an `ImageUploadError` to choose that message.
   */
  onImageUploadError?: (error: unknown, file: File) => void
  /**
   * Replaces the built-in image panel, for example with your own media library.
   * Resolve with the chosen image or images, or with null when nothing was chosen.
   * Pasting and dropping files still goes through `onImageUpload`.
   */
  onImagePick?: () => Promise<PickedImage | PickedImage[] | null | undefined>
  placeholder?: string
  /** Set to false to show the content without letting people edit it. */
  editable?: boolean
  /** `auto` follows the operating system. */
  theme?: 'light' | 'dark' | 'auto'
  /** Which buttons to show, in groups: built-in names and buttons of your own. Pass `false` for no toolbar. */
  toolbar?: ToolbarEntry[][] | false
  /** Text overrides. Use the exported `id` object for Indonesian. */
  labels?: Partial<Labels>
  /** Extra Tiptap extensions. Read once, when the editor is created. */
  extensions?: Extensions
  /** Height of the writing area before it grows with the content. */
  minHeight?: number | string
  /** Adds a hidden input with this name, so the HTML is sent with a plain form. */
  name?: string
  className?: string
  style?: CSSProperties
  /** Gives access to the Tiptap editor for anything the props do not cover. */
  onReady?: (editor: Editor) => void
}

export function NulisEditor(props: NulisEditorProps) {
  const { value, defaultValue = '', editable = true, theme = 'auto', toolbar = defaultToolbar, minHeight = 240 } = props
  const labels: Labels = { ...en, ...props.labels }

  // Tiptap reads its options once. Going through a ref means callbacks and
  // labels are always the ones from the latest render.
  const latest = useRef({ props, labels })
  useEffect(() => {
    latest.current = { props, labels }
  })

  /** The last HTML we know the parent has, so we can tell its changes from our own. */
  const synced = useRef(value ?? defaultValue)
  /**
   * The same content as Tiptap writes it, so a mere click is never reported as
   * an edit. Null until the editor is ready.
   */
  const baseline = useRef<string | null>(null)
  const [html, setHtml] = useState(value ?? defaultValue)
  const [panel, setPanel] = useState<Panel>(null)
  const root = useRef<HTMLDivElement>(null)
  const { compact, sheets } = useLayout(root, toolbar ? toolbarWidth(toolbar) : 0)
  useKeyboardInset(root, compact || sheets)
  /** Text of the HTML view, or null when the normal view is showing. */
  const [source, setSource] = useState<string | null>(null)

  const editor = useEditor({
    // Required for server rendering (Next.js, Remix).
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions: [
      ...createExtensions({
        getPlaceholder: () => latest.current.props.placeholder ?? '',
        upload: {
          getHandler: () => latest.current.props.onImageUpload,
          getLabels: () => latest.current.labels,
          onError: (error, file) => latest.current.props.onImageUploadError?.(error, file),
        },
      }),
      ...(props.extensions ?? []),
    ],
    content: value ?? defaultValue,
    editable,
    editorProps: {
      attributes: () => ({
        class: 'nulis-content',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': latest.current.labels.content,
      }),
    },
    onCreate: ({ editor: e }) => {
      // An empty transaction makes Tiptap add its blank last line now. Without
      // it the line appears on the first click and the page jumps.
      e.view.dispatch(e.state.tr.setMeta('addToHistory', false))
      baseline.current = getCleanHTML(e)
      latest.current.props.onReady?.(e)
    },
    onBlur: () => latest.current.props.onBlur?.(),
    onUpdate: ({ editor: e }) => {
      if (baseline.current === null) return
      const next = getCleanHTML(e)
      if (next === baseline.current) return
      baseline.current = next
      synced.current = next
      setHtml(next)
      latest.current.props.onChange?.(next)
    },
  })

  useEffect(() => {
    editor?.setEditable(editable, false)
  }, [editor, editable])

  useEffect(() => {
    if (!editor || value === undefined || value === synced.current) return
    synced.current = value
    setHtml(value)
    // Left out of the undo history. After loading another record, undo must not
    // bring back the text of the previous one.
    editor.chain().setMeta('addToHistory', false).cancelImageUploads().setContent(value, { emitUpdate: false }).run()
    baseline.current = getCleanHTML(editor)
    setSource((current) => (current === null ? null : formatHTML(value)))
  }, [editor, value])

  const editSource = (text: string) => {
    setSource(text)
    // Applied on every keystroke, so saving from the HTML view never loses work.
    editor?.commands.setContent(text, { emitUpdate: true })
  }

  const unsupported = useMemo(
    () => (source === null || !editor ? [] : findUnsupported(source, (tag) => supportsTag(editor, tag))),
    [source, editor],
  )

  const toggleSource = (on: boolean) => {
    if (!editor) return
    setPanel(null)
    setSource(on ? formatHTML(getCleanHTML(editor)) : null)
  }

  const closePanel = () => {
    setPanel(null)
    editor?.commands.focus(undefined, { scrollIntoView: false })
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && panel) {
      event.stopPropagation()
      closePanel()
    }
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'k' && editable && source === null && !editor?.isActive('codeBlock')) {
      event.preventDefault()
      setPanel('link')
    }
  }

  const entries = toolbar ? toolbar.flat() : []
  const items = builtIns(entries)

  const pickImages = async () => {
    const picked = await props.onImagePick?.()
    // The app may have closed the editor, or made it read only, in the meantime.
    if (!picked || !editor || editor.isDestroyed || !editor.isEditable) return
    const images = Array.isArray(picked) ? picked : [picked]
    if (images.length) insertImages(editor, images)
  }

  const openPanel = (next: Panel) => {
    if (next !== 'image' || !props.onImagePick) return setPanel(next)
    // Closed first, so our sheet does not sit on top of the app's own dialog.
    flushSync(() => setPanel(null))
    void pickImages()
  }

  const pickInsert = (item: ButtonItem | ToolbarButton) => {
    if (!editor) return
    if (typeof item !== 'string') {
      flushSync(() => setPanel(null))
      return item.onClick(editor)
    }
    if (item === 'viewSource') return toggleSource(true)
    if (item === 'image') return openPanel('image')
    if (item === 'table') insertTable(editor)
    else if (!isPanelItem(item)) COMMANDS[item].run(editor)
    closePanel()
  }

  const panelContent = (): { label: string; content: ReactNode } | null => {
    if (!editor || !panel) return null
    const shared = { editor, labels, onClose: closePanel }
    switch (panel) {
      case 'blockType':
        return { label: labels.blockType, content: <BlockMenu {...shared} /> }
      case 'link':
        return { label: labels.link, content: <LinkForm {...shared} /> }
      case 'image':
        return { label: labels.image, content: <ImageForm {...shared} canUpload={!!props.onImageUpload} /> }
      case 'table':
        return { label: labels.tableSize, content: <TablePicker {...shared} /> }
      case 'format':
        return { label: labels.format, content: <FormatPanel {...shared} items={items} /> }
      case 'insert':
        return { label: labels.insert, content: <InsertPanel editor={editor} labels={labels} items={entries} onPick={pickInsert} /> }
    }
  }

  const open = editable ? panelContent() : null
  // A panel hangs under its toolbar button. Without one to hang from, it is a sheet.
  const asSheet = sheets || !entries.some((entry) => entry === panel)
  const overlay = open && { label: open.label, closeLabel: labels.close }
  const bar = editor && toolbar && editable ? { editor, labels, items: toolbar, panel, onPanelChange: openPanel, sourceMode: source !== null, onSourceModeChange: toggleSource } : null

  return (
    <div
      ref={root}
      className={['nulis', props.className].filter(Boolean).join(' ')}
      data-theme={theme}
      data-readonly={!editable || undefined}
      data-compact={compact || undefined}
      style={{ ...props.style, '--nulis-min-height': typeof minHeight === 'number' ? `${minHeight}px` : minHeight } as CSSProperties}
      onKeyDown={onKeyDown}
    >
      {bar && !compact && (
        <div className="nulis-top">
          <Toolbar
            {...bar}
            renderPanel={(item) =>
              overlay && !asSheet && item === panel ? (
                <Popover key={panel} {...overlay} onClose={() => setPanel(null)}>
                  {open.content}
                </Popover>
              ) : null
            }
          />
        </div>
      )}
      {source !== null && <SourceView value={source} onChange={editSource} label={labels.source} unsupported={unsupported} />}
      <div className="nulis-body" hidden={source !== null}>
        <EditorContent editor={editor} className="nulis-mount" />
        {editor && editable && <Anchors editor={editor} labels={labels} />}
      </div>
      {bar && (
        <div className="nulis-bottom">
          {source !== null ? (
            (!compact || unsupported.length > 0) && <SourceStrip labels={labels} unsupported={unsupported} />
          ) : (
            <Strip editor={bar.editor} labels={labels} compact={compact} onEditLink={() => setPanel('link')} />
          )}
          {compact && <Dock {...bar} />}
        </div>
      )}
      {overlay && asSheet && (
        <Sheet key={panel} {...overlay} onClose={closePanel}>
          {open.content}
        </Sheet>
      )}
      {props.name && <input type="hidden" name={props.name} value={html} />}
    </div>
  )
}
