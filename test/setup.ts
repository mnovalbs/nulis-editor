import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom has no layout, and ProseMirror measures text when it scrolls to the cursor.
const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }
Range.prototype.getBoundingClientRect = () => rect
Range.prototype.getClientRects = () => [rect] as unknown as DOMRectList
Element.prototype.getClientRects = () => [rect] as unknown as DOMRectList
document.elementFromPoint = () => null

// Vitest cannot make object URLs from jsdom files.
URL.createObjectURL = () => 'blob:test'
URL.revokeObjectURL = () => {}
