---
title: Front matter and fence attributes
theme: ocean
tags: [notes, demo]
---

# Edge cases: front matter and attributes

The front matter above is YAML. Dialect reads only `theme`; `ocean` is reserved for future presets, so it gives DL0105 and is ignored. Other keys, such as `tags`, are left for other tools.

Fence attributes Dialect does not know are ignored with DL0101; a bad value falls back to the default (DL0102); a repeated attribute uses its first value (DL0103).

```tree open=lots colour=red open=1
Fundamentals of programming
- Data types
- Programming concepts
  - Iteration
```

A closing fence with nothing to close is shown as text (DL0107):

:::

An animation with no `for=` cannot be played, so it gives DL0501 and is shown as its source text:

```animation
1: PC -> MAR
```
