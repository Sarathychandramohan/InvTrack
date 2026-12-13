# InvTrack — AI-Assisted Development Workflow

**Document status:** Project-wide development practice
**Applies throughout:** Requirements, architecture, implementation, debugging, testing, review and documentation
**Last updated:** 13 December 2026

## 1. Purpose

InvTrack uses AI development tools as part of a controlled, human-led software engineering workflow. The tools help the developer understand the codebase, reason about architecture, plan changes, implement code, investigate defects, improve tests and maintain documentation.

The purpose is not to let an AI tool independently build or change the application. Each tool has a defined responsibility, and its output is reviewed before it becomes part of the project.

The developer remains responsible for product requirements, business rules, technical decisions, approval of changes, local verification, security, data integrity and final acceptance.

## 2. Overall AI-assisted development flow

The project follows a continuous workflow. It applies to new features, bug fixes, refactoring, technical improvements and documentation work.

```text
        DEVELOPER DEFINES THE NEED
       Requirement, problem, expected result
                    |
                    v
          CODE0 — UNDERSTAND
     Explore repository, code relationships,
       architecture, dependencies and flow
                    |
                    v
            CODE0 — PLAN
       Proposed approach, affected files,
       task breakdown, risks and tests
                    |
                    v
        DEVELOPER REVIEWS AND APPROVES
       Confirm scope, rules and acceptance
                    |
                    v
       IMPLEMENTATION WITH CODEX
      Multi-file changes, complex logic,
       debugging, refactoring and tests
                    |
           +--------+--------+
           |                 |
           v                 v
      COPILOT HELP       DEVELOPER WORK
   Inline suggestions,   Manual coding,
   boilerplate, small    investigation and
   utilities and tests   design decisions
           |                 |
           +--------+--------+
                    |
                    v
          CODE0 — REVIEW
       Architecture, code paths, impact,
       dependencies, consistency and gaps
                    |
                    v
       DEVELOPER RUNS VERIFICATION
       Local runtime, tests, API checks,
       database behavior and Git diff
                    |
                    v
       DOCUMENT AND RECORD OUTCOME
       Decisions, changes, test evidence,
       limitations and follow-up work
                    |
                    v
          NEXT DEVELOPMENT CYCLE
```

The flow is iterative rather than strictly one-directional. If implementation or testing reveals a missing requirement, unexpected dependency or design issue, the developer returns to repository exploration or planning, updates the scope and repeats the relevant steps.

## 3. Responsibilities of each AI tool

### 3.1 Code0 — repository intelligence, architecture exploration and engineering review

Code0 has a central role in the InvTrack workflow because it is used to understand the existing project before changes are planned or made.

Its purpose is to help the developer reason about the repository as a connected software system, rather than looking at isolated files.

#### A. Codebase understanding

Code0 is used to explore the repository and explain:

- The purpose and responsibility of folders, files and modules.
- How the client, API, database and supporting configuration fit together.
- How a request or operation travels through the application.
- Which routes, controllers, services, models, middleware and utilities are related.
- Where a function, schema, component or configuration value is used.
- Dependencies between modules and the possible impact of changing a file.
- Existing implementation patterns, duplicated logic and incomplete areas.

This repository exploration helps establish what is already present before a new implementation is proposed. Code0 findings should be checked against the actual source files and runtime behavior.

#### B. Code Graph and dependency understanding

Where Code0's Code Graph or equivalent repository mapping is available, it is used to investigate relationships across the codebase.

This is especially useful when:

- A feature spans several modules.
- A change to a shared utility may affect multiple callers.
- The developer needs to trace a route into its service and database operations.
- A model or schema is referenced in multiple places.
- A defect may originate outside the file where it appears.
- The impact of a proposed refactor is not obvious.

The goal is to understand the connected implementation and likely change impact before editing.

#### C. Feature and workflow exploration

For a proposed InvTrack capability, Code0 can help map the expected workflow to the existing repository.

For example, a future inventory operation may involve an API route, request validation, authorization, a business service, Mongoose models, a transaction and a response. Code0 can identify which parts already exist, which are missing and which existing modules are relevant.

It should distinguish:

- Existing code and verified behavior.
- Existing but incomplete code.
- Proposed design.
- Missing implementation.
- Potential risks or unanswered questions.

It must not infer that a feature is implemented merely because a folder, placeholder file, package or planned document exists.

#### D. Planning and task breakdown

Code0 is used to prepare structured implementation plans before substantial code changes.

A useful plan identifies:

- The objective and expected behavior.
- Existing implementation to reuse.
- Files to create or modify.
- Files and behavior that must remain untouched.
- The proposed request and data flow.
- Validation, authorization and error handling.
- Database and data-integrity implications.
- Tests and local verification commands.
- Risks, assumptions and rollback considerations.

For Code0 workflows or playbooks that require plan submission and approval, the plan must be submitted and approved in Code0 before work starts. A discussion or approval in another tool does not replace that in-product approval.

#### E. Code review and impact analysis

After implementation, Code0 can independently inspect the changes and assess:

- Whether the implementation follows the existing architecture.
- Whether related routes, services, models and callers remain consistent.
- Whether validation and error handling are complete.
- Whether tenant boundaries and authorization are respected.
- Whether data relationships and indexes are appropriate.
- Whether the change introduces duplication, dead code or unintended side effects.
- Whether the implementation matches the approved scope.
- Which tests or additional checks are still needed.

Code0's static review is a source-inspection activity. It is not proof that the application runs correctly. Runtime and integration behavior must be verified in the developer's environment.

#### F. Documentation support

Code0 can help locate relevant source behavior, identify documentation affected by a change and review whether technical documentation matches the repository. Documentation must still be checked against actual implementation and the project's agreed requirements.

**In summary:** Code0 is primarily the project's repository-understanding, architecture-exploration, planning and independent-review assistant. It helps answer _where should a change happen, how does the existing system work, what could be affected, and what should be checked?_

### 3.2 Codex — implementation, debugging and code-level problem solving

Codex is used primarily to carry out approved engineering work.

Typical responsibilities include:

- Implementing a feature across multiple files.
- Writing backend routes, controllers, services, models and validators.
- Building frontend components and connecting them to APIs.
- Implementing business rules and data transformations.
- Debugging defects and tracing incorrect behavior.
- Refactoring code while preserving existing behavior.
- Writing or updating unit and integration tests.
- Improving error handling and edge-case coverage.
- Explaining code changes and reporting modified files.

Codex should receive a clear requirement and an approved scope. Its instructions should identify applicable InvTrack business rules, files that may be changed, files that must be preserved and the expected verification steps.

Codex output is not accepted solely because it reports success. The developer reviews the diff and runs relevant checks locally. If Codex cannot access a required runtime or database in its execution environment, that limitation is recorded; local verification is performed separately.

**In summary:** Codex is primarily the project's implementation and debugging assistant. It helps answer _how should the approved change be written, corrected and tested at code level?_

### 3.3 GitHub Copilot — in-editor coding assistance

GitHub Copilot supports the developer while writing code in the editor.

Typical uses include:

- Inline code completion.
- Repetitive boilerplate and routine patterns.
- Small helper functions and utilities.
- Simple validation or transformation snippets.
- Test-case scaffolding.
- Comments and small documentation improvements.
- Suggestions based on nearby code.

Copilot is most useful for focused, local coding assistance. Its suggestions are reviewed before acceptance, especially when they involve authentication, authorization, database updates, financial calculations, stock quantities or other business-critical rules.

**In summary:** Copilot is the project's in-editor productivity assistant. It helps answer _what is a useful next code completion or small implementation while I am editing this file?_

### 3.4 ChatGPT — requirements reasoning, technical guidance and documentation

ChatGPT is used as a supporting reasoning and communication assistant throughout development.

Typical responsibilities include:

- Clarifying requirements and converting ideas into explicit behavior.
- Reasoning through InvTrack's business rules and edge cases.
- Discussing architecture alternatives and trade-offs.
- Preparing structured prompts for Code0, Codex and Copilot.
- Explaining errors, command output and tool reports.
- Helping interpret test results and identify missing verification.
- Drafting and reviewing project documentation.
- Maintaining consistency between requirements, architecture, decisions and implementation status.

ChatGPT does not directly establish the state of the local repository. Repository-specific conclusions must be based on files, outputs or tool results actually provided or inspected.

**In summary:** ChatGPT is the project's requirements, reasoning, troubleshooting and documentation assistant. It helps answer _what should the system do, why is a particular approach appropriate, how should the task be communicated, and how should the work be explained?_

## 4. How the tools work together

The tools have complementary responsibilities and are not treated as interchangeable autonomous developers.

| Activity                                          | Primary tool                    | Supporting role                                            |
| ------------------------------------------------- | ------------------------------- | ---------------------------------------------------------- |
| Understand repository structure and existing code | Code0                           | Developer confirms findings                                |
| Trace dependencies and feature flows              | Code0                           | Developer inspects source and runtime                      |
| Explore a proposed feature                        | Code0                           | ChatGPT helps clarify requirements                         |
| Prepare a structured change plan                  | Code0                           | ChatGPT helps refine scope and acceptance criteria         |
| Approve scope and business behavior               | Developer                       | ChatGPT can help assess trade-offs                         |
| Implement multi-file changes                      | Codex                           | Developer reviews and tests                                |
| Complete complex debugging/refactoring            | Codex                           | Code0 can map impact and review                            |
| Inline completion and repetitive code             | GitHub Copilot                  | Developer inspects suggestions                             |
| Independent architecture/code review              | Code0                           | Developer resolves findings                                |
| Local execution and acceptance testing            | Developer                       | Codex can help create tests; ChatGPT can interpret results |
| Technical documentation                           | Developer, with ChatGPT support | Code0 can cross-check repository behavior                  |
| Final acceptance and Git operations               | Developer                       | AI tools provide evidence and recommendations              |

A tool may assist with more than one activity, but its actual contribution should be recorded accurately. Do not attribute an implementation to Code0 if Codex made it, or claim that Copilot reviewed the full architecture when it only provided inline suggestions.

## 5. InvTrack-specific engineering principles for AI-assisted work

AI-generated suggestions and plans must follow the project's domain rules. These rules are particularly important because inventory operations affect quantities, batch eligibility and traceability.

### 5.1 Batch-level traceability

The system tracks stock by product, batch and warehouse. A feature must preserve the chain from purchase and goods receipt through batch, stock movement, sales allocation and customer.

Do not replace batch-level records with a single product-level quantity.

### 5.2 Stock ledger and balances

The stock movement ledger is the source of physical stock history. Batch balances may be maintained as operational read models, but stock-changing services must keep the balance and movement history consistent.

Physical movement history is append-only. Corrections should use compensating records rather than rewriting history.

Reservations do not represent physical stock movement. They are recorded as reservation events and affect reserved quantity.

### 5.3 FEFO and stock eligibility

FEFO is the default dispatch allocation policy. The earliest-expiring eligible batch is selected first, with the agreed tie-break order.

Expired, recalled, blocked, damaged, quarantined or otherwise ineligible batches must not be reserved or dispatched. A user-interface check is not sufficient; the backend must enforce eligibility and recheck balances.

### 5.4 Tenant isolation and authorization

Business-owned data must be scoped to the authenticated user's business. The server derives the business context from authentication, verifies ownership of referenced records and enforces role permissions.

An AI-generated query or service must not trust a client-supplied `businessId` as proof of access.

### 5.5 Atomicity, concurrency and idempotency

Operations that update multiple related records must use an appropriate transaction boundary. MongoDB multi-document transactions require a replica-set-enabled deployment.

Concurrent requests must not create negative stock or allocate the same available quantity twice. Retry-sensitive operations need idempotency protection or an equivalent safe retry design.

### 5.6 Financial and audit integrity

Money must use integer minor units or an explicitly defined decimal representation, not JavaScript floating-point arithmetic for financial totals.

Important operations such as adjustments, FEFO overrides, receiving, dispatch, return disposition, recall and release require appropriate authorization and audit history.

## 6. Task prompt and approval standards

Prompts to AI coding tools should be specific enough to constrain the change.

A substantial task prompt should include:

1. Repository and module context.
2. The problem and desired behavior.
3. The relevant InvTrack business rules.
4. The approved scope and permitted files.
5. Files, behavior and dependencies that must be preserved.
6. Validation, authorization and error-handling expectations.
7. Data-integrity and transaction requirements, where relevant.
8. Tests and exact verification commands.
9. A request to report changed files, results, limitations and unresolved questions.

Avoid broad instructions such as “build the whole inventory system”. Break work into reviewable capabilities with explicit acceptance criteria.

The developer should not approve a plan if it:

- Implements unrelated features.
- Skips repository exploration.
- Conflicts with the agreed business rules.
- Trusts frontend validation for security or stock integrity.
- Silently changes dependencies or lockfiles.
- Omits relevant tests or data migration considerations.
- Includes unrelated formatting or refactoring.

## 7. Review and verification standards

Every AI-assisted change follows these checks as appropriate:

### Source review

- Inspect the complete diff, not only the AI summary.
- Confirm the changed files match the approved scope.
- Check for hardcoded credentials, tokens or local paths.
- Review validation, authorization and error paths.
- Check for accidental changes to package manifests or lockfiles.
- Confirm that existing behavior and project conventions are preserved.

### Technical verification

- Run syntax checks, lint and build commands relevant to the change.
- Run unit and integration tests.
- Start the application and verify affected API or UI behavior.
- Test invalid input and important edge cases.
- Verify database behavior, indexes and transactions where relevant.
- Test tenant boundaries and permissions for protected operations.
- Inspect logs and ensure sensitive information is not exposed.

### Independent review

Use Code0 to inspect architecture and dependency impact when appropriate. Treat its findings as review evidence, not as a replacement for local tests.

### Final acceptance

The developer decides whether the work is accepted, needs correction or remains blocked. AI-generated code is not considered complete until the relevant verification and review have been performed.

## 8. Git, data and environment safeguards

- Inspect `git status` before starting a task.
- Treat pre-existing modified and untracked files as user work until their origin is understood.
- Do not delete, restore, stage, commit or push without explicit developer approval.
- Do not use destructive cleanup commands to make the working tree appear clean.
- Keep `.env`, credentials and tokens out of source control.
- Preserve package lockfiles unless a dependency change is explicitly approved.
- Preserve the root README and its existing encoding unless a separate README change is approved.
- Do not paste real customer, supplier, employee or confidential business data into AI prompts.
- Use synthetic data for development and demonstrations.
- Do not let an AI tool silently expand the task into unrelated features or architectural changes.

## 9. Recording AI-assisted work

Significant AI-assisted activities should be recorded in:

- `CODE0-LOG.md` for Code0 exploration, plans, reviews and findings.
- `PROMPT-RECORD.md` for meaningful prompts sent to AI tools and their outcomes.
- `TESTING.md` for actual verification commands, results and limitations.
- `ARCHITECTURE-DECISIONS.md` for approved technical decisions and trade-offs.

Each record should identify:

- Date or development period.
- Tool used.
- Objective.
- Scope and constraints.
- Actual contribution or output.
- Human review performed.
- Verification evidence.
- Remaining limitations or follow-up work.

Keep the records factual. Do not invent prompts, tool actions, screenshots, test results or approvals.

## 10. Status vocabulary

Use consistent language across code reviews and documentation:

- **Planned:** intended behavior; not implemented.
- **In progress:** implementation has started but is incomplete.
- **Implemented:** code is present; verification may still be incomplete.
- **Partially verified:** some checks passed; further checks remain.
- **Verified:** relevant checks or tests passed and evidence is recorded.
- **Completed:** the agreed scope, implementation, verification, documentation and review are complete.
- **Blocked:** progress is prevented by an identified issue or dependency.

A static review is not a runtime test. A passing health endpoint does not prove that inventory workflows work. A created folder or placeholder file does not prove that a feature exists.

## 11. Continuous improvement

The AI workflow should evolve as InvTrack grows. When a tool's strengths, availability or execution environment changes, the developer may adjust which tool performs an activity. The principles remain unchanged:

- Understand before changing.
- Plan before substantial implementation.
- Keep the developer in control of decisions.
- Use the right tool for the task.
- Review actual source changes.
- Verify in the real development environment.
- Record evidence and limitations.
- Preserve the integrity of the codebase and business data.
