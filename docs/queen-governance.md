# Phase 1C — Queen governance and response

The [Census and Counselor reports](queen-awareness.md) describe the Realm on a particular tick. Each Queen keeps a record of her reign so her priorities can survive the daily work of the Hive.

See the [Bombus roadmap](../ROADMAP.md) for current milestones. This document describes the systems already built.

## 1C.1a — Persistent Queen governance records

Inspect the Queen of E24S3 in the Screeps console.

```js
Memory.bombusGovernance.queens.E24S3
Memory.bombusGovernance.queens.E24S3.season
global.bombus.census.queens.E24S3.season
global.bombus.scheduler.systems.governance
```

The first expression shows the full record. The live season view includes the comparison with the old spawning phase. The scheduler shows CPU use for maintaining the registry.

### What the Queen keeps

| Field | Meaning |
| --- | --- |
| `home`, `reign` | The home room and the sequence of recorded reigns there. Multiple Spawns in the same Hive share one Queen. |
| `createdAt` | First tick recorded for this reign. An established Hive may be older. |
| `lastSeen` | Last tick with a successful Queen Census. |
| `status`, `statusSince` | Current observation state and when it began. |
| `season` | The last advisory season review, including any pending change and its evidence. Null until the first review. |
| `priorities` | Advisory objectives for this reign, grouped by what the Queen needs to protect or achieve. |
| `policies` | Reserved for standing local policies. |
| `projects` | Reserved for sustained objectives. |
| `orders` | One pending local Harvester order at most, scoped to this reign. |
| `handoffs` | Active Harvester starts keyed by local source, present only while awaiting results. |
| `lastHandoff` | Last completed or interrupted handoff, including the successor and observed harvesting gap. |
| `lastRetiredOrder` | Most recent closed handoff with its source, Bee, timing and reason. |
| `decisions` | The 25 most recent distinct decisions of this reign, oldest first. |
| `dispatch` | Last alert, recovery, pledge and mission state for suppressing repeat announcements. |
| `previousReign` | The immediately preceding record, when the Empire has reclaimed this room. |

The reserved collections start empty. Nothing in them authorizes spawning, construction, defense or spending. The Empress will maintain imperial directives separately. Pledges and allocations remain in the [imperial treasury](queen-awareness.md#reading-the-virtual-treasury).

### When the Hive loses its Spawn

Suppose a Queen is in Fall when her last Spawn is destroyed. While the Empire still owns the room, her record becomes `spawnless`. When a replacement Spawn appears, the Queen resumes the same reign with her accepted season intact. A gap clears any pending seasonal transition so missing observations cannot count toward confirmation.

| Status | Treatment |
| --- | --- |
| `active` | A successful local Census makes this record available to the Queen. |
| `deferred` | Her Census failed. Keep the last successful record and retry next tick. |
| `spawnless` | The Empire still owns the room. Preserve the reign until a Spawn returns. |
| `absent` | The imperial index no longer lists the home as owned. Retain the record for inspection. The next Queen seated there starts a fresh reign, with no inherited orders or seasonal assumptions. |

Only a successful imperial index can change these states. A newly owned room receives its first record when it has a Spawn and a successful Queen Census. Loss and reacquisition between observations cannot be detected. Only the most recent predecessor is retained per home.

### Storage and compatibility

`queen.governance.js` reconciles the version 1 registry after the Census and before imperial and local actions. It uses the existing room index without extra game scans. The first run imports the advisory season from `Memory.census.queenObject[home].season`. The registry is authoritative thereafter and that older path remains a compatibility copy. The existing `phase` still controls live behavior.

The registry survives runtime reloads and replacement of the Census while Screeps Memory is retained. Clearing all Memory removes the records. Unsupported registry versions are left intact. A malformed Queen record is isolated so other Queens and existing game actions can continue.

## 1C.1b — The Queen's decision journal

Each entry preserves what the Queen knew when she made a choice. In the Screeps console, ask for the latest decision, the latest workforce decision or the preceding workforce decision.

```js
global.bombus.explain("E24S3")
global.bombus.explain("E24S3", "workforce")
global.bombus.explain("E24S3", "workforce", 1)
```

The optional offset counts back from zero within the selected category. Here is an example from a Hive recovering its energy supply.

```text
Queen of E24S3 · Reign 1 · Tick 100 · Operation
The Queen deferred a Starter to restore the Hive’s energy supply. The Hive had 199 energy for a body costing 200.
```

When the Spawn accepts the Starter, the Queen records a separate outcome. Acceptance means the game accepted the request. The Bee still needs time to emerge.

| Category | What enters the journal |
| --- | --- |
| `workforce` | Actual Spawn requests from either path, including fallback attempts, failures and waiting for enough energy to produce a Starter. |
| `harvester` | The Queen's decision about a retiring local Harvester. |
| `handoff` | A start, rejection or observed change in the successor's progress. |
| `season` | The first supported season and accepted transitions. Pending proposals stay in the season report. |
| `security` | A leading finding at the highest observed severity, including the room and projected deadline where available. A complete all-clear closes a previous warning. |
| `development` | The leading candidate, its costs, benefit and reasons to defer or investigate. Leaving the comparison does not establish completion. |
| `capacity` | The assessment of new imperial funding, with the original offer, protected floor, obligations and applicable limits. |

Workforce and handoff entries have kind `operation`. Harvester judgments have kind `decision`. The remaining categories are `advisory`. An opportunity can be ready for consideration without any spending authorization. This journal neither approves projects nor creates commitments.

### Inspect the evidence

```js
Memory.bombusGovernance.queens.E24S3.decisions.slice(-5)
global.bombus.scheduler.systems.decisions
```

The journal stores the original `tick`, `category`, `kind`, `subject`, `decision`, reason codes and selected values in `evidence`. It renders the explanation only when asked. The evidence comes from that tick's reports and results. The journal never reinterprets a historical choice using the Colony's current balances.

The Queen compares each finding to the most recent entry in its category. Repeated observations of the same subject, outcome and reasons advance `lastTick` and `count` at most once per tick. Changing energy balances alone leave the original evidence intact. A newly targeted asset or a distinct accepted Bee gets its own entry. An entry keeps its original position when repeated. The latest 25 entries survive a runtime reload and stay with their own reign.

An unknown or skipped assessment provides no new judgment. Inspect the current Census for live conditions. The journal begins recording when this module runs and does not reconstruct past events.

## 1C.1c — Dispatches from the Hive

Every 500 ticks each active Queen gives an account of her Realm. The headline pairs the accepted season with its [objective](queen-awareness.md#1b8--seasonal-assessment). For example, `Fall for 65 ticks · Computational efficiency` means the Queen can focus on maintaining output while reducing CPU costs. This is a goal, and no CPU savings are assumed. Her home name sets her reporting tick so Queens can speak at different times. Every 2,500 ticks the Imperial Court lists the observed Queens, their seasons and conditions, pledged energy, confirmed new offers and any capacity gaps.

Read a dispatch at any time in the Screeps console.

```js
bombus.report()
bombus.queen("E24S3")
bombus.decisions("E24S3", 5)
bombus.explain("E24S3", "season")
bombus.explain("E24S3", "workforce", 1)
bombus.projects("E24S3")
bombus.scheduler.systems.dispatches
```

The full dispatch opens with the season and its duration, controller level, Colony size, Realm condition and security. It covers independence, resilience, net energy after maintenance, reserves, pledges and the Queen's additional offer. A question mark means that a figure is unavailable this tick. The Queen distinguishes construction underway from opportunities still under consideration. Her final three journal entries carry their original dates and explanations. The separate journal command defaults to five entries, newest first.

Royal dispatches announce accepted seasonal changes, initial Winter, serious or critical threats, subsequent changes in severity, verified clearance, emergency recovery changes and pledge shortfalls or resolution. An existing expansion or capture order sets the initial baseline. New missions after that are announced. Events in one Realm on one tick share a message. Routine staffing stays in the journal. Future project decisions and imperial directives can join this stream when those systems begin issuing them.

### Console settings

Defaults apply without writing configuration. For shorter automatic Queen reports, run this once.

```js
Memory.bombusDispatches = {queenInterval:500, empireInterval:2500, events:true, verbosity:"brief"}
```

Set either interval to zero to silence that schedule. Set `events` to `false` to mute immediate announcements. Manual commands remain available. Use `delete Memory.bombusDispatches` to restore defaults.

The publisher runs after the Queen's journal and the imperial capacity summary. It formats text only when needed and never requests additional Counselor work. Skipped assessments remain unknown. Each reign keeps only compact alert state alongside its journal.

## 1C.2a — Queen priority framework

A priority describes a desired outcome. For example, a Queen may need to preserve production at a remote source. Spawning a replacement, reassigning a Bee or accepting a short interruption are choices for later deliberation.

| Category | Purpose |
| --- | --- |
| `survival` | Prevent loss of the Hive, controller or last viable supply. |
| `imperial` | Serve the Empress and honor existing obligations. |
| `continuity` | Keep essential operations running. |
| `stability` | Rebuild reserves and reduce exposure. |
| `development` | Expand productive capacity. |
| `prosperity` | Improve efficiency or accelerate optional work. |

The console lists active matters first, then uses the order above. Within a category, urgency, deadline, age and identifier break ties. This is the Queen's presumptive order of responsibility. A category grants no authority and display order alone cannot determine which job must start first.

```js
bombus.priorities("E24S3")
Memory.bombusGovernance.queens.E24S3.priorities
```

The list starts empty. Automatic identification begins in 1C.2b. Full dispatches can show up to three active objectives. The console command includes reasons, dates, resource tags and status.

The Queen calls `review(record, proposal, tick)` with a current, active governance record. A proposal includes an objective, a room with an optional source, asset or Bee, a category, urgency, reason codes, affected resources and an optional absolute deadline. Resource tags cover energy, Spawn time, workforce, infrastructure and time. They reserve nothing.

The objective and subject identify a concern within one reign. A later review updates the evidence and urgency while preserving the original establishment tick and active or deferred status. Satisfied and withdrawn entries are closed. The framework issues no orders, changes no treasury balances and schedules no new scans.

## 1C.2b — Identification of concerns

Once the Queen has assessed her Realm, the Scheduler can run `queen.concerns` against that tick's judgments. The Queen considers consequences for the Colony and uses no additional room scans. A quiet assessment with no opportunity returns immediately.

```js
bombus.priorities("E24S3")
bombus.census.queens.E24S3.priorityCandidates
bombus.scheduler.tasks["E24S3/concerns"]
```

The **Under consideration** section shows this tick's proposed objectives with provisional classifications, reasons, resource tags and available deadlines. The display uses the same ordering as the Queen's standing priorities. These candidates expire with the Census. Identification never activates, clears or overwrites a persistent priority. When the budget prevents review, the console says so. A partial review can still flag known danger.

| Queen judgment | What warrants consideration |
| --- | --- |
| Independence | A broken supply chain, blocked recovery, controller risk, essential repairs or a threatened replacement. Scheduling and funding warnings for the same Bee share one entry and the earliest deadline. |
| Economic health | An operating deficit, projected funding gap or shortfall in protected reserves. Multiple assessments of a reserve shortage support one objective. |
| Resilience | An exposed supply route, distribution service, Spawn or controller under interruption. |
| Threat severity | The strongest supported tactical warning in each affected room. Mere presence stays on watch. Suspected Tower draining can warrant attention before it becomes a crisis. |
| Development potential | The leading ready opportunity, expressed as the benefit to the Realm. Routine energy left on the ground and deferred construction do not qualify. |
| Imperial capacity | A verified gap in backing existing pledges. Having no additional surplus is normal. |

A replacement deadline is the latest projected start tick. A threat deadline is the earliest projected loss or breach among findings at that room's highest severity. Neither commits resources. Season alone never generates work.

## 1C.2c — Urgency and consequence

Run `bombus.priorities("E24S3")` to see the Queen's reasoning under **If delayed**. Each current candidate carries a `consequence` with an effect, a basis for the urgency judgment and relevant figures where observed. These fields belong to this tick's review. They grant no authority to act.

The Queen rates the importance of an outcome separately from how fast she must respond. For example, a replacement whose latest safe start is today remains a continuity concern with critical urgency. The start deadline already accounts for spawning and known travel time.

| Time to latest essential replacement start | Urgency |
| --- | --- |
| Due now through 25 ticks | Critical |
| 26 through 100 ticks | High |
| More than 100 ticks | Moderate |

The 25-tick response window and 100-tick planning horizon are initial policy choices in `queen.urgency.js`. A missing deadline leaves the initial assessment in place. A blocked Starter or an uncovered imminent downgrade remains critical. Supply disruption can ease to moderate if the Queen has a Starter, adequate recovery funds and a current baseline with no projected unpaid bills.

A reserve dip can ease when the economy is growing and the 100-tick projection restores the buffer without an intervening replacement gap. A negative projection shows the shortfall at that sample. A baseline funding gap gives a specific time when bills would go unpaid under current conditions. An interruption scenario remains conditional. The Queen keeps recurring energy losses separate from scheduled costs to avoid counting replacements twice.

When a known funding shortfall affects an essential Bee, the financial candidate links to that replacement through `consequence.affects`. The Queen retains the replacement timing separately from other funding deadlines. The console also shows confirmed energy gaps, net drain and projected shortfalls when available.

Security's unassisted loss or breach within 25 ticks warrants critical attention even when the situation remains local. This leaves the survival classification to the Queen's threat judgment. Optional development remains low urgency.

This pass reuses the current assessments under the Scheduler's `concerns` budget. No extra scans, forecasts or persistent history are required.

## 1C.2d.1 — Priority relationships

The Queen compares the candidates from one review of her Realm. Read the summary, detailed relationships and underlying evidence in the Screeps console.

```js
bombus.priorities("E24S3")
bombus.relationships("E24S3")
bombus.census.queens.E24S3.priorityCandidates.relationships
```

| Finding | Interpretation |
| --- | --- |
| Dependency | A specific condition must be met. A replacement may need additional funding to preserve the recovery reserve. Its funding deadline can differ from its scheduling deadline. |
| Complementary | Restoring supply can help the operating budget and reserves. Conserving Tower energy under a suspected drain can also support the budget. |
| Possible overlap | The objectives may draw on the same resources. Actual availability and competing quantities belong to 1C.2d.2. |
| Incompatible | Explicitly evacuating and expanding operations in the same room would be opposing intentions. This rule is ready for future objectives. Current observations never imply an evacuation. |
| Independent | A complete assessment reveals no links to the other candidates. Partial coverage leaves independence unconfirmed. |

For example, if replacing a Worker would leave the Hive 250 energy below its reserve target, the Queen records one funding condition for that Worker. Both the budget and reserve objectives can link to it. The gap is measured after paying for the replacement. It does not imply that the Spawn itself lacks 250 energy or that the Queen has authorized spending.

### Questions for the court

The Queen groups shared energy, workforce and Spawn needs across her Realm. Infrastructure overlap is local to each room. Deadlines constrain the use of resources. Two deadlines alone imply no conflict. Each group produces targeted questions, keeping the work proportional to the number of candidates and resource tags.

- The Economist can be asked whether the combined demands are affordable.
- Workforce can be asked whether starts fit the deadlines and available Bees can cover the duties.
- The Architect can be asked which assets are shared.
- Security can be asked whether sharing infrastructure would weaken defense.

The questions are advisory records. The Queen retains authority to commission assessments and interpret the answers. This step runs no hypothetical simulations, makes no Counselor-to-Counselor calls and never selects a response. The existing Security scenario API remains available. The review lives only in the current Census under the Scheduler's `concerns` budget.

## 1C.2d.2 — Resource contention

The Queen now commissions the questions identified above. The Scheduler admits one review per Queen with overlapping requirements when CPU permits. Each Counselor answers from the current Census and the Queen receives the results together. The review issues no orders, reserves no funds, and schedules no extra room scans or combat simulations.

```js
bombus.contention("E24S3")
bombus.census.queens.E24S3.contention
bombus.scheduler.tasks["E24S3/contention"]
```

A quiet tick needs no review. The console distinguishes this from a missing assessment or a pending review. Each answer identifies the affected objectives and describes the specific resource it evaluated. A shortfall can already exist before a new project is considered.

| Answer | Meaning |
| --- | --- |
| `covered` | The tested requirement fits the measured capacity under the stated assumptions. |
| `shortfall` | A measured requirement exceeds capacity or the forecast queue misses a deadline. |
| `atRisk` | A forecast shows pressure on protected funds or a possible loss from diverting support. |
| `shared` | Both duties involve a particular asset. The two duties may complement each other. |
| `unknown` | The current evidence leaves the question unresolved. A missing price or travel estimate never counts as zero. |

### Reading the answers

- **Economist.** The existing investment margin protects replacement bills, repairs, construction, Tower refills, remote costs, protected reserves and pledges. Only the new development estimate is subtracted. The signed stock balance exposes deficits that a zero spending allowance can hide. Energy needed for replacements due now is checked separately against Spawn and Extension energy. The Queen sees whether the estimated additional spending would cut into forecast reserves at 100, 500 or 1,500 ticks. These are sample points. Costs of unspecified actions remain open.
- **Workforce.** The existing queue provides Spawn availability, travel estimates, planned starts and latest safe starts under the one-start-per-Queen-per-tick rule. A miss describes that queue. Another ordering may still work. A separate coverage check counts current local controller, repair and emergency harvesting roles. One Starter cannot perform two simultaneous duties. This check establishes minimum coverage only. Travel, throughput and proposed reassignments may require further investigation.
- **Architect.** The Queen learns which essential repair targets are directly exposed in the Hive. A shared target alone does not imply that maintenance interferes with defense.
- **Security.** The Counselor compares existing structure forecasts with and without Tower support. The earliest demonstrated loss or breach accelerated by removing support is reported. The comparison cannot establish how many individual Tower actions are safe to divert.

For example, a Worker due now might cost 500 energy while only 200 is ready for spawning. The Economist reports a 300-energy refill need even when storage is full. The Workforce Counselor can separately establish that a Spawn is free. Later deliberation decides what the Queen should do.

## 1C.2d.3a — Protection framework

The Queen may accept limited exposure while retaining control of the Hive and a viable recovery path. Only the Empress may explicitly order the sacrifice of a Hive.

```js
bombus.protections("E24S3")
bombus.census.queens.E24S3.protections
bombus.scheduler.tasks["E24S3/protections"]
```

The Scheduler reviews safeguards after candidate identification and any resource consultation. It uses current evidence from the Queen's own Realm. Reports expire with the Census and leave governance Memory untouched.

| Strength | Safeguards | Ordinary discretion |
| --- | --- | --- |
| Inviolable | Sovereignty and viable recovery | The Queen must preserve both capabilities. |
| Protected | Essential continuity, defensive readiness, solvency and imperial fidelity | A limited risk can be acceptable. Losing a protected capability or endangering an imperial obligation requires further review. |
| Preferred | Discretionary reserve, full productivity and ongoing projects | The Queen may trade these away while honoring stronger protections. |

The 50,000-energy contribution floor is a preference for maintaining local discretion. The ability to recover has stronger protection. Spending some of the reserve can preserve that ability.

### What the Queen knows now

Each finding has a strength, a status and evidence. The framework translates current candidates and demonstrated resource pressures into preliminary warnings. High and critical candidates flag a safeguard as `atRisk`. Lesser concerns indicate `strained`. A demonstrated shortfall raises a warning even when the rest of the review is incomplete. Evidence retains the triggering objective or Counselor, reason codes and available deadlines.

A quiet tick alone leaves the status `unknown`. The `secure` status requires affirmative evidence from the domain reviews. An absent review means the inputs or CPU were unavailable. Neither outcome establishes that discretionary spending is safe.

### What a proposed action would change

The advisory function `evaluate(report, option, tick, order)` considers one projected option. Future deliberation supplies its Queen, tick, kind and impacts. For ordinary action or limited risk it must explicitly project sovereignty and recovery as `preserved` and include each other affected capability. Missing viability evidence yields `unknown`. Loss of sovereignty or recovery yields `blocked`. A protected tradeoff may be `conditional`. A finding of `allowed` applies only to the option supplied and issues no orders.

For example, sending reinforcements could temporarily expose the Hive's defenses. A Queen who retains sovereignty and a credible recovery path can accept that limited exposure. She cannot classify deliberate abandonment as ordinary risk.

### Service to the Crown and expendable Bees

Survival comes first. Imperial obligations take precedence over local continuity, defensive readiness, solvency and discretionary spending. A Queen can accept lost production, reduced defenses and use of the preferred 50,000 energy reserve to comply with a directive while preserving sovereignty and viable recovery. The ordinary contribution floor still applies to voluntary offers.

An imperial request carries strategic weight and remains negotiable. A binding directive requires a separate current order of type `directive`, with a nonempty `id` matching the option’s `directiveId`. The issuer, home, active reign and validity window follow the same checks as extraordinary orders. The option must have kind `directive` and project both inviolable capabilities as preserved. A directive endangering an existing imperial pledge returns a conditional ruling for the Empress to resolve. The treasury retains the pledge. The console preview cannot supply orders.

Individual Bees have no independent survival protection. The Queen can sacrifice any number when beneficial, including the entire workforce if a credible restart remains. Account for remaining capabilities, scarcity, replacement time and the consequences for other work. The original production cost is sunk. The caller may include a nonnegative whole `beeLosses` count and must project the resulting capability changes. The count alone never vetoes an option. For example, the following preview assumes the surviving Hive can still recover.

```js
bombus.protectionPreview("E24S3", {
    kind: "ordinary", beeLosses: 3,
    impacts: {sovereignty: "preserved", recovery: "preserved", fullProductivity: "lost"}
})
```

### Extraordinary imperial authority

A hypothetical `sacrificeHive` option requires a separate explicit `sacrificeHive` order issued by the Empress for that home room and the current active reign. The framework requires an active order with `issuedAt <= tick < expiresAt`. The expiry tick is exclusive. A prior reign, general war directive, legacy order, emergency flag or embedded permission cannot satisfy this check.

This is an advisory contract for the future imperial directive system. The live loop supplies no sacrifice orders. A future caller must obtain the order from the authoritative imperial record. The evaluator checks the supplied fields and cannot establish provenance itself. Issuing and executing extraordinary directives remain outside this phase.

## 1C.2d.3b — Sovereignty and recovery

```js
bombus.protections("E24S3")
bombus.census.queens.E24S3.protections.findings.sovereignty
bombus.census.queens.E24S3.protections.findings.recovery
```

**Sovereignty** covers controller ownership, time to the next downgrade, upgrade restrictions, capable local Bees and operational Spawns. An approaching downgrade uses Workforce's existing planning horizon. A downgrade at a higher controller level threatens capacity. Losing the final level threatens ownership. The Queen flags observed controller attacks and distinguishes threats to the last active Spawn from threats to redundant capacity. If every operational Spawn is threatened, both safeguards are at risk. Multiple warnings for one Spawn count once, and separate attack scenarios never establish a combined destruction deadline. A busy Spawn still counts as operational. Only the home room's current threat evidence contributes to this assessment.

If the Empire still owns a room after the last Spawn disappears, its Queen has no active Census. The console reports the Imperial Census observation and leaves the ability of surviving builders to restore a Spawn unresolved.

**Recovery** compares live production with the ability to start over after losing the working Bees. The Queen checks observed delivery from a home source, active Starters, accessible recovery funds, the energy already in Spawns and Extensions, and the earliest available operational Spawn. Storage requires a working distribution path. A Starter already in production uses its remaining time. Accepted spawn intents reduce ready energy and occupy their own Spawn for the actual body's production time. Failed attempts consume neither.

For a fresh Starter the Queen uses the live level-one body recipe. At 200 ready energy with a free Spawn, the current three-part Starter can finish in nine ticks. If all local sources are empty for 40 ticks, the earliest possible harvest is at least 40 ticks away. This lower bound excludes movement, harvesting time, refilling and controller work. A funded restart cannot prove that a Bee will reach a target in time.

The `restart` field distinguishes `funded`, `inProgress`, `waitingForSpawn`, `needsRefill`, `blocked` and `unknown`. A proven supply chain can help a Hive with insufficient ready energy today. A full restart assessment requires a demonstrated local delivery route, enough accessible reserve, a timely Starter and secure sovereignty. Missing evidence cannot certify either safeguard. The review reuses the existing protections CPU budget and does not change spawning, issue orders or write a second history.

## 1C.2d.3c — Essential continuity

The Queen asks which services must keep running and which can pause while the Colony meets its obligations. Inspect the current findings and individual interruption tests.

```js
bombus.protections("E24S3")
bombus.census.queens.E24S3.protections.findings.continuity
bombus.census.queens.E24S3.protections.findings.continuity.details.interruptions
```

The review checks local production and delivery, controller coverage, essential replacements and maintenance of critical structures. A working Starter can provide temporary cover. An urgent repair with no assigned repairer, an uncovered imminent downgrade or a present inability to fund essential work puts continuity at risk.

The Queen reuses her resilience assessment for the Workforce planning horizon, normally 100 ticks. Each test pauses one home route, one remote operation, one Drone, one Spawn or one controller-capable Bee. Tests are independent. Two tolerable pauses can still be dangerous together.

| Interruption finding | Interpretation |
| --- | --- |
| `essential` | A pause would create or advance a funding gap, cause a missed replacement start or expose an impending controller downgrade. |
| `conditional` | A pause relies on reserves, restoration of the last route, resuming before downgrade, deferring a Scout replacement or operating without a backup Spawn. |
| `tolerable` | Current evidence supports the tested interruption for the stated window. |
| `unknown` | An existing failure or insufficient evidence prevents attributing the outcome to this interruption. |

The `limit` field gives a tick offset to the event named by the reason. A gap at +81 means funds first run short on tick 81 of the simulation. The test keeps imperial pledges unavailable and counts only accessible energy. When the normal forecast fails, the Queen can test deferring Scout replacement. She retains remote staff and other obligations in that comparison. A conditional result never cancels an order.

Temporary cover for a late Harvester requires a tolerable outage on its assigned source. An Upgrader needs another controller-capable Bee and a Drone needs a working backup. This can ease a scheduling warning while a separate funding gap still stands. Missing current forecasts or an accepted Spawn intent with an outdated queue suppress the interruption estimates. Known service failures remain visible.

The review runs within the protections CPU budget, adds no room scans or persistent records and has no execution authority.

## 1C.2d.3d — Defensive readiness

The Queen compares Security's current threat judgment, local defenses, Tower endurance, observed engagement costs and independent combat forecasts. Inspect the Realm summary or an individual room.

```js
bombus.protections("E24S3")
bombus.census.queens.E24S3.protections.findings.security
bombus.census.queens.E24S3.protections.findings.security.details.rooms.E24S3
```

The Queen makes two separate advisory judgments per room.

- `protectResponse` means that a credible tactical warning, an armed contact or a projected breach or loss calls for preserving a defensive response. The earliest event shows the unassisted timing and the supported timing where available. A missing support calculation is distinct from support preventing the event throughout the forecast.
- `reviewFire` flags expenditure associated with suspected Tower draining. The report retains confidence, repeat visits, energy fired, any measured hit loss across the last return and the supported focus-fire outcome. Historical evidence alone can trigger this review even after the contact leaves. It cannot establish hostile intent or prove that shots were wasted.

Both judgments may apply at once. A returning tank can draw fire while another contact threatens the Spawn. An unarmed passing Scout by itself triggers neither. A remote room receives credit only for its own defensive capabilities. Unknown visibility prevents a Realm-wide all-clear.

### Ammunition and economic pressure

Full volleys measure how long **every currently ready Tower** can act once per tick without deliveries. The final Tower can last longer. An unavailable Hive Tower or a battery with only one full volley left warrants attention even in peace. A young Hive with no demonstrated response capacity has unknown readiness in peace.

Under pressure with contacts present, the Queen tests continuous use through Security's current forecast horizon, normally 25 ticks. Each Tower pays from its own store. For example, two ready Towers holding 19 and 600 energy need a further 231 energy at the first Tower to sustain 25 volleys at 10 energy per action. The first refill is due after one tick. For the Hive, the Queen compares this demand with movable energy. A stock gap shows exposure under that scenario. Even sufficient stock cannot establish timely delivery. This calculation leaves the treasury unchanged.

Room-wide observed expenditure and the cost of repeated shots at a particular contact overlap. They are displayed separately and never added together. A strained economy or deficit increases concern about suspected draining. The review uses the existing protections budget without new scans, combat simulations or persistent history. Existing Tower behavior is unchanged. No finding authorizes a target, orders a ceasefire or promises spare Tower actions.

## 1C.2d.3e — Solvency and imperial commitments

The Queen reviews three questions in `bombus.protections("E24S3")`. The underlying figures are in `bombus.census.queens.E24S3.protections.findings`.

| Finding | What the Queen checks |
| --- | --- |
| `solvency` | Can the Realm pay its bills, honor outstanding promises and retain recovery energy? A negative margin or an unpaid deadline puts solvency at risk. A recurring deficit or a projected draw on recovery calls for attention even when current funds suffice. |
| `imperialFidelity` | Do existing pledges still have backing under imperial policy? Allocated and unallocated amounts together make up the outstanding balance. Spent and released amounts leave it. An expired balance stays held for review. A backing gap puts the pledge at risk. |
| `discretionaryReserve` | How much remains after Realm bills and pledges compared with the greater of 50,000 and the recovery target? A gap here alone indicates a strained preference. |

Eligible energy includes immediately usable Spawn and Extension energy plus accessible Storage and Container energy. Only movable energy can fund a transfer. Bills include the 1,500-tick replacement budget, Hive construction, repairs and Tower refills, remote construction and repairs, and urgent Rampart survival work. The Queen subtracts those bills, outstanding pledges and recovery once to calculate her signed margin.

For example, a Queen with 30,000 eligible energy, 5,000 in bills, a 200 recovery target and no pledges has a margin of 24,800. She can consider local work even though she has nothing to offer the Empress. With 65,000 eligible, the same bills and a 4,000 pledge, her margin is 55,800. Ordinary new spending above 6,000 would undermine the pledge's backing under the contribution floor. The Queen flags that tradeoff for review.

The advisory local ceiling also respects movable funds, the baseline forecast minimum and the projected margins at 100, 500 and 1,500 ticks. An intervening replacement already projected to draw on recovery reduces the ceiling to zero. A proposed project's extra cost stays in the contention report. The imperial offer uses its own interruption and readiness checks. **The two ceilings draw on the same energy and cannot be added together.**

Missing forecasts, an invalid ledger or a pending Spawn cost prevent a positive local quote. A question mark means the figure is unverified. The review reads existing reports during the Queen's scheduled assessment. It changes no spending, orders or ledger records.

## 1C.2d.3f — Emergency exceptions

The Queen may temporarily expose a protected interest to save the Hive. The exception applies to one projected response in one Realm on the current tick. It grants no continuing authority. Inspect possible causes in `bombus.protections("E24S3")` or `bombus.census.queens.E24S3.protections.emergencies`.

A current assessment of an owned Hive with an operational Spawn can open a review when all operational Spawns are threatened, a controller is attacked or within reach, the last controller level is in danger, or local supply, distribution or the ability to refill for a restart has failed. A remote incident, low reserves, Winter, a war order or an urgent priority alone cannot open one. An empty list means no grounds were established. Evidence may be incomplete.

### A last Spawn under attack

Suppose Security forecasts the loss of the only working Spawn in six ticks. The Queen expects a response to preserve it in five. Future deliberation compares alternatives and supplies the following projection to `queen.protections.evaluate`.

```js
const option = {
    queen: report.queen, tick: report.tick, kind: 'emergency',
    impacts: {sovereignty: 'preserved', recovery: 'preserved', imperialFidelity: 'exposed'},
    emergency: {
        reason: 'lastOperationalSpawnThreatened',
        withoutResponse: 'lost', effectiveIn: 5, saferAlternative: false,
        pledgedEnergy: 6000
    }
};
const ruling = evaluate(report, option, report.tick);
```

The evaluator matches the cause to the Queen's report. The projection must establish that the capability identified by that cause would be lost without intervention and that no safer effective alternative exists. Supply `lossIn` when the report has no deadline. The earlier of the reported and projected deadlines applies. Independent attacks on several Spawns do not establish a simultaneous loss deadline.

The response must preserve sovereignty and recovery. Deliberately losing either still requires the separate imperial sacrifice process. An outright loss of another protected interest remains conditional. Missing evidence yields no approval.

For an exposed imperial pledge, the Queen requires a known current balance and a positive whole amount within it. With 25,000 outstanding and 20,000 allocated, exposing 6,000 puts at least 1,000 of allocated projects at risk. The ruling records that minimum and flags the promises for review. All 25,000 remain on the ledger. The exception neither selects projects nor releases energy.

The scheduled review identifies possible causes from existing assessments. The option evaluator runs only when called. Future deliberation must supply credible forecasts and compare responses. No live actions, messages to the Empress or persistent exceptions are created.

## 1C.2d.3g — Protection reporting

Full Dispatches from the Hive now summarize current safeguards on the existing schedule. The brief dispatch and Imperial Court schedule are unchanged. The summary groups risks, strains and unverified core safeguards. Unassessed preferences remain visible in the full report. If the Scheduler skipped a review, the Queen omits the summary and the inspection commands report that current evidence is unavailable.

```js
bombus.protections("E24S3", "summary")
bombus.protections("E24S3", "imperialFidelity")
bombus.protections("E24S3")
```

Use a finding key to inspect one rule, its current evidence, associated objectives and deadlines. The full report covers all nine findings. A warning describes conditions now. An emergency review identifies a potential reason to make an exception. Neither is a ruling on a specific response.

### Preview a decision

```js
bombus.protectionPreview("E24S3", {
    kind: "limitedRisk",
    impacts: {
        sovereignty: "preserved",
        recovery: "preserved",
        imperialFidelity: "exposed"
    }
})
```

The Queen returns `conditional` because ordinary limited risk cannot expose a pledge without further review. Compare the current finding with the projected impact shown alongside it. A projection is an assumption supplied by the caller. The preview does not simulate the action or verify omitted impacts.

The console defaults to the named Queen and current tick. Explicitly supplied values must match. Pass the emergency example above as the second argument to see the cause, response window and ruling when matching evidence exists. An allowed emergency exception shows its duration and any pledge exposure. The console supplies no imperial order, so a sacrifice preview remains blocked.

Previews use the same evaluator as future deliberation. They issue no actions, change no balances and leave no ruling in the next dispatch or governance Memory.

## 1C.2d.4a — Deliberation framework

Each Queen opens a working review after protections, subject to the Scheduler's CPU budget. Inspect the review in the Screeps console.

```js
bombus.deliberation("E24S3")
bombus.census.queens.E24S3.deliberation
bombus.scheduler.tasks["E24S3/deliberation"]
```

The current candidates and protection review must belong to the same Queen, tick and active reign. A skipped review leaves no current deliberation. A complete assessment without candidates produces an empty review. A partial assessment keeps known concerns visible and marks the limits of the evidence. A quiet Queen may keep accumulating energy. A large balance alone creates no objective.

Each item links to its candidate by ID and shows its existing active or deferred standing, if any. A missing candidate never closes a standing priority. The item starts with `recommendation: null`, displayed as **Awaiting judgment**. Later stages will supply recommendations through `queen.deliberation.recommend`. All require reasons. Only a conditional judgment carries explicit conditions.

| Recommendation | Meaning |
| --- | --- |
| `pursue` | Seek this outcome. Execution and resource reservations remain separate. |
| `conditional` | Seek this outcome once specific requirements are met. |
| `defer` | Postpone the objective in favor of other needs. |
| `monitor` | Deliberately keep the concern under observation. |

An item's `questions` array contains zero-based indexes into the review's shared questions. The console numbers them from one. Each open question references the original contention request. Missing, stale, incomplete or mismatched answers leave the question open. Known shortfalls remain in the Counselor's answer even when some costs are still unknown. No additional consultations run here.

### Imperial authority

The framework defines the future response choices for a **request** (accept, partially fulfill, delay or decline) and a **directive** (comply, raise concerns or report a conflict with protections). A directive is binding within governing protections. The separate explicit sacrifice order remains the only authority for deliberate Hive sacrifice. Commitments remain treasury records. The live loop supplies no imperial messages and never reinterprets legacy orders.

The working review expires with the Census. It neither selects responses automatically nor changes Memory, projects, priorities or live actions.

## 1C.2d.4b — Feasibility assessment

The Queen now tests one response to each current concern using existing evidence. Inspect the status, reason and supporting figures in the console. Timing figures are offsets in ticks. Costs, refills and funding gaps are energy.

```js
bombus.deliberation("E24S3")
bombus.census.queens.E24S3.deliberation.items.map(i => [i.id, i.feasibility])
```

| Finding | Meaning |
| --- | --- |
| `ready` | The Queen has evidence that the indicated response can begin now or is already supporting the objective. |
| `needsPreparation` | A known prerequisite remains, such as a refill, crew assignment or funding gap. Its timely completion may still need investigation. |
| `blocked` | A demonstrated constraint rules out the tested response under present conditions. Another response or queue order could still work. |
| `unknown` | The response is unspecified or the Queen lacks evidence to assess it. |

### What the Queen checks

- **Local supply.** Check existing Starters, accepted starts, refill access, Spawn availability and source regeneration. An accepted Starter needs time to finish.
- **Essential replacement.** Match the individual Bee in Workforce's queue. Compare body capacity, earliest start, latest safe start, known travel and energy ready after accepted starts. A 500-energy replacement with 200 ready needs a 300-energy refill. If its last safe start is this tick, that refill would be too late for this schedule.
- **Controller and repairs.** Check the controller access window, assigned service coverage and movable energy. These establish basic capacity. Travel time and completion remain separate questions.
- **Continuity.** A matching essential interruption identifies where backup is needed. A hypothetical outage alone supplies no specific improvement plan.
- **Defense.** Check only the affected room. A ready Tower establishes immediate response capacity. Security's forecasts still determine how long it can fire and whether the asset could survive. Suspected draining alone supplies no firing requirement.
- **Finances.** Separate a recurring deficit, a timed shortage, a recovering buffer and an imperial backing gap. A projected recovery can occur without new expenditure.
- **Development.** Match the current project, room and source. Require a price, a builder estimate and sufficient local spending capacity. The spending ceiling already accounts for obligations. A ready project still needs a worthwhile benefit before the Queen chooses to spend.

The check runs within the existing deliberation budget. It adds no room scans or simulations. Each response is tested individually, so two ready objectives may still compete for the same Bee, Spawn or energy. Open questions about shared demands remain visible. Recommendations stay empty until later deliberation stages.

## 1C.2d.4c — Dependencies and complementary objectives

The Queen connects the current review's findings after checking individual responses. Inspect these connections alongside feasibility in the console.

```js
bombus.deliberation("E24S3")
bombus.census.queens.E24S3.deliberation.dependencies
bombus.census.queens.E24S3.deliberation.items.map(i => [i.id, i.readiness, i.supports])
```

### One replacement, one funding condition

A Worker can have 500 energy ready at the Spawn while replacing her would leave the Queen 250 energy below her protected reserve. The response is physically ready. Preserving the reserve still requires preparation. The Queen keeps the latest start tick and the funding deadline separate.

- `feasibility` retains the isolated assessment. `readiness` also considers known prerequisites. An unmet funding condition changes a ready response to `needsPreparation`. Missing gap or timing evidence leaves the condition `unknown`. A demonstrated blocker such as a missed start remains visible.
- `requires` points to the replacement's funding condition. Budget and reserve concerns that identified the same Bee refer to it through `relatedConditions`. Both arrays use zero-based indexes into `dependencies`. The console labels these D1, D2 and so on within each review.
- The gap already accounts for the replacement. Never add it to the body cost or count it again for each related concern. Neither financial objective has to be completed in full before the specific gap can be addressed.

### One response, several possible benefits

Restoring local supply may support operating income, replenish reserves and improve backing for an existing imperial pledge with a verified gap. The Queen lists these direct benefits under `supports`. Each beneficiary's `supportedBy` shows the potential source and its current readiness. A blocked source remains visible for planning.

Potential benefits have no assigned energy value. They leave the beneficiary's own readiness, open questions and outstanding balances unchanged. For example, conserving Tower energy may help the operating budget. The Queen cannot infer that this alone will restore her reserves or that reducing Tower fire is safe.

The Queen follows existing links within the scheduled review, without comparing every pair of candidates. This stage issues no recommendations or actions.

## 1C.2d.4d.1 — Competition identification

The Queen checks explicit opposing intentions and the current Counselor answers for each resource group. Inspect the findings on demand.

```js
bombus.competition("E24S3")
bombus.deliberation("E24S3")
bombus.census.queens.E24S3.deliberation.competition
```

| Finding | What the evidence establishes |
| --- | --- |
| `confirmed` | The tested demands interfere, or the intentions directly oppose one another. |
| `pressure` | A shortage, deadline miss or diversion risk exists. The cause may predate these objectives. |
| `shared` | Duties use a common asset. They may help each other. |
| `covered` | The measured capacity covers the tested demands under the Counselor's assumptions. |
| `unknown` | Evidence is missing, incomplete, stale or outside this review. |

For example, a single Starter cannot cover two simultaneous duties. Two replacement Bees due now compete for the Queen's single start even with multiple Spawns. If each body costs 300 energy and 500 is ready, they also compete for energy. Two findings describe separate constraints on the same jobs. They add no new cost. A known start occupying a Spawn through another Bee's deadline establishes interference in that queue. A late replacement alone establishes only pressure. Another schedule may still succeed.

Each item’s `competition` indexes the review’s findings. A finding names the affected objectives and refers to the original question by zero-based `request` index. Directly opposed intentions have no Counselor request. A shared repair target and a possible loss from diverting Towers can produce different findings for the same group. Unanswered questions remain open.

This stage runs inside scheduled deliberation, with no additional scans or Counselor calls. It selects no winner, reserves no resources, and orders no Bee sacrifices.

## 1C.2d.4d.2 — Authority and precedence

Only confirmed conflicts receive a provisional comparison. Inspect each objective's authority, the evidence for it and the readiness of its proposed response.

```js
bombus.competition("E24S3")
bombus.census.queens.E24S3.deliberation.competition.filter(g => g.precedence)
```

The Queen considers survival first. A current home emergency can elevate the directly related supply, controller or defense objective for comparison. For example, if the only Starter is needed for both routine harvesting and preventing controller loss, the controller leads. If restoring supply is also necessary for recovery, both survival duties remain tied. This comparison grants no emergency exception.

After survival, current directives and outstanding imperial pledges precede negotiable imperial requests. Requests generally precede local continuity, stability, development and prosperity, in that order. A request confers no power to override safeguards. A pledge requires an outstanding balance in this Queen's protection review. A candidate's imperial label alone cannot establish authority.

| Result | Meaning |
| --- | --- |
| `preferred` | One responsibility leads. A blocked response still needs another solution. |
| `tied` | The leading objectives have equal authority. Timing and consequences remain open. |
| `refer` | Competing binding imperial duties need a decision from the Empress. No message is sent and no pledge is released. |
| `unknown` | Missing authority evidence prevents a preference. A known survival concern retains priority. |

Each finding's `precedence.leading` holds candidate IDs. Affected items carry `authority` separately from their original category. The Queen does not break ties by list position, Bee identity, urgency or cost. Neither scheduling nor a final recommendation follows from precedence alone.

For future integration, `queen.deliberation.open(q, tick, record, messages)` accepts an optional array from a separate imperial source. A request or directive must have a nonempty ID, match the exact candidate through `objectiveId`, and pass the same issuer, active status, home, reign and validity checks as other imperial orders. The caller is responsible for provenance. A directive supersedes a request for the same objective. Sacrifice orders remain exclusively in the separate protection evaluator. Live play currently supplies no messages.

## 1C.2d.4d.3 — Temporal flexibility

The Queen compares the timing of competing work separately from its authority. Inspect the original queue and the tested orders in the console.

```js
bombus.deliberation("E24S3")
bombus.competition("E24S3")
bombus.census.queens.E24S3.deliberation.competition.filter(g => g.timing)
```

For a replacement, **slack** is Workforce's latest start minus the planned start. Both are offsets in ticks. Zero meets the deadline exactly. Negative slack shows how late the existing queue would be. Workforce has already deducted spawning and estimated travel. Travel is an optimistic lower bound, so a fitting plan still carries uncertainty. The Queen keeps funding deadlines separate. A projected breach or controller downgrade supplies an event time alone. Without a response duration the Queen cannot say how long she can safely wait.

For example, assume the Defender takes 30 ticks to spawn and must start by +25. The Harvester takes 15 and must start by +5. Starting the Defender first puts the Harvester 25 ticks late. Starting the Harvester now leaves the Defender 10 ticks of slack at +15. Defense retains precedence.

| Group timing | Meaning |
| --- | --- |
| `sequence` | One tested order fits. The report shows the proposed starts. |
| `flexible` | Both tested orders meet the deadlines. |
| `conflict` | The tested orders miss a deadline, both jobs need the same energy now, or the intentions directly oppose each other. |
| `unknown` | Missing travel, schedule evidence or duty durations prevent a supported conclusion. |

For a pair of named replacements the Queen checks both orders, including when the current queue already fits. For larger groups she compares the existing order with the earliest required Spawn completion first, testing at most two distinct orders. A failed comparison leaves other alternatives open. Each job keeps its assigned Spawn so its travel estimate remains applicable. Unrelated jobs retain their scheduled slots. A busy Spawn, a start accepted this tick and the one-start-per-Queen limit all constrain timing.

The review uses the existing deliberation budget and creates no new queue in Memory. Timing does not guarantee energy, override prerequisites, select a recommendation or issue a Spawn intent.

## 1C.2d.4d.4 — Consequence and recoverability

The Queen asks what the Realm risks losing if an objective slips and what restoring that capability would require. Inspect an individual exposure in the deliberation report and compare confirmed conflicts in the competition report.

```js
bombus.deliberation("E24S3")
bombus.competition("E24S3")
bombus.census.queens.E24S3.deliberation.items.map(i => [i.id, i.consequence])
```

The original urgency finding stays with the candidate. The working review adds a separate consequence with an effect, severity, recoverability, reason and supporting facts. The Queen compares survival risks first, followed by essential service loss, disruption and delayed opportunity. When severity is equal, she considers the effort needed to recover.

| Recoverability | Interpretation |
| --- | --- |
| `covered` | Another service or backup can absorb the interruption within the modeled window. |
| `temporary` | An opportunity can wait or the current forecast shows the buffer rebuilding. |
| `requiresWork` | Local effort, replenishment or replacement is needed. |
| `externalHelp` | The threatened loss would exceed demonstrated independent recovery, such as losing ownership or the only operational Spawn. |
| `unknown` | The current evidence cannot establish a recovery path. |

### When a Bee can be sacrificed

For a named replacement, the Queen records remaining lifetime, estimated replacement energy, minimum spawn and travel time and any scheduled lateness. The replacement estimate describes future expenditure. It adds no second charge to the budget. The original Bee's price carries no independent weight.

Suppose a Miner has 13 ticks to live and the proposed start makes her replacement nine ticks late. Temporary cover must extend through tick +22. A different Harvester currently mining the same source who lives beyond the handoff can preserve some production. This does not guarantee full throughput. A distant Bee, an inactive body or stale observations provide no such assurance.

The Queen checks the delay of each late job in each tested order. A negative slack value describes projected lateness. It does not establish an outage of that duration. Timing and coverage depend on the existing optimistic travel estimates. The review never adds mutually exclusive losses together.

### Comparing losses

On a confirmed conflict, `group.consequence` reports `greaterLoss`, `tied`, `unknown` or `avoidable`. Its `leading` IDs identify objectives with the greatest demonstrated exposure. A fitting Spawn order makes the scheduling loss avoidable while separate energy conflicts may remain. Unknown evidence cannot establish that sacrificing a service is cheap.

A controller downgrade above level one can require rebuilding progress. Losing level one threatens ownership. A remote asset warning cannot inherit a home Spawn loss. A projected budget recovery carries different consequences from a missed payment. These findings inform later judgment and never change authority, issue instructions, release pledges or schedule sacrifices.

## 1C.2d.4d.5 — Strategic benefit

The Queen describes the capability each response could preserve, restore or improve. Inspect the benefit alongside the consequences of delay, readiness and authority.

```js
bombus.deliberation("E24S3")
bombus.competition("E24S3")
bombus.census.queens.E24S3.deliberation.items.map(i => [i.id, i.benefit])
```

### Evidence for an individual response

- **Production.** For a sole Harvester on a local route with an open destination, use the smaller observed rate of mining and delivery in each window. The recent window needs 100 ticks. The longer window uses up to 1,500 ticks, with at least 300 ticks of production and route history and two trips. These rates describe throughput worth preserving. They cannot establish incremental profit. Shared sources receive no whole-route credit for one Bee.
- **Transportation.** Use Workforce's assessment for the specific departing carrier. If existing capacity can absorb that retirement, replacing the Bee offers less transport benefit than maintaining a service that would otherwise fall short. The Architect's cycle reduction measures the time a route would need to save to handle that departure. Road savings remain unverified.
- **Infrastructure.** Match the current ready project by room, source, type and benefit. Record gross capacity, construction cost, minimum work time and baseline decay upkeep. The existing investment horizon spreads construction energy over 1,500 ticks and adds upkeep. For example, a 5,000-energy Container with 0.1 energy/tick upkeep needs about 3.43 energy/tick in gross value to break even over that operating period. A pickup buffer does not guarantee greater deliveries. Payback remains unknown without an incremental return estimate.
- **Defense.** Use the affected room's earliest event and compare the unassisted and supported projections when both are modeled. Delaying a loss by five ticks differs from preventing it throughout the forecast. Neither outcome guarantees long-term safety.
- **Economic stability and imperial service.** A deficit or pledge gap describes what must be restored. Direct complementary objectives appear under `alsoSupports`. Their count does not multiply the value of a single response or make future income spendable.

### Comparing confirmed conflicts

The Queen records `greaterBenefit` when comparable evidence supports a preference. For production, the leading route must match the highest throughput in both windows. Conflicting trends yield `unknown`. Equal evidence can yield `tied`. Unlike benefits such as extra Storage capacity and defensive time remain `incomparable`. A tested order that meets both start deadlines yields `compatible` for that scheduling conflict.

These comparisons leave authority, readiness, consequences and final recommendations separate. They use current reports within the existing deliberation budget. No new scans, forecasts, reservations or orders are issued.

## 1C.2d.4d.6 — Resource preservation

The Queen considers keeping energy available on every deliberation, including quiet ticks. A single development proposal competes with saving even when no other project wants the same energy. See `bombus.deliberation("E24S3")` for the treasury position and each comparison.

- **Retain** favors flexibility even above the preferred reserve. Financial strain, unsettled pledges, serious threats and imperial campaign holds strengthen the case for saving.
- **Review** invites comparison with productive use when Storage is full or under pressure and funding is sound. It grants no authority to spend. For pressure, both recent and longer home stock trends must be positive. Would the slower increase fill today's free space within 1,500 ticks if all growth went to Storage? Home stock includes other stores, so this is only a scenario. A missing building is distinct from full Storage.
- **Unknown** leaves incomplete evidence unresolved. An unpriced proposal receives no savings estimate. A verified zero energy cost is neutral on energy alone.
- **Duty** keeps binding imperial directions separate from voluntary savings. Requests remain negotiable. Routine operations and survival stay outside the discretionary comparison. Their budgeted costs remain in the existing forecasts.

Each priced option starts from the same balance after Realm bills and pledges. Spending 8,000 from 55,000 leaves 47,000, a 3,000 gap against a preferred reserve of 50,000. That preference includes recovery and can rise with it. The local spending limit separately accounts for forecast obligations, mobility and pledge backing. A matching imperial capacity estimate shows how much potential new support saving preserves. This amount overlaps the energy kept.

These findings use existing reports during deliberation. They create no standing priorities, reservations, recommendations or orders. Combined spending comes later.

## 1C.2d.4d.7 — Confidence and uncertainty

The Queen asks how well the evidence supports each claim. See `bombus.deliberation("E24S3")` for individual objectives and `bombus.competition("E24S3")` for comparisons. Each confidence entry qualifies the finding beside it. For instance, a supported readiness finding can establish that a response is blocked.

| Evidence | Meaning |
| --- | --- |
| Observed | Current measurements or eligible historical samples, such as delivered energy on a sole Harvester's route. |
| Supported | Established by the available facts or a verified rule, such as an active directive or a known project cost. |
| Modeled | Depends on estimates, assumptions or a tested arrangement, such as a replacement queue or projected Tower support. |
| Limited | There is a signal or a service to protect, but the magnitude or the interference remains unproven. |
| Unknown | The required evidence is missing or insufficient. |
| Conflicting | Recent and longer production windows favor different routes. Each observation can still be valid. |
| Incomparable | The benefits lack a common measure. This does not establish equal value. |

Coverage describes scope. A partial report can establish that a single Starter cannot serve two duties while leaving a third duty unassessed. Even complete candidate coverage can leave individual questions open. An absent field means the claim was outside this assessment.

Travel estimates are lower bounds. A scheduled event alone cannot establish safe delay. Storage fill time is a scenario. Project capacity can be modeled while payback and extra deliveries remain unknown. Suspected Tower draining leaves hostile intent unknown even when the Queen has evidence of expenditure.

These labels carry no numerical weight. They qualify existing findings for later comparison, preserve the original authority and protection judgments, and expire with the review. The Queen uses the already verified answers and performs no additional room scans or Counselor inquiries.

## 1C.2d.4d.8 — Comparative judgment

For each confirmed conflict the Queen records a judgment about that particular resource or opposing intention. Shared use, pressure, covered demands and unanswered questions alone produce no judgment. Inspect the result alongside the evidence.

```js
bombus.competition("E24S3")
bombus.census.queens.E24S3.deliberation.competition
    .filter(g => g.judgment).map(g => [g.resource, g.judgment])
```

| Judgment | Interpretation |
| --- | --- |
| `compatible` | A tested Spawn order fits the deadlines. Other constraints remain open. |
| `preferred` | One objective leads. Its proposed response can still be blocked or require preparation. |
| `retain` | Every competing option is discretionary and the evidence favors saving against each one. |
| `tied` | The named leaders remain equally supported on the available comparable measures. |
| `unresolved` | Evidence required to distinguish the options is missing, conflicting or incomparable. |
| `refer` | Competing binding imperial duties remain for the Empress to reconcile. This sends no message. |

### How the Queen chooses

1. Look for a tested schedule that satisfies everyone. A Harvester can start before a Defender while defense retains precedence. Even two imperial duties may fit the same Spawn schedule.
2. For remaining conflicts use the established authority order. Survival comes first, then binding imperial duties, negotiable requests and local responsibilities. Keep unverified authority unresolved unless survival already leads. Saving can take precedence over entirely discretionary choices, including requests. A binding duty cannot be displaced by stockpiling.
3. Among equally authoritative objectives compare the severity of loss and then the difficulty of recovery. Preserve the service facing greater loss even if the current response is blocked. Stop if a proposed delay outlasts the modeled backup. A Bee's original cost cannot break a tie.
4. When losses are equal, require sufficient timing evidence and compare strategic benefits among the remaining peers. An unrelated lower responsibility cannot decide their comparison. Equal throughput in both windows leaves a tie. Opposing trends leave the choice unresolved.

Each judgment gives its decisive `basis`, `reason` and `leading` IDs. A referral names the obligations concerned. A preference also records `readiness` for the current response. The broader comparisons remain available for inspection even when only a subset reached the deciding step.

This review reuses the current deliberation evidence. It neither combines resource budgets nor creates recommendations, schedules, reservations, exceptions or orders. One pair of Bees can have separate Spawn and energy judgments.

## 1C.2d.4d.9 — Comparative judgment explanations

Run `bombus.competition("E24S3")` to hear the Queen explain each confirmed conflict. The report gives the deciding reason, the tradeoff or remaining uncertainty, and a specific change that would warrant another look. The comparison uses only information from the current review. When an earlier criterion narrowed the field, `group.judgmentPeers` identifies the objectives that reached the deciding step.

For example, a Courier may have no demonstrated backup while a Miner has temporary cover. If the tested Courier-first order delays the Miner by nine ticks, the Queen reports whether that cover lasts through the handoff. If the current queue blocks the preferred response, she also explains the obstacle. A late start alone cannot establish how many ticks of production would be lost.

- A compatible Spawn schedule shows the tested order when only one fits. Funding remains a separate question.
- A preference identifies what could suffer if other objectives wait. Production comparisons show the recent and longer-term rates for the deciding peers.
- A tie names the equally supported leaders. An unresolved comparison identifies the missing or conflicting evidence.
- A decision to retain energy describes each alternative separately. The Queen never adds the savings from mutually exclusive investments.
- A referral explains which imperial duties still bind the Queen. It sends no message and releases no pledge.

The console builds these explanations on demand. Reconsideration conditions describe what could change the judgment. They create no scheduled work, journal entries, recommendations or orders.

## 1C.2d.4e — Combined resource use

The Queen asks whether the proposed responses to all current concerns can coexist. A preference in a single conflict leaves the other demands in the assessment. The Queen evaluates the whole set once within scheduled deliberation, using existing Counselor answers, individual feasibility, prerequisites and tested schedules.

```js
bombus.deliberation("E24S3")
bombus.census.queens.E24S3.deliberation.combined
```

| Status | Interpretation |
| --- | --- |
| `blocked` | At least one known constraint prevents the tested combination. Other gaps remain visible. |
| `unknown` | Coverage is incomplete, an estimate is missing, or an answer cannot be verified. |
| `conditional` | The set needs preparation, a different tested order or review of a forecast risk. |
| `fits` | All proposed responses fit the current checks under their assumptions. |
| `quiet` | A complete review found no proposed responses. |

The first applicable status in this table takes precedence. The `checks` array preserves individual findings, the objectives in scope and the originating Counselor and request when applicable. An unanswered question cannot conceal a known shortfall. A missing price appears as unknown.

### Reading the figures

- **Projects.** Deduct new project costs once from the Queen's local spending limit. Report the balance after bills, pledges and projects alongside any gap against the preferred reserve. A project can fit and still leave the Queen preferring to save. Today's development assessment proposes one leading project. The combined calculation also supports multiple priced proposals.
- **Replacements.** Count each named Bee once. The operating forecast already accounts for these costs. Spawn ticks measure total work across the Spawns. A different start order remains conditional and only resolves the timing question when it covers the entire request.
- **Refills.** Two 300-energy Bees require 600 energy. With 500 available after accepted starts, a 300-energy first deadline is covered and 100 more energy must reach the Spawn for the pair. If both deadlines are now, the same 100 is missing immediately. The immediate gap is part of the total refill requirement. The calculation gives a minimum for these Bees and makes no promise of timely deliveries.
- **Shared resources.** One Starter cannot simultaneously cover two duties that require her. The Architect may identify a shared repair target while Security warns that diverting a Tower puts it at risk. Both findings remain visible. A funding prerequisite shared by several concerns appears once.

The review makes no reservations, issues no orders and creates no persistent records. It leaves the choice of alternative combinations, protection rulings and final recommendations to later stages.

## 1C.2d.4f — Alternative responses

The Queen compares **one change at a time** against the complete proposed set. The original schedule, obligations and comparative judgments stay available for comparison.

```js
bombus.deliberation("E24S3")
bombus.census.queens.E24S3.deliberation.alternatives
```

| Alternative | Evidence and tradeoff |
| --- | --- |
| `postponeDevelopment` | A priced discretionary project can wait. Report the energy retained, remaining local spending limit and preferred reserve gap. The planned capacity arrives later. |
| `changeSpawnOrder` | Reuse a tested order that fits the start windows. Check the first body against ready energy. Later refills still need verification. |
| `useTemporaryCover` | The demonstrated backup lasts through the specific delayed handoff, including a lone late replacement. |
| `acceptReducedProduction` | Another active Harvester at the same source outlives the handoff. Some mining can continue. Full throughput remains unverified. |
| `temporaryReassignment` | A local Carpenter could help the controller or an Upgrader could help with repairs. Workforce counts mobile, active Bees capable of both jobs during its existing pass. Require at least two in the donating role so one remains. Travel, energy and the effect on the original duty still need review. |
| `skipReplacement` | Workforce expects transport capacity to survive this specific departure. Report the future body cost and Spawn time avoided. The Queen must recheck the remaining queue and funding before relying on the savings. |

The Queen keeps survival objectives and binding duties out of voluntary postponement, missed deadlines and skipped replacements. A schedule meeting all deadlines may still accommodate these duties. An unanswered question or an independent shortfall stays visible even when another constraint changes.

For example, a Miner has 13 ticks left and a Courier-first schedule puts the Miner's replacement nine ticks late. Cover through +22 supports the alternative. Cover through +21 does not. A separate unpaid bill can still block the combination.

Each option includes a status, the affected objectives, a reason and a tradeoff. The `changed` and `remaining` arrays index the original `combined.checks` from zero. A changed check may require a new assessment. Where applicable, `group` and `plan` reference the precise timing evidence under `competition[group].timing.plans[plan]`. An empty list means no modeled alternative emerged from this review.

Alternatives reuse current evidence and expire with the Census. No combination search, extra room scans, role changes, reservations or orders occur. Protection rulings and final recommendations remain separate.

## 1C.3 — Decisions

The first decision concerns one retiring local Harvester. It runs in the Queen's scheduled deliberation, including on quiet reviews where the replacement queue has raised no warning. The decision itself reserves no energy and issues no game intent. The order step below carries a supported replacement forward.

```js
bombus.deliberation("E24S3")
bombus.explain("E24S3", "harvester")
```

The first command shows the current review. The second gives the latest recorded decision for this reign, including its original tick. On a current review, inspect `bombus.census.queens.E24S3.deliberation.harvester` for the evidence. A null value means no handoff was selected on this tick. Workforce may be between reviews. The journal retains earlier advice without treating it as a current instruction.

| Decision | Meaning |
| --- | --- |
| `replace` | The source needs a successor within the review window and the current checks support a like-for-like body. A late handoff is called out explicitly. |
| `wait` | There is time to review again or the evidence, capacity, funding or authority does not yet support the replacement. |
| `decline` | A replacement is underway or another active Harvester on that source demonstrates enough harvesting power and remaining life. |

The Queen looks first for an uncovered source needing action. Among similar cases she takes the earliest estimated start. Remote assignments stay out of scope. If the outgoing Bee already has a replacement concern, its recommendation reflects the same decision. The normal journal combines repeated conclusions with the same subject and reason.

### Timing and costs

The proposed body must match a current Harvester recipe. Workforce supplies the minimum distance from the assigned Spawn. For this first version, estimate travel on plains using the body's WORK to MOVE ratio. Subtract build time and estimated travel from remaining life. Start considering replacement when that margin reaches the scheduler's lifecycle interval plus one tick for an eventual order handoff. Roads, swamps, detours and congestion can change the actual arrival time.

For example, with one MOVE and two WORK, ten minimum steps take an estimated 20 ticks. With nine ticks to spawn and 31 ticks of life left, the estimated start is two ticks away. With reviews every tick, the Queen can decide now.

Essential staffing takes precedence over construction and expansion. The Queen uses two budgets for different decisions.

- **Operating funds.** The named Harvester must already be in the replacement forecast. `operatingMargin` is eligible energy after recovery and outstanding pledges. It must cover the body today. `projectedOperatingMargin` is the smallest cushion over recovery in the baseline and the 100, 500 and 1,500 tick projections. Those forecasts already include scheduled replacements and measured spending. Missing current evidence, an unfunded deadline or a projected draw on recovery holds the order. During [income warm-up](#1f1b--essential-replacement-funding), the Queen can verify a due local Harvester against current funds.
- **Project funds.** The full backlog reduces the investment margin. The Queen guards recovery and pledges separately in `localLimit`. A negative project margin alone cannot block an essential replacement. This applies both to direct Worker delivery in Spring and to centralized distribution.

For example, 2,400 eligible energy less 200 for recovery and no pledges leaves 2,200 for operations even with 46,411 in total planned bills. A 550-energy Harvester still needs 750 ready in the Spawn and Extensions. The Queen checks the energy actually ready for spawning separately and conservatively keeps enough ready for a Starter. Small Hives unable to hold both costs will wait under this rule. The Queen still restores a vacant source. The 50,000 contribution preference does not gate this local replacement.

Survival concerns, existing starts, conflicting binding duties, uncertain pledge backing and unverified recovery can delay the decision. A negotiable request alone cannot block a replacement. Live imperial messaging remains future work.

## 1C.4 — Orders

The Queen keeps one pending local Harvester order across ticks. A fresh `replace` decision opens it. A `wait` or `decline` alone never creates work. The order becomes eligible for execution on a later tick. It holds no energy or Spawn reservation.

```js
bombus.queen("E24S3")
Memory.bombusGovernance.queens.E24S3.orders
Memory.bombusGovernance.queens.E24S3.lastRetiredOrder
```

The dispatch shows the outgoing Bee, source, energy cost, estimated latest start and current review state. The journal still explains the decision through `bombus.explain("E24S3", "harvester")`.

| Observation | Queen's response |
| --- | --- |
| Same reign, source and outgoing Bee receive another replacement decision | Refresh the proposed Spawn, body level, cost, build time and timing. Keep the original `issuedAt`. |
| Busy Spawn, insufficient energy, emergency or another temporary concern | Keep the order pending with the current reason. A new favorable review is required. |
| Discretionary review skipped or focused elsewhere | Show that the order awaits review. Check the current Census and accepted starts for contradictions even on a skipped review. |
| Another handoff earns a fresh replacement decision | Retire the previous order as `superseded`. Keep only the new one. |
| Adequate cover confirmed, successor spawning or another start accepted for this source | Retire the order. A failed start or a start elsewhere does not satisfy it. |
| Home lost, reign changed, source lost, outgoing Bee gone, reassigned or lifetime changed | Retire the stale order. The Queen checks vacant sources separately. |

For example, an order issued on tick 101 with 31 ticks of life, nine Spawn ticks and 20 travel ticks has `startBy` 103 and `expiresAt` 132. A busy Spawn on tick 102 leaves the original order pending. On tick 106 the Queen can still validate a late handoff if the same Bee needs a successor. She never treats an old validation as permission to spend.

The record keeps `checkedAt` for the last review of the order and `validatedAt` for the last favorable decision. A missed Census or a Spawnless Hive leaves the order dormant until the Queen can check it again. Confirmed room loss clears it before the next reign.

## 1C.5 — Execution and feedback

The Queen controls every Spawn in her Hive through `queen.spawning.js`. The Empress sets missions, Workforce estimates future demand and `queen.spawner.js` prices and builds the selected body. Only the Queen submits a start. She allows one attempt per Hive per tick, including a rejected attempt.

### One opportunity, one start

1. **Recover first.** Before optional analysis, the Queen checks for direct delivery or a working Storage route. She can save for a Starter, rebuild a broken supply chain with small bodies and cover an empty home source even when the CPU budget is depleted.
2. **Protect the handoff.** With a free Spawn, an existing order receives a fresh review. A controller at imminent risk takes priority. The Queen rechecks the reign, assignment, energy, recovery and obligations. A pending order holds the opportunity when the review is skipped. A rejected attempt can retry on a later tick.
3. **Maintain essential services.** The Queen restores controller coverage and a carrier for each home source. Workers deliver directly before Storage. When Storage comes online she establishes Drone distribution and dedicated Collectors. Existing Workers continue their duties.
4. **Use spare capacity.** With current evidence and funding, the Queen considers imperial missions, measured hauling shortages, construction or repair demand, then safe assigned remote routes. A second Worker requires measured need. Historical quotas and phase labels are comparison data only.

Workforce records the actual opening for each local Harvester in `job.opening`. Its `free` value counts ticks until an active Spawn is available. The separate `job.startIn` describes a hypothetical queue. For example, a Worker placed first in that forecast can push a Harvester back 36 ticks while the actual Spawn is free. The Queen can start the approved Harvester immediately in that case.

### Follow a Bee

```js
bombus.queen("E24S3")
bombus.explain("E24S3", "harvester")
bombus.explain("E24S3", "handoff")
Memory.bombusGovernance.queens.E24S3.handoffs
Memory.bombusGovernance.queens.E24S3.lastHandoff
```

An accepted start can progress through `spawning`, `born` and `arrived`. Arrival means within one tile of the source. Only a positive harvest event by the successor's ID at the assigned source confirms `harvesting`. The room log describes the preceding tick, so `harvestedAt` can precede the journal entry. A missing or reassigned Bee closes the observation. Room loss cancels the handoff.

New starts record `path: "queen"`. Previously recorded legacy starts retain their original label. Both paths record the energy cost and count readable source ticks from the accepted start through confirmation. `idleTicks` counts observed ticks when nobody harvested that source. Depletion can contribute to this number. Missing logs add nothing to either counter. Compare similar conditions at the same source. CPU timings appear in `bombus.scheduler.systems.spawning` and `bombus.scheduler.systems.handoffs` when those systems run.

To pause proactive Harvester handoffs for one Queen, set the following policy. The Queen retains emergency recovery, vacant source staffing and all other Spawn decisions. Set it back to `true` to resume proactive replacements.

```js
Memory.bombusGovernance.queens.E24S3.policies.harvesterOrders = false
```

## 1D — Workforce autonomy

The Queen builds one working home supply line at a time. She uses the Census and the existing Counselor reports. The body builder still prices and submits each choice. A Bee under construction holds her place until birth.

1. **Recover.** Hire a Starter during collapse. If a single affordable Worker or Drone can restore delivery, hire her directly. With a Starter working, pair a Harvester and carrier on the same source. Prefer restoring an existing assignment over opening a vacant source.
2. **Staff the source.** In Spring, a Harvester beside the source and an active Worker assigned to it are enough to proceed. With Storage, each source needs a Collector and the Hive needs an active Drone. Existing Workers continue carrying their source’s energy until retirement. Logistics tracks pickups and deliveries independently. The Queen can open the next source while the first load is still in transit.
3. **Expand.** Protect urgent controller upkeep and pending Harvester handoffs even if another source is empty. Restore missing carriers on mined sources. Honor imperial missions and measured hauling needs before opening another source. Workforce compares actual trips and carrying capacity, including impending departures. The Queen chooses one affordable body and checks again after birth.
4. **Build and maintain.** A Carpenter needs energy in Storage or a container, a funded body and outstanding work. Divide construction progress remaining by build power and add repair energy. Compare that with the crew’s remaining WORK ticks, allowing half their time for fetching and travel. Additional hires require income above the estimated crew consumption. A small Upgrader covers routine controller upkeep ahead of discretionary growth. Spring Workers can also build and upgrade.

Inspect the current review and the last actual hiring decision with these commands. The supply plan appears on ticks that reach the expansion check. `waiting` lists routes awaiting an active crew or a Harvester at the source and `vacant` lists unopened sources.

```js
bombus.census.queens.E24S3.supplyPlan
bombus.census.queens.E24S3.logistics.performance?.routes
bombus.census.queens.E24S3.staffing
bombus.explain("E24S3", "workforce")
```


### Opening Storage

Summer starts when the completed Storage becomes usable. Critical emergencies still take precedence. The Queen keeps the same Harvesters. Workers finish reserved refills and deposit spare loads immediately. Until the first Drone is active they also cover new refill demand. Afterward, they carry to Storage until retirement. Full Storage allows direct delivery again.

The Queen starts a small Drone for an empty store and aims for one Collector per mined source. Extra carrying capacity requires a measured shortage. Drones draw for refill demand, while Carpenters and the Upgrader draw their own energy. An empty store leaves the Carpenter’s container fallback and the Upgrader’s source fallback available.

The routine Upgrader costs 200 energy for one CARRY, MOVE and WORK. The Queen restores that position after basic hauling and before opening new sources or expanding the construction crew. Imminent controller downgrade retains emergency priority. The Queen budgets faster upgrades separately under 1E.1.


## 1E.1 — Energy allocation

The Queen keeps one small Upgrader for controller upkeep. Once Storage is online, she can fund additional Upgraders independently of season. These Bees carry `accelerated: true` in their Memory. They never replace the maintenance attendant.

| Energy in Storage | Queen’s policy |
| --- | --- |
| First 50,000 | Royal reserve for local operations and recovery |
| Next 100,000 | Imperial reserve, including outstanding commitments |
| 150,000 | Begin assigning 25% of sustainable surplus income to upgrading |
| 200,000 | Assign 62.5% |
| 250,000 | Assign 100% |
| Above 250,000 | Also allow a gradual draw toward 250,000 |

The percentage increases linearly from 150,000 to 250,000. The targets use actual stored energy. Minerals, empty space, cargo and energy in Extensions cannot raise the percentage. The two reserve amounts shown in a dispatch describe the bands occupied in Storage. The [treasury](queen-awareness.md) separately checks movable stock, local bills, safety and pledges before offering energy. Earmarking energy makes no transfer. Larger existing commitments remain protected.

The Queen compares the 100-tick and up-to-1,500-tick income estimates and uses the lower positive rate, or zero when either is nonpositive. She adds back only verified accelerated controller spending in each window before comparing them. Maintenance upgrades and Bee replacement costs remain expenses. Above the target, she allows up to one extra surplus stream, limited to the excess divided by a Bee lifetime. At RCL 8 she reserves one point of the normal controller limit for upkeep.

The percentage is a budget ceiling. Each body and load must fit above both reserves after essential bills. At exactly 150,000 the Queen waits for spendable energy above the floor. The Queen treats pledges as part of the imperial band and protects any excess separately. She defers optional hires behind Harvester handoffs, supply coverage, imperial missions, construction and assigned remote work. She estimates that an Upgrader spends three quarters of its time working and chooses a body using the available spawn energy and remaining WORK gap.

Bees act before the economic review, so a new allowance becomes usable on the following tick. The approval lasts at most one lifecycle review interval. Accelerated Bees share credit for full Storage loads, capped at 350 energy. A reset clears the credit. Loss of Storage, a pledge change, recovery, a home intrusion or suspension stops spending on the next Bee action. Paused Bees hold any energy they already carry. They never drain source containers.

### Inspect and suspend

```js
bombus.queen("E24S3")
bombus.census.queens.E24S3.allocation
bombus.explain("E24S3", "workforce")
```

The Empress can suspend accelerated upgrading across the Empire with `Memory.bombusGovernance.suspendUpgrading = true`. Set it to `false` to permit fresh reviews. For one Queen, set `Memory.bombusGovernance.queens.E24S3.policies.acceleratedUpgrading = false` and restore it with `true`. Neither switch pauses maintenance.

## 1E.2 — Work allocation

Each Queen publishes Royal Work Orders for the Hive every tick before Bees act. She uses the current Census, Security observations and the Architect’s damage rules. The shared board stays in the tick’s Census. Only target IDs travel with Bees across ticks.

- **Deliveries** cover Spawns, Extensions and Towers. Recovery and outstanding Harvester orders raise the spawn pool to critical. A low Tower under attack also becomes critical. A suspected drain without an active attack lowers Tower priority. Starters only refill the spawn pool. Collectors still prefer Storage, and Drones distribute from it.
- **Construction and repairs** share one queue. Carpenters claim work before refueling. Workers can help after deliveries and Storage deposits. Critical damage can interrupt construction. A new Spawn, Storage or Container takes precedence over routine projects. Roads wait until 60% health or worse unless decay is imminent.
- **Fortifications** default to keeping Ramparts alive through one decay. The Queen can set a finite wall and Rampart goal with `Memory.bombusGovernance.queens.E24S3.policies.fortificationHits`. Carpenter hiring uses the posted workload, including only repairs up to their goals.

Each order has a crew limit (`slots`). One Bee can begin immediately. The initial policy opens a second place for builds with at least 1,000 progress remaining or critical repairs at least 1,000 hits below goal. Deliveries allow one slot per 50 energy rounded up. Each Bee reserves only the smaller of its load and the uncovered demand. A single large load can cover the entire order.

Bees choose the highest available priority in their role. They keep an existing target on a tie, then prefer nearby work by range. The Queen reserves continuing deliveries and Carpenter assignments before new claims. Finished jobs and absent Bees drop out on the next Census. Open slots do not automatically trigger hiring. Source assignments and controller budgets remain separate.

```js
bombus.workOrders("E24S3")
bombus.census.queens.E24S3.workOrders
```

The first command shows priorities, reasons, targets and crew names. A crew of 1/2 means one more Bee can help if work remains. A claim records intent, not confirmed completion.

## 1E.3 — Imperial contributions

The Empress has first right to the imperial band. A Queen can continue local work while funds are uncommitted. A pledge reserves energy at its donor Hive. The Empress can fund one project from multiple Queens or several projects from one Queen.

The Queen offers at most 100,000 minus outstanding pledges. Her offer also has to fit in active Storage served by a Drone after essential bills, pledges and the greater of 50,000 or her recovery target. The existing economic, security and interruption checks can reduce this further. Source Containers and charged Extensions help the local economy but cannot increase the offer.

Essential bills include the replacement forecast, Tower refills, restoring a missing Spawn, urgent repairs to prevent losses, protection of essential structures and Rampart survival. Routine construction and repairs still affect the Architect’s investment comparisons. They cannot reserve the whole imperial band just by entering the queue. Without a current board the Queen conservatively counts the full home backlog.

### Inspect and direct the treasury

```js
bombus.treasury()
```

The report reads the current ledger and each donor's latest assessment this tick. An absent assessment permits no new funding. Outstanding pledges persist through CPU skips and emergencies. The Queen uses the last assessed essential floor to restrict optional work before the next review. Survival spending can create a shortfall. A dispatch flags the gap on review and the pledge stays open.

These example commands change game Memory. Run them only to direct a real project.

```js
bombus.commit("Northern Expansion", "E24S3", 30000)
bombus.commit("Northern Expansion", "E24S4", 10000)
bombus.recordSpent("Northern Expansion", "E24S3", 4000)
bombus.release("Northern Expansion", "E24S3", 6000)
bombus.release("Northern Expansion", "E24S4")
```

- `commit` sets the cumulative amount authorized for a project and donor. Repeating 30,000 adds nothing. Raising it to 35,000 requests another 5,000. Only a current, safe offer permits an increase. No partial reservations.
- `recordSpent` records **total confirmed spending to date** for that donor and project. Repeating the same receipt is harmless. It does not send energy or order Bees.
- `release` returns the specified unused amount, or the entire outstanding amount if omitted. A fresh assessment is required before released balances expand the offer. Prior spending and releases stay in the ledger.
- The existing Spawn path recognizes the exact project names `explore`, `capture:<room>` and `attack:<room>`. When funded, a matching mission respects the donor's remaining budget. Only a successful Spawn charges its body cost. A depleted budget waits for an increase. Without a matching ledger entry, existing mission orders keep their usual funding rules. Creating a pledge alone never initiates a mission.
- `bombus.campaign(true)` puts a standing hold on optional building, repairs, workforce growth and accelerated upgrading across the Empire. Supply restoration, essential repairs, controller upkeep and imperial missions remain eligible. `bombus.campaign(false)` lifts the hold. The change applies when Queens next act.

`Memory.bombusCommitments` is the single ledger. The Empress's project controls are in `empress.projects.js`. This milestone leaves autonomous campaign selection and cross-room shipments for later.

## 1F.1a — Retiring surplus Spring Workers

A Queen in Summer or Fall can retire a local Worker after dedicated Collectors take over her source. Drones, Collectors, remote Workers and other specialists are ineligible. The Queen checks after Bee actions and the Spawn review, using the same tick’s Census, Workforce and Logistics reports.

- The source must have a working Harvester on a Container, no dropped energy or shared pickup, and 100 ticks of production and route observations. Storage must have energy and room for the incoming loads. A healthy Drone and routine Upgrader must remain available. The Queen pauses during recovery, a home intrusion, a critical emergency or a Spawn attempt.
- Each qualifying Collector needs two recent completed round trips from that source to the current Storage. Divide her carry capacity by the slower trip duration, including waits. Sum these rates for healthy local Collectors with more than 100 ticks left. Exclude Workers entirely. Compare against the larger of measured mining and source capacity per regeneration cycle, plus 10% headroom. This is a throughput estimate. A heavier load or a later obstruction can change travel time.
- A Worker finishes her current load first. The Queen checks all cargo, outstanding assignments and current activity before calling `suicide()`. She retires at most one Worker per Hive every 100 ticks. No Bee travels to the Spawn for recycling. Skipped or incomplete observations postpone retirement.

Look for a Royal dispatch or run `bombus.explain("E24S3", "retirement")` for the latest decision. Inspect `bombus.census.queens.E24S3.logistics.performance.collectors` for cycle measurements. Set `Memory.bombusGovernance.queens.E24S3.policies.retireWorkers = false` to suspend early retirement for this Queen.

## 1F.1b — Essential replacement funding

After a runtime reset, the Economist needs 100 samples to forecast income. During that window the Queen can approve a scheduled local Harvester replacement using current stock alone. This exception applies only to a complete, current replacement schedule and a source with a capable local supply chain. The Queen checks the actual Spawn and Extension balance separately.

1. Protect the recovery reserve and outstanding pledges. Pay all replacements due immediately from the remaining accessible energy. Include the proposed Harvester once, even when travel time requires an earlier start.
2. Leave enough ready energy for a Starter. When delivery history is still warming up, the Queen verifies the active Spawn, funded restart and controller safety using current reports. The broader recovery assessment stays unchanged.
3. Recheck the decision and live Spawn on the execution tick. A known shortfall, missing logs, unresolved pledge, incomplete schedule or unsafe recovery still defers the handoff. Optional hiring and project budgets keep their usual rules.

In E24S3, 850 ready energy covers a 550-energy body and leaves 300, enough for a 200-energy Starter. At 749 the Queen waits. Use `bombus.explain("E24S3", "harvester")` for the sample count and funding decision, and `bombus.explain("E24S3", "handoff")` for the outcome.
