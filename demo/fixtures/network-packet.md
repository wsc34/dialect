# Network: a packet's journey

A client sends a request to a server across three routers, and the server replies. Router A is joined to both Router B and Router C, and both of those reach the server, so there are two equally short routes. Each step says which one its packet takes with `via`.

```diagram id=packet layout=flow title="A client and a server joined by three routers"
box Client
box Router A
box Router B
box Router C
box Server
wire Client <-> Router A
wire Router A <-> Router B
wire Router A <-> Router C
wire Router B <-> Server
wire Router C <-> Server
```

```animation for=packet name="Request and reply"
1: caption "The client sends the request to its router"; "GET": Client -> Router A
2: caption "Router A forwards it through Router B"; "GET": Router A -> Router B
3: caption "Router B delivers it to the server"; "GET": Router B -> Server
4: caption "The reply takes the other route, through Router C"; "200 OK": Server -> Client via Router C
```

Steps 1 to 3 move the request one hop at a time. Step 4 sends the reply the whole way in one step: without `via Router C` the route would be ambiguous, and the build would say so.
