'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { prepare } = require('./prepare-site.cjs');
const { optimize } = require('./optimize-site.cjs');
const { buildLatestPosts } = require('./build-latest-posts.cjs');
const { buildTerminalIndex } = require('./build-terminal-index.cjs');
const { buildBlogActivity } = require('./build-blog-activity.cjs');
const { injectBriefStrip } = require('./lib/brief-strip.cjs');
const ROOT = path.resolve(__dirname, '..');
function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: ROOT, env: { ...process.env, TZ: 'Asia/Shanghai' }, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Build step failed: ${args.join(' ')}`);
}
async function main() {
  await prepare();
  const hexo = require.resolve('hexo/bin/hexo');
  run([hexo, 'clean']);
  run([hexo, 'generate']);
  run([hexo, 'generate', '--config', '_config.yml,_config.english.yml', '--force']);
  run([path.join(__dirname, 'build-bilingual.cjs')]);
  await optimize();
  injectBriefStrip(path.join(ROOT, 'public'));
  buildLatestPosts(path.join(ROOT, 'public'));
  buildTerminalIndex(path.join(ROOT, 'public'));
  await buildBlogActivity(ROOT);
  fs.copyFileSync(path.join(ROOT, 'lib/README.main.md'), path.join(ROOT, 'public/README.md'));
  for (const file of ['LICENSE', 'LICENSE-CONTENT.md']) fs.copyFileSync(path.join(ROOT, file), path.join(ROOT, 'public', file));
  fs.cpSync(path.join(ROOT, 'LICENSES'), path.join(ROOT, 'public/LICENSES'), { recursive: true });
  // Records the built commit SHA so post-deploy checks can confirm production serves this release.
  fs.writeFileSync(path.join(ROOT, 'public/build-id.txt'), `${process.env.GITHUB_SHA || 'local'}\n`);
  // The exchange-rate collector runs from the default branch (source), where it lives in
  // .github/workflows. main still carries an identical copy from before source became the
  // default: the CI token may push it unchanged but cannot create, change or delete a
  // workflow, so it is copied on every build. Change both through an authorized GitHub
  // user first (see docs/exchange-recovery.md).
  const workflows = path.join(ROOT, 'public/.github/workflows');
  fs.mkdirSync(workflows, { recursive: true });
  fs.copyFileSync(path.join(ROOT, '.github/workflows/exchange-rates.yml'), path.join(workflows, 'exchange-rates.yml'));
  // Exclude repository-only workflow files from Cloudflare Workers static asset uploads.
  fs.writeFileSync(path.join(ROOT, 'public/.assetsignore'), '.github\n.github/**\n');
  // Vendor files carry their version in the file name (js/vendor/three-<version>.module.min.js).
  fs.writeFileSync(path.join(ROOT, 'public/_headers'), [
    '/js/vendor/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/build-id.txt',
    '  Cache-Control: no-cache',
    ''
  ].join('\n'));
  // The chat page became a floating panel; old links open it on the matching home page.
  // Daily briefs moved from their category page (/categories/每日简报/, /categories/daily/) to /daily/.
  const redirectLines = [
    ...['', '/en'].flatMap(prefix => [`${prefix}/chat ${prefix}/?chat=open 302`, `${prefix}/chat/ ${prefix}/?chat=open 302`]),
    ...['', '/en'].flatMap(prefix => ['daily', '%E6%AF%8F%E6%97%A5%E7%AE%80%E6%8A%A5']
      .flatMap(slug => [`${prefix}/categories/${slug} ${prefix}/daily/ 301`, `${prefix}/categories/${slug}/* ${prefix}/daily/ 301`])),
    ''
  ];
  fs.writeFileSync(path.join(ROOT, 'public/_redirects'), redirectLines.join('\n'));
  require('./check-output.cjs').checkOutput();
}
main().catch(e => { console.error(e); process.exitCode = 1; });
