# Animation state rules

An animation changes what each element holds, one step at a time. Every item in a step reads the values as they were when the step began, and every change lands when the tokens arrive. A transfer copies: the source keeps its value.

```diagram id=swap title="Two registers and a temporary store"
box Registers: R1, R2, Temp
wire R1 <-> R2
wire R2 <-> Temp
wire Temp <-> R1
```

Because every item reads the old values, one step can swap R1 and R2. Step 2 sends two values to Temp at once: both tokens are shown arriving, Temp keeps the first one listed, and an info diagnostic says so. Step 3 uses a signal (`~>`), which travels and highlights without changing anything, and `set` and `clear`, which win over a transfer into the same element.

```animation for=swap name="Swap and conflicts"
start: R1 = 3, R2 = 8
1: R1 -> R2; R2 -> R1
2: R1 -> Temp; R2 -> Temp
3: "check": R1 ~> Temp; set R2 = 0; R1 -> R2; highlight Temp
4: clear Temp
5: Temp -> R1
```

Step 5 moves a value out of an empty element: the token is labelled `?`, R1 keeps its value, and a warning is given.
