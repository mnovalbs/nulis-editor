import type { UnsupportedElement } from './html.js'

interface SourceViewProps {
  value: string
  onChange: (value: string) => void
  label: string
  unsupported: UnsupportedElement[]
}

/**
 * A textarea with line numbers. The lines behind it hold the same text in the
 * same font, so they wrap at the same places and set the height; the textarea
 * lies on top and is the only part people read and edit.
 */
export function SourceView({ value, onChange, label, unsupported }: SourceViewProps) {
  const flagged = new Set(unsupported.map((item) => item.line))
  return (
    <div className="nulis-source">
      <div className="nulis-source-lines" aria-hidden>
        {value.split('\n').map((line, index) => (
          <div key={index} data-flagged={flagged.has(index + 1) || undefined}>
            {line || '​'}
          </div>
        ))}
      </div>
      <textarea
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
      />
    </div>
  )
}
