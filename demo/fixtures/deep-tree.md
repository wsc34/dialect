# Deep trees

Three trees that test collapse (FR-22), the keyboard (FR-23) and narrow screens (FR-24).

The trees here use the collapsible outline (`layout=outline`); the chart is the default (see the tree chart sample). The first uses the default depth: the root and its children start expanded.

```tree layout=outline
Computer science
- Theory of computation
  - Abstraction and automation
    - Problem solving
      - Following and writing algorithms
        - Pseudo-code
          - Trace tables
  - Regular languages
    - Finite state machines
- Fundamentals of programming
  - Programming concepts
    - Data types
    - Programming constructs
- A very long topic title that keeps going so that it has to wrap onto a second line on a narrow screen
```

The second starts with only the root expanded.

```tree layout=outline open=1
Networks
- Communication
  - Serial and parallel
  - Synchronous and asynchronous
- The Internet
  - Packet switching
```

The third starts fully expanded.

```tree layout=outline open=all
Databases
- Relational databases
  - Normalisation
    - Third normal form
- Structured Query Language
```

:::page Finite state machines
A finite state machine has a fixed set of states and moves between them on each input.
:::
