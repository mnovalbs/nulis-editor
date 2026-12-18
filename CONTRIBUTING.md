# Contributing

Bug reports and pull requests are welcome. For a new feature, open an issue first so we can agree on it before you spend time on code.

## Set up

```bash
npm install
npm run dev
```

## Reporting a bug

Include the browser, the device, the HTML you started with and the steps. Editor bugs often happen in one browser or with one mobile keyboard only.

## Pull requests

1. Add a test that fails without your change.
2. Run `npm run check`.
3. Try the change in the playground, on a phone too if it touches the toolbar or typing.
4. Run `npm run changeset` and describe the change for people who use the package.

## What we hold on to

- **Toolbar adds, strip changes.** A new tool for something already in the text belongs in the strip.
- **HTML in, HTML out.** Content that the editor supports must survive loading and saving unchanged. `test/NulisEditor.test.tsx` has a list. Add to it.
- **No change, no `onChange`.** Loading content or moving the cursor must not mark a form as edited.
- **Tiptap stays a dependency, not a fork.** Fixes to the core belong upstream.
- **No Tiptap Pro code.** Pro extensions and templates have their own license and cannot be included here.

## Files

| File | What it does |
| --- | --- |
| `src/NulisEditor.tsx` | The component: props, syncing `value`, which panel is open |
| `src/actions.ts` | What each button does, its icon and its shortcut |
| `src/Toolbar.tsx` | The toolbar, and the one at the bottom on phones |
| `src/panels.tsx` | What opens from a button: styles, link, image, table size, phone sheets |
| `src/Overlay.tsx` | How a panel opens: popover or sheet |
| `src/Strip.tsx` | The line under the text: word count, link, image and table tools |
| `src/Anchors.tsx` | Controls drawn over the content: + bars and image size |
| `src/SourceView.tsx` | HTML view with line numbers |
| `src/use-layout.ts` | When to switch to the phone layout, and the keyboard height |
| `src/extensions.ts` | Which Tiptap extensions are on, and how |
| `src/image-upload.ts` | Upload, paste, drop and the progress card |
| `src/table.ts` | Table helpers |
| `src/html.ts` | HTML clean-up and URL checks |
| `src/labels.ts` | Every text, in each language |
