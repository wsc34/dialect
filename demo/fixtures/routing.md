# Routing

A token follows the shortest route through the diagram's connections, measured along the drawing, and only in the directions the connections allow. When two routes are equally short, the animation must choose one with `via`.

```diagram id=routes layout=flow title="Two routes to the server, and a one-way link"
box Client
box Router A
box Router B
box Router C
box Server
box Logger
wire Client <-> Router A
wire Router A <-> Router B
wire Router A <-> Router C
wire Router B <-> Server
wire Router C <-> Server
wire Server -> Logger
```

Step 1 chooses its route with `via`. Step 2 does not, so it gives an error that lists both routes; the first is used, so the animation still plays. Step 3 goes against the one-way link to the logger, and step 4 names a `via` that is not between its ends, so the `via` is ignored. The animation sets its own pace: 600 ms of travel and a 200 ms hold per step.

```animation for=routes name="Routing" duration=600ms hold=200ms
1: "request": Client -> Server via Router B
2: "reply": Server -> Client
3: "log": Logger -> Server
4: "ping": Client -> Router B via Logger
```
