# Kejun Ying Website - Technical Guide

This guide provides comprehensive documentation for maintaining and updating kejunying.com.

## Overview

- **Framework**: Hugo static site generator
- **Theme**: Custom (based on typography theme)
- **Hosting**: Netlify (auto-deploys from GitHub)
- **Domain**: kejunying.com

## Project Structure

```
kejunying.com/
├── assets/
│   └── custom_style.css      # Main custom CSS (primary styling file)
├── content/
│   ├── about/                # About page content
│   ├── cv/                   # CV page and files
│   │   ├── index.md          # CV page (embeds PDF)
│   │   ├── Ying_cv.pdf       # Latest CV PDF
│   │   └── Ying_cv.qmd       # Quarto source for CV
│   ├── research/             # Publications page
│   ├── talks/                # Talks page
│   └── poetry/               # Poetry page
├── layouts/
│   ├── index.html            # Homepage template
│   └── partials/             # Reusable template components
├── static/
│   ├── animations.js         # JavaScript for interactions
│   ├── images/               # Static images and SVGs
│   └── cv/                   # Served CV files
├── config.toml               # Hugo configuration
└── outdated/                 # Retired files, not published (the drawn pub-*.svg pictograms)
```

## Key Files

### `assets/custom_style.css`
Primary stylesheet containing:
- CSS custom properties (colors, fonts, spacing)
- Typography: Source Serif 4 for reading, Inter for labels and headings
- Home page: the announcement, the quotes, featured work and news lists
- Sidenote/section label styles
- Dark mode support
- Responsive breakpoints

**Tokens**: the `:root` block at the top of the stylesheet is the site's one record of colour, type, space, radius and column. `body.dark-mode` redefines the colour tokens only. `DESIGN.md` at the repo root lists every token with its source.

### `static/animations.js`
JavaScript functionality:
- Back-to-top button

### `layouts/partials/header.html`
The main navigation on every page, before `<main>`: on the home page the menu row ended by the theme toggle; on inner pages the name, the toggle, the menu and "Enter the room". The menu order comes from the `[menu]` weights in `config.toml`. The name, here and in the home hero, renders through `layouts/partials/site-name.html`, which tags the Chinese part (`titleZh` in `config.toml`) as `zh-Hans`; keep `titleZh` equal to the start of `title`.

### `layouts/index.html`
Homepage template, in this order (DESIGN.md, Home page):
- Hero: portrait, name and the room arch
- The announcement, linked to the lab's site
- Introduction text (`intro` in `config.toml`)
- The introduction film
- The Wigner quote and the aging motto
- Featured work: a dated list, newest first
- News: the newest twelve items, the rest behind "Earlier news"

The footer (`layouts/partials/footer.html`, every page) lists Email, Lab and the profiles in `[[params.social]]` by weight; `label` gives the footer text where it differs from `name`.

## Common Update Tasks

### 1. Update News Items

Edit `config.toml` in the `[params]` section:

```toml
[[params.news]]
  date = "2026-11"
  name = "Your news item text"
  url = "https://link.com"
```

News items are displayed in the order listed, newest first; `date` is year and month. The home page shows the first twelve and puts the rest behind "Earlier news"; move the cut in `layouts/index.html` (`first 12`, `after 12`) to keep the visible items to about a year.

### 2. Update CV

The CV is displayed as an embedded PDF:

1. Update `content/cv/Ying_cv.pdf` with the new version
2. Commit and push
3. Netlify auto-deploys

**Alternative**: If you need HTML CV (for Docker users):
```bash
./render_html_cv.sh  # Requires Docker
```

### 3. Update Featured Work

Edit `layouts/index.html` in the `featured-work` list, newest first. Each item is a date, the title as the link, one meta line and the description:

```html
<li>
    <time datetime="2026">2026</time>
    <div>
        <h3><a href="DOI_LINK">Paper Title</a></h3>
        <p class="work-meta"><strong>K Ying</strong>, Coauthors... · <em>Journal Name</em></p>
        <p>One- or two-sentence summary.</p>
    </div>
</li>
```

Items carry no drawn pictogram. A panel cropped from the paper's own figure is the only image that may be added later.

### 4. Update Research/Publications Page

Edit `content/research/index.md`:
- Section headings (`## **Software**`, `## **YEAR**`) are `##`; the page title is the only `h1`
- Each publication uses `{{<sidenote>}}` for Altmetric badges
- Format: `### [Title](DOI_LINK)` for paper title
- Author line as `#### `, with `<ins>**K Ying**</ins>` for his own name
- Optional `tldr:` for summary

### 5. Update Talks Page

Edit `content/talks/index.md`:
- Use `## **YEAR**` for year headings (the same section heading as every page)
- Each talk is a list item: `- **Event** - Place`, with the talk title in italics on the indented line below

## Styling Guidelines

### Color Palette
- **Primary Gold**: #c9a959
- **Bronze**: #8b7355
- **Background**: #faf8f5 (light), #141414 (dark)
- **Text**: #3a3a3a (light), #ece8e0 (dark)
- **Accent Red**: #b13f54 (for DamAge)
- **Accent Blue**: #51a1c4 (for AdaptAge)

### Typography
- **Body**: Source Serif 4; labels and headings: Inter
- **Weights**: 400 (normal), 500 (medium), 600 (semibold), 700 (bold)
- **Letter spacing**: -0.02em for headings

### Sidenote Labels
Small uppercase labels on the left margin:
- featured work and news on the home page (`h2.sidenote`), month labels on Talks
- Styled with `--text-xs` in `--color-text-muted` at full strength; accent words use `--link-bronze` (see DESIGN.md)

## Deployment

### Automatic (Netlify)
1. Make changes
2. `git add . && git commit -m "message"`
3. `git push`
4. Netlify auto-builds and deploys (~1-2 min)

### Local Development
```bash
hugo server -D  # Starts dev server at localhost:1313
```

## Dark Mode

Dark mode is toggled via JavaScript and uses:
- `body.dark-mode` class
- CSS variables override in `body.dark-mode { ... }`
- Persisted in localStorage

## Responsive Design

Breakpoints:
- Mobile: < 768px
- Tablet: 768px - 1200px
- Desktop: > 1200px

Sidenotes move inline on mobile (< 1200px).

## Troubleshooting

### Changes Not Appearing
1. Restart Hugo server: `pkill -f "hugo server" && hugo server -D`
2. Hard refresh browser: Cmd+Shift+R
3. Check for Hugo build errors in terminal

### Fonts Not Loading
- Inter is preloaded from Google Fonts in `layouts/partials/head.html`; Source Serif 4 comes from the Adobe Fonts kit jxt2fnp
- Fallback to system fonts if blocked

### CV Not Updating
- Ensure PDF is committed to `content/cv/`
- Check that `index.md` points to correct file
- Clear browser cache

## File Backups

Important files to backup:
- `config.toml` (site configuration)
- `content/` (all content)
- `assets/custom_style.css` (styling)
- `static/animations.js` (interactions)
- `layouts/index.html` (homepage)

---

*Last updated: January 2026*
