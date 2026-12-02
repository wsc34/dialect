# A long page

A card whose content is longer than the screen. The card's header and close button stay in view while its body scrolls. Prose keeps a readable line length, and the diagram may be wider than the prose.

```tree
Memory
- Registers
- Cache
- The memory hierarchy
- Secondary storage
```

:::page The memory hierarchy
A computer keeps data in several kinds of memory. Each is a trade-off between speed, size and cost: the fastest memory is small and expensive, and the largest is slow and cheap.

**Registers** sit inside the processor. They hold the values the processor is working on right now, such as the address of the next instruction and the instruction being decoded. Reading a register takes a fraction of a clock cycle.

**Cache** is a small, fast memory between the processor and main memory. It keeps copies of the data and instructions used most recently, so that the processor rarely has to wait for main memory. Modern processors have several levels of cache: a small level 1 cache for each core, and larger, slower level 2 and level 3 caches.

**Main memory** holds the programs that are running and the data they use. It is much larger than cache but takes many clock cycles to read. When the processor asks for an address that is not in cache, it waits while a whole block of memory around that address is copied into cache.

**Secondary storage**, such as solid-state drives and hard disks, keeps programs and data when the power is off. It is far larger and far slower again. Data must be copied into main memory before the processor can use it.

| Level | Typical size | Typical access time | Volatile |
|-------|--------------|---------------------|----------|
| Registers | under 1 KB | under 1 ns | Yes |
| Level 1 cache | 32–64 KB per core | about 1 ns | Yes |
| Level 3 cache | 8–64 MB | about 10 ns | Yes |
| Main memory | 8–64 GB | about 80 ns | Yes |
| Solid-state drive | 0.5–4 TB | about 0.1 ms | No |

```diagram id=hierarchy title="Memory hierarchy"
box Processor: Registers, Cache
box Main memory
box Secondary storage
bus memory: Cache <-> Main memory
bus storage: Main memory <-> Secondary storage
```

The hierarchy works because programs show **locality of reference**. A program that has just used an address is likely to use it again soon (temporal locality), and is likely to use the addresses next to it (spatial locality). Copying whole blocks into cache takes advantage of both.

When cache is full, something must be removed to make room. A common policy removes the block that has gone longest without being used. Writing to memory raises another question: whether to update main memory at once (write-through) or only when the block leaves the cache (write-back).

Virtual memory extends the same idea to secondary storage. When main memory is full, pages that have not been used recently are written out to disk, and read back when they are needed. If this happens too often the computer spends most of its time moving pages instead of running programs, which is called thrashing.

Choosing the right balance between these levels is one of the main decisions in designing a computer. More cache makes a processor faster but larger and more expensive; more main memory lets more programs run at once without using virtual memory.
:::
