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
