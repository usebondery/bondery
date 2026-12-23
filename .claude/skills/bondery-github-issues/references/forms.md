# Issue forms

GitHub issue templates define the field contract. Read the YAML files; do not treat this page as a duplicate field list.

## Template paths

| Path                                 | Purpose                                 |
| ------------------------------------ | --------------------------------------- |
| `.github/ISSUE_TEMPLATE/bug.yml`     | Defect reports                          |
| `.github/ISSUE_TEMPLATE/feature.yml` | Capability requests                     |
| `.github/ISSUE_TEMPLATE/config.yml`  | Blank issues disabled and contact links |

`config.yml` sets `blank_issues_enabled: false`. Reporters must pick Bug or Feature request, or use a contact link.

Security reports go to https://usebondery.com/security. The bug template banner and `config.yml` contact link say the same.

## Bug form: why each field exists

| Field id   | One sentence                                                               |
| ---------- | -------------------------------------------------------------------------- |
| `happened` | States what broke so triage can reproduce or route the defect.             |
| `expected` | States correct behavior so the team can tell defect from misunderstanding. |
| `where`    | Routes Surface on Plane MAIN and scopes the fix to a product area.         |
| `version`  | Anchors the report to a build or image tag when the reporter knows it.     |
| `steps`    | Adds reproduction steps when the first box is not enough detail.           |

## Feature form: why each field exists

| Field id  | One sentence                                                       |
| --------- | ------------------------------------------------------------------ |
| `goal`    | States the job they want done so the outcome title can be written. |
| `blocker` | States what blocks them today so priority and scope make sense.    |
| `where`   | Routes Surface on Plane MAIN for the capability.                   |
| `context` | Carries optional background that does not fit the required boxes.  |

## Forms checklist

- [ ] Field meanings taken from the YAML contract, not from memory
- [ ] `where` dropdown mapped to Plane Surface per [pipeline.md](pipeline.md)
- [ ] Security or general questions not forced through Bug or Feature templates
