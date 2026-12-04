# Network: two routes

A client reaches a server through a small network. Router A connects to both Router B and Router C, and each of those connects to the server, so there are two equally short routes. An animation will have to say which one a packet takes, with `via Router B` or `via Router C`. The network is drawn left to right (`layout=flow`), not on bus rails.

```diagram id=network layout=flow title="Client and server joined by three routers"
box Client
box Router A
box Router B
box Router C
box Server
wire Client <-> Router A
wire Router A <-> Router B
wire Router A <-> Router C
wire Router B <-> Server   # two equally short routes from Client to Server:
wire Router C <-> Server   # a transfer must say "via Router B" or "via Router C"
```
