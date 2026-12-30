---
name: plane
description: "Interact with Plane.so project management via MCP. Use when: creating work items, updating issues, listing tasks, searching Plane, managing cycles/sprints, organizing modules, tracking epics, assigning issues, adding comments, creating labels, managing states, viewing project boards, or any task involving Plane work items, PROJ-123 identifiers, or project planning in Plane."
argument-hint: "Describe what you want to do in Plane (e.g. 'create a bug for the login page', 'list open issues in the webapp project')"
---

# Plane MCP Skill

## When to Use

- User says "create an issue / work item / task / bug / feature"
- User references a Plane identifier like `PROJ-123` or `MAIN-456`
- User wants to list, search, update, or close work items
- User wants to organize work into cycles (sprints), modules, or milestones
- User asks about epics, initiatives, or project status
- User wants to add comments, labels, or log work

## Mandatory First Step

Plane runs as the `plane-so` server in Orca's MCP settings. It is not in `.agents/mcp/mcp.json`, so a session outside Orca does not have it. If the tools are missing, ask the user to check `plane-so` in Orca.

**Claude Code:** the tools are named `mcp__plane-so__<tool>` and are deferred. Load the ones you need with ToolSearch, for example `select:mcp__plane-so__workitem,mcp__plane-so__state`.

**Cursor:** search the MCP tools for `plane-so` before the first call.

Each tool covers one resource and takes an `action`. The tool description lists the actions and their parameters.

---

## Names and IDs

Most ID arguments also take a name: `project_id: "MAIN"`, `workitem_id: "MAIN-42"`, `state: "Todo"`. Do not list projects, states or labels only to find an ID. Comment, link, attachment, activity and template IDs must be real IDs.

If a name fits several records, the server returns their IDs. Ask the user which one they mean.

---

## Common Workflows

| Goal | Tool | Action |
|------|------|--------|
| List or filter work items | `workitem` | `list` (filter with `pql`) |
| Search by keyword | `workitem` | `search` |
| Get an item by identifier (`MAIN-42`) | `workitem` | `retrieve_by_identifier` |
| Create or update an item | `workitem` | `create`, `update` |
| Delete an item (moves to Trash) | `workitem` | `delete` ⚠️ confirm first |
| Add a comment | `workitem_comment` | `create` |
| Link two items | `workitem_relation` | `create` |
| List states or labels | `state`, `label` | `list` |
| Get the current user | `member` | `me` |
| Add items to a cycle, module or milestone | `cycle`, `module`, `milestone` | `manage_workitems` |
| List the items in one | `cycle`, `module`, `milestone` | `list_workitems` |
| Move unfinished items to the next cycle | `cycle` | `transfer_workitems` (complete a running cycle first) |
| Work with initiatives | `initiative` | `list`, `create`, `update` |

One `workitem create` or `update` call takes every field, including `cycle_id` and `module_ids`. On `update`, `labels`, `assignees` and `module_ids` replace the whole list. Use `add_label_id` or `add_user_id` to keep the existing values.

An epic is a work item whose type is `Epic`: create it with `type_id: "Epic"`, and nest items with `parent`.

Call `get_pql_reference` before you write a complex `pql` filter.

---

## Safety Rules

- **Confirm before deleting** any work item, cycle, module, epic, initiative, or project.
- **Never delete** unless the user explicitly says "delete" or "remove permanently".
- Updating a work item's state to a "cancelled" or "done" state is safe without confirmation.
- When the project is unclear, ask. Do not guess.

---

## Defaults

- When no priority is specified, use `"none"`.
- When no assignee is specified, leave `assignees` empty (don't assign to self automatically).
