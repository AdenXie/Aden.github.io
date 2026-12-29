'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const cheerio = require('cheerio');
const {
  SITE_CONFIG_BOOTSTRAP,
  serializeSiteConfig,
  renderSiteConfigScripts,
  readSiteConfig,
  writeSiteConfig,
} = require('../tools/lib/site-config.cjs');

const samplePayload = () => ({
  config: { hostname: 'blog.adenxie.com.cn', root: '/', language: 'zh-CN', path: 'search.xml' },
  theme: {
    navbar: { search: { enable: true, preload: false } },
    footer: { icon: '<i class="fa-solid fa-bolt"></i></script><!--' },
  },
  lang_ago: { second: '%s 秒前' },
  i18n: { rights: '版权所有 &#169 %s &amp;' },
  data: { masonry: false },
});

test('serializeSiteConfig whitelists the five keys and escapes "<" losslessly', () => {
  const payload = { ...samplePayload(), unexpected: { leak: true } };
  const raw = serializeSiteConfig(payload);
  assert.equal(raw.includes('<'), false);
  assert.match(raw, /\\u003ci class=/);
  assert.match(raw, /\\u003c\/script>/);
  assert.match(raw, /\\u003c!--/);
  const parsed = JSON.parse(raw);
  assert.deepEqual(Object.keys(parsed), ['config', 'theme', 'lang_ago', 'i18n', 'data']);
  assert.equal('unexpected' in parsed, false);
  assert.equal(parsed.theme.footer.icon, '<i class="fa-solid fa-bolt"></i></script><!--');
  assert.equal(parsed.i18n.rights, '版权所有 &#169 %s &amp;');
  assert.throws(() => serializeSiteConfig(null), TypeError);
  assert.throws(() => serializeSiteConfig({ config: 'not-an-object' }), TypeError);
});

test('readSiteConfig and writeSiteConfig round-trip structured HTML without entity corruption', () => {
  const $ = cheerio.load(`<!doctype html><html lang="zh-CN"><head>${renderSiteConfigScripts(samplePayload())}</head><body></body></html>`);
  const read = readSiteConfig($);
  assert.deepEqual(read, samplePayload());
  read.config.language = 'en';
  read.config.path = 'en/search.xml';
  writeSiteConfig($, read);
  assert.equal($('script#aden-site-config[type="application/json"]').length, 1);
  assert.equal($('script#hexo-configurations').length, 1);
  assert.equal($('script#hexo-configurations').text(), SITE_CONFIG_BOOTSTRAP);
  assert.equal($('script#aden-site-config').text().includes('<'), false);
  assert.deepEqual(readSiteConfig($), read);
});

test('readSiteConfig and writeSiteConfig migrate multi-line and single-line legacy snapshots', () => {
  const p = samplePayload();
  p.config.language = 'en';
  const legacyMultiline = `<!doctype html><html lang="en"><head><script id="hexo-configurations">
    window.config = ${JSON.stringify(p.config)};
    window.theme = ${JSON.stringify(p.theme).replace(/</g, '\\u003c')};
    window.lang_ago = ${JSON.stringify(p.lang_ago)};
    window.i18n = ${JSON.stringify(p.i18n)};
    window.data = ${JSON.stringify(p.data)};
  </script></head><body></body></html>`;
  const $multi = cheerio.load(legacyMultiline);
  const migrated = readSiteConfig($multi);
  assert.deepEqual(migrated, p);
  migrated.config.path = 'en/search.xml';
  writeSiteConfig($multi, migrated);
  assert.equal($multi('script#aden-site-config[type="application/json"]').length, 1);
  assert.equal($multi('script#hexo-configurations').length, 1);
  assert.equal($multi('script#hexo-configurations').text(), SITE_CONFIG_BOOTSTRAP);
  assert.equal($multi('script#aden-site-config').text().includes('<'), false);
  assert.equal(readSiteConfig($multi).config.path, 'en/search.xml');

  const legacyMinified = `<head><script id="hexo-configurations">window.config=${JSON.stringify(p.config)};window.theme=${JSON.stringify(p.theme).replace(/</g, '\\u003c')};window.i18n=${JSON.stringify(p.i18n)};</script></head>`;
  const $min = cheerio.load(legacyMinified);
  assert.equal(readSiteConfig($min).config.language, 'en');
});

test('readSiteConfig returns null when no config exists and throws on corrupted JSON blocks', () => {
  assert.equal(readSiteConfig(cheerio.load('<html><head><title>Minimal fixture</title></head><body></body></html>')), null);
  assert.equal(readSiteConfig(cheerio.load(`<head><script id="hexo-configurations">${SITE_CONFIG_BOOTSTRAP}</script></head>`)), null);
  assert.throws(() => readSiteConfig(cheerio.load('<head><script id="aden-site-config" type="application/json">{broken</script></head>')));
  assert.throws(() => readSiteConfig(cheerio.load('<head><script id="aden-site-config" type="application/json">   </script></head>')));
});
