# Phase 1B — Hive awareness

A Queen should be able to explain what keeps her Hive running, what could interrupt it, and where the next unit of energy would do the most good. Her season summarizes that judgment for Kevin and the Empress.

This document defines the intended behavior. The first implementation will report observations and proposed decisions alongside the existing AI. It will leave game actions unchanged while we check the evidence.

## Who decides what

| Authority | Responsibility |
| --- | --- |
| Census | Record visible facts, assignments, ownership, observation times and missing information. Distinguish owned rooms without spawns from active Queens. |
| Queen | Govern one home room and its assigned mining operations. Assess production, staffing, maintenance, development, local danger and reserves. Choose her season, request help and offer affordable surplus. |
| Empress | Assess neighbors, diplomacy and future threats. Coordinate assistance, expansion and strategy. Allocate resources Queens have committed. |
| Counselors | Calculate forecasts and recommend actions. Explain expected benefit, cost, urgency and uncertainty to the decision maker. |

A Queen can evacuate a remote immediately and report the encounter. The Empress decides whether it signals a wider threat. An imperial warning can change the Queen's risk estimate. The Queen retains authority over her season and local response.

Each mining operation has one accountable Queen. Charge its workforce, travel, infrastructure, reservation and losses to that Hive. Flag conflicting assignments before aggregating reports. Keep a spawnless owned room visible to the Empress for recovery or settlement.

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
- Count harvested energy once. Moving energy between the ground, a container, a bee and storage changes its location. Imports and exports cross the Hive boundary and are recorded separately.
- Reconcile the change in total tracked stock against harvest, imports, spending, exports and observed losses. Keep unexplained differences visible. Loss of vision alone cannot establish a loss.
- Separate immediately spendable spawn energy from reserves that require delivery. Track whether the workforce can actually move those reserves before a deadline.
- Keep short and long trends with observation coverage. Compare windows that include normal source regeneration and hauling cycles. Establish tuning values from observations and record them with the experiment.

### Example decision

Two sources each produce 10 energy per tick. A bee carries 200 energy. A 20-tick round trip needs about 200 capacity in circulation. An 80-tick route needs 800. The starting estimates are one and four equivalent haulers.

Before recommending another bee, check whether stock accumulates at pickup, the haulers run full, and the destination accepts delivery. If haulers wait at a full destination, adding another hauler wastes energy. If the longer route improves, reassess the need when the next bee approaches retirement.

Estimate replacement lead time from queue delay, body spawn time, travel and observed variability. Compare it with remaining life. Forecast lost capacity and reevaluate the job before requesting a replacement.

## Seasons

Seasons describe the Queen's main priority. They have no required duration, sequence, controller level, staffing quota or target share of time. An established Hive can remain in Fall indefinitely.

| Season | Enter when | Evidence for leaving |
| --- | --- | --- |
| Spring | A new or effectively re-founded Hive is establishing independence. Ordinary startup needs are expected. | It can harvest, deliver, replace essential labor and protect the controller without continuing aid. |
| Summer | An independent Queen is making a significant investment in productive capacity or development. | The investment is complete, no longer worthwhile or displaced by a higher priority. |
| Fall | An established Queen can sustain obligations and has no major growth project demanding priority. Routine upgrades and repairs continue. | A worthwhile growth project becomes the priority, or a serious disruption requires recovery. |
| Winter | A credible failure threatens survival or forces emergency priorities. Examples include loss of the only viable supply chain or imminent controller downgrade without adequate coverage. | Evidence shows essential services and replacement capacity have recovered. Reassess the appropriate season directly. |

Evaluate urgent risk first, then independence, then active development. Fall is the normal steady state. A contained invader, a single deficit tick or an imperial order cannot determine a season by itself. A mature room losing visibility into one remote should retain its last supported assessment with reduced confidence unless other evidence warrants a change.

Enter emergencies promptly. Require sustained evidence for recovery and ordinary transitions. Record the previous season, current season, start tick, reason and evidence. Allow an unknown assessment while gathering information on an existing Hive. Avoid treating a Memory reset as the birth of a colony.

## Report to the Empress

Each report identifies the Queen, observation tick, season and reason, confidence, current bottleneck, projected shortfalls, assistance requested and energy available for commitment. Kevin should be able to inspect the underlying evidence.

Calculate additional surplus from usable energy after protected reserves, forecast local obligations and outstanding commitments. Deduct each obligation once. Clamp the offer at zero. If reserves or delivery capability cannot be established, withhold new offers. Summer may contribute. Fall may have nothing to spare.

An offer is available for consideration. A commitment reserves a portion of that offer for the Empire. An allocation assigns already committed energy to a mission. Physical transfer is a separate event. If local safety deteriorates, flag endangered commitments for reconciliation before reallocating them. Phase 1B reports estimates only.

## Rollout and acceptance

1. Capture a read-only inventory and explain missing observations. Identify sources by ID and associate every active route with its Queen.
2. Add measured flows, replacement forecasts and a readable report. Compare recommendations against the existing staffing policy without changing it.
3. Compute the Queen's proposed season independently. Show differences from the legacy phase and explain each transition.
4. Before enabling decisions, separate imperial mission status from season. The current Empress uses fall in the expand-to-sack workflow. The Queen also gates carpenters, scouting, capture and remote spawning on phase. Test each dependency separately so a transition to Fall cannot silently abandon productive remotes.
5. Enable one measured policy change at a time. Compare throughput, idle time, replacement gaps, CPU and recovery against the baseline. Preserve a rollback point.

### Scenarios to prove

- A new colony receiving startup assistance reports Spring. A mature colony after a Memory reset waits for evidence.
- A mature Hive can stay in Fall, enter Summer for a worthwhile expansion and return directly to Fall.
- A contained incursion leaves the season unchanged. Losing essential production triggers Winter. Restoring a mature Hive can lead directly back to Fall.
- An imperial order alone never changes the Queen's season. A remote interruption affects only the responsible Hive's accounting.
- Two routes with identical output and different travel times yield different capacity estimates. A blocked destination suppresses needless hiring.
- Moving 100 energy through three internal stores adds no income. A pledge reduces further offers exactly once. Incomplete observations cannot inflate surplus.
- Observation mode produces the same game actions as the baseline on identical fixtures. Report its CPU and Memory overhead separately.

## 1B.1 implementation and console access

Defense runs first. Imperial Census indexes spawns and bees, then invokes each Queen's shared observation method before the Empress issues orders. The Queen's action pass follows those orders. The Captain reads the swarm index. Staffing and season rules are unchanged.

Use these expressions in the Screeps console. Substitute a room from the first result for W10N10.

```js
Memory.census.empireObject.queens
global.bombus.census.tick === Game.time
global.bombus.census.hives.W10N10.home
global.bombus.census.hives.W10N10.workforce
global.bombus.census.hives.W10N10.remotes
Memory.census.empireObject.remoteConflicts
Memory.census.empireObject.failedHives
```

Treat global.bombus.census as read-only. It is rebuilt each tick and may disappear on a runtime reset. Rooms are shared by reference across Hives. Home demand is observed before delivery reservations. Existing game modules still use Memory.census.queenObject for mutable queues and strategy. A failed Hive is omitted from that tick's action pass. Its previous record is held in Memory.census.deferred for recovery.

Each remote entry contains an observation, lastSeen, assigned bee names and a conflict flag. A scouted room can have no assigned bees. Assignments come from living remote workers, miners and reservers. They establish neither profitability nor a permanent claim. A room assigned to multiple Queens or already owned by the empire is flagged for review. Conflicts do not automatically change orders. Unseen rooms have visible set to false and no live stock readings. A null lastSeen means this inventory has no recorded sighting.
