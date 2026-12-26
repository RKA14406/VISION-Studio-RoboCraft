# Connection and permission matrix

This table describes the Phase 5+6 build. Configured means the host supplied settings. Only an observed successful response is evidence of a working external request. No account credential belongs in a browser form or evidence file.

| Service | Candidate status | Verification and boundary |
|---|---|---|
| [GitHub REST](https://docs.github.com/en/rest/repos/repos#get-a-repository) | Requires authorization per read | One live public repository GET verified against the project named by the owner. One separate refusal produced no external request. Only the owner/repository path goes to api.github.com. No token, redirects, private contents, writes or account connection. |
| [Google Workspace](https://developers.google.com/workspace) Sheets | Requires authorization | Read the bound range through an explicitly authorized model employee. Tested with controlled transport. |
| Drive | Requires authorization | Same-task files, exact digest and destination, 60-second approval, private single-user checks, independent remote verification. Controlled approval, refusal, replay protection and shared-folder/file rejection. No live upload in this release. |
| [Groq](https://console.groq.com/docs) and [OpenAI](https://platform.openai.com/docs) | Ready to configure | Use one host-selected adapter, employee model and spending cap. Model routing is opt-in. Controlled provider tests only. |
| Playwright Chromium | Local, verified | Offline HTML rendering with scripting disabled, for PNG charts and PDF documents. Install the matching Chromium build. |
| Python and FFmpeg | Local, verified | Fixed drawing and caption templates for PNG and MP4. No remote image generation. |
| Ollama and test inbox | Optional, disabled by default | Separate client-project workflow in CLIENT_PROJECTS.md. Its local inbox does not prove customer delivery. |
| [Gmail](https://developers.google.com/workspace/gmail/api/guides), [WhatsApp](https://developers.facebook.com/docs/whatsapp/), [Meta](https://developers.facebook.com/docs/graph-api/) | Planned | No outbound messaging or publishing. No application or provider review requested. |
| [Replit](https://docs.replit.com/) and [MCP](https://modelcontextprotocol.io/) | Unavailable | No remote code runner or dynamic tool registration. No arbitrary tool endpoints or credentials accepted. |
| General web research, private repository code and remote image/video services | Unavailable | Use approved company facts, supplied passages, public repository metadata and the local renderers within their documented limits. |

## Operating modes

Human-led enforces review on every granted tool and refuses delegation and Drive uploads. A configured model can still generate recommendations within its cost limit. Human-assisted preserves the owner's individual review policies. Bounded autonomous accepts only owner-started, local, zero-model-spend work, with no connected account. Mandatory external approvals apply irrespective of employee preferences. Unspecified legacy modes retain existing permissions.

## Design references

The implementation retains the current React, Three.js and DOM architecture. The [Flowfy](https://tryflowfy.com/) and [Replit](https://replit.com/) references informed owner-facing objectives and review. [React](https://react.dev/), [R3F](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [Three.js](https://threejs.org/docs/) and [React Flow](https://reactflow.dev/learn) informed scene invalidation and graph interactions. The graph uses the project's existing event and layout data. See [Playwright snapshots](https://playwright.dev/docs/test-snapshots) and [accessibility testing](https://playwright.dev/docs/accessibility-testing) for visual and accessibility testing references. Existing project frontend, R3F, browser and E2E skills were installed. No new runtime framework or unreviewed plugin was installed.
