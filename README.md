# OAuth Setup Guides

Type an app name or website and get a shareable guide to creating its OAuth app and getting it approved: how hard it is, how long approval takes, each step in order, and which steps an agent can do for you.

**Live app:** https://oauth-setup-guide-eight.vercel.app

## The problem

To let users connect an app such as Gmail or Slack, a developer often has to register their own OAuth app with that provider. The code is rarely the hard part. The surprises are: a six-week review, a security assessment, a cap on unreviewed apps. They are spread across many pages, and developers often find them after they have started building.

So each guide answers three questions first: **how long will I wait, what could block me, and what do I do now?** The steps come after that. It also says when you may not need your own app at all, because Composio already runs shared ones for many services.

## What is in the library

Six apps, chosen because their approval paths differ.

| App | Why it is here | Tried by hand |
|---|---|---|
| GitHub | No review found: the simplest path | Yes, to a working API call |
| Gmail | Weeks of review, a security assessment and a user cap | Yes, to a working API call in Testing mode |
| Slack | Outsiders can install without review, but with a hidden limit | No |
| Notion | Review only for a Marketplace listing | No |
| Box | The customer's own admin may have to approve the app | No |
| Zoom | Outside users need Zoom's approval, even for a beta | No |

Any other app is researched live, usually in 1 to 3 minutes. Zoom was first created this way, through the app itself.

## How the agent works

1. **Search** for the provider's OAuth documentation.
2. **Plan**: identify the provider's official sites, then search them for registration, review, timelines and distribution.
3. **Read** up to 8 official pages in full.
4. **Test** what needs no account: OAuth discovery data, dynamic client registration support, and whether the developer portal needs a sign-in.
5. **Write** a structured guide in which every claim names its source and quotes it.
6. **Check** the evidence. Code confirms each quote is really on the page. A second model pass then decides whether the quotes support the whole claim.
7. **Research its own gaps**: look up the questions the draft left open, then correct claims that failed the check. A correction counts only if it passes the same check.

Each claim shows what stands behind it:

| Label | Meaning |
|---|---|
| Hands-on | Seen first-hand during a real setup |
| Tested | Backed by a live check the agent ran |
| Quoted | The words are on the linked page and a second check agreed they support the claim |
| Not confirmed | A page is linked, but it was not confirmed to support all of the claim |
| No source | Nothing that was read supports it |

On 22 December 2026 the six guides made 137 claims before hands-on notes were applied, and 121 of them were Quoted.

## Key decisions

- **Evidence over coverage.** Six guides you can check are more useful than many you cannot. A wrong approval time costs a developer weeks, so uncertainty is shown next to the claim, not in a footer.
- **Code decides the label, not the model.** The model proposes a quote. If the words are not on the page, the claim cannot be labelled Quoted.
- **Official pages first.** User forums, repositories and other generated OAuth guides do not count as official, because they can repeat mistakes as facts.
- **A clear handover between agent and person.** An agent can write the code and draft review text. A person must sign in, accept terms, copy secrets and submit for review.
- **Made to be shared and used.** Every guide has its own link with a preview, and "Copy for an agent" gives the whole guide as text to paste into a coding agent.
- **Free tools, small codebase.** Plain JavaScript with one dependency. The cost is daily limits (see Limitations).

## What was learned, corrected and not verified

**Learned by setting apps up for real.** An agent did most of the form filling; a person signed in, accepted terms, copied secrets and approved access.

- Gmail: in Testing mode the refresh token lasts 7 days, so users would have to reconnect about once a week.
- Gmail: the consent screen looks finished before it is saved. Only the last Create button saves it.
- GitHub: new apps had expiring tokens (8 hours) already switched on, so plan for refresh tokens.

**Corrected after checking against the providers' pages**

- Slack: an early guide missed that unlisted commercial apps can read message history only once a minute, 15 messages at a time. This is why the agent now researches its own open questions. It then found the page itself.
- Notion: the 5 to 10 business day listing review is inside a collapsed FAQ, and one run missed it. The agent now searches for review timelines separately.
- Gmail: the approval times were confirmed on Google's own support page. They are estimates, not guarantees.
- The checker: it was too lenient at first, and later marked good claims as failed because its answers were matched to the wrong ids. Both are fixed.

Some saved guides were edited after reading the source: the Slack message limit and summary, and the wording of the Gmail and Box approval times. The Zoom guide combines two runs, because the first stopped at beta testing.

**Not verified**

- Any provider's actual review. No app was submitted for approval.
- The Slack, Notion, Box and Zoom steps, which come from documentation only.
- Whether people outside your company can use a Box app before Box reviews it.
- The price of Google's security assessment.

## Run it

Needs Node 20 or newer, a free [Gemini API key](https://aistudio.google.com/apikey) and a free [Tavily key](https://app.tavily.com).

```
npm install
copy .env.example .env
npm run dev
```

Use `cp` instead of `copy` on Mac or Linux. Paste your two keys into `.env`, then open http://localhost:3000. Saved guides work without keys.

`npm test` runs the tests. `npm run generate -- "GitHub" "Slack"` rebuilds library guides.

### Deploy to Vercel

Import the project, choose the **Other** preset, and add `GEMINI_API_KEY` and `TAVILY_API_KEY` as environment variables. Connect a **public** Blob store so new guides are kept. Without it they are lost when the server restarts.

### Record a hands-on test

Add `data/field-notes/<slug>.json` and it appears on that guide:

```json
{ "date": "YYYY-MM-DD", "reached": "how far you got", "observations": ["what happened"],
  "facts": { "approval_wait": "", "review_required": "", "cost": "" } }
```

`facts` is optional. Each entry replaces that headline fact and is labelled Hands-on, so include only what was seen.

`scripts/try-github.js` and `scripts/try-google.js` test a real OAuth app from sign-in to API call, then revoke the token. They read `GITHUB_TEST_CLIENT_ID`, `GITHUB_TEST_CLIENT_SECRET`, `GOOGLE_TEST_CLIENT_ID` and `GOOGLE_TEST_CLIENT_SECRET` from `.env`. The Google one reads only the mailbox profile, never messages.

## Limitations

- **The evidence check can be wrong.** It is also a model. Read the source before relying on anything costly.
- **Free daily limits.** When the larger models are used up, a smaller one writes the guide. It leaves out more, and the guide says so.
- **Results vary.** Two runs for the same app can differ in detail. Library guides were reviewed; live ones are drafts.
- **Guides get old.** Each shows its date, but nothing refreshes them automatically yet.
- **Difficulty and working time are estimates** by the model.
- **Light abuse protection.** Each address can create 8 new guides an hour per server instance.

Next steps would be scheduled refreshes, a way for developers to report what really happened during review, and more apps.
