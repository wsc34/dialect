# Pipeline: stages of compilation

A compiler turns source code into object code in stages. Each stage hands its output to the next, and the symbol table, built during lexical and syntax analysis, is read again when code is generated. The diagram is drawn left to right (`layout=flow`): each stage sits one step to the right of the stages it depends on, and stages that share a step stack in a column.

```diagram id=compiler layout=flow title="Stages of compilation, from source code to object code"
box Source code
box Lexical analysis
box Syntax analysis
box Semantic analysis
box Symbol table
box Code generation
box Optimisation
box Object code
wire Source code -> Lexical analysis
wire Lexical analysis -> Syntax analysis
wire Syntax analysis -> Semantic analysis
wire Semantic analysis -> Code generation
wire Code generation -> Optimisation
wire Optimisation -> Object code
wire Lexical analysis -> Symbol table
wire Syntax analysis -> Symbol table
wire Symbol table -> Code generation
```

Read without the library, the same block is still a plain list of the stages and the order data moves between them.
