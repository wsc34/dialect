# Edge cases: diagrams

Long labels are kept in full. Syntax reserved for later versions gives an info diagnostic and is ignored, so the rest of the diagram still works.

```diagram id=cache layout=grid title="A processor with a very long descriptive label next to its cache"
box Central processing unit with two cores: Arithmetic and logic unit, Level 1 instruction cache
box Main Memory
at Main Memory: row 1, col 2
wire Arithmetic and logic unit -> Level 1 instruction cache
bus data: Level 1 instruction cache <-> Main Memory[0]
wire Main Memory -> Main Memory
```

A misspelt keyword gives DL0401. That line and the rest of the diagram are shown as written, so nothing is lost.

```diagram id=typo
box CPU: PC, MAR
box Main Memory
buss address: MAR -> Main Memory
wire PC -> MAR
```
