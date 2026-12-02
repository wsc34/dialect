# Edge cases: animations

Step 3 is empty, so the animation pauses for one step (DL0508). Step 2 sends a signal (`~>`): it travels like a transfer, but the destination keeps its value. Step 4 writes its transfer right to left, which works with a warning (DL0504). There is no step 6 (DL0505). Step 7 sets a computed value, shown as its text for now (DL0510).

```diagram id=cpu
box CPU: CU, PC, MAR, MDR, CIR
box Main Memory
wire PC -> MAR
wire MDR -> CIR
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

```animation for=cpu name="Fetch, with edge cases"
start: PC = 0
1: caption "Copy the address"; PC -> MAR
2: MAR -> Main Memory; "read": CU ~> Main Memory
3:
4: MDR <- Main Memory
5: MDR -> CIR
7: set PC = { PC + 1 }
```
