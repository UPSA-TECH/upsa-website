# Portal API reference

The Django backend behind the Mentor Portal. This describes what is built and running. The code is in `backend/portal/` (`views.py`, `serializers.py`, `urls.py`) and is covered by `backend/portal/tests.py`.

Base URL: `http://localhost:8000` locally, the deployed backend in production. Every path below starts with `/api/`.

## Conventions

**Authentication.** Every endpoint except `GET /api/health/` needs the signed-in member's Clerk session token:

```text
Authorization: Bearer <Clerk session token>
```

The backend verifies the token's signature, issuer, expiry (with 10 seconds of clock tolerance) and the site it was issued to, then maps it to a local user, creating one on first sight. The website gets the token from Clerk's `getToken()`. Nothing in a request body is ever trusted as "who is asking": the caller always comes from the token.

**Ids.** Every id is an integer. A member's id is the same everywhere (`id`, `fromId`, `toId`, `memberIds`, `senderId`).

**Times.** ISO 8601 UTC strings, e.g. `2026-09-28T01:00:53.789497Z`.

**Ownership is checked in the query.** Asking for something that isn't yours returns **404**, the same as something that doesn't exist, so ids can't be probed.

**Errors.**

| Status | Meaning |
| --- | --- |
| 400 | Validation failed. The body is a message, a list of messages, or `{field: [messages]}`. |
| 401 / 403 | Missing, invalid or expired token. |
| 404 | Not found, or not yours. |
| 429 | Rate limit hit. See below. |

**Rate limits** (per signed-in member): 600 requests/minute overall. Writes only: connection requests 30/day, messages 60/minute, uploads (resume and photo) 20/hour, reports 10/day, blocks 60/day. Reads are never counted against the write limits.

## Health

`GET /api/health/` (no auth) returns `{"success": true, "message": "UPSA Django backend is running!"}`.

## The signed-in user

`GET /api/users/me/` returns `{"id": <int>, "clerk_id": "<clerk user id>"}`. Useful for checking a token works.

## Profiles

A profile is created empty the first time `/api/members/me/` is called.

```text
id                  integer (read only)
name, headline      strings
university, major   strings
company, role       strings (professionals)
industry, location  strings
bio                 string
skills              array of strings
referralsAvailable  boolean, default false. The one visibility opt-in left - a verified
                    professional is discoverable by default (see Discover below); this only
                    controls whether "referral" is offered as a request reason and shown as
                    a note on their profile. Only working members (isProfessional) can turn it
                    on: a student's `referralsAvailable: true` is refused with 400, and becoming
                    a student turns it off.
mentoringAvailable  boolean, default false. Any member, student or professional, can turn it on.
                    Shown as a Mentoring pill, filterable in Discover, and required before
                    anyone can send them a `mentorship` request.
mutualCount         integer, READ-ONLY. How many of the caller's connections this member is also
                    connected to (cancelled connections don't count). Always 0 on your own profile.
isProfessional      boolean, default false. Self-serve - a member sets this themselves to list
                    in Discover. The backend rejects `isProfessional: true` with a 400 unless
                    `company` and `role` are both non-blank (either already saved or sent in
                    the same request). No admin review step: there's no reliable way to verify
                    anyone's claimed employer anyway (same gap LinkedIn has). See "Reporting a
                    profile" below for the reactive alternative.
currentlyStudying   boolean, default false. With isProfessional it gives the member's status:
                    student (not professional, studying), working (professional, not studying)
                    or working and studying (both true).
hidden              boolean, the member's own deactivate/reactivate switch. Hides the profile from Discover and other members, and blocks sending requests, accepting, messaging and sharing resumes (403) until turned back off
deactivated         boolean, READ-ONLY. Admin suspension: same effect as hidden, but the member can't lift it
avatarUrl, hasAvatar   read only; the photo (see below)
emailNotifications  boolean, default true. Only the owner ever sees this field.
```

| Method and path | Notes |
| --- | --- |
| `GET /api/members/me/` | Your profile. |
| `PATCH /api/members/me/` | Partial update of any field above except `id`, `avatarUrl`, `hasAvatar`. Setting `isProfessional: true` without `company`/`role` filled in returns 400. See "Status" below for what a status change needs. |
| `GET /api/members/{id}/` | Someone else's profile. 404 if they are hidden, suspended (deactivated) or their user is disabled. Never includes email or resume, and omits `emailNotifications`. |

### Status

A PATCH that sends `isProfessional` or `currentlyStudying` is checked against the status it results in. Missing fields return 400 keyed by field (for example `{"role": "Add your job title."}`):

| Status | Required |
| --- | --- |
| Student | `university`, `major`, `location` |
| Working | `company`, `role`, `location` (`university` is kept as alma mater if set) |
| Working and studying | `company`, `role`, `university`, `major`, `location` |

Saving as a student clears `company` and `role` and turns `referralsAvailable` off. A PATCH that doesn't touch either flag, such as the Settings switches, is never checked this way.

Status and company changes also keep Work experience and Education in step, in the same transaction. They only happen when the status, company or university actually changes in that PATCH (or on the first save of a brand-new profile). Nothing is ever deleted, and every step is safe to repeat: switching back and forth reopens the entry it just ended instead of adding another. Companies and schools are matched case-insensitively. A current job has no `endDate` or is `currentlyWorking`; a current education entry is `currentlyStudying` or has an `endYear` after this year.

| Change | Work experience | Education |
| --- | --- | --- |
| First save as working | Current entry at the company, starting this month | |
| First save as a student | | Current entry for the university and major, `endYear` = `graduationYear` |
| First save as working and studying | Current entry at the company | Current entry for the university and major |
| Working, or working and studying, to student | The current entry at the old company ends today. If there's none (and none already ended this month) one is added, ending today, starting at the optional `jobStartedOn` (`YYYY-MM-DD`, not in the future) | |
| Student to working (graduated) | Current entry at the company: kept, reopened if it ended this month, or added starting this month | The current entry at their university ends this year |
| Student to working and studying | Same as above | |
| Working and studying to working (finished study) | | The current entry at their university ends this year |
| Working to working and studying (started study) | | A current entry for the university and major: kept, reopened if it finished this year, or added |
| A working member saves a different company | The entry at the old company ends today; a current one at the new company starts this month | |
| A member who is studying (student, or working and studying) saves a different university | | The current entry at the old university ends this year; a current one at the new university is kept, reopened if it finished this year, or added |

Start dates are required. Whenever a status change has to **add** a new entry (rather than keep, end or reopen one), the PATCH must say when it started, or it's refused with 400 and nothing is saved:

- a new education entry needs `studyStartYear` (write-only integer, 1950 to next year, not after `graduationYear`);
- a past job added when switching to student needs `jobStartedOn` (not in the future). A new current job uses `jobStartedOn` when given, otherwise the first of this month.

The only entry added without a start date is the old job when a working member changes company and that job was never on their experience; there's no field for it.

The entry endpoints themselves (`/api/members/me/education/` and `/api/members/me/experience/`) require `startYear` / `startDate` when adding, refuse clearing them, and refuse an end before the start. Older entries saved without a start can still be edited.

`graduationYear` (write-only integer) must be from last year to six years ahead, or 400. It's required (400 `{"graduationYear": ...}`) whenever the saved status is student and the status or university changes in that PATCH; saves that touch neither, such as the Settings switches, don't need it. A student who sends it also updates the end year of their current education entry.

### Reporting a profile

**Blocking.** `POST /api/members/{id}/block/` blocks a member (201, idempotent) and ends any connection and pending request between you. `DELETE` on the same URL unblocks (204). `GET /api/blocks/` lists the people you've blocked as `[{id, name, avatarUrl, blockedAt}]`. A block works both ways: neither person can see the other's profile (404), find them in Discover, send a request, accept one, or message (403). Throttled to 60/day.

`POST /api/members/{id}/report/` - any authenticated member, body `{reason}` (optional, max 300 characters). Returns 201, or 200 if you'd already reported that profile (a no-op, not an error - at most one report per reporter per profile). 400 if you try to report yourself. Throttled to 10/day per user.

Once **3 distinct members** have reported the same profile, it's marked `flagged_for_review` in the Django admin (not exposed via this API) for an admin to look at. Reporting never auto-hides anyone from Discover by itself - an admin decides whether to deactivate the account after reviewing.

**Profile photo.** JPG, PNG or WEBP, up to 20 MB.

| Method and path | Notes |
| --- | --- |
| `POST /api/members/me/avatar/` | Multipart form, field `file`. Returns 201 and the profile. Replaces any existing photo (the old file is deleted). |
| `DELETE /api/members/me/avatar/` | Removes the photo and its file. Returns 200 and the profile. |

The upload must be a real image (it is decoded and checked), no more than 25 million pixels, and is stored as a small WebP of at most 256 pixels on its longest side. The original is not kept. `avatarUrl` is a full URL when R2 is configured (public photos are cached by browsers and the CDN for a year; every upload gets a new name), or a path on the backend in local development.

## Discover

`GET /api/professionals/`: paginated, 20 per page, ordered by name. Response is `{count, next, previous, results: [profile, ...]}`; `next` is `null` on the last page.

Lists every member who has **finished onboarding** (students and professionals alike) and isn't hidden, suspended or disabled. With no search or filter, people you're already connected to are left out, since they're on your Connections page. `isProfessional` is self-serve and isn't verified by anyone.

| Query parameter | Effect |
| --- | --- |
| `page` | Page number, default 1 |
| `search` | Case-insensitive match on name, headline, role, company, university, major or skills |
| `company`, `industry`, `university` | Case-insensitive partial match. `company`, and the company part of `search`, only match working members, so a student's past job doesn't count |
| `city` | Case-insensitive partial match on `location` |
| `referralsAvailable=true` | Only people open to referral conversations |
| `mentoringAvailable=true` | Only people open to mentoring |

Each profile in the results carries its `mutualCount`. It is worked out for the whole page in one extra query, not per profile.

## Home

`GET /api/home/` returns what the Home page needs beyond profile, requests and connections:

```text
mentoringCount   members open to mentoring
referralsCount   members open to referrals
suggestions      up to 8 profiles, each with mutualCount and a `reason`
reason           always mutual
```

Both counts cover the same members Discover would show you (finished onboarding, not hidden, suspended or blocked in either direction) and never include you.

Suggestions are people you may know, computed from the connections table on each request and never stored. Only members connected to at least one of your connections are suggested, most mutual connections first. With no such members the list is empty, and Home shows a few members from Discover instead. Never suggested: you, your connections, anyone blocked in either direction, anyone with a pending request with you in either direction, and anyone hidden, suspended or without a finished profile.

## Connection requests

```text
id, fromId, toId, requestType, message, status, createdAt, updatedAt
requestType   connect | referral | mentorship
status        pending | accepted | declined | cancelled | expired
updatedAt     when the status last changed (for a finished request, when it ended)
```

`connect` is a general "let's talk" request, available for anyone in Discover. The other two are bigger, more specific asks and each needs the recipient to have opted in: `referral` (being referred for a job) needs `referralsAvailable`, and `mentorship` needs `mentoringAvailable`. Sending either to someone who hasn't opted in returns 400.

A request that stays pending for 30 days with no answer becomes `expired`. This happens lazily whenever either member's requests are listed, synced or acted on, so `/api/sync/` changes version when it happens. Expiry isn't a decline: it starts no cooldown, and the sender can send a new request straight away. An expired request can't be accepted, declined or cancelled (404).

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /api/requests/?direction=incoming` or `outgoing` | you | Default `incoming`. Not paginated. |
| `POST /api/requests/` | you | Body `{toId, requestType, message}`. `fromId` comes from the token. 400 if you send it to yourself; if the member isn't discoverable or either of you has blocked the other (same message for both, so a block isn't revealed); if a pending request already exists between you in either direction; if you're already connected; or within 30 days of that member declining your last request (an expired request doesn't count). Emails the recipient. |
| `POST /api/requests/{id}/accept/` | recipient only, while pending | Returns 201 and the new **connection**. 400 if either of you has blocked the other, or you're already connected (the database allows only one live connection per pair). Emails the requester. |
| `POST /api/requests/{id}/decline/` | recipient only, while pending | Returns the request. No reason is taken, and only the requester ever learns of it. |
| `POST /api/requests/{id}/cancel/` | requester only, while pending | Returns the request. |

## Connections

```text
id, requestId, memberIds [a, b], status, since, lastMessage
status        active | cancelled   (accepting a request creates it active; cancel is the only change)
lastMessage   { text (first 140 characters), senderId, createdAt } or null
```

`lastMessage` is stored on the connection, so listing connections shows a preview of every conversation without a query per conversation.

| Method and path | Notes |
| --- | --- |
| `GET /api/connections/` | Yours only. Not paginated. |
| `POST /api/connections/{id}/cancel/` | Either member. Returns the connection. |

## Messages

```text
id, connectionId, senderId, text, createdAt, attachment, resumeId, resumeFileName, resumeSizeLabel
attachment   "" | "resume"   read only - set internally, never by a client write
```

A resume share is a real message in the conversation (see "Resume" below), not a separate side channel - both members see it in the thread, in order, like any other message. `attachment`/`resumeId`/`resumeFileName`/`resumeSizeLabel` are read-only on every message; sending them in a `POST` is silently ignored (they're not writable fields), so a client can't forge an attachment message. `resumeId` is `null` and the `resume*` fields are `null` on an ordinary text message, and also go `null` if the underlying upload is later deleted (the message stays, it just can no longer be downloaded).

| Method and path | Notes |
| --- | --- |
| `GET /api/connections/{id}/messages/` | The latest 200 messages, oldest first. Either member. A long conversation never gets slower to open. With `?after=<message id>`: only messages newer than that one, oldest first, at most 200 (ask again from the last one returned for the rest). 400 if `after` isn't a message id. Fetching never marks anything read. |
| `POST /api/connections/{id}/messages/` | Body `{text}`. 400 if the connection is cancelled. Emails the other member, at most once per conversation per 15 minutes. |

There is no realtime channel, read receipts or typing indicators. An open conversation loads its latest 200 messages once, then every 3 seconds (and as soon as its tab is visible again) asks only for messages after the newest it has, with `?after=`. Sending a message locks its conversation for the moment of the insert, so messages within a conversation become visible in id order and `after` can't skip one. Everything else uses the change check below.

## Change check

`GET /api/sync/` returns `{"version": "<string>"}`. The version changes whenever one of your requests or connections changes (a connection also changes on every new message), and is `"0"` if you have none. It costs one query and a few bytes. Only when one of your pending requests has gone stale does it also expire it (one `UPDATE`) and look again, so the expiry moves the version.

The portal calls this every 10 seconds while the tab is visible (each tab is randomly offset by up to 20% so tabs never all ask at once), pauses while it's hidden, and checks at once when the tab becomes visible or the window regains focus, and right after the member sends a message, sends a request or answers one. It only downloads profile, requests and connections when the version differs from the last one it saw, so an idle visible tab costs about 6 requests and 6 queries a minute.

## Resume

Sent straight from a member's computer into one conversation at a time - not a profile fixture. There's no "my resume" record: every share is its own upload, scoped to the message and connection it was sent in. PDF or DOCX only, up to 5 MB. The type is checked from the file's contents as well as its extension (a renamed file is refused), and legacy `.doc` is refused with a message asking for `.docx` or PDF. Never included in any list, only served to the sender or the other member of that connection.

| Method and path | Notes |
| --- | --- |
| `POST /api/connections/{id}/share-resume/` | Multipart form, field `file`. Uploads the file and posts it as a message in that conversation (see "Messages" above) in one step. Returns 201 and the new message. |
| `GET /api/resume/{id}/download/` | The file itself, streamed. 404 unless you're the sender or the other member of the connection it was shared in. |

## Emails

The backend emails a member about a new request, an accepted request, and a new message. Emails only say that something happened and link to the portal; they never contain what was written. Members opt out with `emailNotifications`. Addresses are looked up from Clerk at send time and never stored.

## Known limits

- Request and message text have no length cap beyond the general request-size limit (about 2.5 MB).
- There is no reporting or blocking between members.
