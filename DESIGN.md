# Design record

The `:root` block at the top of `assets/custom_style.css` is the site's one record of colour, type, space, radius and column. `body.dark-mode` redefines the colour tokens and nothing else; a selector that uses tokens has no dark twin. This file gives the source of every token and names the devices the site keeps on purpose. Change a value here and in the stylesheet in the same edit.

Contrast ratios are WCAG ratios measured in Chrome against the page ground.

## Identity

Albert kept the text site's identity in the 30 November 2026 polish: 「文字版可以继承上个版本但是polish一点」. That covers the cream ground, Source Serif 4 for reading and the name, Inter for labels, the gold and bronze accent, the gold-ringed round portrait, and light mode as the default with a manual toggle. The palette values below come from `WEBSITE_GUIDE.md` (Color Palette), which recorded them before this file.

## Colour

| Token | Light | Dark | Role | Source |
|---|---|---|---|---|
| `--color-bg` | #faf8f5 | #141414 | page ground | WEBSITE_GUIDE.md, Background; kept by Albert on 30 Nov 2026 |
| `--color-heading` | #1a1a1a | #f0ebe4 | the name (home and masthead) | the `h1` and masthead colours in custom_style.css before 16 Dec 2026 |
| `--color-text` | #3a3a3a | #ece8e0 | body text, titles, section headings, current nav item | WEBSITE_GUIDE.md, Text |
| `--color-text-muted` | #666 | #9a968f | dates, read times, labels, footer, inactive nav | existing token; 5.42:1 light, 6.26:1 dark |
| `--color-gold` | #c9a959 | #c9a959 | marks without words: portrait ring, quote rule, hairlines | WEBSITE_GUIDE.md, Primary Gold; 2.13:1 on the ground, so never text in light mode |
| `--color-bronze` | #8b7355 | #8b7355 | far end of the portrait ring's gradient | WEBSITE_GUIDE.md, Bronze |
| `--link-bronze` | #7a6448 | = gold | accent words: links, journal names, labels that act, focus ring, current state | existing token (`.room-link`); 5.29:1 on #faf8f5 and 4.55:1 on the deepest tint #efe7d3; gold gives 8.16:1 on #141414 |
| `--link-underline` | #7a6448 at 35% | gold at 40% | resting underline of prose links | `--link-bronze` at reduced alpha |
| `--player-scrim`, `--player-icon` | 60% black, white | same | video play control from Stage 3 rank 13 |
| `--color-rule` | #3a3a3a at 14% | #ece8e0 at 14% | hairlines: footer rule, CV frame | `--color-text` at reduced alpha |

Gold stays off text in light mode. A word that needs to read as accent uses `--link-bronze`, which resolves to gold in dark mode, where gold passes.

## Type

| Token | Value | Role | Source |
|---|---|---|---|
| `--font-serif` | Source Serif 4, then the metric-matched Georgia fallback | the name, body, item titles, quotes | Adobe Fonts kit jxt2fnp; kept by Albert on 30 Nov 2026 |
| `--font-sans` | Inter, then system sans | page titles, section headings, labels, nav, dates, footer | Google Fonts; kept by Albert on 30 Nov 2026 |
| `--text-xs` | 0.72rem | the one label size | the `.back-link` and `.portal-label` size before 16 Dec 2026 |
| `--text-sm` | 0.85rem | small text, meta lines | existing step |
| `--text-base` | 1rem | base step | existing step |
| `--text-lg` | 1.15rem | quotes | the `.fancy-quote` size |
| `--text-phone-reading`, `--text-phone-label` | 17px, 12px | Stage 3 rank 8 phone reading and label floors |
| `--text-xl` | 1.35rem | in-page section headings | existing step, used by `#doc h2` |

The root size steps down with the window (22, 21, 20, 19, 18, 17 and 16 px from 1600 px to 480 px), so every rem value scales with it.

Two faces and no others. Inter is requested at 500, 600 and 700; Source Serif 4 comes from the Adobe kit at 400, 600 and 700 with italics. The code kit (uwd7war) loads only on pages with code. Text that needs a glyph neither face has (Cyrillic in the film credits, an emoji) falls back to the system face for that glyph. The Chinese part of the name is tagged zh-Hans and set in PingFang SC (then Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei), the sans CJK face it has always rendered in; without that rule the tag would switch it to Songti, whose bold is far lighter than Source Serif 4 Bold.

One label style, in `.menu-item`, `.room-link`, `.sidenote`, `.intro-film figcaption`, `.back-link`, `.footer-link` and the "Earlier news" control (`.news-older > summary`): Inter 600 at `--text-xs` with a 12px floor for phones, 0.08em tracking, upper case. Nothing else is set in capitals: journal names, tags, dates and the copyright read as written.

The fallback face 'Source Serif Fallback' is local Georgia with size-adjust 100.3%, ascent-override 102.74%, descent-override 32.33% and line-gap-override 0% for weights up to 500, and local Georgia Bold at size-adjust 87.8% with the same overrides for 600 and above (Georgia Bold runs 13.9% wider than Source Serif 4 Bold on the home and About bold runs). The values come from measuring both faces on the essay, About and home text (nowrap widths within 0.3%; Hxg ascent and descent at 1000px), so the page keeps its line breaks when the kit arrives: the throttled layout shift (Slow 4G, 390 px) is 0 on Research and About and 0.0025 on the essay. On home one line break in the 22-line introduction still moves, for a shift of 0.061.

## Space, radius and column

| Token | Value | Role |
|---|---|---|
| `--space-1`, `--space-2`, `--space-4` | 1rem, 2rem, 4rem | within a group, between blocks, before a labelled section and the footer |
| `--target-size` | 44px | touch target already used for navigation and footer links, also used by the CV download |
| `--radius-sm` | 4px | inline marks, the focus ring, small controls, the CV frame |
| `--radius` | 8px | the film, iframes, figures, the theme toggle, framed blocks |
| `--radius-round` | 50% | the portrait, dots, round buttons |
| `--col` | 42rem, 52rem from 1400 px, 60rem from 1600 px, 70rem from 1920 px | text column |
| `--label-space` | 9rem | left margin that holds the hanging section labels above 1200 px |
| `--gutter` | 1.5rem | page side margin at 1200 px and below |
| `--measure` | 34em | reading line: Source Serif 4 averages 0.444em per character on the essay text, so 34em holds about 76 characters |
| `--talk-player-width` | 24rem | video poster and player maximum from Stage 3 rank 13 |
| `--contact-label-width` | 6rem | About contact labels on desktop from Stage 3 rank 19 |
| `--badge-size` | 48px | Altmetric badge size from Stage 3 rank 12 |
| `--date-col` | 4.5rem | date column of the two home lists, wide enough for "2026-11" in Inter at `--text-sm` |

The radius scale comes from the review of 16 Dec 2026, which counted 14 distinct radii and kept the three in use on the film, the toggle and the portrait.

## Titles and headings

Every inner page has one `h1`, `.page-title`: Inter 700 at clamp(1.9rem, 1.4rem + 1.6vw, 2.25rem) in `--color-text`, the same face, size and place on all nine pages. In-page section headings, years included, are `h2`: Inter 600 at `--text-xl` with no rule, bar or tint. The one exception is the vertical poem title on Poetry, which keeps its 3px `--color-gold` rule because in vertical type the rule is what sets the title apart from the first line of verse. On Research the paper titles are serif `h3` and the author lines muted serif `h4`. Headings do not react to the pointer. The home page keeps the name as its `h1`; its section labels, "featured work" and "news", are `h2.sidenote` in the label style, and its paper titles are serif `h3` in the Research style.

## Navigation

One menu on every page, in the order Research, Talks, Blog, CV, Contact, Poetry; inner pages start it with Home and end it with "Enter the room". Items are labels in `--color-text-muted` with no icons and no box. The open page takes `--color-text` and a 2px `--link-bronze` underline, so it is the darkest item; Home also covers the film page and Blog the tag pages. Hover changes the colour to `--link-bronze` and nothing else. On touch screens every item and the theme toggle are at least 44px tall.

## Motion and surface

Hover changes colour and nothing else: no lift, scale, shadow, glow, blur or sweep, and only where a pointer can hover, so a tap on a phone leaves no state behind. The portrait's ring takes `--link-bronze` on hover. The back-to-top button is a flat circle in the ground colour with a bronze chevron and a hairline ring. The theme toggle keeps its sun and moon swap. With reduced motion the swap and the portal stand still.

The ground is the flat cream token with no grain. The feTurbulence grain it replaced measured a standard deviation of 0.5 grey levels in light mode and 0.8 in dark at 2x; side by side at 1440 px the page reads the same without it, and the dark ground stays at #141414 instead of being lifted about three levels.

## Home page

The order is the hero (portrait, name and arch), the announcement, the introduction paragraph, the film, the two quotes, featured work, news and the footer. Albert introduces himself as an incoming tenure-track assistant professor first, so the announcement comes before the introduction paragraph, which gives his postdoctoral research in the past tense (Albert, 17 December 2026: "website intro should not say am postdoc anymore"); at 1440x900 the announcement and the paragraph's first line are on the first screen, and at 390x844 the announcement starts on it. The paragraph paints at full strength with no fade-in.

The announcement is the one link to the lab's site (lab.kejunying.com). Its frame, a 1px gold hairline at 50% with `--radius`, marks the clickable block; the title is Inter 600 in `--link-bronze` with the resting link underline, and hover or focus takes the frame and the underline to `--link-bronze`.

Featured work and news are two dated lists on one grid: the date in a `--date-col` column in Inter 500 `--text-sm` muted, baseline-aligned with the item, then the item. Above 1200 px each section label hangs in the margin on the baseline of the first item. A featured item is its title (the link to the paper; ClockBase Agent opens clockbase.org), one meta line in muted serif `--text-sm` with **K Ying** in `--color-text` and the journal in italic `--link-bronze`, then Albert's description. News shows the newest twelve items, one dated line each, linked items in `--color-text` with the resting link underline; the rest sit behind "Earlier news", closed at every width. Below 600 px the date sits on its own line above the item. No item is boxed, tinted or illustrated.

The footer is one row on every page: Email, Lab, then the profiles in `config.toml` `[[params.social]]` by weight (Scholar, ORCID, GitHub, Twitter, LinkedIn). On phones the dots drop and the row wraps; on touch screens every link is 44px tall.

## Reading pages

Paragraphs and headings use the reading measure. Figures and tables keep the full column. The essay description precedes a muted byline of author, date and read time on one line.

Blog figures reserve their image dimensions and use responsive WebP derivatives. The first figure loads eagerly. Original URLs remain available. The lossless variants in `assets/blog-lossless` come from the corresponding originals in `static/blog`, resized with ImageMagick at 1000 and 2000 pixels capped at the source width, with `-strip -define webp:lossless=true -quality 90`. The 2× crops showed compression around fine lines, text and coloured marks in those images.

Research uses unframed Altmetric badges and leaves out hidden badges. At tablet and phone widths the badges float beside the paper and the month labels sit in the list without frames.

The Talks posters open players in place on activation. The YouTube posters fill the frame, and the square Spotify poster fits inside it so its artwork is visible. The fallback links lead to the same videos and episode.

About pairs contact labels with their values in a definition list and stacks each pair on phones.

The CV shows a framed PDF on desktop. The existing download link becomes the main control on phones and touch devices.

Blog tags link to their post lists. The Tags index pairs names with post counts. On Poetry the verse and its notes sit directly on the page, with Chinese language metadata on each poem.

## Link previews

A shared link shows one 1200x630 JPEG under 150 KB. The site card (`static/images/share-card.jpg`) is the home hero in miniature: the round portrait with its gold-to-bronze ring above the name in Source Serif 4 Bold, on the cream ground, stacked so that a square crop still holds the whole face. The portrait is the hero's own crop of `content/about/avatar.jpg`. Each essay's card (`static/blog/<slug>/share.jpg`, set as its `thumbnail`) is the essay's opening figure, fitted whole with its edge colour stretched into the margin, so no figure is cut. Pages without a thumbnail take the site card. The home description is Albert's two sentences from About; every other page states what it holds in one plain sentence.

## Lists, tables and bylines

Lists in essays and the film credits use the browser's own disc and number markers in `--color-text-muted`, hanging outside the text, so a wrapped line starts under the words. Talks keep one gap between talks (1.25 `--space-1`) and half of it between a talk and its own player. Every Markdown table sits in a `.table-scroll` box that scrolls sideways on a phone and takes keyboard focus. An essay byline is one line: the author as written in the post, the date and the reading time, all at the byline's size. On touch screens the back link and the masthead name are 44px tall and tags and the film links at least 24px.

## Devices kept on purpose

- The room portal arch beside the name, with "Enter the room": its five-frame cross-fade, the ring, the glow and the hover lift, the pre-paint gate (layouts/partials/room-gate.html) that hides it, and every "Enter the room" link, where the room cannot run, and its reduced-motion handling. The glow and the lift are the site's only glow and hover motion.
- The gold-ringed round portrait.
- The quote rule: a 2px gold left rule beside the Wigner quote and the aging motto, both italic serif at 1rem with no box. Wigner's portrait (72px, 64px on phones) and caption sit to the left of his quote; the motto follows as its own line.
- The hanging section labels in the left margin above 1200 px, and the month labels on Talks, which carry dates. On tag lists each hanging date sits on the baseline of its title.
- The introduction film under the introduction paragraph: click to play, the Muybridge poster, the 中文字幕 switch that keeps the playback position, and the Sources link. The player starts with preload="none" and fetches nothing until it is played; the switch loads the other file at once when the film has been started.
- Light mode by default with the toggle. The browser bar takes the page ground (`--color-bg`) and follows the toggle; the toggle reports its state with aria-pressed.

## Checker exceptions

These lines excuse findings of `check_web_style.py`; each names its source.

- allow: warm-paper -- cream ground #faf8f5 kept by Albert, 30 Nov 2026 「文字版可以继承上个版本但是polish一点」
- allow: default-font -- Inter for labels and headings kept by Albert, 30 Nov 2026 「文字版可以继承上个版本但是polish一点」
