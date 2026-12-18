import type { Extensions } from '@tiptap/core'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import { Placeholder, Selection } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'
import { ImageUpload, type ImageUploadOptions } from './image-upload.js'

export const HEADING_LEVELS = [1, 2, 3, 4] as const

export interface CreateExtensionsOptions {
  getPlaceholder: () => string
  upload: ImageUploadOptions
}

export function createExtensions({ getPlaceholder, upload }: CreateExtensionsOptions): Extensions {
  return [
    StarterKit.configure({
      // Existing content may hold h5 and h6. They stay intact even though the
      // toolbar only offers the first four.
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      // Tiptap adds target="_blank" to every link by default. Links keep
      // whatever the HTML says instead.
      link: { openOnClick: false, defaultProtocol: 'https', HTMLAttributes: { target: null, rel: null } },
      dropcursor: { color: false, width: 3, class: 'nulis-dropcursor' },
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    // Inline, because HTML from other editors has images inside paragraphs. As
    // blocks they would leave an empty paragraph on each side.
    // Base64 images are kept because dropping them would silently lose content
    // from older editors. New files still go through onImageUpload.
    Image.configure({
      inline: true,
      allowBase64: true,
      resize: { enabled: true, minWidth: 48, minHeight: 48, alwaysPreserveAspectRatio: true },
    }),
    TableKit.configure({ table: { resizable: true } }),
    Placeholder.configure({ placeholder: getPlaceholder }),
    // Keeps the selected text visible while the person types in a link form.
    Selection.configure({ className: 'nulis-selection' }),
    ImageUpload.configure(upload),
  ]
}
