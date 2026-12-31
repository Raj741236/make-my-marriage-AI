# Make My Marriage

## Learning project

- Prioritize clear explanations, simple implementations and small working features. Defer production infrastructure and scaling work unless requested. Keep basic safeguards for credentials, user data and external services.
- Run the smallest relevant checks for each change. Reuse existing tests and add coverage only for important behavior or a specific regression. Reserve full suites and cross-browser runs for explicit requests or changes with broad impact. Skip application tests for documentation-only edits.
- Conserve tokens. Read only relevant context, summarize test output and keep progress updates, reports and milestone entries brief. Explain the main concept, what changed and any unresolved issue.

## Project status workflow

- Read [Project Status](docs/Project%20Status.md) before planning or implementing a feature. Check the relevant code and design documents for the feature's scope.
- Work incrementally. Keep the current feature separate from later milestones unless the user asks to combine them.
- Update `docs/Project Status.md` in the same change as each major feature or milestone. Refresh **Current progress**, including what works, what remains pending and the next planned feature when known.
- Append a dated milestone entry when a major feature is completed. Summarize user-visible behavior, important implementation decisions, verification performed and any limitations. Include commit references only when already known. Preserve completed milestone history.
- If work spans sessions, record meaningful partial progress and blockers under **Current progress**. Mark a feature complete only when its intended scope is implemented and verified. Identify placeholders, sample data and unfinished integrations explicitly.
- Keep minor styling changes and routine fixes out of the milestone history unless they change the recorded feature status. Before handing off a major feature, confirm the tracker matches the code and mention the status update in the handoff.
