# Nested pages

A page can hold another page. Make the outer fence longer than the inner one: here `::::` outside and `:::` inside. Both pages open from nodes of the tree.

```tree
Computer systems
- 4.6 Fundamentals of computer systems
- 4.7 Fundamentals of computer organisation and architecture
  - 4.7.1 Internal hardware components of a computer
  - 4.7.3 The processor and its components
```

::::page 4.7 Fundamentals of computer organisation and architecture
How a computer is put together, from the processor to its buses.

:::page 4.7.1 Internal hardware components of a computer
The **processor**, **main memory**, the **address**, **data** and **control buses**, and **I/O controllers**.
:::

:::page 4.7.3 The processor and its components
| Register | Holds |
|----------|-------|
| PC | Address of the next instruction |
| MAR | Address being read or written |
| MDR | Data being read or written |
| CIR | The instruction being decoded |
:::

::::
