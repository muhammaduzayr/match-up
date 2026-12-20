# Match-Up project notes

Last updated: 2026-12-20

## Setup
- Expo SDK 58, React Native 0.88. Needs Node 22.13+ or 24.3+. This PC has Node 26.13.1 (updated 2026-11-28).
- Start the app with `npx expo start`, then scan the QR code in Expo Go.
- `database.rules.json` is the copy of the Realtime Database rules. The live rules are edited in the Firebase console, so update this copy whenever they change. It is strict JSON, with each rule on one line, so VS Code shows no errors.
- The screenshot server address comes from `EXPO_PUBLIC_SERVER_URL` in a root `.env` file. Without it the app uses the computer running Expo, port 3000.
- To run the screenshot server locally: `cd server` then `npm start`. It needs `server/serviceAccountKey.json`. Allow Node through Windows Firewall when asked.
- The screenshot server needs a Firebase service account key at `server/serviceAccountKey.json` (ignored by git) to save ML ID verification. Without it, `/verifyMlId` answers "verification is not set up".
- News sync: `cd tools/mlbb-news-sync && node sync-mlbb-news.js --dry-run` prints what it would write without touching Firebase.

## Terminal commands
For the VS Code terminal (PowerShell). Each block starts from the project folder: `cd C:\Users\User\Desktop\match-up`. Press Ctrl+C to stop anything that keeps running.

### Start things
| What | Command | Then |
|---|---|---|
| App | `npx expo start` | Scan the QR code in Expo Go (same Wi-Fi) |
| App, for testers on another network | `npx expo start --tunnel` | Send them the QR code; keep it running |
| App, when it shows old code | `npx expo start -c` | Clears the cache first |
| Admin website | `npm run admin` | Open http://localhost:5500 |

Screenshot server on this PC (port 3000). Only needed when testing server changes; the live one is on Render.
```powershell
cd server
npm start
```

### Send changes to testers
Update without a new APK (JavaScript, screen or picture changes):
```powershell
npx eas-cli update --channel preview --platform android --environment development --message "what changed"
```
New APK (native package added or app version changed, about 20 minutes):
```powershell
npx eas-cli build --platform android --profile preview
```
See past builds and their links:
```powershell
npx eas-cli build:list --platform android
```
Sign in to Expo, if it asks:
```powershell
npx eas-cli login --device
```

### News sync
It runs by itself on GitHub every 6 hours. Test run, changes nothing:
```powershell
cd tools/mlbb-news-sync
node sync-mlbb-news.js --dry-run
```
Real run, **writes to the live database**:
```powershell
cd tools/mlbb-news-sync
$env:FIREBASE_SERVICE_ACCOUNT = Get-Content ../../server/serviceAccountKey.json -Raw
$env:FIREBASE_DB_URL = "https://match-up-467bd-default-rtdb.asia-southeast1.firebasedatabase.app"
node sync-mlbb-news.js
```

### MPL MY teams
Already imported on 2026-12-06. To read the site again and preview, without creating anything:
```powershell
cd tools/mpl-my-teams
node scrape-teams.js
node seed-orgs.js
```
`scrape-teams.js` overwrites `teams.json`. `node seed-orgs.js --write` creates the accounts in the live database and needs the same two `$env:` lines as the news sync.

### Install and check
| What | Command |
|---|---|
| Install app packages (after a fresh download or package change) | `npm install` |
| Install a package for the app | `npx expo install package-name` |
| Check the Expo setup | `npx expo-doctor` |
| Check the Node version | `node -v` |

`server`, `tools/mlbb-news-sync` and `tools/mpl-my-teams` have their own packages: `cd` into the folder, then `npm install`.

## Design
- "Tactical HUD" look with light and dark mode. Mockups: https://claude.ai/artifact/GbQ9TQ5MQavtzaf2qMNmAX
- Colours, gradients and fonts are all in `theme/index.tsx`. Screens get them with `useTheme()` and `useStyles(makeStyles)`.
- Use `Text` and `TextInput` from `components/ui/Text`, not from react-native, so text stays readable in both modes.
- `components/ui` also has the cut-corner shape (`CutBox`), screen gradient and the System/Light/Dark switch.
- `utils/useCached.ts` shows saved data instantly while fresh data loads. Used on Home and Squads only.
- Navigation redesign (2026-12-06), mockup: https://claude.ai/artifact/BHgkjBtUh4p9m5KbwFuE1n
  - One bottom bar on every main screen: Home, Play, Squads, News, Profile (`components/ui/BottomNav`). Alerts is the bell in the header.
  - Every screen uses `components/ui/ScreenHeader`: back arrow on detail screens, TITLE//, the bell.
  - Play (`app/play.tsx`) holds Matchmaking, Scrims and Tournaments. Settings (`app/settings.tsx`) holds edit profile, change password, System/Light/Dark, help, feedback and log out, for players and org owners. Profile pages no longer repeat them.
  - Matchmaking is one screen with two views: the lobby list and the Post a Lobby form. Lobby rules (allowed ranks, 3 ranks max, warnings) are unchanged. Owners can now edit their lobby.
  - App logo is "Link": two cut-corner links locked together, lime and cyan (`components/ui/Logo`). The icon, Android icon, splash and favicon in `assets/` are made from the same shapes. Welcome, log in, sign up and the organization screens share `components/ui/Auth`.
  - The welcome screen is a scrolling landing page. Its background (`components/ui/WelcomeBackground`) is a 18-second muted tournament-style trailer loop, `assets/videos/welcome.mp4` (540x960, about 1.2 MB), played with `expo-video`. It plays only while the welcome screen is showing, and stays on the first frame when the phone has Reduce Motion on. The footage is Mixkit stock video (Mixkit Free License, no attribution needed; https://mixkit.co/license/#videoFree), clips 22522, 17630, 8868, 20769, 48507, 17631, 48512 and 47854 (stage lights, arena crowds, phone close-ups), cropped to portrait and colour-graded. To swap in our own promo, replace the mp4 with a short portrait H.264 clip and keep the same name. expo-video is a native module: Expo Go has it, but an APK needs a new build.
  - Rank logos come from `utils/ranks.ts` and `components/ui/RankLogo`. Master has no logo file yet, so it shows a dashed circle. Add `assets/images/master.png` and put it in `RANK_LOGOS`.

## Admin website
- Start with `npm run admin`, then open http://localhost:5500. Sign in with an admin account.
- Creator: approve organisations and owner checks, ban and unban, delete posts, lobbies, scrims and tournaments, news, meta heroes. MPL admin: news and meta heroes only.
- Needs the latest `database.rules.json` published.
- It runs on this computer only. It could be put online free with Firebase Hosting.

## Database rules
`database.rules.json` was rewritten on 2026-11-28 and tested in the Firebase emulator (94 checks, all passed, including the ML ID ownership paths added 2026-11-29). **It is not live until it is pasted into the Firebase console and published.**

What the new rules change:

| Path | Now |
|---|---|
| `orgDirectory/$org` | Only the owner (or the creator) can edit or delete. An org name can't be taken over. `ownerUid` can't change. |
| `activityPosts`, `activityComments` | Only the author (or the creator) can edit or delete. The post author can clear the whole comment thread. Users can't fake a Creator or MPL admin tag. |
| `matchmaking/posts/$postId` | Only the owner (or the creator) can edit or delete. Members write only their own slot. |
| `tournaments/$tid` | Only the owner can edit, the creator can delete. Teams write only their own entry, can't mark themselves accepted, can't undo a removal, and can't register after the close date. |
| `notifications/$uid/$nid` | Anyone can create a new one; only the owner can edit or delete. |
| `userSquads/$uid/$sid` | Only the user or that squad's leader. |
| `squads/$id/members/$uid` | Leader, or the member removing themselves (leaving). |
| `squadsByTier` | Only the squad's leader. |
| `scrims/$id` | Owner, or the creator deleting. |
| `profiles/$uid` | `mlVerified`, `verifiedMlId`, `detectedMlId` can only be set by the server. |
| `bannedUsers/$uid` | Users can read their own ban, so the app can tell them. |
| All | Size limits on text and image fields. |

Still true:
- `squads` and `orgDirectory` are readable without logging in (org registration checks if a name is free before the account exists).
- The rules can't count children, so the 5-player lobby limit is only checked in the app.

Side effects to know about:
- Nobody can change the owner of an organisation or tournament, not even the creator.
- Text and images over the size limits are refused (profile photo and org logo 1 MB, post image 2 MB, post text 2,000 characters, comments and bios 1,000). A very large existing profile photo can block saving the profile until it is replaced.
- Tournaments created before 2026-11-28 close at the start of their close date. New ones stay open until the end of that day.
- The first news sync run after this change deletes the 464 old test items from `mplUpdates`.

## Open bugs
None known from the 2026-11-02 list. Everything below was fixed on 2026-11-28 but has not been tested on a phone yet.

## Done
- 2026-11-01: reinstalled dependencies and upgraded to SDK 58.
- 2026-11-02: added password reset and email verification.
- 2026-11-02: signup saves the username to `profiles` and no longer asks for birthdate or phone.
- 2026-11-02: Home loads the newest 20 posts. Home and Scrims refresh when reopened.
- 2026-11-02: tapping an alert opens the related page.
- 2026-11-02: removed unused code, packages and the admin debug box. `metro.config.js` excludes `server/` and `tools/`.
- 2026-11-02: deleted `server/.env`.
- 2026-11-28: fixed all TypeScript errors; removed unused `hooks/useThemeColor.ts`.
- 2026-11-28: editing an organisation no longer erases its name, tag, tier or logo.
- 2026-11-28: organisations can register while logged out; a name already in use is refused.
- 2026-11-28: squad leaders are recognised on the squad page (`leaderUid`); accepting there also adds the member's `userSquads` link.
- 2026-11-28: squad member and pending counts are counted live.
- 2026-11-28: a leader can't leave their own squad (they delete it instead); members can leave.
- 2026-11-28: profiles show the squad from real membership, so accepted members no longer see "No squad set".
- 2026-11-28: "View comments" opens the post, so comments, edit and delete work.
- 2026-11-28: scrim Edit updates the existing scrim. Owners can delete or cancel their scrims.
- 2026-11-28: lobby owners can delete their own post; editing a lobby no longer drops members who joined meanwhile.
- 2026-11-28: tournaments can't take more teams than the limit (checked in one transaction), the close date is checked, and withdrawn teams can rejoin. New close dates last until the end of the chosen day.
- 2026-11-28: profile photos are saved as small images others can see, not phone file paths.
- 2026-11-28: ML ID verification is done by the server, which checks the user's sign-in and saves the result itself. The badge only shows if the verified ID is the one on the profile.
- 2026-11-28: the screenshot server address is configurable (`EXPO_PUBLIC_SERVER_URL`).
- 2026-11-28: saving a profile before it loads is blocked; saving no longer overwrites server-set fields.
- 2026-11-28: adding a roster player can't overwrite another player.
- 2026-11-28: every screen keeps clear of notches and the navigation bar (safe area in `app/_layout.tsx`).
- 2026-11-28: banned users see a "banned" message and are signed out.
- 2026-11-28: screenshot server prepared for hosting (moved to Render on 2026-12-05, see To do). Added `server/Dockerfile`, `.dockerignore` and a Space `README.md`. The key can come from the `FIREBASE_SERVICE_ACCOUNT` secret. All three screenshot endpoints need a signed-in user and allow 30 calls per user per 10 minutes. Removed `/stats`, `/heroes` and `/debug`, which showed other users' results and screenshot crops. Hero icon links use the server's real address instead of `localhost`.
- 2026-11-28: news sync uses Google News RSS (Dot Esports blocks scripts with a Cloudflare check), the tier list parser matches the current mlbb.gg page and updates one fixed item (`mplUpdates/tierlist-mlbb-gg`), old test items are deleted on the next run, and a run that finds nothing fails instead of posting a test item. The News screen hides test items. Puppeteer moved from the app into the sync tool.
- 2026-12-06: the 8 MPL MY Season 18 teams were imported as organisations from my.mpl.mobilelegends.com (`tools/mpl-my-teams`: `scrape-teams.js` writes `teams.json`, `seed-orgs.js` creates them; it runs as a dry run unless given `--write`). Each has its own login at a placeholder `@mplmy.matchup.invalid` address. The passwords are only in `tools/mpl-my-teams/org-logins.local.json`, which git ignores. They are pending until approved in the admin website. Besides the usual fields, each record holds `shortName`, `slogan`, `description`, `socials`, `staff`, `achievements`, `seasons/s18` (record, placement, every match) and `importedFrom`; roster entries also hold play style, 2nd role, previous team and season stats. Players' birth dates, ages and home towns were left out. The organisation profile shows them: About (slogan, description, social links, source link), Achievements, player details under each roster card, Staff, and a season card with placement, records and matches (newest 5, then "Show all"). Saving the roster keeps the imported player details. `stats` (title counts) is empty because the site doesn't list past titles. The new profile sections were type-checked but not viewed: the web build needs `react-native-web`, which isn't installed, so check them on a phone.
- 2026-12-06: news comes only from gaming and esports sites that cover MLBB regularly. Direct feeds: GamingonPhone and Hotspawn (their WordPress search feeds). Through Google News (MY, PH and US editions), only results whose publisher is on `TRUSTED_PUBLISHERS` in the sync script: Esports.gg, ONE Esports, TalkEsport, Dexerto, Dot Esports, Moonton, Pocket Gamer, The Loadout, EGamersWorld, Sportskeeda. Only articles from the last 7 days are added, and auto-posted news older than 7 days or from a publisher not on the list is removed. Checked and rejected: the official mobilelegends.com news page (mostly weekly cheating-ban lists, last patch notes in September) and the MPL MY site's news page (last article 3 September). The 30-day limit in the entry below is now 7 days.
- 2026-12-06: the news sync now also removes news it posted itself that is older than 30 days (only on a run that found fresh news; admin posts are never touched). Ran it by hand against the live database: it removed 551 old items (538 "Test sync" items from the old GitHub workflow, 12 articles from 2025 to August 2026, the 2025 tier list) and added 15 current articles and a fresh tier list. `main` was updated on 2026-12-06, so the GitHub workflow runs this script every 6 hours. To refresh by hand: `cd tools/mlbb-news-sync`, set `FIREBASE_SERVICE_ACCOUNT` to the contents of `server/serviceAccountKey.json` and `FIREBASE_DB_URL` to the database URL, then `node sync-mlbb-news.js`.
- 2026-12-06: news sync picks fresher news. It now searches the last 7 days instead of 30, sorts by date (Google returns results by relevance), adds up to 15 items, and keeps general MLBB news (events, collabs) as type `news` alongside `tournament`. It skips stat pages, video and filler publishers (Esports Charts, GosuGamers live scores, VCGamers, YouTube) and titles where "MPL" means something else. `source` is now the publisher name, which the News screen shows. ONE Esports, Dot Esports, esports.gg's MLBB section and Reddit all return 403 to scripts, so they can't be read directly.

- 2026-11-29: redesigned every screen (light and dark mode, gradients, Barlow fonts, cut corners). Home rebuilt; Squads restyled. Both now use fast lists and saved data. Theme switch on the player and organisation profiles, quick toggle on Home. Checked with browser screenshots using fake data and an Android build; not yet checked on a phone.

- 2026-11-29: ML ID checks reworked.
  - Screenshot reading moved to `server/mlid.js`: searches the whole image, needs the exact ID and Server ID, and zooms in on the server number. On generated test images (6 screen shapes) it passed 26 of 27; the old reader passed 11. Not yet tested with real screenshots from other devices.
  - One ML account per app account (`mlClaims`).
  - Badges are "Screenshot checked" or "Owner verified". Players need to enter their Server ID; earlier verifications must be redone.
  - Owner check: the player gets a code on Edit Profile and sends it from inside MLBB to the admin, who approves it on the Admin screen (creator only). Approval removes the ID from anyone else.
  - Tournaments can require an Owner verified captain.

- 2026-11-29: tested player, organisation, creator and MPL admin on the local emulators (69 checks, no gaps) and fixed what the first run found:
  - New organisations are pending until the creator approves them on the Admin screen. Only approved ones can create tournaments or post as an organisation. Their name and tag are then locked.
  - Scrims need a squad you lead, under its real name.
  - A player who uses the organisation login is signed out again.

- 2026-11-29: deleted unused files: old colour setup (`constants/`, `hooks/useColorScheme*`), unused fonts and template images in `assets/`, `server/rank-icons/` and `server/debug/`. The debug screenshot crops are still in older git commits.

- 2026-11-29: squad screens show player names instead of user IDs. "FAQs" and "Support & Help" replaced by one "Help & FAQs" screen (`app/help.tsx`).

- 2026-12-05: in-app feedback for UAT: "Send feedback" on Profile, organisation profile and Help & FAQs (`app/feedback.tsx`). It saves to `feedback` in the database and shows in a Feedback tab on the admin website. Tester guide: https://claude.ai/artifact/6U4DDyhYwWvQbM16sXGywR

- 2026-12-05: app ID set to `com.matchup.app` (Android and iPhone) and `eas.json` added: `preview` builds an Android install file (APK) for testers. Its `EXPO_PUBLIC_SERVER_URL` must be set to the hosted screenshot server, because `.env` is not sent to Expo's build service. Survey: `tools/uat/create-survey-form.gs` creates it as a Google Form.

- 2026-12-05: Expo project linked to the `jaihoo` account (`@jaihoo/match-up`, https://expo.dev/accounts/jaihoo/projects/match-up). Expo packages updated to the latest SDK 58 patch versions (expo-doctor: 20/20). Android test builds: `npx eas-cli build --platform android --profile preview`; Expo stores the signing key.
  - Terminal sign-in to Expo: `npx expo login` crashes opening the browser on this PC. Use `npx eas-cli login --device` (approve on expo.dev) or `npx expo login --no-browser -u jaihoo`.

- 2026-12-05: first Android test build (version 1.0.0, build 1): https://expo.dev/artifacts/eas/cyzr8P1tsCENpHfe1CmKOuHD_YgGVOgT25ZcxStzEAY.apk (140 MB, link expires 2026-12-19). Firebase asks for async-storage v1 as an optional peer, so `package.json` overrides it to the app's v2; without that, `npm ci` on Expo's servers fails.
- 2026-12-06: Android test build version 1.0.2 (build 2, commit 4c1885e): redesign, Link logo icon, welcome trailer. https://expo.dev/artifacts/eas/Zmi9DOCySzyPItjRC2o65i20_35LjAsczDDpYPoxfg0.apk (144 MB, link expires 2026-12-20). Preview builds now raise the build number by themselves.
- 2026-12-07: Android test build 1.0.2 build 3 (commit a79505a), the first that receives updates (`preview` channel): https://expo.dev/artifacts/eas/J6sl07J9zTroaOMVPFPy7gPJuinovn5KEkgE8uXPj6I.apk (link expires 2026-12-20).

- 2026-12-05: the screenshot server keeps each player's latest ML screenshot (about 80 KB) and a close-up of the ID line in `mlScreenshots/<uid>`, readable only by the creator. Admin website **Verifications** tab shows them with Remove badge and Delete screenshot. Needs the server redeployed (push to the branch Render uses) and the rules published.

- 2026-12-07: one ML account per app account, enforced in three places. The screenshot server records a claim for an older verified holder before letting anyone else verify that ID (accounts verified before claims existed had none). The database rules refuse saving an ML ID and server pair another account has claimed, and let signed-in users read a single `mlClaims/<id>_<server>` (not the list). The profile screen checks first and explains. Tested in the database emulator (10 checks). Needs the rules published and the server redeployed.
- 2026-12-07: app updates without a new APK (EAS Update, `expo-updates`). Builds from 1.0.2 build 3 on listen on the `preview` channel. Publish a JavaScript, screen or picture change with `npm run publish-update -- --message "what changed"`; phones download it when the app opens and use it the next time it starts. A new APK is still needed when a native package is added or the app version changes (`runtimeVersion` follows the app version).
- 2026-12-07: welcome title draws MATCH and //UP as two pieces; as one nested line Android wrapped "UP" out of sight.

- 2026-12-20: tester survey inside the app (`app/survey.tsx`), opened from a card at the top of Send feedback. 33 questions in 9 sections, one section per page, most of them on matchmaking; the questions are in `utils/uatSurvey.ts` (`SURVEY_VERSION` marks which version a tester answered). Testers who didn't use an organisation account skip that section. Answers are kept on the phone as a draft until sent, then saved to `surveyResponses/<uid>` with the phone type, app version and whether it ran in Expo Go; testers can reopen and change their answers. Admin website: new **Survey** tab lists responses and downloads them as a CSV. Rules for `surveyResponses` tested in the database emulator (19 checks, all passed); the screen was syntax-checked but not run on a phone. `tools/uat/create-survey-form.gs` now builds the same survey as a Google Form (36 questions, the 3 the app records itself included).
- 2026-12-20: admin website redesigned: grouped sidebar, one title per page, the app's fonts, and the open tab stays open after a refresh. The Survey page has an **Analysis** view (key scores, lowest and highest rated, least tried, a chart or table for every question, Android/iPhone filter) and a **Responses** view; Download CSV is unchanged and always includes everyone. Code: `admin-web/survey.js` (survey page), `admin-web/ui.js` (shared parts). If a survey question changes in `utils/uatSurvey.ts`, change `admin-web/survey-questions.js` too. Restart `npm run admin` after pulling this change.
- 2026-12-20: hero tier list and patch notes from MLBBDex's public API (https://mlbbdex.com/en/api-doc, free, credit required) instead of reading mlbb.gg, whose list had not updated since 2026-12-06. `tools/mlbb-news-sync/hero-meta.js` saves `metaHeroes/live` (134 heroes), `metaHeroes/patchList` and `metaHeroes/patches` (newest 8) and Home's list in `metaHeroes/current`. The scheduled run now fails on GitHub when the hero data can't be read; the app keeps the last good list. No rule changes needed.
  - Home: the meta heroes row shows every S+ and S hero, best first, and moves by itself (`components/MetaStrip.tsx`). It waits after a touch and stays still with Reduce Motion on. Tapping a hero or SEE ALL opens `app/meta.tsx`: tier list by lane, and patch notes with buffs, nerfs, adjustments, new heroes and other changes.
  - Admin website, Meta heroes: saving your own list (`mode: "manual"`) stops the automatic one until "Use the automatic list" is pressed.
  - Heroes without a picture in `assets/hero-icons` (Hirara, Marcel, Sora, Vale, Dori) load theirs from mlbbdex.com.
- 2026-12-20: `eas update` does not read `.env`, so updates published before the meta heroes one pointed ML ID checks at `localhost`. Installed apps now always fall back to the Render server (`utils/screenshotServer.ts`).
- 2026-12-20: "Update ready, tap to restart" message (`components/UpdateBanner.tsx`) once a new version has downloaded, so nobody has to close and reopen the app. Installed apps also look for updates when someone comes back to the app, at most every 10 minutes. It never shows in Expo Go. Phones need one last close and reopen to get the version that has it.

## Still to improve
- Email verification is sent but not required.
- Teammate ratings and a report button (not built).
- Owner checks are manual, so they need moderators as the app grows.
- Other long lists (matchmaking, tournaments, scrims, news, alerts) still draw everything at once and re-download on each visit.
- Post images and photos are still stored inside the database.

## To do by hand
Updated 2026-12-06.

**Before testers start**
- [ ] Publish the latest `database.rules.json` (Firebase console → Realtime Database → Rules). The Feedback and Verifications tabs need it.
- [ ] On the admin website (`npm run admin`), approve your real organisations under **To approve**; they show as pending until you do.
- [ ] On the same tab, save your in-game name and ID under **Owner checks**, so players know where to send codes.
- [ ] The tester survey is in the app (Send feedback > Take the tester survey). Publish the database rules first (it saves to `surveyResponses`), then send it to phones with `npm run publish-update -- --message "Tester survey"`. A Google Form copy is optional: paste `tools/uat/create-survey-form.gs` into script.google.com and run it.
- [ ] Fill in the tester guide's square brackets (dates, iPhone session, contact, survey link): https://claude.ai/artifact/6U4DDyhYwWvQbM16sXGywR
- [ ] Install the Android build yourself and try the screenshot check on mobile data.
- [ ] Try the screenshot check with real screenshots from several phones.

**Keep in mind**
- [ ] The 1.0.2 build 3 Android install link expires 2026-12-20. A copy is at `C:\Users\User\Desktop\Match-Up-1.0.2-build3.apk`. It is the first build that receives updates; testers on older builds need to install it once. New build: `npx eas-cli build --platform android --profile preview` (about 20 minutes).
- [ ] iPhone testers use Expo Go: start the app with `npx expo start --tunnel` during their session.
- [x] `main` moved forward to `redesign-and-fixes` on 2026-12-06 (the news sync runs from `main`).
- [ ] Switch Render to deploy from `main`.
- [ ] Revoke the OpenAI key ending `K80A` at https://platform.openai.com/api-keys
- [ ] Delete old birthdates and phone numbers from Firestore (`users` collection) if they aren't needed.

**Done**
- [x] Node updated to 26.13.1 (2026-11-28).
- [x] Firebase service account key created; it is a secret on Render and in `server/serviceAccountKey.json` (ignored by git).
- [x] Screenshot server hosted on Render: https://matchup-server.onrender.com (settings in `server/README.md`). It sleeps after 15 minutes unused and takes up to about 2 minutes to wake.
- [x] Expo project linked to the `jaihoo` account; first Android build made (2026-12-05).

## Decisions needed
- None open. Images stay shrunk and stored in the database to stay on the free plan (decided 2026-11-28).
