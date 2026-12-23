# Issue comment samples

Each block is a full letter the operator can approve and post. Voice rules (greeting, no recap, anti-slop, sign-off) live in [bondery-support-replies](../../bondery-support-replies/SKILL.md). This skill adds version paragraphs and pipeline-specific wording only.

Replace placeholders before you show the operator the text. Show exact text and get yes before post.

## Ack (accepted work)

```markdown
Hi Ada,

We will look at this and track it on our side.

Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.

Sveetya
```

Use "We will do it" when you already accepted a small feature with clear scope. Do not put a date or version in an ack.

## Beta (release candidate)

The follow-up script prints this letter for `--stage rc`. Keep it the same.

```markdown
Hi Ada,

Thank you for reporting this.

This is in the beta release v1.9.0-rc.1. The issue stays open until 1.9.0 is the live production release. Beta is not a self-host update.

Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.

Sveetya

<!-- bondery-issue:stage=rc;version=1.9.0-rc.1 -->
```

Do not tell self-hosters to upgrade to the RC. Name `v1.9.0-rc.1` explicitly.

## Production (fixed in release)

The follow-up script prints this letter for `--stage production`. Keep it the same.

```markdown
Hi Ada,

Thank you for reporting this.

This is fixed in 1.9.0.
Changelog: https://usebondery.com/docs/changelog/1.9.0

If you run Bondery yourself, update to 1.9.0. Update api and webapp together: https://usebondery.com/docs/deploy/update

If you use the hosted app, it is already on 1.9.0.

Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.

Sveetya

<!-- bondery-issue:stage=production;version=1.9.0 -->
```

Add the pull request URL in a short sentence when it helps the reporter verify the change. Keep the changelog link and update doc for self-host. Adjust version strings and marker to the real ship.

## Duplicate

```markdown
Hi Ada,

This matches #42, which we already track. I am closing this one so the thread stays in one place.

Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.

Sveetya
```

Link the canonical open issue. Close as `not_planned`. Label `🔁 duplicate`.

## Decline

```markdown
Hi Ada,

We are not going to build this. The product stays focused on personal CRM workflows, and this would pull us away from that.

Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.

Sveetya
```

Be honest. No fake roadmap. Close as `not_planned`. No Plane card.

## Already shipped

```markdown
Hi Ada,

This is already live in 1.9.0.

See what shipped: https://usebondery.com/docs/changelog/1.9.0

If you run Bondery yourself, update to 1.9.0 and update api and webapp together: https://usebondery.com/docs/deploy/update

If you use the hosted app, you are already on 1.9.0.

Any other feedback, especially the frustrating kind, is welcome. It helps us make Bondery more delightful and useful for you.

Sveetya

<!-- bondery-issue:stage=production;version=1.9.0 -->
```

Close as `completed`. No new Plane card unless one already exists for other tracking.

## Comments checklist

- [ ] Full letter shown to operator; yes before post
- [ ] Name and Sveetya sign-off; exact feedback invite sentence
- [ ] No em dashes; no "I hope this helps", "don't hesitate", "great question"
- [ ] Production and already shipped include changelog URL, self-host update paragraph when relevant, hosted line, and production stage marker
- [ ] Beta sample names RC tag only; no self-host upgrade
- [ ] Voice details delegated to [bondery-support-replies](../../bondery-support-replies/SKILL.md)
