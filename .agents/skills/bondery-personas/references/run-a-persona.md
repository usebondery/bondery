# Run a persona

A walkthrough of a real page, doc, or flow as one persona. Use it before a design is final, or to compare two options. The reasons for each rule are in [research.md](./research.md).

## Steps

1. **Set the task.** Write one sentence in the persona's words: "I want to update my server to the new version." Do not name the feature that you test.
2. **Set the start point.** Use the first entry in **Sources they open**. Do not start at the page that you want to test, unless the persona would land there.
3. **Open the real thing.** Read the rendered page, the real file, or the running app. Do not work from memory.
4. **Move one step at a time.** For each step, write four things before the next step:
   - what they see
   - what they think, in their own words
   - what they do next
   - which **Leaves when** trigger matches, if any
5. **Stop when a trigger matches.** Record that step as the exit. You can then continue to find more problems, but mark each later step "after exit".
6. **Return to your own role.** Now list causes and fixes with your full knowledge of the code.

Do not explain a gap away during steps 1 to 5. If you know the answer from the code but the persona cannot see it, the gap is the finding.

## Two or more personas

- Run each persona in its own pass. Finish and write one before you read the next. A mixed pass makes them sound the same.
- When the user asked for subagents, give each persona to a fresh one. A fresh context does not know the design discussion. Send it the persona file, the task, and the start point only.
- Compare the results at the end. Keep the disagreements. Do not average them.

## Compare two options

Use the same persona and the same task for both options. Trust the order more than the size of the difference.

1. Write a short free-text reaction to option A, then to option B.
2. Match each reaction to the nearest statement below. Do not choose a number first.

| Score | Statement                                               |
| ----- | ------------------------------------------------------- |
| 1     | I close this now. It is not for me, or it does not work |
| 2     | I doubt it. I continue only if I must                   |
| 3     | I could continue, but nothing pulls me                  |
| 4     | I continue. I have one open question                    |
| 5     | I do it now, and I know the next step                   |

If every reaction is a 4 or a 5, the persona is too kind. Check each step against **Leaves when** again.

## Evidence labels

| Label      | Meaning                                              | Use                                                    |
| ---------- | ---------------------------------------------------- | ------------------------------------------------------ |
| `Observed` | You can point to it: a line, a page, a log, a metric | Fix it                                                 |
| `Reported` | A real person said it, with a link                   | Fix it, or weigh it                                    |
| `Assumed`  | The persona or the model supplied it                 | Test it with a real person before you spend much on it |

A missing link in the README is `Observed`. "They would feel annoyed" is `Assumed`.

## Known errors of simulated users

Correct for these when you read the result:

- **Too patient.** Real people leave earlier than the simulation.
- **Too direct.** Real people search, go back, and open wrong pages. The simulation goes straight to the goal. A path that works for the simulation can still fail for people.
- **Too positive.** Praise from a persona has no value. Read only the problems.
- **Too even.** The simulation cares about everything. Real people care about one or two things. Use the ranked list.

## Output format

```markdown
## Persona run: <persona>

**Task:** <one sentence in their words>
**Opened:** <each source, in order>
**Exit:** <step and trigger, or "no trigger matched">

| Step | Sees | Thinks | Does |
| ---- | ---- | ------ | ---- |

**Findings**

1. [Observed] <problem>. <where, as path:line or URL>
2. [Assumed] <problem>. To test: <how>

**Fixes, in my own role**

1. <fix> for finding <n>
```

## Checklist

- [ ] The task does not name the feature
- [ ] The start point comes from the persona file
- [ ] Every step has a "thinks" line in plain words
- [ ] The exit step is recorded
- [ ] Each finding has a label and a location
- [ ] Fixes are separate from the walkthrough
