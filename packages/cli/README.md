# @dialect-md/cli

The `dialect` command: builds Dialect Markdown (collapsible trees, pop-out page cards, tables, diagrams and click-to-play animations) into HTML.

```sh
dialect build notes.md                 # writes notes.html beside it
dialect build notes.md -o out/a.html   # or elsewhere; -o - writes to stdout
dialect build notes.md --system-fonts  # leave the bundled fonts out
```

The output is one self-contained file: the stylesheet, fonts and runtime are inlined, and a Content Security Policy allows only them. It opens from disk with no network.

Diagnostics go to stderr as `file:line:col severity code message`, with any suggestion on the next line. The exit code is 0 when the page was built (problems in the document fall back to readable text), and 2 when the input cannot be read, the output cannot be written or the options are wrong.

Markdown: CommonMark and GFM (tables, strikethrough, task lists, autolinks). Raw HTML is shown as text.
