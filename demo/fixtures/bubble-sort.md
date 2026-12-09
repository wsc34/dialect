# Bubble sort: one pass

Bubble sort compares each pair of neighbours and swaps them when they are in the wrong order. After one pass the largest value has moved to the end of the list.

A swap is one step: both values set off together and arrive together, because every item in a step reads the values as they were when the step began. Nothing here is specific to processors: the same primitives move any values between any boxes.

```diagram id=list title="A list of four numbers"
box List: Item 1, Item 2, Item 3, Item 4
wire Item 1 <-> Item 2
wire Item 2 <-> Item 3
wire Item 3 <-> Item 4
```

```animation for=list name="First pass"
start: Item 1 = 5, Item 2 = 3, Item 3 = 8, Item 4 = 1
1: caption "Compare 5 and 3: 5 is larger"; highlight Item 1; highlight Item 2
2: caption "Swap them"; Item 1 -> Item 2; Item 2 -> Item 1
3: caption "Compare 5 and 8: already in order"; highlight Item 2; highlight Item 3
4: caption "Compare 8 and 1: 8 is larger"; highlight Item 3; highlight Item 4
5: caption "Swap them: 8 is now at the end"; Item 3 -> Item 4; Item 4 -> Item 3
```

After the pass the list reads 3, 5, 1, 8. A second pass would move 5 into place, and a third would finish the sort.
