# Outline layout

The reference tree drawn as a collapsible outline (`layout=outline`, FR-21 to FR-24): every topic is a row, and topics with topics inside them open and close. Only 4.7 opens a page.

```tree layout=outline
AQA 7517
- 4.1 Fundamentals of programming
- 4.2 Fundamentals of data structures
- 4.3 Fundamentals of algorithms
- 4.4 Theory of computation
- 4.5 Fundamentals of data representation
- 4.6 Fundamentals of computer systems
- 4.7 Fundamentals of computer organisation and architecture
- 4.8 Consequences of uses of computing
- 4.9 Fundamentals of communication and networking
- 4.10 Fundamentals of databases
- 4.11 Big Data
- 4.12 Fundamentals of functional programming
- 4.13 Systematic approach to problem solving
- 4.14 Non-exam assessment
```

A topic can open a page and also have topics inside it: its chevron opens and closes it, and its title opens the page.

```tree layout=outline
Computer systems
- 4.6 Fundamentals of computer systems
- 4.7 Fundamentals of computer organisation and architecture
  - 4.7.1 Internal hardware components of a computer
  - 4.7.3 The processor and its components
```

:::page 4.7 Fundamentals of computer organisation and architecture
How a computer is put together, from the processor to its buses.
:::
