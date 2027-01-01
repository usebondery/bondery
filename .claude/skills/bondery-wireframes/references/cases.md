# Find the cases before you draw

A board is only as good as its list of cases. Most missed cases are not "loading" or "error". They come from who the person is, where Bondery runs, and what the other app can do.

**When to read:** before you write or change a flow file.

---

## 1. Ask each question

Write one line per answer. A case needs its own screen only when the person sees or does something else. Otherwise put it in a note.

| Question                           | Look for                                                                       | Example from `mcp-setup`                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| **Where does Bondery run?**        | Hosted, self-hosted, self-hosted on a private address                          | The Claude plugin is for hosted only. Claude cannot reach `192.168.1.20` |
| **Which device?**                  | Phone, computer, an app or a browser. Can this device finish the task?         | ChatGPT adds a server only on a computer, so the phone sends the link    |
| **What did the person allow?**     | Read only or Full access, free or paid plan, owner or member                   | Read only suggests a question. Full access suggests a save               |
| **What is there already?**         | No data, one, many. Connected before. The same thing twice                     | With no people, the first question finds nobody                          |
| **What can the other side do?**    | Limits by plan, beta features, an admin who must agree, a menu with a new name | A work account needs an owner first                                      |
| **Does the person leave Bondery?** | What they see on return, how long it takes, what happens if they say no        | Waiting, then the usual reasons after two minutes                        |
| **What can fail at each step?**    | One failure per button, with the next action in view                           | The copy failed, so Grok does not open                                   |

## 2. Check each answer

- **Our side: read the code.** A state is real only when the app can know it. Name the field or the request that tells it. If there is none, say in the reply what the API has to add.
- **The other side: read its official docs.** Do not trust memory, and do not trust a search summary when sources disagree. Put the limit and the link in the reply.
- **Not confirmed:** name it in the reply as a check before the build. Do not draw it as a fact.

## 3. Draw with what we have

- **Look for the component first** in `packages/mantine-next/src` and in the closest flow of the app. An instruction list is `NumberedSteps`, for example.
- **Load its stylesheet** in the `styles` of the flow when it has one, and copy its markup. Then the board changes with the component. `design/flows/mcp-setup/styles.mjs` shows how.
- **Use the sample that belongs to the case.** A self-hosted screen shows `https://crm.example.com`, not our own address.

---

## Checklist

- [ ] Each question has an answer, also when the answer is "no difference"
- [ ] Each state names how the app knows it, or the reply says what is missing
- [ ] Each limit of another product has a link to its official docs
- [ ] A screen at 320px has its longest text and every badge that can be there
