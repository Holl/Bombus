# Phase 1B — Queen awareness

A Queen governs her Realm, leads her Colony, builds her Hive and serves the Empress. Her season summarizes her governing priorities.

The [Bombus roadmap](../ROADMAP.md) tracks the next playable milestone. Phase 1C continues in [Queen governance and response](queen-governance.md). The Queen's persistent record now holds her advisory season. The Census still exposes the original season path.

Phase 1B.1 implements the inventory. Phase 1B.2a adds individual physical assessments. Phase 1B.2b summarizes Colony composition. Phase 1B.2c forecasts workforce losses and replacement demand. Phase 1B.2d monitors activity. Phase 1B.2e profiles CPU and schedules advisory work. Phase 1B.3a inventories resources. Phase 1B.3b reconciles observed energy flows. Phase 1B.3c forecasts economic obligations. Phase 1B.3d estimates protected reserves. Phase 1B.3e reports available surplus and imperial contributions. Phase 1B.4a maps supply chains. Phase 1B.4b measures route performance. Phase 1B.4c estimates transportation demand. Phase 1B.4d diagnoses bottlenecks. Phase 1B.4e recommends hauling staff. Phase 1B.5a indexes Hive infrastructure. Phase 1B.5a.1 extends the inventory across the Realm. Phase 1B.5b assesses structural health and maintenance. Phase 1B.5c forecasts construction workload. Phase 1B.5d compares infrastructure with controller limits and the current Hive layout. Phase 1B.5e compares infrastructure investments against available energy and labor. Phase 1B.6a identifies foreign contacts and tracks encounters. Phase 1B.6b measures current capabilities by contact and owner. Phase 1B.6c measures local defensive capabilities. Phase 1B.6d identifies exposed assets and operations. Phase 1B.6e interprets observed tactics. Phase 1B.6f.1 measures defensive endurance and readiness. Phase 1B.6f.2 projects damage and healing. Phase 1B.6f.3 compares asset survival and breach timelines. Phase 1B.6f.4 measures observed tower spending and persistent damage. Phase 1B.6f.5 adds Queen-commissioned comparisons. Phase 1B.7a adds the Queen's judgment of operational independence. Phase 1B.7b assesses economic health. Phase 1B.7c tests operational resilience. Phase 1B.7d weighs threats across the Realm. Phase 1B.7e ranks local development opportunities. Phase 1B.7f assesses imperial capacity. Phase 1B.7g consolidates the six Queen judgments. Phase 1B.8 adds advisory seasons. The Queen now controls spawning through [1D workforce autonomy](queen-governance.md#1d--workforce-autonomy). Historical quotas are comparison data only.

## Bombus vocabulary

| Term | Meaning |
| --- | --- |
| Empire | The entire civilization governed by the Empress. |
| Empress | The intelligence responsible for imperial strategy and coordination. |
| Territory | All rooms under actual or intended imperial control. The Empress may defend a corridor outside every Queen's Realm. |
| Queen | The autonomous governor responsible for local decisions. Census identifies her by home room name. |
| Realm | The home room and remote rooms administered by one Queen. |
| Colony | All Bees belonging to the Queen, including those traveling outside her Realm. |
| Hive | The physical home base, its layout, buildings and defenses. |
| Realm infrastructure | The Hive, the road network and the infrastructure serving remote operations under the Queen’s jurisdiction. |
| Bee | An individual unit. |
| Counselor | Specialized expertise shared by the governing intelligences. |

Controller ownership, observed rooms and imperial Territory are distinct. Census records ownership and visibility. Strategic control will require a separate imperial record. Combining all Realms cannot tell the Empress which other rooms she intends to defend.

## Architecture and module names

The Empress governs the Empire. Each Queen governs one Realm. They share code and tools. Each assessment belongs to the Queen whose observations went into it. A Counselor is a role within a governing scope. Its filename starts with the scope it serves.

```text
                               Empress
                         strategy and orders
                         /                 \
                     Queen A             Queen B
                     Realm A             Realm B
                        |                   |
                    Counselors          Counselors
                        |                   |
                 A's observations    B's observations
                         \                 /
                          Shared tool code
                       Census, events, activity
```

Queens report local needs and contribution estimates to the imperial treasury. The Empress coordinates projects. Bees execute individual actions. The CPU Scheduler budgets optional work across all Realms.

| Scope | Responsibility | Current modules |
| --- | --- | --- |
| Imperial | Strategy, swarm coordination and the combined ledger | `empress.js`, `empress.captain.js`, `empress.treasury.js` |
| Realm | Local decisions, spawning, tower defense, construction and workforce analysis | `queen.js`, `queen.independence.js`, `queen.economicHealth.js`, `queen.resilience.js`, `queen.threatSeverity.js`, `queen.developmentPotential.js`, `queen.imperialCapacity.js`, `queen.assessment.js`, `queen.season.js`, `queen.spawner.js`, `queen.security.js`, `queen.tactics.js`, `queen.defense.js`, `queen.readiness.js`, `queen.sustain.js`, `queen.survival.js`, `queen.scenarios.js`, `queen.exposure.js`, `queen.architect.js`, `queen.layout.js`, `queen.availability.js`, `queen.investments.js`, `queen.maintenance.js`, `queen.construction.js`, `queen.workforce.js`, `queen.staffing.js` |
| Realm economy | The Economist's inventory, flow analysis, forecasts, reserves and contribution assessment | `queen.economist.js`, `queen.flows.js`, `queen.forecast.js`, `queen.reserves.js`, `queen.contribution.js` |
| Shared tools | Body measurements, observations, scheduling, event access, diagnostics and common operations | `tools.body.js`, `tools.combat.js`, `tools.engagement.js`, `tools.census.js`, `tools.logistics.js`, `tools.scheduler.js`, `tools.events.js`, `tools.activity.js`, `tools.debug.js`, `tools.commonFunctions.js`, `tools.beeFunctions.js` |
| Shared Logistics | Supply mapping, trip measurements, transport demand and bottleneck evidence | `tools.logistics.js`, `tools.routes.js`, `tools.transport.js`, `tools.bottlenecks.js` |
| Bee | Role behavior for individual Bees, including members of imperial swarms | `bee.worker.js`, `bee.harvester.js`, `bee.swarm.js` and the other `bee.*` modules |

### Queen-directed assessments and shared knowledge

Counselors share knowledge. Only the Queen commissions work for her Realm. The same principle applies to the Empress and her imperial Counselors.

- The Queen schedules routine assessments. Each Counselor reads relevant observations and completed reports from that Queen’s snapshot, checks freshness and publishes its own findings. Shared tools perform measurements without making policy.
- A Counselor may identify a problem, describe a possible tactic or compare the effects of several options. A staffing recommendation is an estimate of what would close a deficit. It grants no authority to spawn, spend, task another Counselor or select a project.
- The Queen decides when a finding merits a follow-up. She selects the question, passes the relevant inputs to the specialist and weighs the answer against competing needs. On-demand inquiries belong to future governance. There is no message bus or automatic chain of requests.
- The Queen sets priorities, accepts risk, assigns resources, issues orders and reviews outcomes. She can delegate routine execution under standing policies. The Architect owns physical defenses. Security interprets encounters and reports defensive effectiveness.

For example, Security reports repeated border returns after verified tower fire. The Queen may ask the Economist how long the observed expenditure is sustainable. The Economist answers the spending question. The Queen weighs that estimate against the danger of withholding fire and chooses a policy.

### How one tick fits together

1. `main.js` is the Screeps entry point. It coordinates the tick. The Queen's security module handles immediate tower defense before Census. Each Queen then obtains a current Security report even when the scheduler defers optional analysis.
2. The shared Census builds an imperial index and one snapshot per Queen. Visible room observations can be shared. Each Queen keeps her own assignments and mutable action queues.
3. The Scheduler checks whether the Empress needs a strategic review. Each Queen checks emergency spawning and runs her local actions. The imperial Captain dispatches individual swarm Bees.
4. When CPU permits, shared activity monitoring and Queen assessments run. The treasury reads commitments, asks `queen.contribution.js` to assess each donor, and aggregates the replies. The [imperial project controls](queen-governance.md#1e3--imperial-contributions) use these assessments to restrict funding. Each Queen makes her remaining Spawn decisions after the review.
5. Inspect `global.bombus.census.queens[roomName]` for local evidence, `global.bombus.census.treasury` for the imperial report and `global.bombus.scheduler` for timings and skipped tasks. Existing Memory keys and console paths stay the same.

### Adding a module

Use the governing scope for decisions, analysis and coordination. Use `tools.*` for reusable measurements and common operations. Keep individual role behavior under `bee.*`. Use the module name without the file extension in Screeps imports, for example `require('tools.census')`.

Logistics is a shared tool. The Queen uses `tools.logistics.js` to map supply routes once for the Counselors that need them. Workforce can interpret staffing needs, the Economist can evaluate delivery costs, and the Architect can assess infrastructure. The Queen decides how to respond. Early ground harvesting and ordinary decay can be expected while a container is missing or under construction.

### Testing during development

Run `tests/check` for everyday changes. It checks module boundaries, emergency recovery, Harvester handoffs, energy accounting, protections, seasons and CPU scheduling. Include the area being changed when useful, for example `tests/check tests/routes.cjs`. Use `tests/check --all` for broader changes.

Add a regression test for an observed bug or a failure that could cost a Hive, stall recovery or waste significant energy. Prefer a short scenario that checks the outcome. Use live observations to evaluate strategy and avoid tying tests to the wording of dispatches.

## Who decides what

| Authority | Responsibility |
| --- | --- |
| Shared Census tool | Record visible facts, assignments, ownership, observation times and missing information. Distinguish owned rooms without spawns from active Queens. |
| Queen | Govern one home room and its assigned mining operations. Assess production, staffing, maintenance, development, local danger and reserves. Choose her season, report local needs and offer affordable surplus. |
| Empress | Assess neighbors, diplomacy and future threats. Coordinate assistance, expansion and strategy. Allocate resources Queens have committed. |
| Counselors | Report evidence, options, costs, urgency, uncertainty and forecast consequences. Only the governing authority chooses a response. |

A Queen can evacuate a remote immediately and report the encounter. The Empress decides whether it signals a wider threat. An imperial warning can change the Queen's risk estimate. The Queen retains authority over her season and local response.

Each mining operation has one accountable Queen. Charge its workforce, travel, infrastructure, reservation and losses to its Queen. Flag conflicting assignments before aggregating reports. Keep a spawnless owned room visible to the Empress for recovery or settlement.

## Territorial authority and the Imperial Survey

The Empress sets the long-term direction of expansion. A Queen governs her assigned Realm and chooses when to develop, operate, suspend or maintain its mining operations. She can propose an opportunity or recommend relinquishing a room. The Empress resolves competing claims, assigns and reassigns rooms, and can reserve territory for imperial purposes or a future Hive.

The Architect's jurisdiction follows the Queen's Realm. The Hive is the physical home base, including its diamond layout, production buildings and defenses. Roads connect that base to work sites across the Realm. The Architect is responsible for that network and remote infrastructure even when they lie outside the Hive. A road's location alone cannot prove who built it or who should maintain it.

### From exploration to a decision

| Activity | Responsibility | Timing |
| --- | --- | --- |
| Exploration | A Scout enters a room and observes it. Other friendly units can also supply vision. | Frequent, as exploration proceeds |
| Cartography | The future imperial Cartographer records observations with their source and last sighting, separating geography from changing ownership, threats and structures. | On discovery and meaningful updates |
| Imperial Survey | The Empress compares possible assignments, plans expansion and identifies where to invest in permanent connections. | Infrequent strategic reviews and consequential decisions |

Knowing that an exit leads to a room tells us little about its contents. Treat local details as unknown until we have vision. After vision lapses, retain the date of any historical evidence and distinguish it from current conditions. A newly sighted room adds information. It grants no jurisdiction and triggers no automatic survey. A Scout can visit many rooms between surveys. Immediate danger still goes through security.

### Before committing to roads

Keep three questions separate. Which present or future Queen is best placed to serve the room over the long term? Who has been assigned responsibility today? Is that Queen actively exploiting it? A young Queen may have the shortest viable connection while a mature Queen is the only one currently ready to mine. Evaluate both, including the option of reserving the room or helping the younger Queen develop.

Before investing in a permanent route, compare terrain, sustained hauling and maintenance costs, security, existing connections and potential Hive locations. Recheck the affected assignment against the latest survey and obtain fresh observations where gaps could change the decision. An individual road tile does not warrant an Empire-wide review.

Established assignments should usually survive temporary inactivity, attacks and economic setbacks. Consider assistance first. Losing a Queen is a strong reason to revisit the affected territory. A rare broader review may reveal a better fit, but reassignment should require a durable benefit after accounting for reusable roads and containers, new construction, workforce transitions and disruption. A survey can conclude that nothing should change.

**Implementation boundary.** These are design principles for future imperial strategy. The current Census infers operational responsibility from living remote assignments. Those assignments can disappear when the last Bee dies. Durable territorial records, the Cartographer, Imperial Surveys, investment approvals and handovers remain future work. Current scouting, remote mining, construction and spawn orders continue unchanged.

## What the Queen needs to know

| Question | Evidence | Decision it informs |
| --- | --- | --- |
| What belongs to me? | Home and remote rooms, sources, infrastructure, routes, assigned bees, ownership and last observation | Which operations can contribute, and which need fresh intelligence? |
| Can I keep working? | Active body parts, remaining life, spawn queues, travel times, idle time and completed work | Which capability will disappear first, and is it still needed? |
| Where is the energy? | Harvest, drops, container stocks, cargo, deliveries, spawn energy, storage, imports, exports and spending | Is the constraint production, transport, distribution or spending? |
| What needs attention? | Controller downgrade margin, damage, construction progress, missing critical structures and blocked access | Which repair or investment prevents the largest loss? |
| What is unsafe now? | Intruders, damage, interrupted routes, available defenders and tower energy | Can local defenses cope, should work pause, or is help needed? |

Record facts once per tick. Keep compact history separately from the rebuilt Census. Store IDs, counts, times and rolling totals. Resolve live objects only for the current tick. An unseen remote has unknown current stock, even when its last recorded stock was zero.

## Measuring a supply chain

Track each source through harvest, pickup and delivery. Compare actual rates over complete trips. A spawn request, role assignment or action intent alone cannot establish successful production. Reconcile observations across ticks and mark estimates when concurrent actions prevent exact attribution.

- Measure energy rates in energy per tick. Keep stock balances in energy and travel times in ticks.
- Count harvested energy once. Moving energy between the ground, a container, a bee and storage changes its location. Record transfers between Queens as imports and exports. A Bee hauling from its own remote to its Hive is moving energy internally.
- Reconcile the change in total tracked stock against harvest, imports, spending, exports and observed losses. Keep unexplained differences visible. Loss of vision alone cannot establish a loss.
- Separate immediately spendable spawn energy from reserves that require delivery. Track whether the workforce can actually move those reserves before a deadline.
- Keep short and long trends with observation coverage. Compare windows that include normal source regeneration and hauling cycles. Establish tuning values from observations and record them with the experiment.

### Example decision

Two sources each produce 10 energy per tick. A bee carries 200 energy. A 20-tick round trip needs about 200 capacity in circulation. An 80-tick route needs 800. The starting estimates are one and four equivalent haulers.

Before recommending another bee, check whether stock accumulates at pickup, the haulers run full, and the destination accepts delivery. If haulers wait at a full destination, adding another hauler wastes energy. If the longer route improves, reassess the need when the next bee approaches retirement.

Estimate replacement lead time from queue delay, body spawn time, travel and observed variability. Compare it with remaining life. Forecast lost capacity and reevaluate the job before requesting a replacement.

## Seasons

Seasons describe the Queen's main priority. They have no required duration, sequence, controller level, staffing quota or target share of time. An established Queen can remain in Fall indefinitely.

| Season and objective | Enter when | Evidence for leaving |
| --- | --- | --- |
| Spring · Establishment | The Queen is establishing or rebuilding local supply. An independent Hive using direct Worker deliveries is still in Spring. | Usable Storage comes online and the Queen starts centralizing supply. |
| Summer · Economic expansion | The Hive is switching to centralized distribution or is actively developing productive capacity. | The handoff has settled and significant development is quiet, or a higher priority intervenes. |
| Fall · Computational efficiency | The independent Hive has working centralized supply, balanced or surplus income and no major expansion underway. | Significant expansion resumes, supply needs rebuilding or survival takes priority. |
| Winter · Survival | A credible failure threatens survival or forces emergency priorities. Examples include loss of the only viable supply chain or imminent controller downgrade without adequate coverage. | Evidence shows essential services and replacement capacity have recovered. Reassess the appropriate season directly. |

Evaluate urgent risk first, then independence and distribution, then active development. Fall is the long-term opportunity to maintain production and essential services while reducing CPU use. A contained invader, a single deficit tick or an imperial order cannot determine a season by itself. A Queen losing visibility into one remote should retain its last supported assessment with reduced confidence unless other evidence warrants a change.

Enter emergencies promptly. Require sustained evidence for recovery and ordinary transitions. Record the previous season, current season, start tick, reason and evidence. Allow an unknown assessment while gathering information on an established Queen. Avoid treating a Memory reset as the founding of a new Realm.

## Report to the Empress

Each report identifies the Queen, observation tick, season and reason, confidence, current bottleneck, projected shortfalls, assistance requested and energy available for commitment. Kevin should be able to inspect the underlying evidence.

Calculate additional surplus from usable energy after protected reserves, forecast local obligations and outstanding commitments. Deduct each obligation once. Clamp the offer at zero. If reserves or delivery capability cannot be established, withhold new offers. Summer may contribute. Fall may have nothing to spare.

An offer is available for consideration. A commitment reserves a portion of that offer for the Empire. An allocation assigns already committed energy to a mission. Physical transfer is a separate event. If local safety deteriorates, flag endangered commitments for reconciliation before reallocating them. Phase 1B reports estimates only.

## Rollout and acceptance

1. Capture a read-only inventory and explain missing observations. Identify sources by ID and associate every active route with its Queen.
2. Add measured flows, replacement forecasts and a readable report. Compare recommendations against the existing staffing policy without changing it.
3. Compute the Queen's proposed season independently. Show differences from the legacy phase and explain each transition.
4. Keep imperial mission status separate from season. The legacy Empress uses an order named `fall` in the expand-to-sack workflow. The seasonal objective has no effect on that order, staffing or remote assignments.
5. Enable one measured policy change at a time. Compare throughput, idle time, replacement gaps, CPU and recovery against the baseline. Preserve a rollback point.

### Scenarios to prove

- A Queen receiving startup assistance during establishment reports Spring. An established Queen after a Memory reset waits for evidence.
- A mature Queen can stay in Fall, enter Summer for a worthwhile expansion and return directly to Fall.
- A contained incursion leaves the season unchanged. Losing essential production triggers Winter. After recovery a mature Queen can return directly to Fall.
- An imperial order alone never changes the Queen's season. A remote interruption affects only the responsible Queen's accounting.
- Two routes with identical output and different travel times yield different capacity estimates. A blocked destination suppresses needless hiring.
- Moving 100 energy through three internal stores adds no income. A pledge reduces further offers exactly once. Incomplete observations cannot inflate surplus.
- Observation mode produces the same game actions as the baseline on identical fixtures. Report its CPU and Memory overhead separately.

## 1B.1 implementation and console access

Defense runs first. `imperialCensus()` indexes spawns and Bees. Each Queen shares the same `queenCensus()` method, which combines room observations, Colony membership and Hive infrastructure. The Empress and the Queen action passes read the resulting records. The Captain uses the swarm index.

List the Queens that completed observation, then replace W10N10 with one of their names. Run each expression separately in the Screeps console.

```js
Object.keys(global.bombus.census.queens)
global.bombus.census.tick === Game.time
global.bombus.census.queens.W10N10.realm.home
global.bombus.census.queens.W10N10.realm.remotes
global.bombus.census.queens.W10N10.colony
global.bombus.census.queens.W10N10.hive
global.bombus.census.queens.W10N10.scoutedRooms
Memory.census.empireObject.remoteConflicts
Memory.census.empireObject.failedQueens
```

| Queen field | Contents |
| --- | --- |
| `realm.home` | Home room observation, including controller, sources, dropped energy, structures and threats. |
| `realm.remotes` | Remote operations indexed by room name, with observation, lastSeen, assigned Bee names and conflict status. |
| `scoutedRooms` | Known rooms without current remote assignments. |
| `colony` | Bees indexed by name, including role, source, current room, remote assignment, energy, spawning status and remaining life. |
| `hive` | Home infrastructure, construction sites, spawn names, idle spawns and storage ID. Structural damage and energy are available on the structure records. The Architect adds the optional infrastructure index described in 1B.5a. |

Census currently infers remote administration from living remote workers, harvesters and reservers. If the last assigned Bee dies, a recorded room appears under `scoutedRooms` until another assignment exists. A route inferred solely from a Bee disappears with that assignment. This observation rule does not change the Queen's stored mining orders. An assignment shared by multiple Queens or targeting an owned room raises a conflict for review. An unseen room has `visible: false` and no current stock readings. A null `lastSeen` means no recorded sighting.

Treat `global.bombus.census` as read-only. It is rebuilt each tick and may disappear on a runtime reset. Rooms are shared by reference across Queens. Home demand is measured before reservations. The Hive view includes shared local infrastructure such as roads and containers. The Realm retains the full room observation.

### Compatibility

Earlier console expressions under `global.bombus.census.hives` now start at `global.bombus.census.queens`. Move home and remotes under `realm`, look up Bees in `colony`, and find spawn lists under `hive`. The previous `failedHives` list is now `failedQueens`.

Existing game modules continue to use `Memory.census.queenObject` for mutable queues and strategy. The previous record of a Queen whose inventory fails stays in `Memory.census.deferred` until recovery. Other Queens continue their actions. No Memory reset is needed.

## 1B.2a — Physical assessment

The Workforce Counselor reads each Colony member's native body, hits, boosts and spawning status during Queen observation. Screeps remains the source of truth. The derived profile lives in the current Census and a disposable runtime cache keyed by creep ID. No profile is written to Memory. See the [Screeps Creep API](https://docs.screeps.com/api/#Creep.body) and [game constants](https://docs.screeps.com/api/#Constants).

To inspect one Bee, replace W10N10 and BeeName with names from the current Census.

```js
Object.keys(global.bombus.census.queens.W10N10.colony)
global.bombus.census.queens.W10N10.colony["BeeName"].physical
Game.creeps["BeeName"].body
```

- `design.parts`, `design.cost` and `design.spawnTicks` describe the original body, its base energy cost and nominal spawn time. Boost expense and spawn effects are excluded.
- `hits`, `hitsMax`, `activeParts`, `disabled`, `boosted` and `spawning` describe body condition. Part counts are grouped by type. A missing type counts as zero. A damaged part works until its hits reach zero.
- `capabilities` gives boost-adjusted potential by action. Harvest measures energy per tick. Carry is total cargo capacity. Build and upgrade measure progress per tick. Repair, dismantle, attack and healing measure hits per tick. Fatigue recovery measures fatigue removed per tick. Claim counts usable CLAIM parts. Values precede rounding, target limits, travel and resource constraints. Mutually exclusive actions cannot be added together.
- Spawning Bees contribute zero usable power. Without working CARRY parts, a Bee can still harvest but cannot spend energy to build, repair or upgrade. A missing body yields a null assessment.

The cache checks part hits and boosts, total hits and spawning state on each assessment. Unchanged profiles are reused. Entries age out as the two tick maps rotate. A runtime reset simply triggers reconstruction. A Counselor error is isolated from the Queen's normal actions.

A Bee ordinarily retains its birth specialization. Exceptional temporary duty remains a future option. Assessment never orders work, changes roles or evaluates reassignment candidates.

## 1B.2b — Colony composition

The Workforce Counselor builds a fresh summary during the same pass that assesses individual Bees. It lives beside the per-Bee Colony inventory in the tick snapshot. The summary never changes assignments, staffing or spawning. It is discarded on the next tick.

Choose a Queen from `Object.keys(global.bombus.census.queens)` and substitute her name for W10N10.

```js
global.bombus.census.queens.W10N10.composition.totals
global.bombus.census.queens.W10N10.composition.byRole
global.bombus.census.queens.W10N10.composition.byAssignment
global.bombus.census.queens.W10N10.composition.bySource
global.bombus.census.queens.W10N10.composition.byAssignedRoom
global.bombus.census.queens.W10N10.composition.byLocation
```

Each breakdown counts each member once. Adding the breakdowns together would count the Colony more than once.

| Breakdown | Interpretation |
| --- | --- |
| `byRole` | Birth specialization from Bee Memory. |
| `byAssignment` | Primary duty inferred from role and recorded targets. Workers, remote Workers and Collectors share the haul duty. A Carpenter has one maintenance duty even though she can both build and repair. |
| `bySource` | Source ID recorded for mining or hauling. The `none` group covers everyone without such an ID. Visible sources appear even with zero assignments. An unseen source may still have assigned Bees. |
| `byAssignedRoom` | Home for local roles, remote room for mining operations, target room for scouts, settlement and military missions. A mission destination does not extend the Realm. |
| `byLocation` | Actual room occupied at observation time. A remote Worker delivering at home still serves the remote operation. |

Each group reports `population` (spawned plus spawning), `spawned`, `spawning`, `damaged`, `unassessed` and `bodyCost`. Body cost sums original base prices including spawning Bees. A missing body contributes to headcount and unassessed count only. Missing required assignment information appears as `unknown`.

`capabilities` sums physical potential across spawned members. `allocated` reports dedicated harvesting power, hauling capacity, Drone distribution capacity and upgrading power. For example, a Worker with one WORK and one CARRY part adds 2 potential harvest power and 50 cargo capacity. When assigned to haul from a source, she adds 50 to its allocated haul capacity and zero to its allocated harvest power. See `byAssignment.maintain.capabilities` for alternative uses of Carpenter labor.

`composition.homeServices` counts mobile, capable Bees at home whose roles support a local restart, controller upkeep or repairs. A Starter can appear in both the restart and controller counts. A local Worker with a source assignment can upgrade between deliveries. Only Carpenters currently have a local repair duty. Spawning Bees contribute to none of these counts.

Assignments describe intended work. They do not guarantee a valid target, delivery or useful output. See 1B.2d for observed activity and 1B.3b for measured energy flows.

## 1B.2c — Lifecycle forecasting

During observation the Workforce Counselor asks what it would cost to maintain the current Colony if every fully spawned Bee were replaced once with an identical body. This scenario does not decide whether a job is still needed, authorize spawning or reserve energy. The Queen continues to use her existing spawning policy.

Choose a Queen from `Object.keys(global.bombus.census.queens)`. Substitute her room for W10N10 below.

```js
global.bombus.census.queens.W10N10.lifecycle.summary
global.bombus.census.queens.W10N10.lifecycle.expiring
global.bombus.census.queens.W10N10.lifecycle.departures.slice(0, 5)
global.bombus.census.queens.W10N10.lifecycle.replacements.filter(job => job.risk)
```

### What the Queen stands to lose

- `departures` orders Bees by remaining life. Each row includes the expected expiry tick, assigned room, source and effective capabilities lost if the Bee dies in its present condition. The forecast assumes no renewal, healing or early death.
- `expiring` summarizes the Bees with at most `horizon` ticks left, including allocated capacity and base body cost. The default 100 ticks is a reporting window only. The full departure list and replacement simulation cover all known lifetimes.
- `spawning` identifies pending Bees. Their spawns remain occupied for the current job's remaining duration. They do not contribute active capacity or replacement demand. Current jobs are not matched to retiring Bees, so a replacement already in progress may cover a projected loss.
- `unknownLifetime` lists spawned Bees without a usable TTL. They contribute known maintenance costs but receive no deadline. `unassessed` identifies missing physical profiles. Their known expiry dates remain visible without inventing costs or capabilities.

### Reading the summary

| Field | Interpretation |
| --- | --- |
| `averageTTL` | Mean remaining life in ticks among spawned Bees with known lifetimes. |
| `replacementCost` | Energy to rebuild every assessed, fully spawned body once, excluding boosts. |
| `energyPerTick` | Sum of body cost divided by nominal lifespan for each assessed, spawned Bee. |
| `spawnTicksPerTick` | Sum of nominal spawn duration divided by lifespan. A value of 1 consumes one spawn continuously on average. |
| `spawnLoad` | Nominal spawn demand divided by active spawn count. Multiply by 100 for a percentage. Values above 1 indicate insufficient sustained capacity. Null means no active spawn. |
| `dueNow` | Replacements whose estimated latest start is this tick or earlier. |
| `atRisk` | Jobs blocked, late in the simulation or unaffordable at a deadline of zero. A future deadline can be at risk because earlier jobs occupy the spawn. |

Body lifetime uses [Screeps constants](https://docs.screeps.com/api/#Constants) for regular and CLAIM bodies. Existing damage does not discount replacement cost. The rates describe steady demand, not measured spending or historical spawn utilization.

### Reading a replacement estimate

The simulation sorts by estimated latest start using minimum travel across active spawns. It uses the earliest available spawn, preferring shorter travel on ties, and permits one new start per Queen per tick. It recomputes each deadline for the chosen spawn. The queue is a hypothetical capacity test, so it can schedule work earlier than needed.

For example, a Bee has 20 ticks left, needs 9 ticks to spawn and has 10 estimated travel ticks. Its `latestStart` is 1 tick from now. If its spawn stays occupied for 5 ticks, `startIn` is 5 and `slack` is −4. Negative slack indicates a potential coverage gap. `expiresAt` in the departure list is absolute. Queue times are relative to the observation tick.

Travel to a visible assigned source uses straight-line tile range allowing for spawn exit and source access. The estimate omits paths, terrain, fatigue and congestion. A missing destination or position yields `travelMin: null` and `spawnOnly: true`. These deadlines cover body creation only. Actual arrival can be later.

`affordableNow` compares each body separately with current room energy. The simulation assumes energy is available for subsequent starts and ignores future income, competing requests and spawn speed effects. Bodies exceeding room capacity and jobs without known spawn availability are flagged and consume no simulated slot. Recheck these estimates against observed operations before using them in policy.

## 1B.2d — Activity monitoring

A Bee keeps her birth role and assignment. The activity monitor records what she attempts during the tick. It runs after the Queen and Captain issue orders. It cannot order work or reassign Bees.

Choose names from the current Census. The first two expressions show current actions and the rest show recent history.

```js
global.bombus.census.queens.W10N10.activity.now
global.bombus.census.queens.W10N10.colony["BeeName"].activity
global.bombus.census.queens.W10N10.activity.recent
global.bombus.census.queens.W10N10.activity.byRole.worker
global.bombus.census.queens.W10N10.activity.recent.waits
```

### Reading one Bee

- `type` is the primary activity this tick. `since` is the first consecutive tick with that type and reason. Method, return code and target ID or room are included when available.
- Each Bee gets one primary activity. Spawning takes precedence, followed by a completed scout observation, an accepted work or combat command, travel, signing and waits. This keeps a move and a repair from counting as two Bee-ticks. Later commands of equal priority replace earlier ones.
- `waiting` includes explicit obstacles such as no accessible energy at a pickup, a depleted source, no delivery demand, fatigue or a failed path. `idle` means no tracked activity was recorded. Selecting a target, an uninstrumented task or interrupted role code can also produce idle. Review the context before drawing staffing conclusions.
- `previous` contains the preceding tick's classification and evidence. An accepted travel command with unchanged position is reclassified as waiting with reason `noMovement`. This alone does not establish congestion.

### Reading the history

Each living Bee contributes up to 100 completed, consecutive ticks. The first sample appears on the following tick. History lives in runtime memory and resets on a runtime restart, observation gap, role change or change of Queen. Dead Bees drop out of the summary. Totals describe the current population. New arrivals have fewer samples.

| Field | Meaning |
| --- | --- |
| `samples` | Number of Bee-ticks included. |
| `ticks` | Primary activity counts, including unconfirmed attempts. Counts sum to samples. |
| `waits` | Breakdown of waiting ticks by reason. |
| `confirmed` | Subset of ticks supported by matching room events or observed displacement. |
| `evidence` | Counts by evidence type. Missing keys mean zero. |

For example, 40 ticks of `noPickupEnergy` in 200 Worker samples means that 20% of the observed Worker time was spent waiting for pickup energy. Check source output and competing pickups before changing staffing. A confirmed harvesting tick counts once regardless of the amount harvested.

The monitor reads [previous-tick room events](https://docs.screeps.com/api/#Room.getEventLog) only where needed and indexes them once per room. A matching action produces `event`. Movement yields `positionChanged` or `stationary`. Increased cargo after pickup is indirect evidence (`cargoIncreased`) and excluded from confirmed counts. Explicit waits, scouting, spawning and idle have `observed` status. Unsupported actions, missing room visibility and unmatched commands remain `unconfirmed`. The monitor does not estimate energy income from these counts.

When adding a Bee command, use `activity.act(bee, 'methodName', ...args)` and register the method in `tools.activity.js`. The helper forwards the original arguments once and returns the game's result. Use `activity.wait(bee, reason)` for a known obstacle when no command is issued.

## 1B.2e — CPU profiling and Scheduler

Defense and Census run first. With a valid Census, each Queen continues spawning, running Bees and checking the Architect every tick. The Captain also runs every tick. The Queen checks the controller level change trigger and authorizes the legacy construction pass independently of optional reports.

The Scheduler chooses a starting mode from the [CPU bucket](https://docs.screeps.com/api/#Game.cpu). These initial tuning values live in `tools.scheduler.js`. Job columns give minimum ticks between successful runs. The last column gives the total tick spending threshold for starting optional work as a percentage of the regular CPU allowance.

| Mode | Minimum bucket | Empress | Economist, Workforce and Logistics (each) | Lifecycle | Activity | Threshold |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Abundant | 9,000 | 1 | 1 | 1 | 1 | 150% |
| Healthy | 7,000 | 10 | 1 | 5 | 1 | 100% |
| Conserving | 4,000 | 50 | 1 | 25 | 1 | 90% |
| Restricted | 1,000 | 100 | 10 | 50 | 1 | 80% |
| Critical | 0 | paused | 25 | 100 | paused | 70% |

CPU use and bucket changes use moving averages with 10% weight on the newest sample. If average use exceeds 105% of the allowance or average bucket loss exceeds 5% of the allowance per tick, the Scheduler moves one mode lower for this tick. The threshold also stays within 90% of the current tick limit.

Before starting optional work, the Scheduler checks CPU spent and the job's estimated cost. A first run has no cost history. A running job can exceed its estimate. Imperial strategy runs before Queen actions and reserves at least half the regular allowance or the measured average cost of the remaining core systems, whichever is larger. Standing orders persist. An actionable capture reaching 800 energy capacity can trigger an early review, still subject to budget.

Activity and workforce analysis follow core actions. Queens rotate through the first position. Lifecycle requires a successful workforce assessment on the same tick. A deferred report is absent from that tick's snapshot. A gap in activity sampling restarts the observation window. Failed jobs remain eligible for retry.

### Inspecting a tick

Run these expressions individually in the Screeps console. Substitute your Queen's room name for W10N10.

```js
JSON.stringify(Memory.bombusStats)
JSON.stringify(global.bombus.scheduler.systems)
JSON.stringify(global.bombus.scheduler.tasks)
JSON.stringify(global.bombus.scheduler.tasks["W10N10/lifecycle"])
```

The persistent summary includes `averageCpu`, `bucketTrend` and `ticksUntilEmpty`. The last value projects the current drain rate and is null when there is no measured decline. Detailed history resets on a runtime restart or tick gap.

System CPU excludes nested measurements so Bee costs are counted once. Each system reports calls, total CPU this tick and an average across ticks it ran. Task age counts ticks since success and is null until the first success. Status distinguishes `ran`, `notDue`, `paused`, `budget`, `dependency` and `failed`.

## 1B.3a — Economist inventory

The Queen asks the Economist for a read-only snapshot after core actions. The figures describe observed stock for this tick. Pending actions have no projected effect. The Economist shares the Workforce cadence and has its own CPU budget check. A skipped or failed run leaves the inventory absent. No inventory history is written to Memory.

Use your Queen's room name in these console expressions.

```js
JSON.stringify(global.bombus.census.queens.E24S3.inventory)
JSON.stringify(global.bombus.scheduler.tasks['E24S3/economist'])
```

- `spawn` gives available energy, capacity and refill deficit. The room's spawn and extension pool enters the energy balance once.
- `resources.energy` breaks down the observed total by location. Other resources appear under their game keys when present. Storage, terminal, containers, towers, links and other owned stores are separate. Dropped resources, tombstones and ruins require recovery. Unharvested sources stay in the Realm Census.
- `rooms` groups stationary stock by room. Only the home and visible, unowned, uncontested mining rooms qualify. Scouting alone establishes no claim. Neutral containers count as observed stock. Enemy stores are excluded.
- `cargoByRoom` groups the Colony's cargo by the Bees' current locations, including travel outside the Realm. The sum of room stock and cargo equals the resource total. These are alternate views of the same units.
- `complete` is false when `excludedRooms` lists an unseen, owned or disputed route or `missingCargo` lists Bees without cargo readings. Totals then cover known observations only.

A resource total measures physical stock. It says nothing about safe delivery, protected reserves or how much the Empress may spend. Moving stock between locations within one inventory creates no income. Loss of vision should never be booked as spending.

## 1B.3b — Economic flows

Each scheduled inventory gives the Economist a closing balance for the previous tick and an opening balance for this one. The report is read-only. It does not assign Bees, change spending, estimate safe surplus or commit energy to the Empress.

Use your room name in the Screeps console. Request sections separately to keep the output short.

```js
global.bombus.census.queens.E24S3.flows.status
JSON.stringify(global.bombus.census.queens.E24S3.flows.last)
JSON.stringify(global.bombus.census.queens.E24S3.flows.trends[100])
JSON.stringify(global.bombus.census.queens.E24S3.flows.trends[1500])
```

### Reading one interval

The report's tick is the closing observation. `last.tick` is the action tick. Activity and the Economist share one read of each [room event log](https://docs.screeps.com/api/#Room.getEventLog). Last tick's Bee IDs, asset IDs and locations identify the participants even after movement or death.

- `harvested` sums the Colony's harvest events at known Realm energy sources. `bySource` splits that figure by source ID. Mineral harvesting contributes no energy.
- `internal` counts energy moved between tracked endpoints of one Queen. `delivered` and `withdrawn` are the Bee-to-store and store-to-Bee portions. `pickupEstimate` measures positive cargo change following an accepted pickup. Concurrent actions can distort that estimate. None adds income.
- `imports` and `exports` count energy transfer events with endpoints assigned to different reporting Queens. They require both endpoints in the previous inventory. Traveling through another Realm keeps cargo with its Colony.
- `spend` breaks down spawning, building, repairs, upgrading and tower attacks or healing. A new active spawn is charged its Bee's body cost once. Repairs and upgrades use energy spent. Building falls back to progress when the event lacks an energy cost, which can overstate boosted work. Tower attacks and heals use the standard action cost.
- `operatingNet` equals harvested plus imports minus exports and spending. The Economist estimates ground decay by rounding up each opening energy pile divided by ENERGY_DECAY, following the [Screeps engine](https://github.com/screeps/engine/blob/master/src/processor/intents/energy/tick.js). Same-tick pickups and drops can affect the actual amount.
- `net` subtracts `decayEstimate` from operating net. `stockChange` is the difference between inventory totals. `unexplained` equals stock change minus net. A negative difference alone cannot establish decay. Untracked transactions, link losses, decay estimation errors, passive regeneration and changes in Bee ownership can all affect the balance.
- `homeStockChange` measures the change in the combined home spawn and extension pool, Storage and home containers. A transfer between those stores cancels out. Drops, cargo, remote stores, towers and terminals remain outside this measure. The reserve report separately checks which stores the Colony can use.

### Coverage and trends

A first reading or a gap starts a baseline. An incomplete inventory, changed room coverage or unavailable log suspends comparison. These cases have a null last interval and null trends. A skipped Economist task leaves no flows field. Consecutive readings are required, so sustained restricted or critical scheduling provides inventory snapshots only.

The 100- and 1,500-tick windows report the actual number of consecutive samples and rates in energy per tick, including harvest by source. Quiet ticks count. Missing ticks never enter the average as zero. Both windows share a bounded runtime buffer per Queen. Trends restart after a gap, invalid interval or runtime reset. No flow history enters Memory.

## 1B.3c — Economic obligations and forecasting

The Economist combines the current lifecycle scenario and resource inventory when both ran successfully this tick. The Scheduler checks the remaining CPU budget again for `forecast`. A skipped forecast is absent from the rebuilt snapshot. The report is advisory and stays out of Memory. It changes no spending, spawning, staffing, commitments or seasons.

Inspect a Queen's report with these individual console expressions. Replace E24S3 with her room name.

```js
JSON.stringify(global.bombus.census.queens.E24S3.forecast.funding)
JSON.stringify(global.bombus.census.queens.E24S3.forecast.deadlines.slice(0, 3))
JSON.stringify(global.bombus.census.queens.E24S3.forecast.windows)
JSON.stringify(global.bombus.census.queens.E24S3.forecast.rate)
JSON.stringify(global.bombus.census.queens.E24S3.forecast.hiveWork)
JSON.stringify(global.bombus.scheduler.tasks['E24S3/forecast'])
```

### Replacement obligations

Each fully assessed, active Bee with a known lifetime contributes one identical replacement, charged at its estimated latest start. This scenario assumes current roles continue. It does not predict second generations or match pending spawns to retiring Bees. The deadlines retain lifecycle risks and travel uncertainty. A blocked body still counts toward demand. Overdue costs fall due now. The original lifecycle queue stays intact.

The cumulative windows cover now, 100, 500 and 1,500 ticks. Never sum these overlapping windows. `cost` and `count` cover known deadlines. `atRisk` counts lifecycle warnings. `maintenancePerTick` is steady-state replacement demand for comparison only.

- `funding.ready` covers the spawn and extension pool. `readyShortfallNow` compares all costs due now with that pool.
- `funding.stored` covers home containers, storage and terminal energy. The opening balance assumes these stores can be hauled. It excludes remote stock, drops, salvage, Bee cargo, defense stores and other dedicated structures.
- `shortfallWithoutIncome` compares cumulative replacement cost with that opening balance alone. It assumes no other spending or income.
- `firstUnfundedDeadlineIn` and `peakDeadlineShortfall` flag gaps at individual deadlines even if later income restores a positive balance. A null first deadline means no known gap in the evaluated intervals. Check projection coverage before relying on it.

### Income scenario

After at least 100 consecutive observations, `rate` uses up to 1,500 ticks of measurements. `recentRate` applies the same calculation to the latest 100 ticks. Remove historical spawning from spending before applying future replacement costs. Exclude imports, exports and unexplained gains. Carry forward negative average unexplained changes and estimated ground decay.

```text
running costs = average spent - average spawn spending
rate = harvest - running costs - estimated decay + min(0, average unexplained change)
projected balance = opening + ticks × rate - cumulative replacement cost
```

The scenario assumes the observed Realm harvest can reach the Hive and current production and non-spawn spending continue. The result can be negative. It cannot establish timely delivery, available spawn time or safe surplus. Future balances stay null during warmup, after gaps or when inventory, active body assessments or lifetimes are incomplete. Known costs remain visible. `complete` covers inventory and workforce inputs. Check `rate.samples` separately for history.

### Unscheduled Hive work

`hiveWork` estimates remaining construction energy at standard efficiency and ordinary repair costs rounded up per structure using [REPAIR_COST](https://docs.screeps.com/api/#Constants). It lists sites with missing progress data and counts damaged fortifications separately because their target strength is undecided. Tower refill is a transfer need. Controller downgrade time is a deadline in ticks. Neither is a scheduled energy bill. Backlog costs stay separate because the observed spending rate already includes ongoing work.

## 1B.3d — Protected reserves

The reserve is the energy a Queen aims to retain for a new emergency after paying planned bills. This advisory report leaves actual spending, seasons and imperial commitments unchanged. The existing Starter spawn check and reserve use the same level-one body recipe. Each Queen receives a fresh report when her forecast succeeds and the Scheduler admits the reserve calculation. A skipped task leaves no report. No reserve is written to Memory.

Use the Queen's room name in these console expressions.

```js
global.bombus.census.queens.E24S3.reserve
JSON.stringify(global.bombus.census.queens.E24S3.reserve.supply)
JSON.stringify(global.bombus.census.queens.E24S3.reserve.windows[100])
JSON.stringify(global.bombus.scheduler.tasks['E24S3/reserve'])
```

### How much to protect

Keep the cost of one independent Starter. Add specialist coverage according to the following initial recovery scenarios. All figures come from level-one recipes and game body part costs.

| Observed local supply | Additional protection |
| --- | --- |
| Two or more producing sources | No extra specialists unless storage distribution depends on one Drone or has none |
| One producing source | The most expensive single specialist in the local chain |
| No producing source, incomplete forecast inputs or fewer than 100 consecutive flow samples | A Harvester and Worker, or a Harvester, Collector and Drone with storage |

With storage, fewer than two capable Drones sets a minimum of one Drone's cost for specialist coverage. This uses the larger requirement so a Drone already covered by the scenario is counted once. The target is a contingency estimate. It can exceed the spawn pool because recovery may involve several sequential starts.

A capable source has a local Harvester with working harvest power and a local Worker or Collector with working movement and carrying capacity. A Collector serving storage also requires a mobile Drone. Spawning Bees are excluded. A producing route also needs positive measured harvest from that source in the last 100 consecutive observations. This establishes recent activity only. It does not prove continuous throughput or delivery. Remote mining never substitutes for a local recovery route.

### Is the reserve funded?

- `ready` is current spawn and extension energy. `starterGap` measures the immediate refill needed for one Starter. `blocked` flags missing active spawn capacity. `busy` flags occupied spawns. Hostiles raise a separate warning.
- `movable` includes storage served by a capable local Drone and source-adjacent containers served by a capable local hauling route. Each container counts once. No pathfinding is performed. Haul times, obstacles and subsequent Bee losses can prevent delivery.
- `eligible` adds ready and movable energy. `covered` caps this figure at the target. `shortfall` is the remaining gap. `excludedStored` includes terminal energy and home stores without a known route. Remote stock, drops, salvage, cargo and dedicated structures are outside the funding pool.
- Each cumulative window shows the reserve plus replacement bills and the gap assuming no income or other spending. `projectedShortfall` instead uses the existing forecast balance adjusted for excluded stores. It is null when projections are unavailable. `firstDeadlineBelowTargetIn` checks each available deadline balance, including dips between windows. A null value can also mean the projection is still warming up.

Funding above the target alone does not establish surplus. Check forecast coverage, local risks and delivery timing before considering any future offer.

## 1B.3e — Available surplus and imperial contributions

The treasury provides the initial financial ceiling. For the final Queen judgments and Empire-wide summary, see [Imperial capacity](#1b7f--imperial-capacity). The report itself makes no pledges. The [1E.3 treasury controls](queen-governance.md#1e3--imperial-contributions) handle commitments and project spending. The Scheduler can skip the treasury task on a busy tick. Each fresh Census starts without a treasury, so no old balance carries forward.

```js
JSON.stringify(global.bombus.census.treasury.totals)
global.bombus.census.treasury.byQueen
global.bombus.census.queens.E24S3.contribution
global.bombus.census.treasury.review
global.bombus.census.treasury.missing
global.bombus.scheduler.tasks.treasury
```

### What a Queen can offer

A Queen keeps at least **50,000 energy** after essential local bills when backing imperial commitments. This initial floor includes the recovery reserve from 1B.3d. A larger recovery requirement takes precedence. The Queen can still consider local investments while building up to 50,000. Falling short of that figure alone does not signal a local emergency.

The calculation uses existing energy and assumes no future income. It counts the full 1,500-tick replacement scenario once plus essential construction, survival repairs and tower refill. Routine projects stay in the local investment forecast. It excludes unscheduled fortification targets. It never adds overlapping windows or subtracts projected operating costs again.

```text
local = replacements + essential construction + essential repairs + tower refill
contributionFloor = max(50000, reserve)
localCapacity = max(0, min(movable, eligible - local - reserve))
imperialCapacity = max(0, min(movable, accessibleStorage - local - contributionFloor))
available = max(0, localCapacity - outstanding commitments)
offer = max(0, min(100000, imperialCapacity) - outstanding commitments) if safety checks pass
```

The [1E.1 allocation policy](queen-governance.md#1e1--energy-allocation) caps new offers plus outstanding commitments at 100,000 per Queen. Existing larger pledges remain in force and actual backing is checked against the full balance. The movable limit keeps spawn and extension energy local. An incomplete inventory, unknown replacement obligations, unknown site progress or unreliable ledger suppresses the reported available amount. The report shows a local shortfall separately from an unfunded pledge. Existing pledges that exceed imperial capacity trigger review and remain on the ledger.

For example, with 65,000 in accessible Storage, 5,000 in essential local bills and 4,000 already pledged to establish a new Colony, a Queen can offer up to 6,000 more. The Architect's investment estimates use the Queen's local balance (`available`). The Empress sees the smaller `offer`. Both draw on the same stock.

The Queen's `offer` can be lower than her arithmetic `available` amount. The initial policy withholds offers during recovery, a home or visible mining-room threat, an unknown or imminent controller downgrade (100 ticks), replacement risk, a projected reserve breach or an accepted spawn awaiting confirmation. The Queen also needs at least 100 consecutive samples, positive recurring income after workforce maintenance, a productive local supply route, movable energy and evidence of a home delivery. See `reasons` for every applicable hold.

The flow field `homeDelivered` counts internal Bee deliveries into home spawns, extensions, towers and storage. It provides evidence of local logistics. An offer is denominated in energy at the donor Hive. A project still needs a route, delivery cost and timing before cross-room use. No spawn time is pledged.

### Reading the virtual treasury

The optional input `Memory.bombusCommitments` is a map keyed by unique pledge ID. The reporting code never creates or edits it. Each record has a donor room in `queen`, an original energy `amount`, and optional `allocated`, `spent`, `released` and `expiresAt` fields. Counts are nonnegative integers. Allocation means the portion still assigned to a project. Spent and released amounts are separate cumulative dispositions.

For a pledge of 1,000 with 100 spent, 200 released and 300 currently allocated, 700 remains committed and 400 is unallocated. Only 700 reduces further offers. Stock already reflects spent energy. Expiration flags outstanding funds for review until explicitly reconciled.

- `totals.offer` sums new estimates. It contributes nothing to the confirmed balance.
- `totals.committed` equals allocated plus unallocated across valid records. `confirmedFree` includes only unallocated balances from donors passing the current checks. These fields partition or describe the same resources and must never be added together.
- `byQueen` retains donor location, outstanding pledge IDs, amounts, reasons and coverage. `missing` lists absent or deferred assessments. `review` flags donors with unresolved commitments or invalid entries. An invalid entry without a known donor blocks all offers and appears in `invalid`.
- An absent Queen, incomplete observations, a threat or insufficient backing suspends use of that donor's commitments. The report preserves the outstanding values until reconciliation. No automatic transfer, allocation, cancellation or reassignment occurs.

## 1B.4a — Supply chain mapping

Each Queen publishes one current map at `global.bombus.census.queens[roomName].logistics`. The shared tool uses existing Census observations without running pathfinding or scanning rooms again. It issues no orders. The reserve assessment uses this map alongside the Workforce Counselor's physical assessments. When the Scheduler skips Logistics, the map and reserve are absent and the treasury withholds the Queen's offer.

Inspect the map in the Screeps console. Replace E24S3 with the Queen's home room. Expand one source at a time for large Realms.

```js
global.bombus.census.queens.E24S3.logistics.sources
global.bombus.census.queens.E24S3.logistics.pickups
global.bombus.census.queens.E24S3.logistics.carriers
global.bombus.census.queens.E24S3.logistics.sinks
global.bombus.census.queens.E24S3.logistics.unresolved
global.bombus.scheduler.tasks['E24S3/logistics']
```

### Reading a source

Each visible source has its own record, including uncovered sources. Its ID links to the Economist's harvest breakdown. The route records assigned Harvesters and haulers by name. Check Colony data for their physical capabilities. A Bee traveling between rooms retains her source assignment.

| Field | Interpretation |
| --- | --- |
| `state` | `ground` means no completed adjacent container or friendly site. `building` means a site exists. `container` means a completed container exists. `full` requires every adjacent container to have zero free space. `unknown` means the source position is unavailable. |
| `positions` | Each Harvester can be on a container, on a site, harvesting from the ground, off the container, out of range, away, spawning or unlocated. Position alone cannot establish a successful harvest. |
| `containers`, `sites`, `drops` | IDs reference the room's adjacent containers, construction sites and dropped energy in the shared pickup index. Site progress and container free space remain separate. |
| `groundEnergy`, `decayEstimate` | Nearby energy and estimated per-tick decay for piles adjacent to exactly one source. Location suggests association but cannot prove origin. The Economist already includes ground decay. |
| `shared` | Pickup IDs adjacent to multiple sources. Count each ID once in `pickups`. Shared drops are excluded from individual source subtotals. |
| `overflowTiles` | Full container IDs with dropped energy on that exact tile. A snapshot cannot determine whether hauling is inadequate. |
| `removedContainers` | Previously adjacent container IDs absent on the next consecutive observed tick. This comparison resets after gaps or lost vision. It cannot identify the cause of removal. |

Ground harvesting and some decay are expected before a container is completed. A pile by itself never triggers staffing or construction changes.

### From source to consumer

Workers refill directly in Spring. When Storage opens, they finish reserved refills, cover demand until a Drone is active and deposit spare loads into Storage. Collectors prefer Storage when it has space. Remote Workers continue direct delivery. Drones distribute from storage. `carriers` separates the usual destination from the Bee's remembered target at Census time. `sinks` lists refill structures, storage, construction sites, the controller and relevant Bee groups. These are possible paths. See the performance report below for observed trips.

Only the home and administered, visible, uncontested, unowned remote rooms supply source measurements. `rooms` records unavailable routes as unseen, owned or disputed. `unresolved` preserves unmatched Bee assignments. Scouted rooms alone never establish a supply route. Container comparisons use runtime memory only.

## 1B.4b — Route performance

The Queen runs `tools.routes.js` after Activity, Workforce and supply mapping. Inspect the last 100 observed ticks of each route in the Screeps console.

```js
const p = global.bombus.census.queens.E24S3.logistics.performance
Object.keys(p.routes).map(id => [id, p.routes[id][100]])
```

Each source ID groups its Workers, remote Workers or Collectors. The storage ID groups Drones. A delivery to storage and a later refill by a Drone are separate legs of the same supply chain. Adding them together would double count energy.

- Windows `100` and `1500` end at `p.tick - 1`. Check `ticks` for actual coverage and `carrierTicks` for the total observations across Bees. Routes appear after two consecutive observations. A missing report or route means insufficient observations.
- `withdrawn` uses matching energy transfer events. `groundEstimate` uses the cargo increase following pickup from a mapped pile. Simultaneous incoming energy can affect that estimate. `loadFactor` divides energy collected from empty by the corresponding known carrying capacity.
- `storage` and `refill` count event-confirmed deliveries traced to a pickup, including split loads. `deliveredPerTick` divides their sum by observed route ticks. Zero means no attributable delivery in that window. Cargo already in transit at startup may be missed.
- A trip begins at pickup, reaches the last delivery of that load and ends at the next pickup by the same Bee. `meanOutbound`, `meanReturn` and `meanTripTicks` include waiting time. `cycleEnergyPerTick` divides fully delivered energy by summed individual trip durations. These values stay null until a clean trip closes. The window counts trips by closing tick.
- `loadedMoves` and `emptyMoves` count observed movement. `stopped` counts failed movement, fatigue and missing paths. `pickupWait` and `deliveryWait` track explicit waits. `fallback` counts alternate activity or travel when refill demand runs out. A detour invalidates cycle timing. Later deliveries of identifiable leftover cargo still count.
- A changed assignment, replaced Bee or missing observation breaks trip continuity. An established remote route can continue while its source room is unseen. Gaps in route coverage reset its windows. All history is bounded and clears on runtime reset. The Scheduler may skip this analysis to protect core work.

These observations leave staffing, Bee orders and economic accounting unchanged.

## 1B.4c — Transportation demand

The Queen uses `tools.transport.js` to compare the energy her Realm produces with the carrying capacity assigned to each visible source. The Scheduler runs it after the Economist and route measurements. It reuses those observations without pathfinding, new scans or persistent history.

```js
Object.entries(global.bombus.census.queens.E24S3.logistics.transport.sources)
    .map(([id, s]) => [id, s.availableCarry, s.destinationOpen, s[1500]])
```

Each source has independent 100- and 1,500-tick estimates. Check `samples`, `routeTicks` and `trips` before drawing conclusions. Both windows can be shorter after a reset. The short window can show bursts of mining or idle periods during regeneration.

- `minedPerTick` uses the Economist's `perTick.minedBySource` for dedicated Harvesters, including remote Harvesters. Self-supplying Bees still contribute to total harvest. Ground decay and stored backlogs do not change this production rate.
- `availableCarry` sums working carrying capacity of assigned mobile Workers, remote Workers and Collectors. Spawning Bees and immobile Bees contribute zero. If any active profile is missing, `knownCarry` is a lower bound and `unknown` lists the Bees. Drones serve a separate leg from storage.
- `cycleTicks` averages complete trips after subtracting explicit pickup and delivery waits recorded within those trips (`tripWait`). It retains travel delays and time spent making split deliveries. The original elapsed trip measurements remain available in `performance`.
- `requiredCarry = minedPerTick × cycleTicks`. A positive `carryGap = requiredCarry − availableCarry` indicates a theoretical shortfall at full loads. A negative gap indicates spare capacity under the same assumptions. Neither is a spawn order.
- `maxCycleTicks = availableCarry / minedPerTick` gives the longest average cycle the current fleet could sustain at full loads. This is available even before the first trip closes if production is positive. Without a measured cycle, required capacity and the gap stay null.
- `fullLoadPerTick` estimates throughput at full loads and the observed average pace. Compare with actual `deliveredPerTick` and `loadFactor`. Different Bee speeds and destinations can make that average imprecise.
- `destinationOpen` reports current refill demand or accessible storage space for an assigned Worker or Collector. An unknown storage reading can leave it null. The Hive's `refillFree` is shared across routes. When destinations are full, a theoretical gap alone cannot justify more hauling.

Example: at 10 energy per tick, 200 assigned capacity supports a 20-tick cycle. An 80-tick cycle requires 800 capacity, leaving a gap of 600. The diagnosis below uses this gap alongside delivery and pickup evidence.

## 1B.4d — Bottleneck diagnosis

Each Queen runs the shared Logistics diagnosis after transportation demand when the CPU budget allows. It reads this tick's reports and issues no orders. Inspect the source counts, individual findings and optional storage leg in the console.

```js
global.bombus.census.queens.E24S3.logistics.diagnosis
```

Each visible mapped source has one primary `status`, a `reason` and supporting `evidence`. Check `logistics.rooms` for excluded remotes. Missing diagnosis means the current pass was unavailable. Read the statuses in priority order.

| Status | Meaning |
| --- | --- |
| `destinationClosed` | No refill target or storage space accessible under current assignments. This can be normal for a full Hive. |
| `unserved` | Energy is available and no assigned mobile hauler can collect it. |
| `noMiner`, `depleted`, `productionLimited` | With empty pickup stock, distinguish no assigned Harvester, an empty source, and an energized source with no recent dedicated mining. |
| `demandLimited`, `movementLimited`, `pickupLimited` | Frequent fallback or delivery waits, movement stops, or pickup waits respectively. Stops include fatigue, no path and failed movement. The cause needs further evidence before choosing road work. |
| `haulLimited` | Persistent stock, loaded trips, a measured capacity shortage and slow delivery coincide. |
| `keepingUp` | Recent positive deliveries covered recent mining. Some cargo can come from earlier stock. |
| `unknown`, `inconclusive` | Required evidence is missing or the observed signals do not agree. Check the reason before acting. |

**Initial tuning.** Frequent means at least 25% of carrier observations in a complete 100-tick window. A hauling shortage requires 100 consecutive ticks of available stock, no recent pickup waits, delivery waits or fallback, and at least 300 observations each of production and route performance in the 1,500-tick window. At least two complete trips must support the long estimate. Both windows must show at least 90% load factor and deliveries below mining. The long capacity gap must be positive and a measured short gap must agree. These are provisional diagnostic thresholds. They do not set Bee counts.

The map keeps one stock streak per Queen and source. Ground and container energy count together. A normal pile or ordinary decay alone does not establish a shortage. Empty stock, shared pickups, missing measurements, lost vision and skipped map ticks break the streak. No new room scans, pathfinding or persistent Memory are required.

`distribution` is null without storage. With storage, inspect refill demand, stored energy and mobile Drones separately. A stocked store with open refill targets and no mobile Drone indicates a gap in that leg. Direct Worker deliveries may still serve those targets. A positive Drone delivery confirms activity without establishing adequate throughput.

## 1B.4e — Staffing recommendations

The Workforce Counselor publishes `snapshot.staffing` when the Scheduler has a fresh lifecycle forecast and Logistics diagnosis. The Queen still uses her existing spawn policy. Advice neither issues orders nor reserves energy, and disappears from the snapshot on skipped ticks.

```js
Object.entries(global.bombus.census.queens.E24S3.staffing.sources)
    .map(([id, r]) => [id, r.role, r.legacyTarget, r.team.active, r.action, r.target, r.reason])
```

Each visible source has a proposed role (Worker, Collector with local storage, or remote Worker), the historical staffing target and a team breakdown. `assigned` includes spawning and disabled Bees. `active` counts mobile carriers. `pendingCarry` is expected unboosted capacity at birth. `horizonCarry` projects capacity after pending births and all known departures in the lifecycle horizon, without allowing for travel. `team.next` gives the earliest departing mobile Bee and the lifecycle timing estimate for replacing her original design. Missing profiles or lifetimes prevent a firm recommendation.

| Action | Interpretation |
| --- | --- |
| `restore` | Reopen an unserved pickup or distribution leg with one carrier. This is a minimum service estimate. |
| `add` | A confirmed hauling bottleneck supports adding enough capacity to close today's gap. |
| `replace` | Plan for capacity lost at the next departure, including the last active Drone on a working distribution leg. |
| `letExpire` | Allow one natural retirement without replacement. Remaining capacity must cover current estimates and forecast departures. |
| `hold` | Defer changes while demand is closed, service is adequate, or a Bee is spawning. |
| `review` | Inspect production, movement, overlapping departures or body feasibility before changing staff. |
| `observe` | Wait for better evidence. A same-tick accepted spawn defers new recommendations for its role until its assignment is visible. |

For measured routes, divide required carrying capacity by observed load factor in each usable window. Round the larger result up. The long baseline requires at least 300 ticks of mining and route coverage and two completed trips. Natural attrition advice also requires recent trips, current production and no recorded endpoint waits or fallback. The Queen separately evaluates [early retirement of Spring Workers](queen-governance.md#1f1a--retiring-surplus-spring-workers) using each Collector’s own completed cycles. Reassess after each change. A closed Hive alone cannot justify letting a Bee expire.

`target` counts mobile carriers after the proposed step. A null target leaves the decision open. Compare `deltaFromLegacy` against the quota, which ignores phase, recovery and remote authorization gates. `nextDecision` refers only to the earliest departure. `counts` includes the separate storage distribution leg when present.

For additions, restoration and replacements, `options` compares homogeneous groups of existing body recipes that fit the room's energy capacity. The first option minimizes total energy, then spawn time, then headcount. `affordableNow` checks one body against ready energy. Replacement `latestStart` assumes serial production on one free spawn and the lifecycle minimum travel time, or spawn time alone when travel is unknown. Negative values signal possible lateness.

The comparison assumes the measured trip pace continues. Body speed, traffic, roads, competing spawn jobs and other duties can change the outcome. Each proposal is independent. The Queen must reconcile shared resources before acting on multiple proposals.

## 1B.5a — Hive infrastructure inventory

The Architect indexes the Queen's physical home base in `hive.infrastructure`. The Census supplies home structures and sites. Logistics supplies the source connections. Section 1B.5a.1 covers the wider Realm inventory. The controller and sources are landmarks outside the building count.

Run each expression separately in the Screeps console. Substitute your Queen's room name and a tile of interest.

```js
global.bombus.census.queens.E24S3.hive.infrastructure.totals
global.bombus.census.queens.E24S3.hive.infrastructure.byType.extension
global.bombus.census.queens.E24S3.hive.infrastructure.byFunction.defense
global.bombus.census.queens.E24S3.hive.infrastructure.byTile['25,25']
global.bombus.census.queens.E24S3.hive.infrastructure.sources
```

- `totals.built` and `totals.sites` separate standing structures from unfinished sites. The Census includes owned structures and local roads, containers and constructed walls. It excludes foreign sites and hostile owned structures.
- `byType` uses Screeps structure types. `byFunction` assigns one primary purpose per object for counting. The groups are spawning, transport, storage, defense, industry, observation, offense and other. A tower counts under defense even if it also repairs. Only observed groups appear.
- Each group has `built`, `sites`, `structureIds` and `siteIds`. Look up any ID in `byId` for its kind, purpose and read-only Census `record`. These records include coordinates, durability and stored resources or construction progress where applicable.
- `byTile['x,y']` lists every observed ID at that location. A rampart can share a tile with another structure. The `missing` counters flag incomplete observations. An object without a position still contributes to totals.
- `controller` records ID, level and location. Each entry in `sources` gives coordinates, adjacent container IDs and container site IDs. A shared container can appear under two sources but counts once in totals.

The Scheduler measures `infrastructure` separately from the existing `architect` level-up action. The index uses the current tick's snapshot, adds no room searches and writes no persistent Memory. A skipped supply map or insufficient CPU can leave the index absent. Raw Census records remain available. Repair priorities, completion forecasts and new building decisions are outside this inventory.

## 1B.5a.1 — Realm infrastructure

The Architect uses the same scheduled inventory pass for the home room and each visible, uncontested, unowned room with an active remote assignment. The report describes infrastructure in the area of operations. It cannot establish ownership of a neutral road or distinguish a planned route from an unrelated stretch of road.

```js
global.bombus.census.queens.E24S3.realm.infrastructure.summary
global.bombus.census.queens.E24S3.realm.infrastructure.roads
global.bombus.census.queens.E24S3.realm.infrastructure.remotes
```

- `hive` references the existing `hive.infrastructure` home-room index. For compatibility the geographic index includes roads in the home room, including those outside the base layout.
- `roads[roomName]` gives built and planned road segments throughout the Realm. It references each room's road group. Use that room's `byId` or `byTile` for locations. Adding these counts to room totals would double count roads.
- `remotes[roomName]` provides `status`, `lastSeen` and `inventory`. Visible, eligible rooms have their own indexes using the same structure and site filters as the home room. An empty room has zero counts. An unseen, owned or disputed room has null inventory and null road counts. A missing last sighting is null. Scouted-only rooms stay outside this report.
- `summary.built` and `summary.sites` count observed structures and construction sites. `roads` and `roadSites` are subsets. Check `complete` and `excludedRooms` before comparing totals. Completeness covers currently inferred assignments only. A drop in coverage or a change of assignments cannot establish destruction.

## 1B.5b — Structural health and maintenance

The Architect reads the current Realm inventory after the Scheduler admits `maintenance`. The report covers completed structures only. It uses no additional searches or persistent Memory. Construction, Carpenter orders, staffing and spending policy remain unchanged.

```js
global.bombus.census.queens.E24S3.realm.maintenance.summary
global.bombus.census.queens.E24S3.realm.maintenance.priorities
global.bombus.census.queens.E24S3.realm.maintenance.remotes
```

Use each priority ID in `byId` for its room, type, durability, reason, cost and decay estimate. Look up its tile in the corresponding infrastructure inventory. The `hive` summary covers the home room. Each remote has a status, last sighting and separate summary. The Realm summary includes the home room and all eligible visible remotes exactly once. A shared source container still counts once.

### Initial priority rules

| Priority | Evidence |
| --- | --- |
| Urgent | Projected natural decay failure within 100 ticks or ordinary structures at 25% integrity or lower. |
| Soon | Ordinary integrity above 25% through 60%, any other damage to a spawn, tower or storage, or a rampart facing lethal decay with no known deadline. |
| Routine | Remaining ordinary damage, including light road and container wear. |
| Healthy | Ordinary structure at full durability. |
| Ungraded | Fortification without an immediate decay concern. No strategic defense target has been set. |
| Unknown | Unusable type, ID or durability reading. |

These thresholds are advisory tuning choices. Urgent and soon lists put imminent deadlines first, then essential structures (spawns, towers, storage and sole source containers), then earlier estimated decay failure and lower integrity. Routine order follows Census. A priority does not identify the cause of damage or prove a route has already failed.

### Cost and timing

- `repairHits` and `repairEnergy` describe the ordinary backlog. Energy rounds up per structure using [Screeps constants](https://docs.screeps.com/api/#Constants). The Economist already includes home repairs. Do not charge those repairs again.
- Walls and ramparts have separate counts. `rampartSurvivalEnergy` estimates only the energy to survive the next decay with at least one hit remaining. It provides no assurance against attack.
- `decayEnergyPerTick` estimates ongoing natural wear at standard repair efficiency. It includes ramparts and distinguishes home and remote containers. [Road decay](https://github.com/screeps/engine/blob/master/src/processor/intents/roads/tick.js) scales with the same terrain multiplier as [road durability](https://github.com/screeps/engine/blob/master/src/processor/intents/creeps/build.js). The Architect derives it from maximum hits without reading terrain again.
- `decay.failureIn` starts at the observed `ticksToDecay` and adds the remaining decay intervals until failure. This assumes no repairs, attacks or additional traffic effects. Traffic can shorten a road's lifespan. Missing timers leave the deadline null.
- Check `complete`, `excludedRooms`, `summary.unknown` and `summary.missingTimers` before interpreting totals. Excluded remotes have a null summary. A skipped assessment leaves the whole report absent.

## 1B.5c — Construction workload and forecasting

The Architect tracks the work still open in each observed room. The Scheduler runs `construction` after the infrastructure inventory. The report is advisory and adds no room searches, site creation, persistent Memory or spending commitments.

```js
global.bombus.census.queens.E24S3.realm.construction.summary
global.bombus.census.queens.E24S3.realm.construction.hive
global.bombus.census.queens.E24S3.realm.construction.remotes
```

For each room, `sites` counts active construction sites. `total` and `progress` cover the known workload on those sites. `remaining` is their difference, measured in progress points. At standard build efficiency this is also the estimated energy remaining. Boosts can change actual spending. The Economist already counts home construction, so avoid adding it to obligations again. Check `byType` for the breakdown and `byId` for individual site progress, coordinates and the last observed work tick.

### Measuring pace

The Architect compares the same site across consecutive ticks. A newly observed site's existing progress sets a baseline. Each positive change contributes to `gained` for the preceding tick. A site in `completed` disappeared and a matching structure appeared on its tile. Its final remaining work contributes to that tick. Other vanished sites go in `disappeared` without completion credit. The measurements cover observed progress regardless of who contributed.

The 100- and 1,500-tick windows in `rates` include ticks with no progress. Each has a sample count and progress per tick. A runtime reset, skipped assessment, loss of vision, invalid progress or entirely new queue starts a fresh baseline. An empty room keeps no rolling history.

| Room status | Meaning |
| --- | --- |
| `idle` | No sites remain. Zero ticks of outstanding work and no predicted finish date. |
| `observing` | Fewer than 10 consecutive progress comparisons. |
| `waiting` | No progress yet in a window of 10–99 comparisons. |
| `stalled` | No progress over the last 100 comparisons. |
| `building` | Positive recent pace. Divide remaining work by that pace and round up for `ticksLeft`. Add the observation tick for `finishTick`. |
| `incomplete` | One or more sites lack usable IDs or progress readings. Known subtotals remain visible. |

The 10-sample warmup and 100-tick stall threshold are initial tuning choices. The forecast assumes the current queue and pace persist. For example, 1,300 progress points remaining at 10 per tick gives 130 ticks of work. When rooms build concurrently the Realm estimate uses the slowest room's completion time. It stays null if any active room lacks a forecast or a remote is excluded. Check `complete`, `excludedRooms` and `summary.unknown` for coverage. A complete inventory can still lack enough timing evidence for an estimate.

## 1B.5d — Infrastructure availability and development gaps

**The Queen decides whether, where and when to invest.** The Architect reports capacity and physical observations. The assessment issues no orders, assigns no priority and commits no energy. A controller unlock, an unused slot or a missing tile alone cannot authorize construction.

The Queen still authorizes the original one-time layout orders on a controller level change. The Architect executes those orders using the same fixed coordinates as the availability check. This preserves the existing level-up policy while keeping the optional assessment independent. Any future choice to approve, postpone or decline an investment belongs in Queen logic.

```js
global.bombus.census.queens.E24S3.realm.availability.hive.capacity.byType
global.bombus.census.queens.E24S3.realm.availability.hive.capacity.nextLevel
global.bombus.census.queens.E24S3.realm.availability.hive.plan
global.bombus.census.queens.E24S3.realm.availability.remotes
```

- **Controller capacity.** Each type reports the current limit, unlock status, built count, site count and unused slots. `overLimit` preserves excess counts after a downgrade. `nextLevel` lists increases in permitted counts at the next level. The [Screeps constants](https://docs.screeps.com/api/#Constants) supply the limits and base construction costs. Terrain can change road costs. Unused capacity says nothing about demand, tile legality, available resources or global construction limits.
- **Layout coverage.** With one identifiable home spawn, the Architect checks the fixed diamond extensions, roads, tower and storage positions up through the current stage, capped at level four. Each tile matches a completed structure or a site of the intended type. A missing entry includes the expected type, location, room bounds and observed Hive occupants. Buildings elsewhere still consume capacity. Missing data leads to uncertain coverage. Multiple spawns leave the original anchor unresolved. Dynamic paths to the controller and sources are outside this check.
- **Source coverage.** `sources` describes adjacent containers, container sites, ground operation or missing information. Ground collection can be appropriate. The Queen evaluates the tradeoffs with her other Counselors.
- **Remote boundaries.** Eligible remote rooms use level-zero limits where defined, without a Hive layout. Unknown, owned and contested rooms retain their coverage status and last sighting with null availability. Access rights, reservations and imperial investment approval are separate questions.
- **Execution.** The Scheduler budgets `availability` after the current inventory. No additional room searches, pathfinding or persistent Memory are needed. A skipped pass leaves the report absent.

## 1B.5e — Infrastructure investment assessment

The Queen compares alternatives after the treasury reconciles imperial commitments. The Architect supplies gaps and workload, the Economist supplies the balance, and the Workforce Counselor supplies local build power and carrier capacity. Only the Queen decides whether and when to invest. This report issues no orders, ranks no projects and changes no commitments.

Inspect a fresh report in the console with

```js
global.bombus.census.queens.E24S3.investments.hive.nextLevel
```

The CPU scheduler can defer this assessment when inputs or headroom are missing. It reuses the current census without another room scan or path search.

- `funding.uncommitted` starts with movable energy left after protected reserves, home obligations and imperial commitments. Subtract optional home work, remaining remote construction, remote repairs and rampart survival energy once to get `margin`. Future income is shown separately. Check `holds` for risks even with a positive balance. Incomplete coverage or invalid finances leave the margin unknown.
- `hive.units` prices one structure per type with open controller capacity. `hive.layout` groups missing planned tiles by type and flags occupancy, boundary and quota issues. `hive.nextLevel` prices the entire additional quota per type at the next controller level. Each scenario starts from the same balance. They can overlap. A positive `marginAfter` says nothing about placement or priority.
- `remotes[room].estimates` uses the same Realm balance and the Bees physically in that room. Unseen rooms retain observation status with no estimate.
- `workTicks` assumes all local build power works continuously with energy supplied. `extraTicksAtPace` uses the last 100 ticks of observed progress during active construction. Both cover only the added work. An idle queue supplies no measured ETA.
- `gain` gives gross spawn energy, spawn count or storage capacity where applicable. `breakEvenPerTick` spreads base cost over 1,500 ticks and adds baseline decay repairs. Roads use a base price before terrain. Hauling, traffic wear, operating costs and strategic benefits are outside this calculation.
- `sources[id]` exposes ground loss and a container scenario for uncovered sources when capacity permits. With at least 300 ticks of production and route evidence, two trips and a known fleet without pending carriers, `ticksToSave` measures the cycle reduction needed after the next departure at observed production and loading. Zero means the remaining fleet could keep up at that pace. Missing evidence or no remaining carrier leaves it unknown. No road speedup is assumed.

## 1B.6a — Foreign presence and hostile identification

Security reports observed encounters and possible tactics. The Queen evaluates their consequences and chooses a response. The Architect owns defensive infrastructure and its condition. The Empress handles diplomacy and broader strategy. Immediate tower actions still precede Census and retain the existing target and username rules.

```js
global.bombus.census.queens.E24S3.security.hive
```

- The Hive and each assigned remote have separate reports. `present` means foreign Creeps, Power Creeps or Invader Cores were observed. `clear` means none of those contacts were seen. `unknown` means no vision. A legacy tower exemption conveys no diplomatic judgment. NPC owner names distinguish Invaders and Source Keepers.
- `contacts` records identity, location, hits and encounter counts by object ID. `recent` keeps at most 50 absent contacts per room for 150 ticks since last sighting. A runtime reset, skipped assessment or lost assignment breaks history. A visibility gap cannot establish a departure or return.
- `previousTick` uses the shared event log when prior contacts existed. It records owned tower attacks on those contacts, their attacks (excluding automatic hit-back), controller attacks and observed heals targeting them. An attack may target a third party. Unobserved events provide no evidence.
- `possibleTowerDrain` appears on the second and subsequent observed border returns after separate visits with confirmed tower fire. Each visit must end at a border followed by visible absence. `healthierReturns` compares hits at disappearance and return. Security cannot see how a unit recovered outside vision.
- `otherAttackerDuringFire` indicates that another contact attacked during the tick an owned tower fired at the named contact. It establishes timing alone. Neither signal assumes coordination, allegiance or intent. Signals are emitted on the relevant tick. Neither changes targeting or season.

This measured, every-tick assessment reuses the defense scan, Census structure indexes and shared event logs. It adds a Power Creep lookup per visible Realm room. Threat severity and tactical responses remain future work.

## 1B.6b — Hostile capabilities

Security reads the same cached, immutable body measurements as Workforce through `tools.body.js`. Neither Counselor needs to run the other. Security attaches capabilities to visible contacts during the existing pass. An empty room requires no body assessment.

```js
global.bombus.census.queens.E24S3.security.hive.contacts
global.bombus.census.queens.E24S3.security.hive.byOwner
```

Each visible remote has the same fields under `security.remotes[roomName]`. The following rules apply to both the Hive and remotes.

- `contacts[i].capabilities` records active body parts, disabled and boosted counts, spawning state, current fatigue, fatigue recovery, melee and single-target ranged damage, adjacent and ranged healing, dismantling and active CLAIM power. CLAIM counts parts. Fatigue recovery measures movement potential. Actual pursuit depends on load, terrain and distance.
- Combat output is potential per tick under suitable conditions. Destroyed parts contribute zero until restored. A partially damaged active part retains its output. Boosted counts include disabled parts. Spawning Creeps supply no action power.
- `effectiveHits` estimates incoming damage required to exhaust current hits without healing. Each boosted TOUGH part contributes its remaining hits divided by its damage multiplier. This ignores rounding, incoming heals and the order in which abilities will be lost.
- `byOwner[username]` sums known regular Creep potential in this room. Check `unassessed` for missing bodies. Melee, ranged, healing and dismantling fields are independent estimates. Range, competing actions, coordination and target defenses can limit actual results. The report assigns no allegiance or threat score.
- Power Creeps expose level and observed powers with levels and cooldowns. Invader Cores expose level, deployment timer when available and spawning state. Both have separate counts outside regular body totals.
- `recent` retains last-seen capabilities only. Lost vision yields `byOwner: null`. An observed empty room yields an empty owner map. Unknown owners appear individually outside owner totals.

The existing legacy hostile power calculation and tower policy are unchanged. Security supplies evidence for later defensive analysis. The Queen decides how to act.

## 1B.6c — Defensive capabilities

The Queen schedules this Security assessment after Workforce composition and the Architect’s inventory are available. CPU pressure can defer it. Immediate tower response and contact observation remain independent.

```js
global.bombus.census.queens.E24S3.security.defense.hive
```

- `towers` reports active, funded towers, total whole actions and energy per volley. With no refills and one action per ready tower each tick, `fullVolleyTicks` ends when the first ready tower runs dry and `lastTowerTicks` when the last runs dry. Check `complete` before relying on totals. Peak attack, healing and repair are independent upper bounds at optimal range with current power effects.
- `contacts[id]` estimates raw tower, melee and ranged output at that tile. Tower power uses Chebyshev range, falloff and current operate/disrupt effects. Each contact is an independent scenario. Target legality, armor, intervening ramparts, enemy healing and intent are outside this estimate.
- `bees` reports local potential from this Queen’s spawned Colony members, including healing and repair. Check `unassessed` for missing profiles. Repairs require energy and proximity. `wounded[name]` compares missing hits with gross tower healing at the Bee’s position.
- `barriers` describes built walls and ramparts and their lowest observed hits. It does not assess perimeter integrity. `safeMode` records remaining time, charges, cooldown and upgrade blocking. Charges alone do not guarantee activation.
- `remotes[name].capabilities` uses only that room’s inventory and local Bees. Missing inventory yields null with observation status preserved. No cross-room tower support is assumed.

The Queen retains control of responses and investment. This report neither assigns targets nor changes spending, safe mode or repair policy.

## 1B.6d — Asset exposure and vulnerability

The Queen schedules Security to compare current contacts with the Architect’s inventory, Census positions and Logistics assignments. This advisory report may be deferred under CPU pressure. Immediate defense is independent.

```js
global.bombus.census.queens.E24S3.security.exposure
```

- Inspect `hive.bees`, `hive.structures`, `hive.controller` and `remotes[name].exposure`. Entries are sparse. Only assets in current range or within one possible step appear. Unseen or excluded rooms return null with status and last sighting.
- `exposed` means at least one observed regular Creep has an applicable action in range without observed safe mode or a protective rampart. An owned rampart can itself be exposed. CLAIM indicates potential controller interference, including competition for a neutral controller. Presence alone establishes no hostile intent.
- Each threat identifies a contact, range, applicable action powers, protection and whether moving is required. A possible step assumes active MOVE, no fatigue and a stationary asset. No terrain or path search is performed. `response` gives the current defensive estimate at the contact’s present tile when available. These are alternatives, with no prediction of net damage, breach or casualties.
- `sources[id]` links nearby threats to Harvesters, haulers and containers. `exposedAssets` counts immediately exposed assets once per route. Shared containers may serve multiple routes. A hauler can be threatened in another observed room. Check `unknown` for missing positions or locations outside coverage. The report describes assets along current operations, without inferring lost income or danger on unobserved tiles.
- Review `unassessed` for Power Creeps, cores or incomplete contacts, `unlocated` for missing asset positions and `missing` for incomplete Architect records. A zero count cannot establish safety under incomplete observation. The Queen determines urgency and any response.

## 1B.6e — Tactical behavior and intent assessment

Security interprets observations within one Queen’s Realm. The Queen evaluates their consequences. The Empress interprets broader relationships and campaigns. A hypothesis carries no orders, target priority, severity or season change.

```js
global.bombus.census.queens.E24S3.security.hive.tactics
```

Each visible room has its own list. An empty list means insufficient evidence for these patterns. Unseen rooms report null. The raw 1B.6a signals remain available separately. The internal Security module `queen.tactics.js` uses the previous tick’s local target IDs so casualties remain attributable. It does not read another Counselor’s results or request analysis.

| Hypothesis | Evidence |
| --- | --- |
| `possibleTowerDrain` | At least two confirmed border returns following visits that drew tower fire. The energy estimate counts only verified shots from qualifying visits. Two healthier returns raise confidence to moderate. Healing outside vision remains unknown. |
| `diversion` | A unit draws tower fire while a different unit of the same owner attacks a known local Bee or owned structure without drawing tower fire itself. The proposed decoy did not attack a known local target that tick. |
| `harassment` | The same actor strikes economic Bees or owned storage, terminals, links, factories or extractors on at least two distinct ticks. Neutral containers and unrelated targets are excluded. |
| `supportedAttack` | A distinct same-owner contact visibly heals the attacker during its attack on a known local target. |

These are player patterns. NPC encounters remain in the factual reports. For the last three patterns, evidence accumulates over up to 50 ticks from the first observation per actor and partner. A change of partner starts a new count. Multiple hits in one tick count once. The latest matching target is shown. Confidence is low for one tick and moderate for repeated evidence. Confidence describes the pattern, never certainty about intent. Tower returns accumulate across the retained encounter. Findings expire after 50 ticks without matching evidence. Losing vision breaks continuity. An unreadable event log breaks the affected contacts’ evidence. Runtime resets discard the history.

## 1B.6f.1 — Defensive endurance and readiness

Security is the Queen’s military analyst. The Queen schedules this report after defensive capabilities, decides whether to commission additional analysis and retains command. Nothing in this assessment changes targeting, refills, staffing, repairs or safe mode.

```js
global.bombus.census.queens.E24S3.security.readiness.hive
```

The Hive and each visible, assigned remote have independent reports. See `remotes[name].readiness` for local results. Missing observation yields null. An incomplete tower inventory yields a null battery. An observed room with no ready towers has zero firing time. Check the accompanying current Bee capabilities, barrier condition and safe mode separately. The Scheduler can defer the report without delaying immediate defense.

- `battery.stages` assumes continuous use of each ready tower without deliveries. Tick offsets start at zero and exclude the end offset. Each stage ends on depletion or expiration of an observed tower power. Peak attack, healing and repairs are alternative uses at optimal range. After the last stage all ready towers are out of actions.
- `energy` counts active tower stock. `empty` lists active towers below one action. `restoreEnergy` is the minimum delivery to give each of those towers one action. Inactive towers are excluded.
- `sustain` asks how much energy would keep every currently ready tower working until the best supplied tower would run dry. The refill plan reports minimum energy per tower and the first offset at which it needs more energy. Delivery timing, available couriers and affordability remain separate questions.
- `coverage.weakest` identifies a sampled structure tile with the lowest combined raw tower attack and shows repair output at that tile. Samples include built spawns, storage, towers, ramparts and walls. This does not establish perimeter integrity or enemy access. No samples yield a null weakest tile. Incomplete geometry yields null coverage.
- `outages[id]` removes one ready tower and its own structure from the sample. It reports remaining peak capabilities, full-volley ticks and weakest remaining sample. Outages are independent.
- Shared range and power calculations live in `tools.combat.js`. Security reuses unchanged tower projections for up to 100 ticks in the runtime heap. Changes to tower stock, availability, effects or sampled structures trigger recalculation. Compare `battery.calculated` with the report tick. There is no per-tick battle simulation.

## 1B.6f.2 — Damage, healing and sustain projections

The Queen commissions this Security assessment only when contacts are present and the Scheduler admits the work. Inspect `security.sustain.hive[id]` or `security.sustain.remotes[room].contacts[id]` on a current Queen snapshot. A missing report can mean peace, missing prerequisites or a CPU deferral. Unseen rooms have null contacts. At most eight contacts per Queen receive projections per tick. Additional contacts rotate with status `deferred`.

Each regular Creep is a separate 25-tick scenario. All ready local towers and in-range melee and ranged Bees concentrate on that one target. The Queen retains control of targeting. Never sum these alternatives. The tower calculation tracks range, ammunition and effect expiration without refills. A known rampart on the tile, missing defensive data or an unsupported target yields a status instead of a kill estimate.

- `noHealing` gives the unassisted outcome. `supported` includes self-healing and visible same-owner regular Creeps using direct healing at range one or ranged healing out to three. Each helper counts once. Own safe mode suppresses foreign healing while active. This is potential support. `incompleteSupport` flags missing owner or incomplete same-owner observations.
- `first` records raw damage, damage after armor, available healing and actual net hit loss. Negative loss means recovery. The shared combat tool applies the combined volley to the remaining body in order, rounds armor reduction once and applies healing before resolving death. Restored and disabled TOUGH and HEAL parts affect subsequent ticks.
- `eliminatedIn` counts ticks to projected elimination. Null means survival through the horizon. `holding`, `recovering` and `losingHits` compare remaining hits with starting hits. These describe the forecast window only.
- The model holds positions and other bodies fixed, assumes continuous attacks and available healing, and excludes withdrawal, reinforcements, third-party aid, retaliation, other powers and changing orders. Results establish no intent, risk tolerance or Realm severity.

## 1B.6f.3 — Asset survival and breach forecasts

During encounters, the Queen schedules Security to combine current exposure, defense and sustain reports. Inspect `security.survival.hive.bees[name]`, `security.survival.hive.structures[id]` or `security.survival.remotes[room].forecast`. An unseen or excluded room has a null forecast. Peace, missing inputs or CPU pressure can leave the report absent. The projection covers observed regular Creeps. Controller interference stays in exposure because controllers have no hit pool.

Each scenario assumes one owner’s in-range contacts focus on one stationary asset. Different owners and different targets are independent. Movement-only contacts remain outside the damage calculation. For each attacker the stronger of melee and dismantling applies to structures, plus available ranged damage. Bees take no dismantling damage. Active safe mode delays incoming attacks. A rampart absorbs attacks first with no spillover on the breach tick. A dismantler may contribute to a breach without threatening the Bee beneath it.

- `unassisted` estimates hit loss without healing or repairs. `supported` instead dedicates local towers to the barrier, then the asset. It includes the Bee’s own healing and armor in body order. It excludes other Bee support, deliveries, movement, decay and reinforcements. Tower range, temporary effects and depletion follow the continuous-use readiness schedule, so idle actions are not banked. Structure repair assumes a damaged structure survives the incoming hit before receiving repair. Missing tower evidence leaves support null.
- `breachIn` and `lostIn` count ticks from now. Null means no projected event within the 25-tick window. `staticLossIn` extends the simple unassisted structure calculation beyond that horizon under constant pressure. It assumes the attackers stay alive.
- `lossRace` and `breachRace` compare the unassisted deadline with the single attacker’s supported elimination estimate under focused fire. Same-tick results are explicitly separate. A missing comparison means insufficient evidence or multiple attackers. Never combine focused fire with the same towers’ healing or repairs.
- Up to 12 asset and owner combinations rotate per Queen per tick. Check for `deferred`, `incomplete`, movement requirements and unassessed contacts before interpreting silence. The Queen determines the consequences and response.

## 1B.6f.4 — Engagement effectiveness and expenditure

Security measures what happened using the existing previous-tick event log and prior tower roster. The Queen decides whether expenditure is acceptable and whether to commission further analysis. This is an observational breakdown of costs already included in the Economist’s flows. Never deduct them again.

```js
global.bombus.census.queens.E24S3.security.hive.engagement
global.bombus.census.queens.E24S3.security.hive.contacts.map(c => [c.id, c.effectiveness])
```

Each room keeps independent measurements. The same fields are available under `security.remotes[room]`.

- `previousTick.cost` counts logged owned tower attacks, heals and repairs on ticks with contacts. Attack and heal energy correspond to the Economist’s defense category. Tower repairs fall under repairs. `unassignedShots` includes fire at objects outside the known contact list. `nominalDamage` sums reported attack damage before armor and healing. Check `unknownDamage` for incomplete logs of shot strength.
- `engagement.totals` accumulates contact-tick expenditure. `perContactTick` divides by observed contact ticks. `perElapsedTick` spreads that same cost over the interval from `first` to `last`, including intervening absences. The interval pauses in peace. No extra logs are scanned for peaceful ticks. Ordinary maintenance during those ticks is outside this measure.
- Each targeted contact’s `effectiveness` tracks shot and volley counts, energy, nominal damage, logged healing and other attacks. `lastVolleyLoss` compares hits across one firing tick, once for all towers combined. `netLoss` compares current hits with hits immediately before the first observed shot. `lossPerEnergy` divides this observed change by energy fired at that contact. Negative values indicate recovery beyond baseline. These observations cannot isolate the contribution of towers when other damage and healing occur.
- On a return following tower fire, `lastReturn.retainedLoss` compares pre-fire hits on the preceding visit with hits on re-entry. `visitEnergy` inside that return records what that visit cost. `changeSinceLastSeen` compares only the last sighting with the return. A fully recovered contact can still have been deterred. Security assigns no judgment of waste.
- Absent contacts move to `recent` with unknown current damage. Only a destruction event establishes destruction. It does not establish a tower kill. A lost observation or unreadable contact log resets the cost baseline. History is heap-only, with the existing contact retention limits. Room totals expire after 150 quiet ticks and can include contacts no longer in the bounded recent list.

## 1B.6f.5 — Queen-commissioned hypothetical assessments

The Queen chooses one question and calls `require('queen').assessScenario(queenName, request)`. Security compares two independent uses of the same resources and returns an immediate report. The call never issues an intent, assigns defenders, deducts energy, or writes to Memory. No questions are automatically commissioned. Future governance will choose when to ask and how to respond.

### Protect a Bee or structure

This console example compares the current towers with a tower outage under a hypothetical 500 damage per tick at the first Spawn. Both alternatives assume no safe mode. It works in peace.

```js
require('queen').assessScenario('E24S3', {
    kind:'protect',
    structure:Game.rooms.E24S3.find(FIND_MY_SPAWNS)[0].id,
    damage:500, towers:[], horizon:25, assumeNoSafeMode:true
})
```

Specify one built `structure` ID from the Architect inventory or one local `bee` name. Supply positive raw `damage` per tick. Optional `barrierDamage` applies to a covering rampart before the underlying asset takes damage. The baseline dedicates all ready towers to support. The alternative uses the selected towers and optional additional `extraRepair` or `extraHeal` per tick starting at offset `arrivalIn`. Repair applies only to structures and covering ramparts. Healing applies only to Bees. Both scenarios include a Bee’s own healing and use the conservative ammunition and repair assumptions of 1B.6f.3. Read `breachIn`, `lostIn`, `remaining` and `shieldRemaining`. Null times mean no projected event inside the window.

### Focus fire on an observed contact

```js
require('queen').assessScenario('E24S3', {
    kind:'focus', target:'visible-creep-id',
    holdFire:3, extraDamage:120, arrivalIn:5, horizon:25
})
```

The baseline fires every ready tower immediately. The alternative withholds selected tower fire for `holdFire` ticks, preserving ammunition while effects expire. Local Bees remain active. Extra raw damage starts at the specified offset. Each side reports `noHealing` and `supported` outcomes with projected tower energy through elimination or the horizon. A blocked or unavailable target returns a status. To compare different contacts, commission separate questions.

### Limits and assumptions

- Omit `room` for the Hive or select a currently observed, assigned remote. Omit `towers` to use all ready local towers, supply distinct ready IDs for a subset, or use an empty array to withhold them all in the alternative.
- Both sides use the observed safe mode timer unless `assumeNoSafeMode:true` is explicitly supplied. This changes only the hypothetical input. Positions, other bodies and initial stocks stay fixed. Reinforcement capabilities are supplied assumptions. The Queen handles staffing, travel and affordability separately.
- `horizon` defaults to 25 ticks and accepts 1–100. Offsets start at zero. `arrivalIn` defaults to zero and must precede the end. Capability inputs are nonnegative whole numbers up to 1,000,000.
- Check `status` before reading results. Only `projected` contains a comparison. The Queen admits at most four requests per tick including invalid questions. CPU exhaustion or critical bucket conditions return `deferred` without queueing work. Missing or stale reports, unavailable rooms and invalid inputs produce explicit statuses.

## 1B.7a — Operational independence

Can the Queen sustain essential operations without continuing imperial help? The Queen weighs current Counselor reports in `queen.independence.js`. She issues no orders, changes no seasons and spends no energy. The 50,000 energy contribution floor belongs to the treasury and has no bearing on this judgment.

Inspect one Queen and the cost of her assessment in the Screeps console.

```js
global.bombus.census.queens.E24S3.independence
global.bombus.scheduler.tasks['E24S3/independence']
```

| `status` | Interpretation |
| --- | --- |
| `dependent` | The Queen has no active Spawn or insufficient capacity for a Starter. This is the first confirmed need for outside help the assessment recognizes. The Imperial Census lists owned rooms without a Spawn separately. |
| `fragile` | At least one observed risk threatens continuity. Check `reasons` for the details. A Queen rebuilding with a Starter can be fragile while she restores regular supply. |
| `unknown` | Evidence is incomplete and no stronger finding is available. A runtime reset can produce this result while history accumulates. |
| `independent` | The available evidence supports continued operation at the observed pace. The Queen can still have little or no energy to offer the Empress. |

Confirmed risks take precedence over gaps in coverage. The report lists risks first and missing evidence last. Missing or mismatched report ticks preclude combining observations. The Scheduler runs the assessment after core actions when fresh route, reserve and maintenance reports are available and the CPU budget permits. A skipped task leaves the report absent for that tick. No previous verdict carries forward in Memory.

### What the Queen weighs

- **Supply.** At least one capable home route needs measured Harvester production and a traced refill, either directly or through Storage and a Drone. Ground pickups count. The Queen uses up to 1,500 ticks of history and needs at least 100 consecutive economic samples. A remote delivery or imported energy alone cannot establish local supply. No recorded delivery with a full spawn pool, a short route history or a missing distribution history is inconclusive. An empty source awaiting regeneration can also leave production unproven.
- **Recovery.** The Economist estimates the cost of a Starter and any additional specialists. A shortfall puts recovery at risk. A larger precautionary target during warm-up alone cannot establish fragility. Temporary busyness or low energy differs from a blocked Spawn. [The game engine can replenish Spawn energy](https://github.com/screeps/engine/blob/master/src/processor/intents/spawns/tick.js#L39-L42).
- **Replacements.** The Queen checks local Harvesters, Workers, Collectors, Drones and Upgraders, plus Carpenters when essential repairs are urgent or due soon. She preserves Workforce's queue timing and compares each projected balance with the recovery reserve after excluding inaccessible stock and adding back earlier nonessential replacement bills. `firstRisk` and `firstShortfall` identify the first affected Bees. The recurring check compares the cost of those roles per tick with observed income after running costs, excluding imports. It assumes current spending continues. It does not charge those costs twice.
- **Controller.** A missing capable local Bee or a downgrade within the Workforce horizon (normally 100 ticks) raises a risk. An unknown timer leaves an evidence gap. Capability does not establish that a Bee will reach the controller in time.
- **Infrastructure.** The Queen checks the Architect's urgent and soon queues for essential Hive assets. Urgent damage raises a risk even with a Carpenter present. An uncovered upcoming essential repair also raises a risk. Ordinary wear and individual remote repairs do not automatically threaten local independence.

## 1B.7b — Economic health

Can the Realm sustain current spending and rebuild its reserves? A Queen may be operationally independent while spending more than she earns. She may also earn more than she spends while a replacement due tomorrow puts her recovery reserve at risk. The Queen weighs these findings in `queen.economicHealth.js` after the treasury reconciles outstanding pledges.

```js
global.bombus.census.queens.E24S3.economicHealth
global.bombus.scheduler.tasks['E24S3/economicHealth']
```

| `status` | Interpretation |
| --- | --- |
| `surplus` | The Realm earns more than its running costs and ongoing Colony replacement needs. |
| `balanced` | The difference is smaller than one energy over the observed period. |
| `deficit` | Recurring spending exceeds income. Current funds still cover the tested obligations through the forecast horizon. |
| `strained` | The Queen cannot protect recovery funds and outstanding pledges now, at a replacement deadline or at a forecast checkpoint. Check `income.status` to see whether current operations can replenish the balance. |
| `unknown` | History, ledger, coverage or projections are missing, invalid or incomplete. |

### Reading the judgment

- **Income** is in energy per tick. `income.net` uses the Economist's operating rate less the average cost of replacing the whole active Colony. Imports, exports, unexplained gains and past spawn purchases do not enter that rate. The Queen compares up to 1,500 samples with the latest 100. `recentBalanceChanged` means the two windows classify income differently. They overlap and describe the same period until sample 101.
- **Stores** show measured changes per tick. `stores.home` tracks home stock, `recentHome` its shorter trend and `realm` all observed stock. Imports and exports can move those balances. A Queen earning 3 energy per tick whose containers are full can report `surplus` with `homeStockNotGrowing`. Energy accumulating on the ground does not raise her home balance.
- **Funding** uses energy amounts. `margin` starts with eligible stock after the recovery target and outstanding commitments. `projected` shows that margin at 100, 500 and 1,500 ticks using scheduled bills and the longer operating rate. `firstDeadlineGapIn` gives the earliest replacement that dips below protection, including a gap between checkpoints. Zero means due now. Null means none found. Each projection already deducts scheduled replacements, so the Queen does not deduct average replacement costs again.

The projection assumes the measured harvest can be delivered and retained, and that current non-spawn spending continues. A positive projected margin cannot guarantee capacity, timely hauling or safe delivery. The treasury separately checks whether current stock can cover essential construction and repairs, pledges and the 50,000 energy contribution floor. Falling below that floor alone leaves the economic judgment unchanged.

This assessment issues no orders, changes no season and makes no pledges. It adds one scalar to each existing flow sample and requires no new room scans or persistent Memory. If the Scheduler defers the treasury or the assessment, the current Queen snapshot has no economic judgment. The next successful run uses fresh evidence. At least 100 consecutive observed intervals are needed after a reset or gap.

## 1B.7c — Operational resilience

Which interruptions can this Queen absorb? She tests one disruption at a time over the Workforce horizon, currently 100 ticks. Every case starts from the same snapshot. The report estimates what would happen if the Colony continued its current work without transfers, emergency hiring or new instructions. It makes no changes to orders, commitments or seasons.

Inspect the result and the limiting cases separately in the Screeps console.

```js
global.bombus.census.queens.E24S3.resilience.status
global.bombus.census.queens.E24S3.resilience.reasons
global.bombus.census.queens.E24S3.resilience.home
global.bombus.census.queens.E24S3.resilience.remotes
global.bombus.census.queens.E24S3.resilience.drone
global.bombus.census.queens.E24S3.resilience.spawns
global.bombus.census.queens.E24S3.resilience.controller
global.bombus.census.queens.E24S3.resilience.noHarvest
global.bombus.scheduler.tasks['E24S3/resilience']
```

| `status` | What it means for this horizon |
| --- | --- |
| `resilient` | The tested interruptions leave alternate service and enough energy to preserve the recovery reserve. |
| `buffered` | The Queen can cover the modeled interruption, but needs time or savings to do it. A sole Spawn with no imminent replacement is one example. An existing fragility also limits the assessment to this level at best. |
| `exposed` | A case runs short of usable energy, misses a replacement start or leaves the controller without timely coverage. A blocked Starter or loss of all proven local supply already exposes the Queen. |
| `unknown` | The underlying assessments, observations or timings do not support a judgment. |

The headline takes the worst finding across the baseline and individual interruptions. `reasons` identifies the affected cases. A predicted shortfall describes a hypothetical event. A Queen can be independent today and exposed to a future interruption.

### Interruptions

- **Home route.** Remove the source's measured income and the energy in containers served exclusively by that route. A shared container stays accessible if another capable hauler can reach it. A ground route can still supply energy, but its dropped piles never enter opening funds.
- **Remote room.** Remove the combined income of the Queen's assigned sources in that room. Remote income needs assigned harvesting power, mobile hauling and observed delivery. Remote stock never backs immediate recovery. Another Queen's mining income cannot fill this gap.
- **Drone.** Remove one active Drone. Losing the last one cuts access to Storage and containers served only through Collectors. The Queen still counts direct Workers and their accessible containers. Continuing income requires observed direct refills. A surviving Drone establishes a backup, though one Drone may be unable to sustain the previous throughput.
- **Spawn.** Pause new starts at one active Spawn. Each alternative uses the Workforce report's opening availability, the existing deadlines and body production times. The Queen can start at most one Bee per tick. A Spawn can start again on the return tick. The test assumes unchanged travel estimates and checks the full replacement schedule, including discretionary Bees. Check `missed`, `dueIn` and `startIn` to see which job would slip.
- **Controller.** Remove one capable local Bee from controller duty. Another capable Bee provides coverage. Without a backup, the downgrade timer determines whether the Queen can wait for service to resume.

### Energy and endurance

`baseline` uses the same conservative funding model as the route and Drone tests. Compare each case with that baseline to distinguish existing pressure from the added disruption. `remainingRoutes` counts proven home delivery routes. `opening` deducts outstanding imperial commitments and newly inaccessible stock once. The recovery target is the Economist's operational reserve. The 50,000 contribution floor does not enter these tests.

`rate` credits measured mining on supported routes and deducts ongoing non-spawn spending and unexplained losses. Estimated ground decay can consume the remaining harvest, but cannot drain stored energy. The calculation assumes continuing routes can deliver their credited output. It does not model path changes, changing storage capacity or reassignment.

`due` sums the scheduled replacements through the horizon. The Queen checks the balance at every deadline and at the end. `minimum` is the lowest balance before protecting the recovery target. A negative value means unpaid demand. `firstGapIn` gives the first tick with insufficient energy, including zero for an immediate gap. Null means the scenario stayed funded through the tested horizon.

`noHarvest` separately stops all new harvest for up to 1,500 ticks while current stores remain accessible. The Queen uses the same scheduled bills and ongoing spending. This longer estimate does not lower the headline rating. Like the Economist's forecast, it assumes one replacement per active Bee and no second generation.

The Scheduler runs this assessment only with current independence, economic health and transportation reports. It can defer the work under CPU pressure. A skipped report is absent for that tick. No extra room scans, pathfinding, persistent history or per-tick simulation are required.

## 1B.7d — Threat severity

How consequential is the danger to this Realm? Security reports contacts, tactics, exposure and survival forecasts. The Queen weighs the likely impact using her current economic health and resilience reports when available. She can recognize an immediate threat to the Hive while economic history is still warming up.

```js
global.bombus.census.queens.E24S3.threatSeverity.status
global.bombus.census.queens.E24S3.threatSeverity.reasons
global.bombus.census.queens.E24S3.threatSeverity.rooms.E24S3
global.bombus.scheduler.tasks['E24S3/threatSeverity']
```

| Status | Interpretation |
| --- | --- |
| `clear` | All assigned rooms are visible and there are no current contacts or retained warnings. |
| `unknown` | Coverage is missing and there is no stronger finding. |
| `watch` | A contact is present or a possible tower drain warrants attention. |
| `serious` | A key structure or controller is in reach, a controller attack was observed, a loss or breach is projected, or recent tactics indicate consequential pressure. |
| `critical` | Security projects loss of the only Spawn or a local supply failure that would introduce or advance an energy shortfall. The tested support still loses the asset and no earlier interception is projected. |

The Realm takes the highest status among its rooms. Each room lists `findings` with evidence and `gaps` for missing assessments. A confirmed danger remains visible when another room is unseen or a scenario is deferred. Check `complete` for gaps and `reasons` for a summary. Presence alone establishes neither hostile intent nor allegiance.

### How the Queen weighs the evidence

- **Survival.** The Queen uses Security's current fixed-position horizon of 25 ticks. A finding's `inTicks` is the unassisted deadline. `supportedIn` shows the deadline under exclusive repair or healing. Null can mean survival through the horizon or unavailable support data, which adds a gap. The separate `race` compares focused fire with the unassisted deadline. A same-tick elimination can still cost the asset. An unknown race gives no assurance of interception. These alternatives can compete for the same towers, so even an individually preventable loss remains serious.
- **Operational impact.** A single remaining assigned Harvester or hauler links a threatened Bee to the home route interruption. A capable last Drone links to the distribution interruption. The Queen compares the 100-tick interruption against the existing baseline from the current snapshot. The outage is a stress test starting now, independent of the combat deadline. The loss of one remote miner can be serious. Its room-wide outage estimate provides context only.
- **Tactics.** A suspected tower drain remains on watch between border visits while Security retains the evidence. It becomes serious when documented shot expenditure coincides with a deficit or strained funding. This is a warning about affordability. It does not prove intent or causation. The Queen never charges that energy twice. Recent diversion, harassment and supported attacks carry their original confidence and warrant serious attention.

The Scheduler can defer the assessment for CPU budget. A skipped verdict is absent for that tick. The Queen issues no orders, changes no targeting, sets no season and writes no persistent history. Neighboring territory outside the Realm remains the Empress's responsibility.

## 1B.7e — Development potential

Which improvements could benefit the Realm, and which can the Queen reasonably consider now? The Queen compares the Architect's investment estimates with independence, economic health, resilience, threat severity and current imperial priorities.

```js
global.bombus.census.queens.E24S3.developmentPotential
global.bombus.census.queens.E24S3.developmentPotential.best
global.bombus.census.queens.E24S3.developmentPotential.projects
global.bombus.scheduler.tasks['E24S3/developmentPotential']
```

| Status | Interpretation, in precedence order |
| --- | --- |
| `unknown` | An assessment or observation is incomplete. Check `reasons` and `gaps`. |
| `ready` | At least one project passes the current checks. `best` is the first ready alternative. |
| `deferred` | A priced opportunity needs better conditions. Check Realm-wide `holds` and each project's `reasons`. |
| `underway` | Existing sites remain. Check each room's progress, including stalled work. |
| `review` | Placement, costs, controller limits or route benefits still need investigation. |
| `steady` | No immediate opportunity or open work surfaced in the assessed categories. |

### How the Queen compares projects

- **Timing.** Recovery, an exposed operation, deficit or strained finances, urgent repairs and serious or critical threats hold discretionary projects. A watched visitor alone does not. The initial imperial policy defers optional growth across the Empire during a live attack mission and locally for a Queen carrying a capture order. Scouting and the legacy season labels do not impose that hold.
- **Funding.** Each alternative starts with the same investment margin after bills, recovery reserves and existing pledges. A 6,000 margin can cover either a 5,000 Tower or a 3,000 Extension individually. Only one is named `best`. Adding the alternatives together would overcommit the Queen. The 50,000 contribution floor applies to new imperial offers. Local work requires enough remaining funds, income for added decay, local build power and an empty local construction queue.
- **Ranking.** Ready options come first. The initial preference by type is Spawn redundancy, Towers, Storage, Extensions, pickup containers, then roads. Within each type the Queen prefers the lower total cost. The Hive template groups missing tiles by type. Occupied, out-of-room, over-quota and unplanned sites need review. The existing template ends at controller level four. Open slots beyond it provide ideas for review. `nextLevel` lists future unlocks separately and never qualifies for `best`.
- **Supply routes.** Ordinary ground pickup remains acceptable. For a ground source in the Hive or a visible remote, a container becomes a candidate after at least 100 consecutive stocked ticks with positive measured mining and a hauling or movement bottleneck. It can buffer energy while haulers travel. It cannot fix insufficient throughput by itself. Existing containers and construction sites suppress duplicate proposals. `studies` flags movement problems and measured cycle savings needed after a carrier departure. Road cost and speedup depend on terrain and route design.
- **Limits.** Ready means worth considering under these assumptions. Build power gives an optimistic work time. The assessment does not check terrain, choose coordinates, reserve resources, place sites, change Bee assignments or determine a season. The Scheduler can skip this report under CPU pressure or when its inputs are absent. It adds no persistent history, room scans or pathfinding.

## 1B.7f — Imperial capacity

What can I safely offer the Empress while continuing to serve my Realm? Each Queen gives a current judgment. The Empress receives a compact summary of the Queens, including those who may need assistance. All energy remains at its donor Hive.

```js
global.bombus.census.queens.E24S3.imperialCapacity
global.bombus.census.imperialCapacity.byQueen
global.bombus.census.imperialCapacity.totals
global.bombus.census.imperialCapacity.spareSpawns
global.bombus.census.imperialCapacity.review
global.bombus.census.imperialCapacity.missing
```

| Queen status | Meaning |
| --- | --- |
| `available` | The Queen can propose a new energy pledge. |
| `noSurplus` | Checks passed but there is no additional energy to offer. An idle Spawn or an existing commitment may still be usable. |
| `withheld` | A safety or funding concern prevents a new offer. |
| `review` | Outstanding pledges need reconciliation. Their balances remain on the ledger. |
| `unknown` | Evidence is incomplete or invalid. New offers and usable pledged balances are zero until reassessment. |

### How much is safe?

The Queen compares three independent limits and takes the smallest whole energy amount.

1. **Treasury.** The treasury offer already protects home obligations, current pledges and the larger of 50,000 energy or the recovery target. The imperial band caps total new and already pledged energy at 100,000. All previous safety holds still apply.
2. **Realm.** Protect essential remote repairs and rampart survival costs too. Optional remote construction stays in the investment comparison. Limit backing to accessible Storage above the floor after essential bills. Outstanding pledges have first claim on that backing.
3. **Interruption.** Keep the operational recovery target intact through the worst individual supply interruption from 1B.7c. Compare the baseline, home routes, remote rooms and Drone scenarios separately. Each minimum already accounts for pledges. Assume donated stock could come from the supply that remains accessible. The longer total harvest shutdown is a separate endurance estimate.

For example, start with 65,000 energy, 5,000 in home bills and 4,000 already pledged. The treasury ceiling is 6,000. Another 2,500 in Realm costs brings the ceiling to 3,500. If the tightest route interruption leaves only 1,200 above recovery, the Queen offers 1,200. A proposed local improvement remains optional. When available, `alternative.offerAfterCost` shows the effect of spending its base cost first, holding all other assumptions fixed.

Fragility, dependence, strained or deficit finances, exposed operations, insufficient recovery funds and serious or critical threats can suspend an otherwise positive offer. The investment decision to pause for an imperial attack or capture mission leaves imperial capacity available for that mission, subject to the same safety checks.

### Reading the Empress's summary

- `offer` is additional potential funding. `confirmedFree` is the safe portion of already pledged energy still awaiting assignment. Allocated energy stays assigned. The treasury and capacity totals describe the same stock at different stages of assessment. Never add those reports together.
- `localShortfall` measures missing energy for Realm bills and recovery before imperial claims. A Queen just below 50,000 can have zero local shortfall. The Queen's `floorGap` measures the gap to the contribution floor after bills and pledges. Her `backingGap` measures the portion of outstanding pledges without safe backing.
- `spareSpawns` lists Queens with an idle active Spawn that can pause new starts for the Workforce horizon (currently 100 ticks) without missing a replacement. An accepted start or a safety hold suppresses this signal. The 50,000 floor alone does not. No Spawn time is pledged. An actual mission must check body cost and timing.
- The Scheduler runs each Queen's `imperialCapacity` and then the Empire's `capacitySummary` when CPU permits. A skipped Queen appears as `missing` in a fresh summary. Lost donors and unknown judgments contribute zero usable funding. Their outstanding commitments remain visible for review. A skipped summary is absent. No new Memory, room scans, orders, transfers, pledge changes or seasonal decisions are introduced.

## 1B.7g — Consolidated assessment

How is the Realm doing this tick? The Queen combines her six judgments into a short report. The Empress can inspect the same report for each Queen. The original reports retain the detailed evidence.

```js
global.bombus.census.queens.E24S3.assessment
global.bombus.census.queens.E24S3.assessment.judgments
global.bombus.census.queens.E24S3.assessment.concerns
global.bombus.scheduler.tasks['E24S3/assessment']
```

The strongest known concern sets the overall condition. This initial policy keeps current risks distinct from hypothetical interruptions.

| Status | Evidence |
| --- | --- |
| `critical` | Threat severity is critical. |
| `atRisk` | The Queen is dependent or fragile, finances are strained, a serious threat exists, or current local bills and recovery have a measured shortfall. |
| `watch` | A contact warrants attention, spending exceeds income, a hypothetical disruption exposes a weakness, or imperial pledges need review. |
| `unknown` | Evidence is incomplete and no stronger concern is known. |
| `stable` | All six judgments are current and complete with no concerns above. |

Check `complete` alongside `status`. The `gaps` field identifies missing, stale, unknown and partial judgments. A confirmed danger remains visible during a history reset or loss of remote vision. The Queen can still report a measured `localShortfall` when other evidence limits the imperial judgment. A shortfall against the 50,000 contribution floor alone leaves the Realm's condition unchanged.

The `opportunity` field summarizes the best ready project. The `building` field lists rooms with observed construction progress. An empty list means no progress was reported, while null means the work report was unavailable. A stable Queen may have a worthwhile opportunity and no active construction. Seasonal interpretation belongs to 1B.8.

The Scheduler runs the assessment after imperial capacity and permits partial results when individual judgments are deferred. If the assessment itself exceeds the remaining CPU budget, it is absent for that tick. It creates no new room scans or persistent history and leaves the legacy phase, orders and spending unchanged.

## 1B.8 — Seasonal assessment

The Queen assesses her own season. The assessment is advisory while we compare it with the existing game behavior. The historical `phase` is displayed for comparison only. The Queen controls [all Spawn decisions](queen-governance.md#1c5--execution-and-feedback). Seasonal assessment issues no orders and reads no imperial mission labels.

```js
global.bombus.census.queens.E24S3.season
global.bombus.census.queens.E24S3.independence.supply.economy
global.bombus.scheduler.tasks['E24S3/season']
Memory.census.queenObject.E24S3.season
```

### Reading the assessment

- `objective` describes the accepted season. It stays with that season during a pending change or a gap in evidence.
- `current`, `since`, `previous`, `enteredBecause` and optional `enteredRoom` describe the last accepted transition. `established` records whether this Queen has demonstrated Summer or Fall.
- `proposed`, `proposedSince`, `requiredTicks`, `reason` and optional `room` describe the latest review. A null proposal means evidence was insufficient. The last supported season remains in effect. A null current season means no initial assessment has been accepted.
- `tick` gives the last review tick. The live snapshot also includes `legacyPhase` and `differs` for comparison. A Queen can report Fall while the old code reports Spring. The Census carries one compact record per Queen across ticks and runtime resets.

### From direct delivery to Storage

Independence answers whether the Colony can sustain itself. The supply report separately describes how energy moves through the Hive. The Queen uses both answers.

| `supply.economy` | What the Queen sees |
| --- | --- |
| `direct` | No Storage. Workers take energy from Harvester containers or collect drops when a container is missing. They deliver it where needed, build and upgrade. |
| `transitioning` | Storage exists, but one or both specialized routes still lack evidence. Workers can keep the Hive running during the handoff. |
| `centralized` | Collectors bring energy from a producing home source to Storage. Drones draw from that Storage to refill the Hive. Carpenters and Upgraders can also work from Storage. |

Summer starts as soon as Storage is usable, even when empty. To confirm that the new routes are working, the Queen needs one producing home source with a capable Collector and a confirmed Collector deposit into the current Storage. She also needs a capable Drone and a confirmed refill from that Storage. Production and both routes need at least 100 samples each within their existing 1,500-tick histories. A direct Worker delivery, a completed Storage site or a particular energy balance cannot prove the handoff.

A quiet refill interval can leave an established Queen without fresh route evidence. She holds her season unless stronger evidence warrants a change. Losing Storage and returning to direct delivery is positive evidence of rebuilding. A survival emergency still takes precedence.

### How the Queen chooses

1. **Winter.** A critical threat, an imminent downgrade without controller coverage or blocked Starter production in an established Realm permits an immediate change. Established Queens also watch for persistent loss of local supply without a funded Starter rebuilding it, or a shortfall for an essential replacement due within 100 ticks while finances are strained. An isolated deficit, a hypothetical interruption or a visitor alone cannot trigger Winter. A continuing serious threat delays recovery.
2. **Spring.** A Starter working to establish missing local supply provides positive startup evidence even before the economic history fills. A complete assessment can also establish dependence or a need to rebuild supply. Direct supply keeps an independent Hive in Spring.
3. **Summer.** A Queen in Spring starts Summer on the first review with usable Storage. The opening prompts a review even before economic history fills. Route confirmation matters for settling into Fall. For subsequent growth, the Architect must observe progress in the last 100 ticks on the relevant type in a room with an active construction rate. Initial indicators include a Spawn, Storage, Tower, Terminal, Factory, Lab, Power Spawn, a remote container, at least two open Extension sites or at least five open road sites. An independent Queen qualifies. A Queen already in Summer or Fall can also sustain a funded build during a deficit if the sole independence concern is recurring replacement cost and the measured local shortfall is zero.
4. **Fall.** The Queen can focus on computational efficiency when centralized supply is confirmed, the Colony is independent, economic health is `balanced` or `surplus`, and significant expansion has settled. Independence covers essential infrastructure and controller upkeep. The Queen uses observed growth as a practical indicator of development priority. She does not calculate diminishing returns on every possible project. A ready investment or routine repairs alone leave her free to pursue efficiency.

A deficit or strained economy pauses entry into Fall with `economyUnsettled` and resets confirmation. It does not by itself dislodge a Queen already in Fall. The accepted transition reason is `computationalEfficiency`. Neither current CPU cost nor bucket level determines eligibility.

The goal in Fall is to sustain production and essential services with less CPU, leaving more available to other Queens and the Empress. Possible future work includes consolidating hauling, reusing paths, evaluating Links and spacing out reviews of stable conditions. This assessment only reports the objective. It changes no staffing, routing, building or scheduling behavior.

Routine changes require current, complete evidence. Missing data preserves the last accepted season and breaks a pending transition. Confirmed emergencies and direct evidence of supply failure can still be recognized during incomplete coverage.

### Confirmation timing

| Transition | Minimum observed span |
| --- | --- |
| First supported assessment or confirmed emergency | Immediate |
| Sustained deterioration into Winter | 50 ticks |
| Leaving Winter | 250 ticks |
| Spring to Summer when Storage opens | Immediate |
| Fall to Summer or a return to rebuilding from Fall or Summer | 100 ticks |
| Summer to Fall | 250 ticks |

The Scheduler normally reviews each Queen every 25 ticks, every 50 while conserving CPU and every 100 under heavier pressure. Confirmed emergencies bypass the interval within the CPU budget. A transition occurs on the first qualifying review at or after the minimum span. A gap longer than the applicable cadence restarts confirmation. The Queen can move directly between seasons without completing a cycle.

### Future Queen projects

The current `growthEvidence` function interprets construction reports. If the Queen later manages sustained projects, active workforce expansion, accelerated controller progress or remote commissioning could also signal growth. A suspended proposal alone should never keep a Queen in Summer.

## From awareness to action

[Queen governance](queen-governance.md) documents the advisory review. The [first Bee milestone](../ROADMAP.md#the-first-bee) connects this evidence to one real Harvester replacement. The Queen remains responsible for interpreting Counselor findings.

For example, Security reports the shots drawn by a returning contact. The Queen decides whether to ask the Economist about sustainable expenditure and weighs that answer against the exposure created by withholding fire. A costly encounter alone cannot declare Winter.
