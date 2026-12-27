# CineChat — Watch It. Talk About It.

Rebrand and re-architect the application around your **CineChat** retro marquee identity: fixing the Vite WebSocket unhandled rejection error, establishing a reader-friendly light paper default with an optional burgundy-theater dark mode, and expanding movie reviews into a true social **"Watch It. Talk About It."** experience with threaded replies and per-film Spoiler Watch Rooms.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Preferences from Clarification**
> - **Reader-Friendly Light Default**: Light mode uses a soft, airy marquee-cream paper canvas (`#FAF7F0`) with crisp warm charcoal ink (`#1F1618`) so browsing reviews and long conversations stays effortless on the eyes. Dark mode flips to the retro logo's deep theater burgundy (`#1A0A0E`).
> - **Social Experience ("Watch It. Talk About It.")**: Preserves Rotten Tomatoes-style Fresh/Rotten % scores and IMDb 1–10 ratings while adding **threaded replies** on reviews and dedicated **Spoiler Watch Rooms** for every movie.
> - **Marquee Logo Placement**: Displays `/assets/aistudio/Retro_marquee_2x_6b45ba13.png` as a framed hero centerpiece on Home and a compact marquee badge paired with the **CineChat** wordmark in the top navigation bar.

- **Preserving Your Existing Movies & Reviews**: Existing persisted movie entries, official posters, critic reviews, and community reviews remain intact and automatically carry forward into the CineChat interface.
- **Fixing the `@vite/client` WebSocket Error**: The `[vite] failed to connect to websocket (Error: WebSocket closed without opened.)` unhandled rejection occurs because Vite middleware was initialized without an attached HTTP server upgrade handler (and without disabling the Vite WebSocket client when HMR is turned off). Binding Vite cleanly to the Express HTTP server when HMR is active—and cleanly disabling Vite WebSocket connections when HMR is disabled—eliminates the crash.

---

## 1. Overview & Core Concept

- **What It Does**: **CineChat** combines multi-decade movie discovery (official studio posters, cast, director, runtime, MPAA rating, synopsis, and live all-years lookup) with Fresh/Rotten + 1–10 community scoring, threaded review conversations, and movie-specific **Spoiler Watch Rooms** where fans discuss twists, endings, and standout scenes together.
- **Target Audience**: Movie buffs, film clubs, and casual viewers who want a comfortable, inviting space to check trusted scores, read spoiler-safe takes, and jump straight into lively post-watch discussions with followers.
- **Key Value**: Moves beyond one-way rating cards into a two-way cinema club—keeping discovery fast and eye-friendly while making every film a place to both rate and talk about what you just watched.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Home & Marquee Entry**: Visitors land on a calm, cream-paper page anchored by the **CineChat — Now Showing** retro marquee centerpiece alongside universal all-years movie search, live external search results with one-click detail import, trending community conversations, and the multi-decade poster catalog.
  2. **Movie Page ("Watch It" + "Talk About It")**: Clicking any film opens its full dossier (official poster, director, cast, country, language, runtime, synopsis, Dual Tomatometer/Community Scoreboard) paired with a clean segmented view:
     - **Critic & Community Reviews**: Score 1–10, pick Fresh/Rotten, attach up to 3 vibe tags, mark spoilers, upvote Helpful, and expand **threaded replies** directly under any review.
     - **Spoiler Watch Room**: A dedicated live-feeling discussion room per film gated behind an intentional *"I've watched it — enter Spoiler Room"* reveal toggle, with topic prompts (e.g., *Ending Explained*, *Favorite Scene*, *Hot Take*), real-time reply threads, and reaction upvotes.
  3. **Discussions & Reviews Feed**: A global stream filtering across all movies by Fresh/Rotten, reaction tags, or active Watch Room threads, letting users jump directly into active film conversations.
  4. **Critic Studio, Watchlist & Share Cards**: Manage your critic handle/bio, curate a personal Watchlist, and generate shareable CineChat permalinks and social captions.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: **Sunlit Cinema Editorial meets Retro Marquee** — airy broadsheet readability drawn from museum/editorial design rules, warmed with subtle marquee crimson (`#B91C1C`) and coral (`#F43F5E`) accents derived directly from your logo.
  - *Color Palette & Dual-Theme Tokens*:
    - **Light Mode (Default — Reader-Friendly Paper)**:
      - Dominant Canvas (`--background`): `#FAF7F0` (soft warm marquee cream—low glare, high legibility)
      - Structural Cards (`--surface`): `#FFFFFF` with delicate `#EAE2D6` 1px hairline borders
      - Primary Ink: `#1F1618` (deep espresso charcoal); Muted Metadata: `#6E5D61`
      - Primary Action Accent: `#C81E2B` (marquee crimson) with `#F59E0B` (marquee bulb amber) strictly for star ratings and highlight numerals
    - **Dark Mode (Evening Theater Mode — Optional Toggle)**:
      - Dominant Canvas: `#16090C` (deep logo burgundy-black)
      - Structural Cards: `#211015` with `rgba(255, 243, 214, 0.12)` hairline borders
      - Primary Ink: `#FFF7EA` (marquee cream) with coral-rose `#FB5A6C` interactive highlights
  - *Typography & Hierarchy*:
    - Display Headings: `Bricolage Grotesque` (bold, warm character echoing retro marquee geometry; `text-wrap: balance` to avoid orphan words)
    - Body & Review Prose: `Plus Jakarta Sans` (15–16px, relaxed 1.65 line-height, 65–75ch reading measure)
    - Scores, Runtimes & Years: `JetBrains Mono` with `tabular-nums`
  - *Layout, Restraint & Top Bar Contract*:
    - Clean 3-zone header: `[Compact Marquee Logo + CineChat Wordmark]` — `[Discover, Watch Rooms, Critic Studio, Watchlist]` — `[Post Review CTA]`.
    - Zero-pill metadata discipline: release year, runtime, MPAA rating, timestamps, and Fresh/Rotten text render as clean unboxed `·`-separated typography (`88% Fresh · 8.6 / 10`), never stacked pill badges or thick left accent stripes.
    - Theme switch (`Light` / `Theater Dark`) lives in the editorial utility bar below the header rather than crowding the navbar.

- **Interactive Feedback & Motion**:
  - Subtle 150–200ms hover lift and border transitions (`cubic-bezier(0.16, 1, 0.3, 1)`), respecting `prefers-reduced-motion`.
  - Inline validation, loading spinners during external film enrichment, graceful poster image fallbacks, and spoiler-protection curtains before revealing Watch Room discussions.

---

## 3. Key Product Decisions & Trade-Offs

- **Reader-Friendly Light Canvas Over Heavy Dark Default**:
  - *Chosen Approach*: Default to warm cream `#FAF7F0` paper with dark `#1F1618` ink, placing the burgundy-dark palette from the logo inside the hero marquee frame and the optional Dark Mode switch.
  - *Why*: Long-form reviews and nested reply threads are dramatically easier and less tiring to read on warm light paper, while preserving the signature marquee identity.
  - *Alternatives Considered*: Defaulting the entire viewport to `#1E090E` burgundy—rejected to avoid eye fatigue during extended reading.
- **Persistent Threaded Replies & Watch Rooms in Express JSON Store**:
  - *Chosen Approach*: Extend the existing server-backed store with `reviewReplies` and `watchRoomMessages` arrays (referencing `movieId` and optional `parentReplyId` / `reviewId`) alongside `movies`, `criticReviews`, and `followerReviews`.
  - *Why*: Replies, helpful votes, and Watch Room conversations persist immediately across refreshes and shareable links without requiring sign-up walls.
  - *Alternatives Considered*: Browser-only `localStorage`—rejected because community discussions must be visible across sessions and shared links.
- **Reliable Vite Dev Socket Lifecycle**:
  - *Chosen Approach*: Attach Vite's HMR WebSocket cleanly to the underlying Node `http.Server` when HMR is active, and explicitly disable both Vite WebSocket client injection and HMR server hooks when `DISABLE_HMR=true`.
  - *Why*: Eliminates the unhandled promise rejection at `@vite/client:234:39` behind reverse-proxy iframes while keeping production builds unaffected.

---

## 4. Technical Architecture & Data Strategy

- **Architecture & Component Diagram**:

```
┌───────────────────────────────────────────────────────────────────────────┐
│                         CineChat Express + Vite Server                    │
│  ┌──────────────────────────────┐     ┌────────────────────────────────┐  │
│  │ HTTP Server + Vite Middleware│     │ REST API (/api/*)              │  │
│  │ - Safe HMR / WS Disable Fix  │     │ - Bootstrap, Search & Import   │  │
│  │ - Static dist/ in Production │     │ - Reviews, Replies, WatchRoom  │  │
│  └──────────────┬───────────────┘     └───────────────┬────────────────┘  │
└─────────────────┼─────────────────────────────────────┼───────────────────┘
                  │                                     │
                  ▼                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                          CineChat React Client                            │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │ Top Bar (Compact Marquee Badge + CineChat | 4 Nav Links | Post CTA) │  │
│  └─────────────────────────────────────────────────────────────────────┘  │
│           │                    │                    │                     │
│           ▼                    ▼                    ▼                     │
│  ┌─────────────────┐  ┌──────────────────┐  ┌──────────────────────────┐  │
│  │ Home View       │  │ Movie Detail     │  │ Watch Rooms & Feed       │  │
│  │ - Marquee Hero  │  │ - Full Credits   │  │ - Active Film Threads    │  │
│  │ - Global Search │  │ - Dual Scores    │  │ - Filter by Vibe/Status  │  │
│  │ - Active Rooms  │  │ - Review Threads │  │ - Spoiler-Protected Feed │  │
│  │ - Decade Wall   │  │ - Spoiler Room   │  │                          │  │
│  └─────────────────┘  └──────────────────┘  └──────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - Existing entities (`CriticProfile`, `Movie`, `CriticReview`, `FollowerReview`) are preserved seamlessly.
  - New social entities:
    - `ReviewReply`: linked to either a `criticReviewId` or `followerReviewId`, storing `authorName`, `text`, `helpfulCount`, and `createdAt`.
    - `WatchRoomMessage`: linked to `movieId`, optional `parentId` (for nested replies), `topic` (`General Chat`, `Ending Explained`, `Favorite Scene`, `Hot Take`), `authorName`, `message`, `upvotes`, and `createdAt`.
  - Client-side preferences (`cinechat_theme`, `cinechat_watchlist`) persist cleanly in `localStorage` (preserving existing saved watchlist items).

- **Interactive Component & State Mapping**:
  - **Theme Switch**: Toggles `.dark` on `document.documentElement` using `@custom-variant dark` so every surface, border, and text token shifts cleanly between Reader Light (`#FAF7F0`) and Theater Burgundy Dark (`#16090C`).
  - **Review Thread Composer**: Inline "Reply" toggle under each Critic or Community review expands a validated composer (`authorName` + `text`) that posts to `POST /api/replies` and updates the thread immediately without losing scroll position.
  - **Spoiler Watch Room**: Displays room message count before entering; clicking *"Enter Spoiler Room"* unlocks the movie's topic filters, reply buttons, upvote counters (`POST /api/watch-room/:id/upvote`), and live discussion composer (`POST /api/watch-room`).
  - **Global Search & Import**: Continues querying multi-decade movie metadata and official posters, enriching full credits before opening the film's Detail & Watch Room workspace.
