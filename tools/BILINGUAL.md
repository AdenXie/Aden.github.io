# Bilingual publishing

Production entry point: `npm run build:site`. It renders the Chinese site, then a native Redefine English shell into ignored `.english-theme`, translates remaining Chinese text, optimizes assets, builds latest-post feeds, and validates output. Do not run Hexo generation after optimization.

Chinese source in `source/_posts/` remains authoritative. English pages are static files under `/en/`; visitors never call a translation API. The English shell uses `scripts/english-theme.js` to map navigation labels. Translation works on rendered HTML text and selected attributes, excluding scripts, styles, code, SVG math and MathJax. Existing page snapshots are used when a translation request cannot complete, while changed authored English content is merged over those snapshots.

## Visitor language preference

`source/js/language-preference.js` only selects a language automatically on `/` or `/index.html`. A valid `?lang=zh/en` takes priority, followed by the saved `aden-blog-language` preference and then the browser's preferred language. English browsers enter `/en/`; Chinese and other browsers enter the Chinese homepage. Explicit English, article and archive URLs are never redirected. Language links keep the current query and fragment. If localStorage is blocked, the language query carries the choice.

The generated language links support full navigation as a fallback. Once Swup is ready, site-runtime.js enables in-page navigation for the language picker only. Swup always replaces `#swup` as a single container; the two homepages share the fixed background and running WebGL sky through explicit `data-swup-persist` containers (`home-background` and `.aden-sky-stage[data-swup-persist="home-sky"]`, which must hold only locale-invariant visuals). Each page emits its theme and locale settings in a structured `<script id="aden-site-config" type="application/json">` block (`tools/lib/site-config.cjs`); locale changes parse that JSON block before widgets mount and fall back to full navigation if it is missing or malformed. The search adapter resets its index when config.path changes. Run node tools/verify-controls.cjs --sky --desktop after a site build to check that the WebGL canvas survives switching both ways.

## Translation provider and limits

Since 2026-10-21 the only provider is the DeepL API (`tools/lib/deepl-translation.cjs`, `POST /v2/translate`, ZH → EN-GB, `preserve_formatting`). GitHub Actions reads the repository secret `DEEPL_API_KEY`. Keys ending in `:fx` use `api-free.deepl.com`; other keys use `api.deepl.com`. The OpenRouter Nemotron client (`tools/lib/openrouter-translation.cjs`) is kept but not wired into the build; the Google `gtx` fallback has been removed. Without a key the build requests nothing and keeps cached and previous English pages.

Requests send up to 20 segments (under 20,000 characters) at a time. HTTP 429/5xx and network errors are retried twice with backoff (`Retry-After` when present, otherwise 2 s then 6 s). Persistent rate limiting, HTTP 456 (character quota exceeded), 401/403 (key rejected) or a missing key stop translation for the rest of the run. DeepL output is accepted as written: only structural checks remain (one translation per input, none empty). A count mismatch skips that batch and an empty item skips that segment; the next build retries both. The number/URL anchor check in `tools/lib/translation-anchors.cjs` is no longer applied to DeepL and is used only by the disabled OpenRouter client. `segments.json` keeps its existing hash keys and string values; new successes get provider/model/time metadata in `sources.json`. There is no curated glossary: a complete authored English Markdown copy takes priority over machine translation. A per-day local safety ceiling of 160,000 source characters is recorded in `usage.json` using the Shanghai calendar day. This is not a DeepL quota reading. DeepL API Free allows 500,000 characters per month.

## English translations

Important posts can have an independently edited English Markdown copy at `translations/en/<Chinese source filename>.md`. For example, `source/_posts/2026-10-18-device-note.md` maps to `translations/en/2026-10-18-device-note.md`. Start from `translations/en/TEMPLATE.md`. The English file requires `title`, `description`, and `source_hash` front matter. Set `source_hash` to the SHA-256 of the complete Chinese Markdown file after normalizing line endings to LF, so Windows and Linux builds agree. On PowerShell:

```powershell
$p = 'source/_posts/<source filename>.md'
$s = [IO.File]::ReadAllText($p) -replace "`r`n?", "`n"
[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($s))).ToLowerInvariant()
```

The English copy supplies the article title, description, body and table of contents. The generated archive cards, search entry and latest-post feed use those current English fields too. If the Chinese source hash changes, the English article displays a review notice. Old page snapshots cannot replace an authored article or its matching listing card. Do not copy or modify published articles as examples.

## Cache and failures

`segments.json` stores translations by the version salt `openrouter-nemotron-en-v1` plus source text; the salt is kept after the DeepL switch so existing translations stay valid. Historical translations have been migrated to this cache namespace. Migration preserves published wording, including previous editorial corrections, and does not mean those entries were generated by the current model. The old glossary and its forced-replacement rules have been removed. Never clear the cache to retry a failure or change the version casually, since doing so can cause a broad retranslation.

`pages/` stores the last fully translated page before language-link decoration. A snapshot is replaced only when the current page's machine-translated segments are complete. Failed requests retain the old translated page; new pages without a full translation are omitted except pages with a current authored English copy. English failure must not prevent Chinese output.

## Probe mode

The manual `workflow_dispatch` option `translation_probe` runs three short public Chinese samples through DeepL. It reports each output and the matching cached text when available. It performs no site build, deploy or cache writes, and never prints credentials or authorization headers. It needs the `DEEPL_API_KEY` secret.

## Verification

Run `npm test`, `npm run build:site`, and `git diff --check`. After a cloud build, check `/en/`, an article, a formula article, `/en/world-time/`, `/en/search.xml` and both latest-post feeds. Compare `mjx-container` and `pre` between Chinese and English pages. Check that authored titles, summaries, body, table of contents, search entries and feeds agree, and verify mobile navigation and language links.
