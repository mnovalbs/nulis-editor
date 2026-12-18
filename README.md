# nulis-editor

A rich text editor for React that works like a form field: HTML goes in, HTML comes out, and the toolbar is already there. Built with [Tiptap](https://tiptap.dev). MIT licensed.

> Early version. The API may change before 1.0.

- Headings, lists, quotes, code blocks, links, images, tables and alignment
- The toolbar adds things. A strip under the text changes whatever the cursor is on: a link, an image or a table
- On phones, a toolbar above the keyboard and sheets with large buttons
- Image upload through one callback, with progress, cancel and retry, including paste and drag and drop
- HTML view that warns about elements it cannot keep
- Light, dark and automatic themes through CSS variables
- Fully usable with a keyboard
- English and Indonesian, or your own labels
- Works with server rendering, including Next.js

## Install

```bash
npm install nulis-editor @tiptap/core @tiptap/pm @tiptap/react
```

Requires React 18 or later and Tiptap 3.35 or later.

## Use

```tsx
import { useState } from 'react'
import { NulisEditor } from 'nulis-editor'
import 'nulis-editor/style.css'

export function ArticleForm() {
  const [html, setHtml] = useState('<p>Hello</p>')

  return <NulisEditor value={html} onChange={setHtml} placeholder="Start writing…" />
}
```

In a plain form, skip the state and give it a `name`:

```tsx
<form action="/articles" method="post">
  <NulisEditor name="body" defaultValue={article.body} />
  <button>Save</button>
</form>
```

### Upload images

Store the file however you like and return its URL. The upload button, paste and drag and drop start working once this prop is set.

```tsx
<NulisEditor
  onImageUpload={async (file) => {
    const body = new FormData()
    body.append('file', file)
    const response = await fetch('/api/uploads', { method: 'POST', body })
    if (!response.ok) throw new Error('Upload failed')
    return (await response.json()).url
  }}
/>
```

The second argument is optional to use. `signal` aborts when the person cancels, and `onProgress` takes a number from 0 to 1:

```tsx
onImageUpload={async (file, { signal, onProgress }) => {
  const { data } = await axios.postForm('/api/uploads', { file }, {
    signal,
    onUploadProgress: (event) => event.progress && onProgress(event.progress),
  })
  return data.url
}}
```

Without `onProgress` the bar simply keeps moving until the upload is done.

If the promise rejects, people see a general message with a retry button. Throw an `ImageUploadError` to say what went wrong:

```tsx
import { ImageUploadError } from 'nulis-editor'

onImageUpload={async (file) => {
  if (file.size > 5_000_000) {
    // The same file would fail again, so leave out the retry button.
    throw new ImageUploadError('Images can be at most 5 MB.', { retry: false })
  }
  return upload(file)
}}
```

Images inside pasted HTML keep the address they came with. They do not go through `onImageUpload`.

### Use your own media library

`onImagePick` replaces the built-in image panel. Open your own dialog and resolve with what was chosen, or with `null` when it was closed:

```tsx
<NulisEditor
  onImagePick={async () => {
    const photo = await openMediaLibrary()
    return photo && { src: photo.url, alt: photo.description }
  }}
/>
```

Resolve with an array to insert several at once. Pasting and dropping files still uses `onImageUpload`.

## Sanitize on the server

The editor drops scripts, event handlers and `javascript:` links, but that protects only the person typing. Anyone can send HTML straight to your API. **Always sanitize on the server** before saving or showing it, for example with [sanitize-html](https://www.npmjs.com/package/sanitize-html) or [DOMPurify](https://github.com/cure53/DOMPurify). Check the type and size of uploaded files there too.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `value` | `string` | | HTML to show. Use with `onChange`. |
| `defaultValue` | `string` | `''` | Starting HTML when not controlled. |
| `onChange` | `(html: string) => void` | | Called after every edit. An empty document is `''`. |
| `onBlur` | `() => void` | | |
| `onImageUpload` | `(file: File, { signal, onProgress }) => Promise<string>` | | Resolve with the image URL. |
| `onImageUploadError` | `(error, file) => void` | | The editor shows its own message as well. |
| `onImagePick` | `() => Promise<PickedImage \| PickedImage[] \| null>` | | Replaces the image panel with your own. |
| `placeholder` | `string` | | |
| `editable` | `boolean` | `true` | |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'auto'` | `auto` follows the operating system. |
| `toolbar` | `ToolbarEntry[][] \| false` | all buttons | Groups of built-in names and your own buttons, or `false` to hide it. A toolbar too wide for its space becomes the phone toolbar. |
| `labels` | `Partial<Labels>` | `en` | |
| `extensions` | `Extensions` | | Extra Tiptap extensions. Read once. |
| `minHeight` | `number \| string` | `240` | |
| `name` | `string` | | Adds a hidden input for plain forms. |
| `className`, `style` | | | Applied to the outer element. |
| `onReady` | `(editor: Editor) => void` | | Gives you the Tiptap editor. |

### Choose the buttons

```tsx
<NulisEditor toolbar={[['bold', 'italic'], ['bulletList', 'orderedList'], ['link']]} />
```

### Add your own button

```tsx
import { defaultToolbar, NulisEditor, type ToolbarButton } from 'nulis-editor'

const today: ToolbarButton = {
  name: 'today',
  label: 'Insert date',
  icon: <CalendarIcon />,
  onClick: (editor) => editor.chain().focus().insertContent(new Date().toLocaleDateString()).run(),
}

<NulisEditor toolbar={[...defaultToolbar.slice(0, -1), [today], ['viewSource']]} />
```

`onClick` gets the Tiptap editor, so anything Tiptap can do is available. Add `isActive` to make the button a toggle and `isDisabled` to switch it off where it makes no sense. On phones your buttons are in the "+" sheet, where an optional `hint` appears under the label.

### Change the language

```tsx
import { id, NulisEditor } from 'nulis-editor'

<NulisEditor labels={id} />
```

### Change the colors

```css
.nulis {
  --nulis-accent: #0b7a5b;
  --nulis-accent-soft: #dff3ec;
  --nulis-radius: 4px;
}
```

The editor uses the font of your page. Set `--nulis-font` to give it another one. All variables are at the top of [`src/style.css`](src/style.css). To make saved content look the same on your public pages, wrap it in `<div class="nulis-content">`.

## Coming from TinyMCE

Tiptap understands a fixed set of elements. **Anything outside that set is removed as soon as someone edits the document**, so try a copy of your real content before you switch.

| Kept | Rewritten | Removed |
| --- | --- | --- |
| Headings, lists, quotes, code, links, images, tables, merged cells, alignment | `<li>a</li>` becomes `<li><p>a</p></li>`, and the same in table cells. `<b>` becomes `<strong>`. Underlined spans become `<u>`. Tables gain a `colgroup`. An image outside a paragraph gets one. | Iframes, video, font family, size and color, custom classes, `div` tags (their text stays), inline styles other than alignment |

Elements you need can be added back with `extensions`.

## Troubleshooting

**`ERESOLVE` on install, or "Duplicate use of selection JSON ID".** Tiptap packages expect each other at exactly the same version. Update all `@tiptap/*` packages together.

## Develop

```bash
npm install
npm run dev     # playground
npm test
npm run check   # types, tests and build
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Built with Tiptap and ProseMirror. This project is not affiliated with or endorsed by Tiptap GmbH. Other licenses are in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
