---
theme: dark
---

# A document that forces the dark theme

Front matter `theme: dark` keeps this document dark whatever the reader's system prefers, and `theme: light` keeps it light. Without it, the document follows the system. The page's card is dark too.

```tree
Data representation
- 4.5.1 Number systems
- 4.5.2 Number bases
- 4.5.4 Binary number system
```

:::page 4.5.4 Binary number system
Unsigned binary uses every bit for magnitude: eight bits hold **0** to **255**. Two's complement gives the most significant bit a negative weight, so eight bits hold **−128** to **127**.

| Bits | Unsigned | Two's complement |
|------|----------|------------------|
| `0111 1111` | 127 | 127 |
| `1000 0000` | 128 | −128 |
| `1111 1111` | 255 | −1 |
:::
