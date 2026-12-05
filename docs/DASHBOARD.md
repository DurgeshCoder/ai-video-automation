# Admin dashboard

Open `http://localhost:3000` after `docker compose up -d --build`. The React/Tailwind dashboard is built into the existing API image and served from the same origin; no host Vite server or extra public hosting is used.

Sign in with `API_TOKEN` from `.env`. If you have not set one, the local Compose development default is `local-development-token-change-me`. Change this before deployment. The token is stored in this tab's sessionStorage; refreshing restores login after server validation. Sign out clears it. OpenAI and ElevenLabs keys remain environment-only and are never returned to the browser.

## Manage your workspace

- Overview: real job counts, recent jobs, pending approvals and configured-provider status.
- Video library: paginated job list, status filters and search within the loaded page. Open a job to listen to its protected preview, approve its current audio hash, retry a failed attempt or download its completed video. The dashboard never approves or publishes without your action.
- Create video: topic, format, target duration, scene limit, context notes and provider selection. The job captures your current brand/provider defaults. Mock mode supports curated Redis/HTTP topics and uses no paid APIs.
- Brand settings: channel identity, palette, caption groups, motion and visible elements. Advanced JSON exposes the complete validated presentation configuration, including local logo paths and all colors. Save affects new jobs, not existing artifacts.
- Templates: select defaults for all seven template families (title/outro share a family), covering the eight scene types. Scene types are still chosen by the storyboard.
- Integrations: save non-secret OpenAI model and ElevenLabs model/voice/stability/similarity/style defaults. Key status means configured, not that a remote account request succeeded. `ALLOW_LIVE_PROVIDERS=true` is still required in API/worker server environment for paid jobs. Music, R2, Telegram and YouTube remain clearly marked not integrated.
- Automations: named topic lists with intervals from 15 minutes to seven days. New automations default paused. Run now prepares one preview even while paused. Enable schedules the first run one interval later. Topics rotate in order, missed intervals are skipped, and every job still stops at audio approval. Pausing/deleting affects future runs only. Editing resets the next run to one interval from save time. UI times use your browser timezone; database timestamps are UTC.

Automation requests snapshot your current defaults and selected brand/channel at creation. Later changes to workspace settings or profiles do not silently alter existing automations. Edit an automation to choose a different brand/channel; keeping the same IDs preserves the saved snapshot. Recreate it to refresh the same profile snapshot or adopt new provider defaults. Live automation runs can consume provider credits after you enable them. No automatic full render approval or public publishing exists.

## Developer commands

```sh
docker compose up -d --build
docker compose run --rm tools npm run typecheck
docker compose run --rm tools npm test
docker compose run --rm tools node --import tsx scripts/test-admin.ts
docker compose run --rm postman collection run postman/collections/studio --report-events=false
```

Dashboard sources: `dashboard/`. API routes/contracts/scheduler: `src/server/admin/`. PostgreSQL stores defaults and schedules. The worker checks schedules every three seconds; a transaction claims each due occurrence and creates its durable job. Job state and publication boundaries remain unchanged.

This is a single-operator dashboard. Multi-user accounts, credential editing, arbitrary asset uploads, cron/time-of-day schedules, archive/cancel controls, music mixing and public integrations are not implemented. The existing server-side `.env` deployment settings and secrets still require an operator.

## Multiple brands and channel destinations

Open **Brands & channels**. Create a named brand from your current workspace defaults, then customize its full identity, colors, captions, visible elements and template variants. Profile name and on-screen channel name are separate. Changes affect new selections; already-created jobs retain their settings. Archive/restore profiles instead of destroying their history. The existing Learn Code With Durgesh identity was saved as the first profile during UI verification.

On the **YouTube channels** tab, save a display name plus a @handle or UC-prefixed channel ID. These are manually saved destinations, clearly marked **Not connected**. There is no OAuth connection, ownership verification, upload, scheduling or publication approval in this milestone. No real destination was invented or connected; add your actual channel identifier.

**Create video** and **New/Edit automation** both provide brand and target-channel selectors. Workspace defaults and Decide later preserve the previous optional behavior. Selected brand config is resolved on the server, including the narration channel name. Destination metadata appears in job details/library and automation cards. Brand and destination do not need a one-to-one relationship. Archived choices cannot be used for new jobs; existing automations retain their saved-at-creation configuration (audio rendering still requires approval).

UI components are vendored from the official shadcn new-york-v4 registry under `dashboard/src/components/ui`: buttons, Radix dialogs/selects/tabs, cards, badges and inputs. `dashboard/components.json` and the `@` alias support future additions. Theme tokens live in style.css; copied source license is dashboard/SHADCN-LICENSE.md. References: https://ui.shadcn.com/docs/installation/vite and https://ui.shadcn.com/r/styles/new-york-v4/button.json.

Run profile verification with `docker compose run --rm tools node --import tsx scripts/test-brands.ts`. It uses mock providers, creates disposable profile records and leaves mock job snapshots as evidence. Do not use the old live-disabled API regression script against a server with live mode enabled without adapting its live-gate assertion; the current local environment explicitly enables live providers at the user's request.

## Brand logos and palette editing

In a brand’s Customize screen (or workspace defaults), upload/replace/remove a logo. PNG/JPG/WebP up to 5 MB are accepted; images must be static and at most 16 megapixels. Transparent PNG is recommended. Uploads are normalized to PNG, up to 1024×1024, and previewed in the editor and brand cards. Click **Save changes** to persist the selected logo. **Remove** restores the text-logo fallback after saving. The existing **Show logo** toggle still controls visibility in rendered videos.

**Color palette** now exposes color pickers and editable hex values. Expand **All 12 theme colors** for borders, code colors, glow and other supporting colors. **Reset colors** restores the original renderer palette (including its original green video accent), not the neutral dashboard theme. It leaves brand identity, logo, captions and templates alone. **Undo color reset** reverses that reset before saving. **Discard changes** restores the saved editor draft.

Uploaded assets live in the shared `uploads_data` Docker volume mounted at `/app/public/uploads` for API, worker and tools. Back it up together with PostgreSQL and output media. Do not use `docker compose down -v` unless you intend to erase volumes. Old logo files are retained because existing jobs keep immutable references; removal from a brand does not delete historical assets. Dashboard previews require authentication. Existing manually configured public asset paths remain supported by the renderer, but only uploaded hash assets have authenticated dashboard image previews.

Verification: `docker compose run --rm tools node --import tsx scripts/test-logos.ts`, then `docker compose run --rm tools node --import tsx scripts/verify-logo-render.ts` (requires the existing reviewed Redis props/audio artifacts). The latter writes portrait/landscape frame previews to output/logo-review/ and does not call live providers.


## Routed React workspace

The dashboard is a React/Vite SPA with React Router DOM 7.18.7 and Zustand 5.1.0. BrowserRouter provides clean paths: `/`, `/videos`, `/profiles`, `/automations`, `/templates`, `/settings`, and `/integrations`. Express serves the React shell on these known pages, so direct links and refresh work. Old `/#/videos` bookmarks migrate to `/videos`. API authentication remains on `/v1`.

`dashboard/src/App.tsx` defines routes. `layout/StudioLayout.tsx` provides navigation, polling and dialogs. `pages/` contains overview, library and login. `store/studio.ts` centralizes workspace data, session, library filters/view, notifications and dialog state. Form drafts remain component-local. Request/session versions prevent stale responses from restoring logged-out data or replacing newer filter results.

### Theme and remembered login

The sun/moon button on the login screen and header switches dark/light mode. Theme preference persists in localStorage. Dashboard theme does not modify rendered-video brand colors.

Zustand persist stores the operator API token in **sessionStorage**, restoring login across refreshes in that tab. On reload the token is validated against the server before the workspace opens. Logout or a 401 clears it; a transient restore failure allows retry. Provider secrets never enter browser storage. Session storage is accessible to same-origin JavaScript; this is a single-operator local app, not an HttpOnly cookie-based authentication system. No cross-browser-restart persistence is guaranteed. If browser storage is disabled, login works in memory only.

The library offers grid/list views and status tabs. Grid covers are illustrative topic cards, not extracted video frames. Search is limited to the loaded page of up to 50 jobs. Existing audio approval, download, brand editor and automation workflows are retained. Deletion and remote storage remain pending.

Official references: [React Router](https://reactrouter.com/start/declarative/installation), [Zustand persist](https://zustand.docs.pmnd.rs/reference/middlewares/persist.html).


## Creating a production video

1. Save your brand and actual YouTube destination in **Brands & channels**. Channel records only save the intended destination; OAuth/publishing is not implemented.
2. Open **Create video** and choose **Production video** for OpenAI + ElevenLabs. This is preselected when live providers are fully configured. **Test the workflow** uses only mock fixtures and synthetic speech. The choice is shown before any billable request.
3. Select the brand and destination, enter a topic, choose portrait/landscape, and optionally supply source notes. The production preset targets 75-second Shorts with up to 8 scenes. Duration is an estimate. Advanced controls can adjust it and provider selections. The accepted voice/model and brand configuration are retained.
4. Choose **Create video · preview first**. Listen to the preview in the job details and approve audio. Full narration, captions, animation, render and validation then run. Download the ready MP4. Quality and publication approval remain separate.

The animated timeline reflects the persisted server status: Script & storyboard → Voice preview → Your audio approval → Voiceover & captions → Animate & render → Quality checks → Video ready. Polling occurs every 3 seconds. The active phase animates; waiting and failure remain explicit. Desktop uses a horizontal timeline and mobile a vertical one; reduced-motion preference disables animation. There is no fabricated render percentage or ETA. Rendering checks verify media integrity, not factual accuracy or audience performance.

Reproduce the brand/channel mock end-to-end check (creates only disposable profiles, retains the test job for inspection):

```sh
docker compose run --rm tools node --import tsx scripts/test-creation.ts
```

### Delete videos
Grid/list cards and project details include Delete video with a shadcn confirmation. Completed, failed and awaiting-audio-approval projects are eligible; active jobs are disabled and the API enforces the same rule. Deleting cleanup failures remain in All videos with Retry deletion. Removal refreshes library and counts. Shared narration cache/logos and schedules are retained; deleting is permanent and does not affect YouTube.

## Accounts, media and publishing
The new Accounts & media page manages encrypted provider accounts, music assets, MinIO readiness and Google OAuth connections. Both create-video and automation editors select named provider accounts and optional music/ducking settings. Completed job details include Review YouTube publishing with editable SEO, destination, visibility/schedule, audience/disclosure and separate approval. See [configuration and recovery](RESOURCES_AND_PUBLISHING.md). No real channel is connected until the user completes Google consent.
