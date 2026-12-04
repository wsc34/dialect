# Tables

GFM tables are styled by Dialect. Header cells get `scope="col"`. When the top-left header cell is empty, the first column holds row headers. Alignment from the delimiter row (`:--`, `:-:`, `--:`) is kept, as classes, so the output still works under a strict Content Security Policy. A table wider than the screen scrolls inside its own area, which takes keyboard focus only while it scrolls.

## Row headers and alignment

| | Registers | Cache | Main memory | Secondary storage |
|:--|:-:|:-:|--:|--:|
| Speed | Fastest | Very fast | Fast | Slow |
| Typical size | Bytes | Megabytes | Gigabytes | Terabytes |
| Volatile | ✓ | ✓ | ✓ | ✗ |

## A narrow table

| Register | Holds |
|----------|-------|
| PC | Address of the next instruction |
| ACC | Result of the last calculation |

## A wide table

| Mnemonic | Opcode | Operands | Bytes | Cycles | Flags | Mode | Group | Example | Effect | Notes | Since |
|----------|--------|----------|------:|-------:|-------|------|-------|---------|--------|-------|------:|
| `LDR` | 0001 | Rd, address | 2 | 3 | – | direct | memory | `LDR R0, 100` | R0 ← [100] | Loads a word | 1 |
| `STR` | 0010 | Rd, address | 2 | 3 | – | direct | memory | `STR R0, 101` | [101] ← R0 | Stores a word | 1 |
| `ADD` | 0011 | Rd, Rn, operand | 2 | 1 | NZCV | immediate | arithmetic | `ADD R1, R1, #1` | R1 ← R1 + 1 | Sets the flags | 1 |
| `CMP` | 0100 | Rn, operand | 2 | 1 | NZCV | register | compare | `CMP R0, R1` | flags ← R0 − R1 | No result kept | 1 |
| `B` | 0101 | label | 2 | 2 | – | relative | branch | `B loop` | PC ← loop | Unconditional | 1 |
| `HALT` | 1111 | – | 1 | 1 | – | – | control | `HALT` | stop | Ends the program | 1 |
