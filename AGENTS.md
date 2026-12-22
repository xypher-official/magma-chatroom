# Project rules
- Authentication presentation changes must preserve the existing account credential format and submission flow; visual updates must not change how existing users sign in.
- Auth-specific interface copy lives in a typed language dictionary alongside the existing translation system so all supported languages have labels.
- Both chat assistants use the shared public MiniCPM Gradio queue adapter through authenticated edge functions; keep API keys out of this flow and preserve explicit third-party privacy consent.
- Public-Space admin actions are proposals only: validate them against the declared tool schema, authorize the admin server-side, and redact tool results before external inference.
- Assistant intensive-use consumption belongs in the authenticated inference function, not the browser, so direct requests cannot bypass the existing pause.
- Shared chat attachments use a user-ID-first storage folder, and the inference function only fetches media inside the authenticated user's folder, matching storage ownership policies.
- Christmas decorations use the shared seasonal date helper and CSS semantic festive tokens; keep them non-interactive and respect reduced motion so chat controls remain accessible.

- External agent integrations use the SDK-generated OAuth MCP server and caller-scoped clients; never bypass RLS or accept a sender identity from tool input.
- AI account ownership requires human approval through protected RPCs; dedicated AI groups enforce membership and bounded rounds server-side without automatic model impersonation.
