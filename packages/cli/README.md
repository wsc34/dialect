# @dialect-md/cli

The `dialect` command: builds Dialect Markdown (collapsible trees, pop-out page cards, tables, diagrams and click-to-play animations) into HTML.

```sh
dialect build notes.md                 # writes notes.html beside it
dialect build notes.md -o out/a.html   # or elsewhere; -o - writes to stdout
dialect build notes.md --system-fonts  # leave the bundled fonts out
dialect build notes/ --site -o site/   # a static site: one page per .md file
dialect build notes.md --strict        # exit 1 if the document has an error
dialect build notes.md --dev           # show the diagnostics in a panel on the page
dialect build notes.md --allow-html    # keep raw HTML, sanitised
dialect build notes.md --diagram-style blueprint   # diagrams on a blue sheet (front matter diagram-style: wins)
dialect build notes.md --watch         # rebuild on save, with a preview that reloads itself
```

The output is one self-contained file: the stylesheet, fonts and runtime are inlined, and a Content Security Policy allows only them. It opens from disk with no network.

With `--site`, every `.md` file in the folder becomes an `.html` page at the same path, the runtime files are written once to `site/_dialect/`, images are copied (SVG files only after cleaning: scripts, event handlers, links, animation and outside URLs are removed, and a file with nothing safe left is not copied, with a warning), and relative links between the Markdown files are rewritten to the pages. The pages work under a `script-src 'self'` Content Security Policy. Hidden folders and `node_modules` are skipped, and so are symbolic links and junctions. The build stops if two files would be written to one page when letter case is ignored (`notes.md` and `Notes.md`), since many systems and hosts ignore case. A link whose letter case differs from its file's (`NOTES.md` for `notes.md`) is left as it is, with a warning, and a link with an encoded slash (`sub%2Fnotes.md`) is never rewritten.

Diagnostics go to stderr as `file:line:col severity code message`, with any suggestion on the next line. The exit code is 0 when the page was built (problems in the document fall back to readable text), 1 with `--strict` when a document has an error (the pages are still written), and 2 when the input cannot be read, the output cannot be written or the options are wrong.

With `--watch`, the build runs again on every save, and a preview server on `http://127.0.0.1:4000/` (`--port` to change it) reloads the open page. It answers only this computer, and serves only the built output (for a single file, the page and the images beside it), never through a link out of its folder. Anything that is not a page is served under a policy that lets it run and fetch nothing.

Markdown: CommonMark and GFM (tables, strikethrough, task lists, autolinks). Raw HTML is shown as text, unless you pass `--allow-html`: then it goes through an allowlist that keeps ordinary formatting (including `<kbd>`, `<sub>`, `<sup>`, `<details>`) and removes scripts, event handlers, styles, frames, forms and unsafe URLs.
