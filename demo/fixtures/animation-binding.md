# Edge cases: binding animations to diagrams

An animation attaches to the diagram whose `id` matches its `for=`, anywhere in the document.

```diagram id=alu
box ALU: ACC, Adder
box Bus
wire ACC <-> Adder
bus result: Adder -> Bus
```

A second diagram reuses the id `alu`. It gives error DL0412; animations attach to the first.

```diagram id=alu
box Other
```

This animation names a diagram that does not exist (`for=alus`), so it gives DL0502 with a suggestion and is shown as its source text.

```animation for=alus
1: ACC -> Adder
```

This one binds correctly, but its second step names `Addr`, which is not in the diagram: DL0503 suggests `Adder`, and only that item is dropped.

```animation for=alu name="Add"
start: ACC = 5
1: ACC -> Adder
2: Addr -> Bus
```
