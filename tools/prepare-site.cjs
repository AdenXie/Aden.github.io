'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { build } = require('esbuild');
const ROOT = path.resolve(__dirname, '..');
const upstream = path.join(ROOT, 'node_modules/hexo-theme-redefine');
const target = path.join(ROOT, 'themes/redefine');
function replace(file, before, after) {
  const dest = path.join(target, file), text = fs.readFileSync(dest, 'utf8');
  if (!text.includes(before)) throw new Error(`Theme adapter no longer matches ${file}`);
  fs.writeFileSync(dest, text.replace(before, after));
}
async function prepare() {
  if (require(path.join(upstream, 'package.json')).version !== '2.9.0') throw new Error('Review the theme adapter before upgrading Redefine');
  const manifest = require('../lib/theme-adapter-checksums.json');
  for (const [file, expected] of Object.entries(manifest)) {
    const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(upstream, file))).digest('hex');
    if (actual !== expected) throw new Error(`Unexpected upstream change: ${file}`);
  }
  fs.mkdirSync(target, { recursive: true });
  fs.cpSync(upstream, target, { recursive: true, filter: source => !source.split(path.sep).includes('.git') });
  // site-runtime owns route motion, including interrupted visits.
  replace('layout/components/swup.ejs', "    'libs/SwupSlideTheme.min.js',\n", '');
  replace('layout/components/swup.ejs', '            new SwupSlideTheme({\n                mainElement: ".main-content-body",\n            }),\n', '');
  const sharp = require('sharp');
  fs.mkdirSync(path.join(target, 'source/images'), { recursive: true });
  await sharp(path.join(ROOT, 'lib/images/home-hero-original.jpg')).rotate().resize({ width: 1280 }).webp({ quality: 80 }).toFile(path.join(target, 'source/images/hero-1280.webp'));
  const search = 'source/js/tools/localSearch.js';
  replace(search, 'let isFetched = false;', 'let isFetched = false;\nlet pendingFetch = null;');
  // A language switch keeps the theme bundle alive. Discard the old index and
  // ignore requests that complete after another locale has taken over.
  replace(search, 'const ensureSearchPath = () => cachedPath || resolveSearchPath();', `let searchEpoch = 0;
const ensureSearchPath = () => {
  if (cachedPath && cachedPath !== config.path) {
    searchEpoch++;
    isFetched = false;
    cachedData = [];
    cachedPath = null;
    pendingFetch = null;
  }
  return cachedPath || resolveSearchPath();
};`);
  replace(search, 'if (isFetched || !cachedPath)', 'if (isFetched || pendingFetch || !cachedPath)');
  replace(search, '  fetch(config.root + cachedPath)', `  const status = document.querySelector('#no-result');
  if (status) status.textContent = document.documentElement.lang.startsWith('en') ? 'Loading search…' : '正在加载搜索…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const epoch = searchEpoch;
  pendingFetch = fetch(config.root + cachedPath, { signal: controller.signal })`);
  replace(search, '.then((response) => response.text())', '.then((response) => { if (!response.ok) throw new Error("Search unavailable"); return response.text(); })');
  replace(search, '      isFetched = true;', '      if (epoch !== searchEpoch) return;');
  replace(search, '      cachedData = normalizeData(cachedData);', '      cachedData = normalizeData(cachedData);\n      isFetched = true;');
  replace(search, '    })\n    .catch((error) => {', '      renderSearchResult(document.querySelector(".search-input"));\n    })\n    .catch((error) => {');
  replace(search, '      console.error("Failed to load search data:", error);', `      if (epoch !== searchEpoch) return;
      console.error("Failed to load search data:", error);
      const currentStatus = document.querySelector('#no-result');
      if (currentStatus) currentStatus.textContent = document.documentElement.lang.startsWith('en') ? 'Search unavailable. Close and reopen to retry.' : '搜索暂不可用，请关闭后重新打开重试。';`);
  replace(search, '    });\n};\n\nconst getSearchDom', '    }).finally(() => { clearTimeout(timeout); if (epoch === searchEpoch) pendingFetch = null; });\n};\n\nconst getSearchDom');
  // The site runtime focuses the input as soon as the dialog opens.
  replace(search, '  setTimeout(() => searchInputDom.focus(), 500);\n', '');
  const searchText = (zh, en) => `document.documentElement.lang.startsWith('en') ? ${JSON.stringify(en)} : ${JSON.stringify(zh)}`;
  replace(search, `'<div id="no-result"><i class="fa-solid fa-magnifying-glass fa-5x"></i></div>'`, `'<p id="no-result" role="status">' + (${searchText('输入关键词，搜索文章标题和正文。', 'Search article titles and text.')}) + '</p>'`);
  replace(search, `'<div id="no-result"><i class="fa-solid fa-box-open fa-5x"></i></div>'`, `'<p id="no-result" role="status">' + (${searchText('没有找到相关文章。试试其他关键词。', 'No matching articles. Try another keyword.')}) + '</p>'`);
  // One link per result keeps the title and preview together and gives each result one tab stop.
  replace(search, '        if (slicesOfTitle.length !== 0) {', '        resultItem += `<li><a href="${url}" class="aden-search-hit">`;\n        if (slicesOfTitle.length !== 0) {');
  replace(search, '<li><a href="${url}" class="search-result-title">${highlightKeyword(', '<span class="search-result-title">${highlightKeyword(');
  replace(search, '          )}</a>`;', '          )}</span>`;');
  replace(search, '<li><a href="${url}" class="search-result-title">${title}</a>', '<span class="search-result-title">${title}</span>');
  replace(search, '<a href="${url}"><p class="search-result">${highlightKeyword(', '<p class="search-result">${highlightKeyword(');
  replace(search, ')}...</p></a>`;', ')}...</p>`;');
  replace(search, '        resultItem += "</li>";', '        resultItem += "</a></li>";');
  replace(search, 'if (event.key === "Escape") {\n    closePopup();', 'if (event.key === "Escape" && !event.isComposing && getSearchDom().overlay?.classList.contains("active")) {\n    closePopup();');
  // APlayer defaults to preload:auto; preserve its UI but never download audio before play.
  for (const marker of ['      mini: true,', '      fixed: true,']) replace('source/js/plugins/aplayer.js', marker, marker + '\n      preload: "none",');
  replace('source/js/plugins/aplayer.js', '      lrcType: 3,', '      lrcType: audioList.some(audio => audio.lrc) ? 3 : 0,');
  replace('source/js/plugins/aplayer.js', 'document.querySelector(".aplayer-icon-lrc").click();', 'document.querySelector(".aplayer-icon-lrc")?.click();');
  // The theme tests config.root, which misses /en/. Use the actual banner and its page lifetime.
  replace('source/js/main.js', 'shouldInitTyped && location.pathname === config.root', 'shouldInitTyped && document.getElementById("subtitle")');
  replace('source/js/main.js', 'initTyped("subtitle");', 'initTyped("subtitle", pageSignal);');
  fs.copyFileSync(path.join(ROOT, 'lib/theme/typed.js'), path.join(target, 'source/js/plugins/typed.js'));
  replace('source/js/tools/runtime.js', '  const startDate = new Date(startTime);', '  if (document.hidden) return;\n  const startDate = new Date(startTime);');
  // optimize-site.cjs wraps article tables in a scroll frame; keep the theme's table styles on them.
  replace('source/css/common/markdown.styl', '  & > table:not(.not-markdown),\n', '  & > table:not(.not-markdown),\n  & > .aden-table-scroll > table:not(.not-markdown),\n');
  // Phone and tablet articles: the theme sets H2 at 1.6rem and H3 at 1.5rem, which read as one size.
  // Step H2 up in the theme source itself, so the cascade is untouched and the rule stays an adapter change.
  replace('source/css/common/markdown.styl', '      font-size 1.6rem\n      line-height 1.1\n', '      font-size 1.9rem\n      line-height 1.1\n');
  // The theme removes the outline from every article link, which also hides keyboard focus. Drop that
  // one line from the theme source, so the browser's focus-visible ring (lib/styles/pages.css) shows.
  replace('source/css/common/markdown.styl', '  a:not(.not-markdown)\n    position relative\n    outline 0\n', '  a:not(.not-markdown)\n    position relative\n');
  // Keep article pages aligned with the 1080px navbar instead of expanding to 1.2x (1296px).
  replace('source/css/common/variables.styl', '$has-toc-content-max-width = $content-max-width * 1.2', '$has-toc-content-max-width = $content-max-width');
  // Bottom dock: the theme hides its tools at the very bottom of every page and over the banner only at
  // config.root. The dock stays at the bottom (the footer leaves room for it) and hides over either home banner.
  replace('source/js/utils/sideTools.js', '      if (location.pathname === config.root) {', '      if (document.querySelector(".home-banner-container")) {');
  replace('source/js/utils/sideTools.js', '    } else if (y + windowHeight >= height - 20) {\n      tools.classList.add("hide");\n      if (aplayer !== null) {\n        aplayer.classList.add("hide");\n      }\n    } else {', '    } else {');
  // The fixed home banner blurs on scroll only at config.root; the English homepage lives at /en/.
  replace('source/js/utils/scroll.js', 'location.pathname === config.root', 'ctx.homeBanner_dom');
  // __() runs titles through sprintf, so a post title containing "%" (e.g. "增长14.4%，") throws and
  // Hexo writes an empty page. Translate only titles that are safe to format.
  replace('layout/components/header/head.ejs', '        title = __(page.title);', "        title = String(page.title ?? '').includes('%') ? page.title : __(page.title);");
  replace('layout/pages/post/article-copyright.ejs', '<div class="article-copyright-info-container">', '<div class="article-copyright-info-container"<% if (page.copyright || page.license) { %> data-aden-custom-license="true"<% } %>>');
  // MiSans covers prose and UI; keep Chillax branding, code and icon fonts.
  for (const file of ['common/variables.styl', 'layout/home-sidebar.styl', 'layout/_partials/home-banner.styl', 'layout/_partials/navbar.styl']) {
    const dest = path.join(target, 'source/css', file);
    fs.writeFileSync(dest, fs.readFileSync(dest, 'utf8').replaceAll('Geist Variable', 'MiSans VF'));
  }
  // Geist Mono is retired: code uses the visitor's own monospace font (no download); Waline drops it.
  replace('source/css/common/codeblock/highlight.styl', "hexo-config('articles.code_block.font.family'), 'Geist Mono', Courier, monospace !important", "hexo-config('articles.code_block.font.family'), ui-monospace, 'Cascadia Code', Consolas, 'SF Mono', Menlo, 'Roboto Mono', monospace !important");
  replace('source/css/common/codeblock/highlight.styl', "font-family 'Geist Mono', Courier, monospace !important", "font-family ui-monospace, 'Cascadia Code', Consolas, 'SF Mono', Menlo, 'Roboto Mono', monospace !important");
  replace('source/css/layout/_partials/comments/waline.styl', "'Andale Mono', 'Geist Mono', monospace", "'Andale Mono', monospace");
  for (const font of ['Geist/geist', 'GeistMono/geist-mono']) {
    replace('layout/components/header/head.ejs', `    <%- renderCSS('fonts/${font}.css') %>`, '');
  }
  // Search and the mobile menu were clickable <div>s. Make them buttons so keyboards can reach and
  // activate them; the theme's handlers match these classes and still apply.
  const label = (zh, en) => `<%= (config.language || '').startsWith('en') ? ${JSON.stringify(en)} : ${JSON.stringify(zh)} %>`;
  replace('layout/components/header/navbar.ejs', `                        <li class="navbar-item search search-popup-trigger">
                            <i class="fa-solid fa-magnifying-glass"></i>
                        </li>`, `                        <li class="navbar-item search">
                            <button type="button" class="search-popup-trigger" aria-label="${label('搜索', 'Search')}"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>
                        </li>`);
  replace('layout/components/header/navbar.ejs', `                    <div class="icon-item search search-popup-trigger"><i class="fa-solid fa-magnifying-glass"></i>
                    </div>`, `                    <button type="button" class="icon-item search search-popup-trigger" aria-label="${label('搜索', 'Search')}"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>`);
  replace('layout/components/header/navbar.ejs', `                <div class="icon-item navbar-bar">
                    <div class="navbar-bar-middle"></div>
                </div>`, `                <button type="button" class="icon-item navbar-bar" aria-label="${label('菜单', 'Menu')}" aria-controls="navbar-drawer" aria-expanded="false"><span class="navbar-bar-middle"></span></button>`);
  replace('layout/components/header/navbar.ejs', '    <div class="navbar-drawer h-dvh', '    <div id="navbar-drawer" class="navbar-drawer h-dvh');
  replace('source/css/layout/_partials/navbar.styl', '          margin-left 12px\n          width 20px\n          height 20px', '          margin-left 0\n          width var(--aden-control-height)\n          height var(--aden-control-height)');
  // Persist the language-invariant hero background and WebGL sky stage across Swup home locale switches.
  replace('layout/pages/home/home-banner.ejs', '<div class="home-banner-background transition-fade fixed', '<div data-swup-persist="home-background" class="home-banner-background transition-fade fixed');
  replace('layout/pages/home/home-banner.ejs', '<div class="home-banner-background transition-fade absolute', '<div data-swup-persist="home-background" class="home-banner-background transition-fade absolute');
  replace('layout/pages/home/home-banner.ejs', '    <div class="content mt-8 flex flex-col justify-center items-center transition-fade-down">', '    <div class="aden-sky-stage" data-swup-persist="home-sky"></div>\n    <div class="content mt-8 flex flex-col justify-center items-center transition-fade-down">');
  // The hero's bottom control is a link to the post list: a native link works with the keyboard,
  // with Swup, and with no script, and its text says where it goes.
  replace('layout/pages/home/home-banner.ejs', `                <div class="<%- display %> p-3 bg-gray-300/50 dark:bg-gray-500/40 backdrop-blur-lg border border-white/20 dark:border-gray-500/30 group rounded-full cursor-pointer flex justify-center items-center aspect-square h-full shadow-redefine-flat hover:shadow-redefine-flat-hover transition-shadow" onclick="scrollToMain()" >
                    <i class="fa-solid fa-arrow-down fa-fw fa-lg group-hover:translate-y-1 transition-transform"></i>
                </div>`, `                <a class="aden-read-route" href="#home-articles">
                    <i class="fa-solid fa-arrow-down fa-fw" aria-hidden="true"></i>
                    <span>${label('阅读文章', 'Read articles')}</span>
                </a>`);
  // The home post list has no visible title; a visually hidden h2 gives its card titles (h3) a section
  // above them, so the outline reads page title, section, cards. The daily list shares this partial
  // and keeps its own markup.
  replace('layout/pages/home/home-content.ejs', '<ul class="home-article-list">', `<% if (is_home()) { %><h2 class="aden-sr-only">${label('最新文章', 'Latest posts')}</h2><% } %>\n<ul id="home-articles" class="home-article-list">`);
  // Pagination arrows are icon-only links; the visually hidden words give them a name in both languages.
  replace('layout/utils/paginator.ejs', `    prev_text: '<i class="fa-regular fa-angle-left"></i>',`, `    prev_text: '<i class="fa-regular fa-angle-left" aria-hidden="true"></i><span class="aden-sr-only">' + ((config.language || '').startsWith('en') ? 'Previous page' : '上一页') + '</span>',`);
  replace('layout/utils/paginator.ejs', `    next_text: '<i class="fa-regular fa-angle-right"></i>',`, `    next_text: '<i class="fa-regular fa-angle-right" aria-hidden="true"></i><span class="aden-sr-only">' + ((config.language || '').startsWith('en') ? 'Next page' : '下一页') + '</span>',`);
  // Icon-only social links need a name for screen readers; the icon itself stays aria-hidden by default.
  replace('layout/pages/home/home-banner.ejs', `                                    <a target="_blank" href="<%- resolvedUrl %>">
                                        <i class="<%= icon %> fa-fw fa-lg"></i>`, `                                    <a target="_blank" href="<%- resolvedUrl %>" aria-label="<%= name || url %>">
                                        <i class="<%= icon %> fa-fw fa-lg" aria-hidden="true"></i>`);
  fs.copyFileSync(path.join(ROOT, 'lib/theme/twikoo.ejs'), path.join(target, 'layout/components/comments/twikoo.ejs'));
  // Emit theme and locale settings as a structured JSON data block plus a one-line synchronous bootstrap.
  replace('scripts/config-export.js', `  return \`<script id="hexo-configurations">
    window.config = \${JSON.stringify(hexo_config)};
    window.theme = \${JSON.stringify(theme_config)};
    window.lang_ago = \${JSON.stringify(languageContent["ago"])};
    window.i18n = \${JSON.stringify(languageContent)};
    window.data = \${JSON.stringify(data_config)};
  </script>\`;`, `  return require("../../../tools/lib/site-config.cjs").renderSiteConfigScripts({
    config: hexo_config,
    theme: theme_config,
    lang_ago: languageContent["ago"],
    i18n: languageContent,
    data: data_config,
  });`);
  // Keep the complete upstream source in the generated theme; bundle only its entry graph.
  await build({ entryPoints: [path.join(target, 'source/js/main.js')], outfile: path.join(target, 'source/js/build/main.js'), bundle: true, minify: true, format: 'esm', target: 'es2020' });
  await build({ entryPoints: [path.join(target, 'source/js/plugins/aplayer.js')], outfile: path.join(target, 'source/js/build/plugins/aplayer.js'), minify: true, target: 'es2020' });
  const css = require('clean-css');
  // The upstream paginator sheet is checksum-guarded. Use the shared site styles for its markup.
  fs.writeFileSync(path.join(target, 'source/css/layout/_partials/paginator.styl'), '// Styled in lib/styles/controls.css\n');
  fs.writeFileSync(path.join(target, 'source/css/layout/_partials/local-search.styl'), '// Styled in lib/styles/navigation.css\n');
  fs.writeFileSync(path.join(target, 'source/css/layout/_partials/side-tools.styl'), '// Styled in lib/styles/dock.css\n');
  const parts = ['fonts', 'base', 'mi-ui', 'home-cards', 'pages', 'cyber', 'archive', 'tags', 'controls', 'navigation', 'dock', 'hero', 'scrollbar', 'interactions'];
  const result = new css({ level: 1 }).minify(parts.map(name => fs.readFileSync(path.join(ROOT, `lib/styles/${name}.css`), 'utf8')).join('\n'));
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  fs.mkdirSync(path.join(target, 'source/css'), { recursive: true });
  fs.writeFileSync(path.join(target, 'source/css/custom.css'), result.styles);
}
module.exports = { prepare };
if (require.main === module) prepare().catch(e => { console.error(e); process.exitCode = 1; });
