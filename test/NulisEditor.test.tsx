import type { Editor } from '@tiptap/core'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { defaultToolbar, id, type ImageUploadContext, ImageUploadError, type ImageUploadHandler, NulisEditor, type NulisEditorProps, type ToolbarButton } from '../src'
import { extendTable } from '../src/table'

async function setup(props: NulisEditorProps = {}) {
  let editor!: Editor
  const onChange = vi.fn()
  const view = render(<NulisEditor onChange={onChange} {...props} onReady={(e) => (editor = e)} />)
  await waitFor(() => expect(editor).toBeDefined())
  const lastHTML = () => onChange.mock.lastCall?.[0] as string
  return { ...view, editor, onChange, lastHTML }
}

const button = (name: string) => screen.getByRole('button', { name })

/** Loads HTML, makes a real edit, undoes it, and returns what onChange reports. */
async function roundTrip(html: string) {
  const { editor, onChange } = await setup({ defaultValue: html })
  act(() => void editor.commands.insertContentAt(0, '<p>x</p>'))
  return (onChange.mock.lastCall![0] as string).replace('<p>x</p>', '')
}

describe('HTML in and out', () => {
  it.each([
    '<p>Plain <strong>bold</strong> <em>italic</em> <u>under</u> <s>strike</s> <code>code</code></p>',
    '<h2 style="text-align: center;">Title</h2>',
    '<h6>Small heading</h6>',
    '<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>',
    '<ol start="3"><li><p>a</p></li></ol>',
    '<blockquote><p>quote</p></blockquote>',
    '<pre><code class="language-js">let a = 1\n  a &lt; 2</code></pre>',
    '<p><a href="/about">no target</a></p>',
    '<p><a target="_blank" rel="noopener" href="https://example.com">new tab</a></p>',
    '<p><img src="https://example.com/a.png" alt="A" width="200"></p>',
    '<p style="text-align: center;">text <img src="/a.png" alt=""> text</p>',
    '<p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="B"></p>',
  ])('keeps %s', async (html) => expect(await roundTrip(html)).toBe(html))

  it('keeps tables, including merged cells', async () => {
    const out = await roundTrip('<table><tbody><tr><th colspan="2">A</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>')
    expect(out).toMatch(/<th colspan="2"><p>A<\/p><\/th>/)
    expect(out).toMatch(/<\/table>$/)
  })

  it('turns the HTML TinyMCE writes into clean equivalents', async () => {
    const out = await roundTrip('<p><span style="text-decoration: underline;">a</span></p><ul><li>b</li></ul>')
    expect(out).toBe('<p><u>a</u></p><ul><li><p>b</p></li></ul>')
  })

  it('drops scripts, event handlers and script links', async () => {
    const out = await roundTrip(
      '<p onclick="alert(1)">a<script>alert(1)</script><a href="javascript:alert(1)">b</a></p><img src="x" onerror="alert(1)"><iframe src="https://example.com"></iframe>',
    )
    expect(out).not.toMatch(/script|onclick|onerror|iframe|alert/)
  })

  it('reports an empty document as an empty string', async () => {
    const { editor, lastHTML } = await setup({ defaultValue: '<p>a</p>' })
    act(() => void editor.commands.clearContent(true))
    expect(lastHTML()).toBe('')
  })

  it('does not call onChange for loading content or moving the cursor', async () => {
    const { editor, onChange } = await setup({ defaultValue: '<table><tbody><tr><td>a</td></tr></tbody></table>' })
    act(() => void editor.chain().focus().setTextSelection(4).run())
    expect(onChange).not.toHaveBeenCalled()
    expect(editor.can().undo()).toBe(false)
  })
})

describe('controlled value', () => {
  it('follows the value prop and keeps the cursor while typing', async () => {
    let editor!: Editor
    function Form() {
      const [html, setHtml] = useState('<p>one</p>')
      return (
        <>
          <NulisEditor value={html} onChange={setHtml} onReady={(e) => (editor = e)} />
          <button onClick={() => setHtml('<p>reset</p>')}>reset</button>
          <output>{html}</output>
        </>
      )
    }
    const { container } = render(<Form />)
    await waitFor(() => expect(editor).toBeDefined())

    act(() => void editor.chain().setTextSelection(2).insertContent('X').run())
    expect(container.querySelector('output')!.textContent).toBe('<p>oXne</p>')
    expect(editor.state.selection.from).toBe(3)

    fireEvent.click(button('reset'))
    expect(editor.getText()).toBe('reset')
    act(() => void editor.commands.undo())
    expect(editor.getText()).toBe('reset')
  })

  it('puts the HTML in a named form field', async () => {
    const { container, editor } = await setup({ name: 'body' })
    act(() => void editor.commands.insertContent('hi'))
    expect(container.querySelector<HTMLInputElement>('input[name=body]')!.value).toBe('<p>hi</p>')
  })
})

describe('toolbar', () => {
  it('toggles formatting and shows it as pressed', async () => {
    const { editor, lastHTML } = await setup({ defaultValue: '<p>word</p>' })
    act(() => void editor.commands.selectAll())
    fireEvent.click(button('Bold'))
    expect(lastHTML()).toBe('<p><strong>word</strong></p>')
    await waitFor(() => expect(button('Bold').getAttribute('aria-pressed')).toBe('true'))
  })

  it('has one tab stop and moves with arrow keys', async () => {
    await setup()
    const user = userEvent.setup()
    await user.tab()
    expect(document.activeElement).toBe(button('Undo'))
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(button('Redo'))
    await user.keyboard('{End}')
    expect(document.activeElement).toBe(button('Edit HTML'))
  })

  it('uses the given labels and items', async () => {
    await setup({ labels: id, toolbar: [['bold']] })
    expect(button('Tebal')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Miring' })).toBeNull()
  })

  it('is hidden when the editor is read only', async () => {
    const { editor } = await setup({ editable: false })
    expect(screen.queryByRole('toolbar')).toBeNull()
    expect(editor.isEditable).toBe(false)
  })
})

describe('links', () => {
  it('links the selection', async () => {
    const { editor, lastHTML } = await setup({ defaultValue: '<p>word</p>' })
    act(() => void editor.commands.selectAll())
    fireEvent.click(button('Link'))
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Link address'), 'example.com{Enter}')
    expect(lastHTML()).toBe('<p><a href="https://example.com">word</a></p>')
  })

  it('adds new text, and removes a link', async () => {
    const { editor, lastHTML } = await setup()
    fireEvent.click(button('Link'))
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Link address'), '/about')
    await user.type(screen.getByLabelText('Text'), 'About us')
    fireEvent.click(button('Apply link'))
    expect(lastHTML()).toBe('<p><a href="/about">About us</a></p>')

    act(() => void editor.commands.setTextSelection(3))
    fireEvent.click(button('Link'))
    fireEvent.click(button('Remove'))
    expect(lastHTML()).toBe('<p>About us</p>')
  })

  it('explains a target that is not allowed', async () => {
    const { onChange } = await setup()
    fireEvent.click(button('Link'))
    await userEvent.type(screen.getByLabelText('Link address'), 'javascript:alert(1){Enter}')
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('images', () => {
  const file = new File(['x'], 'sawah.png', { type: 'image/png' })

  it('uploads a file and inserts the returned URL', async () => {
    const onImageUpload = vi.fn(async () => 'https://cdn.example.com/1.png')
    const { container, lastHTML } = await setup({ onImageUpload })
    fireEvent.click(button('Image'))
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, file)
    await waitFor(() => expect(lastHTML()).toBe('<p><img src="https://cdn.example.com/1.png" alt=""></p>'))
    expect(onImageUpload).toHaveBeenCalledWith(file, expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it('keeps the spot when text is added during the upload', async () => {
    let done!: (url: string) => void
    const onImageUpload = () => new Promise<string>((resolve) => (done = resolve))
    const { editor, lastHTML } = await setup({ defaultValue: '<p>a</p><p>b</p>', onImageUpload })
    act(() => void editor.chain().setTextSelection(2).uploadImages([file]).run())
    await waitFor(() => expect(done).toBeDefined())
    act(() => void editor.commands.insertContentAt(1, 'zzz '))
    await act(async () => done('/1.png'))
    expect(lastHTML()).toBe('<p>zzz a<img src="/1.png" alt=""></p><p>b</p>')
  })

  it.each([
    ['in an empty editor', '', 1],
    ['after a paragraph', '<p>ab</p>', 3],
    ['inside a paragraph', '<p>ab</p>', 2],
    ['in a code block', '<pre><code>ab</code></pre>', 2],
  ])('keeps the order of several files %s', async (_, defaultValue, cursor) => {
    const resolvers: ((url: string) => void)[] = []
    const onImageUpload = () => new Promise<string>((resolve) => resolvers.push(resolve))
    const { editor, lastHTML } = await setup({ defaultValue, onImageUpload })
    act(() => void editor.chain().setTextSelection(cursor).uploadImages([file, file]).run())
    await waitFor(() => expect(resolvers).toHaveLength(2))
    await act(async () => resolvers[1]!('/2.png'))
    await act(async () => resolvers[0]!('/1.png'))
    expect(lastHTML().match(/\/\d\.png/g)).toEqual(['/1.png', '/2.png'])
  })

  it('offers a retry when the upload fails', async () => {
    const onImageUploadError = vi.fn()
    const onImageUpload = vi.fn<ImageUploadHandler>().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce('/ok.png')
    const { editor, container, lastHTML } = await setup({ onImageUpload, onImageUploadError })
    act(() => void editor.commands.uploadImages([file], 'Rice field'))
    expect((await screen.findByRole('alert')).textContent).toMatch('Upload failed')
    expect(onImageUploadError).toHaveBeenCalledOnce()
    fireEvent.click(button('Try again'))
    await waitFor(() => expect(lastHTML()).toBe('<p><img src="/ok.png" alt="Rice field"></p>'))
    expect(container.querySelector('.nulis-upload')).toBeNull()
  })

  it('shows progress, and cancelling aborts the request', async () => {
    let context!: ImageUploadContext
    const onImageUploadError = vi.fn()
    const onImageUpload: ImageUploadHandler = (_, c) => ((context = c), new Promise((_, reject) => c.signal.addEventListener('abort', () => reject(c.signal.reason))))
    const { editor, container, onChange } = await setup({ onImageUpload, onImageUploadError })
    act(() => void editor.commands.uploadImages([file]))
    await waitFor(() => expect(context).toBeDefined())
    context.onProgress(0.5)
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50')
    fireEvent.click(button('Cancel upload: sawah.png'))
    await act(async () => {})
    expect(context.signal.aborted).toBe(true)
    expect(container.querySelector('.nulis-upload')).toBeNull()
    expect(onImageUploadError).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('stops uploads when another document is loaded', async () => {
    let context!: ImageUploadContext
    const onImageUpload: ImageUploadHandler = (_, c) => ((context = c), new Promise(() => {}))
    let editor!: Editor
    const { rerender } = render(<NulisEditor value="<p>a</p>" onImageUpload={onImageUpload} onReady={(e) => (editor = e)} />)
    await waitFor(() => expect(editor).toBeDefined())
    act(() => void editor.commands.uploadImages([file]))
    await waitFor(() => expect(context).toBeDefined())
    rerender(<NulisEditor value="<p>b</p>" onImageUpload={onImageUpload} />)
    expect(context.signal.aborted).toBe(true)
  })

  it('edits the description of a selected image without losing the selection', async () => {
    const { editor, lastHTML } = await setup({ defaultValue: '<p><img src="/a.png" alt=""></p>' })
    act(() => void editor.commands.setNodeSelection(1))
    await userEvent.type(await screen.findByLabelText('Description'), 'Sea')
    expect(lastHTML()).toBe('<p><img src="/a.png" alt="Sea"></p>')
    fireEvent.click(button('Delete image'))
    expect(lastHTML()).toBe('')
  })
})

describe('customizing', () => {
  const file = new File(['x'], 'sawah.png', { type: 'image/png' })

  it('adds buttons of your own', async () => {
    const stamp: ToolbarButton = {
      name: 'stamp',
      label: 'Stamp',
      icon: <svg />,
      onClick: (editor) => editor.chain().focus().insertContent('OK').run(),
      isActive: (editor) => editor.getText().includes('OK'),
      isDisabled: (editor) => editor.isActive('codeBlock'),
    }
    const { editor, lastHTML } = await setup({ defaultValue: '<p></p><pre><code>a</code></pre>', toolbar: [['bold', stamp]] })
    expect(button('Stamp').getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button('Stamp'))
    expect(lastHTML()).toMatch(/^<p>OK<\/p>/)
    await waitFor(() => expect(button('Stamp').getAttribute('aria-pressed')).toBe('true'))

    act(() => void editor.commands.setTextSelection(editor.state.doc.content.size - 4))
    await waitFor(() => expect(button('Stamp').getAttribute('aria-disabled')).toBe('true'))
    const before = lastHTML()
    fireEvent.click(button('Stamp'))
    expect(lastHTML()).toBe(before)
  })

  it('replaces the image panel with your own picker, and keeps selected text', async () => {
    const onImagePick = vi.fn(async () => [{ src: '/1.png', alt: 'One' }, { src: '/2.png' }])
    const { editor, lastHTML } = await setup({ defaultValue: '<p>word</p>', onImagePick })
    act(() => void editor.commands.setTextSelection({ from: 1, to: 5 }))
    fireEvent.click(button('Image'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(lastHTML()).toBe('<p>word<img src="/1.png" alt="One"><img src="/2.png" alt=""></p>'))
  })

  it('does nothing when the picker is cancelled', async () => {
    const onImagePick = vi.fn(async () => null)
    const { onChange } = await setup({ onImagePick })
    fireEvent.click(button('Image'))
    await act(async () => {})
    expect(onImagePick).toHaveBeenCalledOnce()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows your own upload message, without retry when it cannot help', async () => {
    const onImageUpload = () => Promise.reject(new ImageUploadError('At most 5 MB.', { retry: false }))
    const { editor } = await setup({ onImageUpload })
    act(() => void editor.commands.uploadImages([file]))
    expect((await screen.findByRole('alert')).textContent).toBe('At most 5 MB.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })
})

describe('text style', () => {
  it('picks a heading from the menu', async () => {
    const { lastHTML } = await setup({ defaultValue: '<p>a</p>' })
    fireEvent.click(button('Text style'))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Heading 2' }))
    expect(lastHTML()).toBe('<h2>a</h2>')
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('tables', () => {
  it('inserts the picked size and extends it at the end', async () => {
    const { editor, lastHTML } = await setup()
    const size = () => [(lastHTML().match(/<tr>/g) ?? []).length, (lastHTML().match(/<col /g) ?? []).length]
    fireEvent.click(button('Table'))
    fireEvent.click(button('2 rows, 4 columns'))
    expect(size()).toEqual([2, 4])
    fireEvent.click(await screen.findByRole('button', { name: 'Add row below' }))
    fireEvent.click(button('Add column right'))
    expect(size()).toEqual([3, 5])
    act(() => extendTable(editor, 'row'))
    act(() => extendTable(editor, 'column'))
    expect(size()).toEqual([4, 6])
    fireEvent.click(button('Header row'))
    expect(lastHTML()).not.toContain('<th')
    fireEvent.click(button('Delete table'))
    expect(lastHTML()).toBe('')
  })
})

describe('narrow editor', () => {
  it('moves the tools to a bar at the bottom with sheets', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private run: () => void) {}
      observe(element: Element) {
        Object.defineProperty(element, 'clientWidth', { value: 390, configurable: true })
        queueMicrotask(this.run)
      }
      disconnect() {}
    })
    const custom = { name: 'own', label: 'Own', icon: <svg />, hint: 'Mine', onClick: vi.fn() }
    const { lastHTML } = await setup({ defaultValue: '<p>a</p>', toolbar: [...defaultToolbar, [custom]] })
    fireEvent.click(await screen.findByRole('button', { name: 'Format text' }))
    fireEvent.click(button('Heading 1'))
    expect(lastHTML()).toBe('<h1>a</h1>')
    fireEvent.click(button('Close'))
    fireEvent.click(button('Insert'))
    fireEvent.click(button('Divider'))
    expect(lastHTML()).toContain('<hr>')
    fireEvent.click(button('Insert'))
    fireEvent.click(button('Own'))
    expect(custom.onClick).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(button('Insert'))
    fireEvent.click(button('Edit HTML'))
    expect(screen.getByLabelText('HTML source')).toBeTruthy()
    fireEvent.click(button('Back to text'))
    expect(screen.queryByLabelText('HTML source')).toBeNull()
    vi.unstubAllGlobals()
  })
})

describe('HTML view', () => {
  it('applies edits as they are typed', async () => {
    const { lastHTML, editor } = await setup({ defaultValue: '<p>a</p><p>b</p>' })
    fireEvent.click(button('Edit HTML'))
    const source = screen.getByLabelText<HTMLTextAreaElement>('HTML source')
    expect(source.value).toBe('<p>a</p>\n<p>b</p>')
    fireEvent.change(source, { target: { value: '<h1>c</h1>\n<p>d</p>' } })
    expect(lastHTML()).toBe('<h1>c</h1><p>d</p>')
    fireEvent.click(button('Edit HTML'))
    expect(editor.getText({ blockSeparator: '|' })).toBe('c|d')
  })
  it('warns about elements that will be dropped', async () => {
    await setup({ defaultValue: '<p>a</p>' })
    fireEvent.click(button('Edit HTML'))
    fireEvent.change(screen.getByLabelText('HTML source'), { target: { value: '<p>a</p>\n<iframe src="x"></iframe>\n<div>b</div>' } })
    expect(screen.getByRole('status').textContent).toBe('Line 2: iframe is not supported and will not be saved.')
  })
})
