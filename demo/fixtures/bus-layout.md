# Bus layout: a larger processor

A processor with eight general-purpose registers. More than six children wrap onto a second row, and the columns line up, so a register in the top row sends its connections down the gap beside its column. Wires between neighbours are straight; the wire from R1 to the ALU leaves the register file from below, so it never crosses a label. Each bus is a rail along the bottom, in the order the buses are first named, and each element on a bus drops a tap onto its rail.

```diagram id=processor title="A processor with eight registers, memory and I/O"
box CPU: Registers, ALU, Control Unit
box Registers: R0, R1, R2, R3, R4, R5, R6, R7
box Main Memory
box I/O Controller
wire ALU <-> Control Unit
wire R1 -> ALU
wire R6 -> Control Unit
bus data: R1 <-> Main Memory
bus data: R6 <-> Main Memory
bus data: I/O Controller <-> Main Memory
bus address: Control Unit -> Main Memory
bus control: Control Unit -> I/O Controller
```
