# Tokyo Night Run — IP, brand and monetization clearance checklist

**Status: prototype policy and candidate-content audit, not a legal opinion or a clearance certificate.** This checklist is written for an independent creator. It cannot guarantee that a name, design, feature, or release is free from claims. Have qualified counsel review the commercial release, target territories, store listings, and monetization design.

## Repository asset-provenance review

A preliminary repository inventory found project source, inline UI/SVG artwork, procedural vehicle/world generators, 16 locally hosted district GLB bundles, package dependencies, and Unreal/Capacitor toolchain references. The repository does not yet contain a complete per-asset author/license record or a committed dependency lockfile. The GLB files' source/author provenance also needs to be documented before commercial distribution. The working ledger is [docs/ASSET_RIGHTS_LEDGER.csv](./ASSET_RIGHTS_LEDGER.csv).

This is an initial source-tree review, not a full binary reverse-engineering or third-party license audit. Treat every row marked REVIEW REQUIRED or HOLD FOR PROVENANCE as a release blocker until evidence is attached. Do not assume that a file is safe to ship just because it is stored in this repository.

## Current safe-by-default product rules

- All vehicle manufacturers, model names, badges, liveries, parts makers, fictional part names, UI artwork, sounds, and written lore must be independently created for Tokyo Night Run.
- No real vehicle manufacturer logos, model badges, copied grille/headlamp signatures, recognizable production-car body replicas, racing-team marks, sponsor decals, licensed racing series names, or third-party game UI/animations without a written license.
- Use original fictional automotive makers and distinct emblem geometry. The Japanese names and English glosses in the prototype are creative candidates only. A fluent Japanese reviewer must verify spelling, reading, cultural nuance and translation before release.
- The current in-game parts market and hood crates use earned gameplay coins only. No real-money billing, purchasable premium currency, cash-out, player trading, resale, or paid random reward is implemented.
- Every hood-crate result is a cosmetic item. No randomized crate reward changes speed, grip, handling, damage, or competitive performance.
- Display the complete item-by-item probability table before opening a crate. The probabilities are fixed in code and sum to exactly 100%. Do not add collection-completion rewards, set bonuses, or a reward for assembling a specified combination of random items.
- Duplicate crate drops convert to a fixed, disclosed gameplay-coin refund; this does not alter the published drop probabilities.
- Weekly limited-time shop rotations are currently a local prototype preview based on the device's UTC clock. Do not describe them as a globally synchronized live event until a server-authoritative schedule is implemented.
- Regional rankings are currently stored locally on the player's device. Do not call them global, online, verified, or cheat-proof. A real leaderboard needs authenticated accounts, server-side event validation, anti-cheat, rate limits, privacy controls, retention rules and moderation.

## Preliminary candidate-name screening notes

An initial general-web screen surfaced existing uses that make several earlier candidate names poor choices for an automotive game: **Kurogane** has historical Japanese automotive use; **RAIKO** is used as a turbocharger/automotive-parts brand; **Hoshikage** appears in an automotive-belt supplier name; and **Mizuchi** is already used as a video-game title. Those four names have been removed from the current fictional maker set and replaced with coined candidates. This is risk triage, not a legal finding of infringement or a full trademark search.

The exact phrase **TOKYO NIGHT RUN** also appears in public running-event names. That does not by itself establish a conflict with a video game, but it makes a proper title clearance search especially important before launch. The current eight maker names and their Japanese kanji/readings/translations remain unapproved candidates pending formal searches and native-language review.

Screening references (for leads only, not legal determinations): [Tokyu Kogyo Kurogane historical automotive use](https://en.wikipedia.org/wiki/Tokyu_Kogyo_Kurogane) and [Tamachi Industries' Kurogane history](https://tamachi.jp/en/about/history.php); [Refone's RAIKO automotive turbo-parts brand](https://www.refoneturbo.com/complete-turbocharger_c1_4); [Hoshikage belt-maker listing](https://www.spartex.kz/addinfo/makes.php); [Mizuchi game/music publisher reference](https://www.glimmusic.com/index.html); [TOKYO NIGHT RUN event coverage](https://news.3rd-in.co.jp/article/cc6333d8-b107-11f0-9fef-9ca3ba083d71). Search-engine snippets are not substitutes for checking official trademark registers or reviewing the underlying records.


## Trademark and brand clearance

For each game title, fictional maker, model, emblem, slogan, part maker, event name and important UI mark:

1. Search exact words, phonetic equivalents, alternate spellings, Japanese kana/kanji/romaji, translations, similar meanings and visually similar emblems.
2. Search the USPTO database for U.S. use and filing conflicts. Review live and pending marks and related goods/services, not just exact matches.
3. Search Japan's official J-PlatPat database, including word, pronunciation and figurative-mark searches.
4. Search WIPO's Global Brand Database and the national registers of every intended launch territory. A global database is a starting point, not a complete substitute for national searches.
5. Search ordinary web use, app stores, game stores, social platforms, domains, company registries and relevant industry catalogues for unregistered/common-law use.
6. Have trademark counsel assess likelihood of confusion, trade dress, classes, territory, and whether to file before publicly announcing the marks.

Do not treat a name as approved merely because a quick web search returned no exact match. USPTO guidance says clearance involves similar marks, related goods/services and multiple sources; it recommends professional help for comprehensive searches.

## Copyright, design, trade dress and asset provenance

- Keep a rights ledger for every source file and shipped asset: asset ID, author, creation date, source, license, permitted platforms/territories, modification history, attribution requirement, and proof of purchase or written permission.
- Store original editable source files for logos, 3D models, textures, fonts, audio, animations, UI, code and promotional artwork.
- Use only original or properly licensed fonts, music, sound effects, photos, scans, textures, plugins, SDKs and marketplace assets. Verify redistribution and mobile/commercial rights.
- Do not use ripped game assets, scraped car photographs, manufacturer CAD, copyrighted liveries, racing sponsor marks, or another game's distinctive UI/loot-box animation.
- Avoid copying a real vehicle's distinctive overall appearance or a competing game's recognizable visual presentation. Changing the badge alone does not make a close replica safe.
- Use an independent artist/modeler or documented procedural design brief. Save sketches, iterations and source project files to demonstrate independent creation.
- Do not use Japanese flags, prefectural crests, government insignia, police insignia or official seals as fictional maker logos without checking applicable rules and context.

## Hood-crate and randomized-reward guardrails

The prototype deliberately keeps crates earned-only and cosmetic. Before introducing paid crates, premium currency, ads-for-rolls, subscriptions, transfers or tradable rewards:

- Obtain jurisdiction-by-jurisdiction legal advice for the United States, Japan, South Korea, China, Taiwan, the United Kingdom, the European Union, Australia, Brazil and every other intended market.
- Check age ratings, parental controls, app-store declarations, purchase disclosures, refund requirements, consumer-protection rules, gambling rules and probability-disclosure duties.
- Show clear odds for every possible item before purchase/opening, including pity systems, dynamic odds, limited stock and changes over time.
- Do not use misleading near-miss effects, fake scarcity, undisclosed odds changes, pressure timers, confusing virtual-currency bundles or dark patterns.
- Do not create a paid random collection mechanic where assembling a specified set of different random items unlocks another reward. Japan's Consumer Affairs Agency explains the prohibited “card matching”/complete-gacha concern and the treatment of online-game items.
- Keep randomized cosmetic items non-transferable and without cash-out or real-world value.
- Prefer direct purchase of known cosmetics or gameplay-earned crates over paid random rewards.

The Japan Consumer Affairs Agency's online-game Q&A explains that a paid random-item set-completion reward can constitute prohibited “card matching” under the Premiums and Representations Act. It also distinguishes ordinary paid gacha items from the separate set-completion prize issue. This is not a blanket statement that every random crate is lawful.

## Regional kings and leaderboards

- Regional titles are fictional competitive achievements, not claims of official affiliation with Japanese prefectures, municipalities, police, motorsport bodies or real racing organizations.
- Do not use official prefectural seals or real local club names.
- Online leaderboards must validate race completion and score calculations server-side. Never trust a client-submitted score or localStorage record.
- Provide report/block tools, username moderation, profanity filters, impersonation rules, privacy notice, data deletion route, account security and appeal process before public online rankings.
- Avoid displaying real names, exact location, age, email, device identifiers or other personal data on public boards. Use player-selected handles.
- Publish clear season rules: scoring, tie breaks, reset dates, eligibility, disqualification, rewards and appeals.
- Do not promise cash or valuable prizes without separate contest/sweepstakes counsel and official rules.


## Current fictional maker candidates — mandatory hold pending clearance

The active prototype currently assigns eight provisional fictional marques to its eight player-car IDs:

| Prototype maker | Japanese text | Current English gloss | Prototype emblem concept |
|---|---|---|---|
| Hoshitsume Motors | 星爪 | Star Claw | Orbit |
| Tetsukaze Automotive | 鉄風 | Iron Wind | Forge |
| Akatsukaze Motor Atelier | 暁風 | Dawn Wind | Horizon |
| Raien Performance | 雷燕 | Thunder Swallow | Bolt |
| Shiranami Coachworks | 白波 | White Wave | Wave |
| Kazetsume Dynamics | 風爪 | Wind Claw | Wind |
| Yoruha Motor Design | 夜羽 | Night Feather | Eclipse |
| Mizuhane Engineering | 水羽 | Water Wing | Crest |

These are source-code prototype labels, not approved commercial marks. The English glosses are working translations, not certified linguistic or cultural interpretations. Before any public commercial announcement or release, obtain a fluent Japanese review of spelling, reading, nuance and unintended meanings, then run full trademark and marketplace clearance for each name, transliteration, kanji/katakana/romaji variant, emblem and related model/part mark. A name passing a basic web search is not a clearance result. If a candidate is ambiguous or conflicts, replace it rather than relying on a disclaimer or small spelling change.

The current procedural emblem identifiers are distinct drawing concepts, but uniqueness in code is not a legal similarity search. Compare the final rendered artwork against registered marks, automotive badges and other game marks in each target territory.

## Repository visibility and public-source exposure

The connected GitHub repository is public at the time of this audit. Treat every committed file, branch, issue, workflow log and asset as potentially publicly accessible. Do not commit API keys, credentials, signing material, personal data, unlicensed assets, private customer/player data or confidential partner material. If any such material was previously committed, rotate/revoke it; deleting it from the latest commit does not necessarily remove historical copies or caches. Review the repository's visibility and release strategy with the owner before publishing commercially sensitive content.

Public availability does not itself grant third parties permission to copy protected artwork or code, but it can make copying easier and can expose unfinished candidate names/designs before clearance. Keep dated source files, sketches, model files, design briefs, contributor assignments and asset hashes as evidence of independent creation and ownership.

## Current implementation boundary — do not overstate features

- The underground exchange, crate inventory, maker assignments, wallet, regional reputation and leaderboard demo are browser/client-side prototype systems. They are not server-authoritative services.
- The hood crate is currently earned-currency-only and cosmetic. Do not connect paid currency, cash purchases, ads-for-rolls, item trading, transfers or cash-out without a separate legal and platform-policy review.
- The leaderboard is a local demonstration with sample ghost crews. Do not advertise it as online/global, verified, cheat-resistant, persistent across devices or suitable for prizes.
- The eight regional crowns and national title are fictional game achievements. They do not represent official Japanese prefectural, municipal, police, motorsport or government affiliation.
- This checklist is an engineering release gate, not a legal opinion, trademark search report, freedom-to-operate opinion or guarantee against claims.

## Release gate — do not ship until completed

- [ ] Trademark attorney clearance for TOKYO NIGHT RUN and every maker/model/part/event name and logo in target territories.
- [ ] Japanese language and cultural review of every Japanese name and translation.
- [ ] Rights ledger completed for all shipped code, models, logos, textures, fonts, audio, animation and marketing assets.
- [ ] Third-party license and attribution audit completed; no incompatible or missing licenses.
- [ ] Vehicle body silhouettes and emblems reviewed for similarity to real manufacturers and other games.
- [ ] Loot-box, monetization, age-rating, probability, consumer-law and store-policy review completed for each territory.
- [ ] Privacy policy, terms of service, EULA, community rules, moderation and leaderboard policy reviewed.
- [ ] Online service security, anti-cheat, data retention, deletion and incident response tested before global leaderboards.
- [ ] Store listing and marketing materials checked for unlicensed trademarks, misleading claims and inaccurate feature/odds statements.
- [ ] Counsel signs off on the final build and territories.

## Research starting points

- USPTO — [Federal trademark searching](https://www.uspto.gov/trademarks/search/federal-trademark-searching) and [comprehensive clearance searches](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks).
- Japan Patent Office — [J-PlatPat trademark search](https://www.jpo.go.jp/e/support/j_platpat/trademark_search.html).
- WIPO — [Global Brand Database](https://www.wipo.int/en/web/global-brand-database).
- Japan Consumer Affairs Agency — [Online transactions and card matching Q&A](https://www.caa.go.jp/policies/policy/representation/fair_labeling/faq/card).
- UK Department for Culture, Media and Sport — [Loot-box research and industry principles (4 December 2026)](https://www.gov.uk/guidance/loot-boxes-independent-research-into-the-industry-led-principles).

## Scope and limitations

This repository checklist and prototype implementation are engineering/product safeguards only. It is not legal advice. No trademark database search, including a negative search result, guarantees non-infringement or registration. A release needs a qualified IP/game-law attorney's review in the relevant jurisdictions.
