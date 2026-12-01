<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep catalog fixtures in `src/data`, client query/action adapters in `src/lib/api.ts`, and Supabase operations in `src/lib/studio.functions.ts` so UI components do not own persistence.
- Use TanStack file routes and Query for page navigation and cached Supabase data; the template router remains authoritative.
- Keep account/admin routes under the client-only authenticated layout, validate admin roles server-side, and use one root auth subscriber with private-query cache teardown to prevent cross-account leakage.
- Keep weekly schedule editing in its own component so per-barber availability stays separate from general studio settings.
- Define presentation styles and colors in the global design system, with shared controls using shadcn variants.

- Keep public catalog presentation in validated JSON documents and transactional booking/inventory/review rules in SQL RPCs; roles and protected customer data use separate RLS tables.
- Public availability returns only barber, date, time and duration; never return customer identifiers from public queries.
- Catalog media is validated before persistence; public Storage buckets are unavailable on this connection, so uploaded media remains in catalog documents until a private-storage delivery flow is added.
