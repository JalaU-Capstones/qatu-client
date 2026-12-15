# Password recovery — client verification (ADR-022 / SP-35)

The recovery pages share the same `q-auth__layout`, ambient background, card,
tokens, responsive breakpoints, typography, and focus behavior as `/login` and
`/register`. The recovery stylesheet does not paint a second left-column
background, so there is no vertical seam at the desktop grid boundary.

## User flow

1. `/login` links to `/forgot-password`.
2. The initial forgot-password form includes the secondary
   **Volver a iniciar sesión** link and always shows a generic acknowledgement.
3. The API sends a link whose target is exactly:
   `http://localhost:5173/reset-password?token_hash=...&type=recovery` in local
   development, or the equivalent production `FRONTEND_URL`.
4. `/reset-password` accepts the token hash in the query string or hash
   fragment, scrubs the URL immediately, and exchanges it with the API.
5. Only after a successful exchange does the password form render. After a
   successful reset the page confirms the change and returns to `/login`.

The browser never stores recovery credentials in `localStorage` or
`sessionStorage`. See the API repository's
[`PASSWORD-RECOVERY.md`](../../api/.docs/PASSWORD-RECOVERY.md) for Supabase
configuration, Inbucket, SMTP, and Dashboard steps.

## Local verification

Start Supabase and the API first, then the Vite client:

```bash
cd ../api
npx supabase start
pnpm dev

cd ../client
pnpm dev
```

Open Mailpit/Inbucket at `http://localhost:54324`, submit a known account at
`http://localhost:5173/forgot-password`, and verify the captured link contains
`token_hash` and `type=recovery`. The link must land on the reset page and the
address bar must be cleaned before the server exchange completes.

Run the automated checks from the client directory:

```bash
pnpm lint
pnpm test
pnpm test:coverage
pnpm test:e2e:recovery
pnpm test:e2e:auth
```

The recovery E2E requires a live API health endpoint. Full token-consuming
controls require a fresh token hash from the captured local email, supplied
privately as `E2E_RECOVERY_TOKEN_HASH`; never commit or print that value.

## Visual and accessibility contract

- Desktop uses the shared split layout; the ambient blobs continue across the
  layout rather than stopping at 50%.
- Tablet and mobile use the same single-column behavior and card proportions as
  auth pages.
- Light and dark themes use the shared semantic tokens.
- Inputs expose labels, `autocomplete`, `aria-invalid`, and focus rings.
- Status, error, and success panels use `role="status"` or `role="alert"` and
  remain keyboard reachable.
- The forgot-password form's secondary login action uses the same `q-auth__forgot`
  treatment as the login form.

## Wiki-ready decision summary

**ADR-022 / SP-35:** the client consumes only the token-hash callback contract;
it does not follow Supabase's default `ConfirmationURL`/fragment session flow.
The URL is scrubbed before exchange, the server owns the recovery session, and
the pages intentionally reuse the authenticated shell design system.
