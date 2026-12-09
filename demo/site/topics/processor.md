# The processor

Back to [the contents](../index.md) or [how to read these notes](../reading.md).

```tree
Computer systems
- Hardware
  - The processor
- Software
```

:::page The processor
The processor fetches each instruction from main memory, then decodes and executes it.

```diagram id=cpu
box CPU: CU, PC, MAR, MDR, CIR
box Main Memory
wire PC -> MAR
wire MDR -> CIR
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

```animation for=cpu
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU -> Main Memory
3: "inst": Main Memory -> MDR
4: MDR -> CIR
```
:::

## The fetch cycle

The address in the PC is copied to the MAR, memory is read over the data bus, and the instruction reaches the CIR.
