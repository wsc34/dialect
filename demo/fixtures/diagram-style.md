---
diagram-style: blueprint
---

# Diagram style: blueprint

This document asks for the blueprint style in its front matter, with `diagram-style: blueprint`. Its tree chart, diagrams and animation are drawn as white lines on a deep-blue sheet, with amber buses and tokens. The prose around them is unchanged. In print, and in forced-colours mode, the drawings use the classic style.

```tree
Computer systems
- Hardware
  - The processor
  - Memory
- Software
  - Operating systems
- The processor in detail
```

:::page The processor in detail
A card opened from the tree draws its diagram in the same style as the document.

```diagram id=registers title="Registers inside the processor"
box CPU: PC, MAR, MDR, CIR
wire PC -> MAR
wire MDR -> CIR
```
:::

```diagram id=bp title="CPU and main memory"
box CPU: CU, PC, MAR, MDR, CIR, ACC
box Main Memory
wire PC -> MAR
wire MDR -> CIR
wire MDR -> ACC
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

```animation for=bp name="Fetch"
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU ~> Main Memory
3: "LDA 5": Main Memory -> MDR; set PC = 1
4: MDR -> CIR
```

Without front matter, the same document would use the classic style, unless it was built with `dialect build --diagram-style blueprint`.
