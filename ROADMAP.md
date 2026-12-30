# Bombus · From one Bee to an Empire

**Current milestone · 1F.1 — Live Hive assessment**

**First playable result · A Queen replaces a local Harvester before her source goes idle.**

Bombus is a self-governing empire in Screeps. Each Queen runs her Realm. The Empress decides what the Empire should accomplish together. Kevin sets the direction of the AI and gets to watch the consequences.

Watch one Queen notice a retiring Harvester, decide whether the source needs a replacement, authorize one Bee and check that harvesting continues. Follow the same decision from the Queen's dispatch to the Bee at her source.

## Where we stand

| Work | State | What it gives us |
| --- | --- | --- |
| 1A · Stabilization | Foundation in use | Recovery spawning, safeguards against failures and regression tests |
| 1B · Awareness | Built | Census, Counselors, CPU scheduling, Realm assessments and seasons |
| 1C.1 · Governance records | Built | A record for each reign, a decision journal and dispatches |
| 1C.2 · Priorities | Closed for the MVP at 1C.2d.4f | The Queen can compare competing objectives, costs, risks and alternatives |
| 1C.3 · Decisions | Built | The Queen explains whether to replace a retiring local Harvester, wait or decline |
| 1C.4 · Orders | Built | One pending Harvester order survives busy ticks and retires when the need ends |
| 1C.5 · Execution and feedback | Implemented · live verification pending | Start one successor and confirm harvesting at the assigned source |
| 1D · Workforce autonomy | MVP implemented | Rebuild delivery, connect sources in sequence and size hauling and maintenance crews from demand |
| [1E.1 · Energy allocation](docs/queen-governance.md#1e1--energy-allocation) | MVP implemented | Protect the Queen’s first 50,000, earmark up to 100,000 for the Empire and accelerate controller upgrades from 150,000 to 250,000 |
| [1E.2 · Work allocation](docs/queen-governance.md#1e2--work-allocation) | MVP implemented | The Queen ranks Royal Work Orders and sets crew limits. Bees claim deliveries, repairs and construction. |
| [1E.3 · Imperial contributions](docs/queen-governance.md#1e3--imperial-contributions) | MVP implemented | The Empress has first right to surplus. Named projects reserve energy at each Hive and track spending, releases and shortfalls. |
| [1F.1a · Retiring surplus Spring Workers](docs/queen-governance.md#1f1a--retiring-surplus-spring-workers) | MVP implemented | Once dedicated Collectors can cover a source, retire empty Workers one at a time. Watch for pickup backlogs and interruptions. |
| [1F.1b · Essential replacement funding](docs/queen-governance.md#1f1b--essential-replacement-funding) | MVP implemented | A due local Harvester can be replaced during income warm-up when current funds cover the body, immediate bills, recovery and pledges. Verify the next live handoff. |
| 1F.1c · Construction spending limits | Dropped | Keep funded construction moving at full speed. Low Storage alone is no reason to slow construction. |

The Queen can now [execute a pending Harvester order](docs/queen-governance.md#1c5--execution-and-feedback) after a fresh review. She also owns recovery, vacant sources, staffing and imperial mission starts. The former spawning rules have been retired. Inspect `bombus.explain("E24S3", "handoff")` for the successor's progress. Live handoff verification remains open. Check a harvest and the source’s idle ticks alongside the [1D staffing sequence](docs/queen-governance.md#1d--workforce-autonomy).

## The first Bee

Use one home source, the existing Harvester body builder, the existing Spawn and the current Bee behavior. Start with a retiring Harvester because the Queen already has lifetime, assignment, cost and travel estimates. A successful handoff can be observed at a specific source.

| Step | Build only what this Bee needs | Move on when |
| --- | --- | --- |
| **1C.3 · Decisions** | Use existing Workforce evidence, costs, protections and applicable imperial obligations. Decide to replace, wait or decline. Give a reason and identify the source. | A sole retiring Harvester gets a justified replacement decision in time. Adequate cover, a missing estimate and an emergency each produce an explainable response. No Spawn action yet. |
| **1C.4 · Orders** | Carry the decision across ticks as one pending order tied to the Queen's reign, source and outgoing Bee. Recheck need before spending. | Repeated reviews produce one order. A busy Spawn can wait. A lost room, changed reign or replacement already underway retires stale work. |
| **1C.5 · Execution and feedback** | At the next Spawn opportunity, keep emergency recovery first. Give the validated order a single execution path through the existing spawner. Record the result and verify it in the Census. | One Bee is born for the right Queen and source. She reaches it and harvests. The journal explains the decision and outcome. Failed starts can recover without duplicate Bees. |

**One Spawn authority.** Each Queen permits at most one start attempt per tick. Workforce forecasts demand. The Queen uses real Spawn availability and preserves essential recovery even when optional analysis is skipped.

**What to watch.** Compare the old and new handoffs on the same source. Record ticks without harvesting, energy spent, duplicate starts and CPU impact. A successful Spawn call is only the first observation. If a handoff stalls, inspect the Queen’s decision and preserve the failing case as a test.

## Phase 1 · An independent Queen

After the first Bee, transfer one responsibility at a time. Each transfer ends with a visible change in a Hive.

| Milestone | Next playable change | Evidence to move on |
| --- | --- | --- |
| **1D · Workforce autonomy** | Watch the Queen rebuild one working supply line, open the next source, scale carriers, then fund Carpenters. Check the switch to Collectors and Drones when Storage opens. | Lose a key Bee or change hauling demand. The Queen restores the service without a manual order, duplicate staffing or starving recovery. |
| **1E · Economic autonomy** | Observe Storage, Royal Work Orders and commitments. Check that optional work yields to imperial funding and survival remains protected. | Follow energy from source to use. A shortage postpones optional work, essentials recover and the Queen resumes useful work. Pledges reconcile with the treasury. |
| **1F · Prove independence** | Run a fresh start and a depleted Hive without help from the Empress. Use existing construction where it works. Retire legacy rules as their replacements prove reliable. | Reach RCL 4 unattended, recover from realistic losses, maintain the controller and essential infrastructure, and report accurate surplus. Repeat across different layouts and CPU budgets. |

If a construction gap blocks the RCL 4 run, fix that specific gap in Phase 1. The full diamond planner can wait. Track time to RCL 4, service interruptions, net energy, reserve trend and CPU bucket alongside the baseline. A passing test suite alone cannot demonstrate an independent Hive.

## Beyond the first Hive

These are destinations. Decide the implementation details when the previous milestone exposes a need.

| Phase | First useful result | Proof of completion |
| --- | --- | --- |
| **2 · The Hive** | The Architect fits the recognizable diamond core, essential roads and early defenses to actual terrain. | Through RCL 4, varied rooms get a working layout or a clear rejection. Missing structures are rebuilt and access to sources and controller stays open. |
| **3 · The Mature Hive** | Add reusable diamond blocks as the controller advances. Introduce links, terminal, minerals and labs as useful work appears. | A Queen develops through RCL 8 with a viable full layout and sustainable income. |
| **4 · Fortress** | Use natural barriers, walls, ramparts and Tower coverage to protect valuable assets. | Test hostile access from every exit, including diagonals. Friendly traffic still works and upkeep stays affordable. |
| **5 · Empire** | One Queen helps another without becoming dependent herself. Then survey, assign remote rooms and establish a new Queen. | The Empress funds expansion, avoids overlapping claims, supports the new Hive to independence and closes failed commitments. |
| **6 · The Swarm** | The Empress can choose a justified in-game objective or decide to hold off. Exercise the decision with offensive execution disabled first. | Under an enabled, tested strategy, the Empire can fund, conduct and abandon a campaign without manual targeting or losing local viability. |

**Continuous improvement runs throughout.** Use the existing scheduler, journal and dispatches. Add a metric, visualization or optimization when it answers a question from play.

## Decisions worth preserving

- **Purposeful autonomy.** The Hive is the physical home base. The Colony is its Bees. The Realm includes the home room and assigned remotes. Imperial territory can extend beyond any Realm. Counselors supply evidence. The Queen decides how to run her Realm.
- **Survival and authority.** Preserve sovereignty and a credible recovery path. Only an explicit Empress order can authorize sacrificing a Hive. Binding imperial duties come next. Requests are negotiable. Individual Bees are expendable when the benefit justifies the service risk.
- **A conservative treasury.** Account for bills, recovery and existing pledges once. The preferred balance for new contributions starts at 50,000 energy and includes recovery. Use the higher recovery requirement when necessary. A Queen can spend below the preference locally. A virtual treasury tracks pledged resources by donor. Spare Spawn time can serve the Empire without a separate tribute system.
- **Seasons belong to the Queen.** Spring establishes the Hive. Summer begins when Storage opens and focuses on economic expansion. Fall focuses on computational efficiency once centralized supply is sustainable and major growth has settled. Winter prioritizes survival. CPU optimizations are future work. Season alone never decides a spawn. See [seasonal assessment](docs/queen-awareness.md#1b8--seasonal-assessment).
- **Space and security.** Scouts collect observations as they travel. The Empress surveys strategically, weighs future neighbors and assigns rooms before costly roads go in. Prefer two sources and a viable mature diamond layout. The Architect covers physical defenses and Realm roads. Security assesses local threats. The Queen directs the response.

## What can wait

The old detailed priorities checklist ends at 1C.2d.4f. Fold the minimum protection checks, imperial obligations and explanation into 1C.3. Handle persistence in 1C.4 and outcomes in 1C.5. Reopen deeper work when the game gives us a reason.

| If we observe… | Then consider… |
| --- | --- |
| The Queen repeatedly reverses sound decisions | Stronger decision stability and priority lifecycle rules |
| Several useful projects compete and one routinely stalls | Persistent project planning and broader comparisons |
| A missing estimate causes repeated bad choices | A targeted Counselor assessment |
| Multiple Queens strain the CPU bucket | Profile the expensive work and adjust its frequency |
| A failure cannot be reconstructed from a dispatch | More detailed history or a dashboard |

**Working rule.** Build the smallest playable change, watch it succeed or fail, and use that evidence to choose the next improvement.

For implementation details, see `docs/queen-awareness.md` and `docs/queen-governance.md` in the Bombus repository.
