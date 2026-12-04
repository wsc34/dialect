# Fetch, decode and execute

One diagram can have several animations. Each gets its own tab with its own controls, and each starts from its own `start:` state. Here the same CPU shows the fetch of an instruction, and then its execution.

```diagram id=fde title="CPU and main memory"
box CPU: CU, PC, MAR, MDR, CIR, ACC
box Main Memory
wire PC -> MAR
wire CIR -> MAR
wire MDR -> CIR
wire MDR -> ACC
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

The control signal `read` is written with `~>`: it travels with the address but does not compete with it for a value.

```animation for=fde name="Fetch"
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU ~> Main Memory
3: "LDA 5": Main Memory -> MDR; set PC = 1
4: MDR -> CIR
```

```animation for=fde name="Execute LDA 5"
start: PC = 1, CIR = "LDA 5"
1: "5": CIR -> MAR
2: MAR -> Main Memory; "read": CU ~> Main Memory
3: "7": Main Memory -> MDR
4: MDR -> ACC
```
