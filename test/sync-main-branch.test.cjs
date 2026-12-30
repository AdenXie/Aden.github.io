'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { syncMainBranch } = require('../tools/sync-main-branch.cjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.name !== '.git')
    .flatMap(entry => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).replaceAll('\\', '/')];
    })
    .sort();
}

test('syncMainBranch replaces legacy static output with the storefront files and stays idempotent', (t) => {
  const target = makeTempDir('aden-main-sync-');
  t.after(() => fs.rmSync(target, { recursive: true, force: true }));

  execFileSync('git', ['init', '-b', 'main'], { cwd: target, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Test Bot'], { cwd: target, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'bot@example.test'], { cwd: target, stdio: 'ignore' });

  // Seed legacy generated HTML, assets, and the existing exchange-rates workflow.
  fs.mkdirSync(path.join(target, '2026/12/29/post'), { recursive: true });
  fs.writeFileSync(path.join(target, '2026/12/29/post/index.html'), '<html>legacy</html>');
  fs.writeFileSync(path.join(target, 'index.html'), '<html>home</html>');
  fs.writeFileSync(path.join(target, '.assetsignore'), '.github\n');
  const sourceWorkflow = fs.readFileSync(path.resolve(__dirname, '../.github/workflows/exchange-rates.yml'));
  fs.mkdirSync(path.join(target, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(target, '.github/workflows/exchange-rates.yml'), sourceWorkflow);

  execFileSync('git', ['add', '-A'], { cwd: target, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'legacy site'], { cwd: target, stdio: 'ignore' });

  syncMainBranch(target);

  assert.deepEqual(listFiles(target), [
    '.github/workflows/exchange-rates.yml',
    'CNAME',
    'LICENSE',
    'LICENSE-CONTENT.md',
    'LICENSES/CC-BY-NC-SA-4.0.txt',
    'README.md',
    'assets/banner.svg'
  ]);
  assert.equal(
    fs.readFileSync(path.join(target, 'assets/banner.svg'), 'utf8'),
    fs.readFileSync(path.resolve(__dirname, '../lib/readme-banner.svg'), 'utf8')
  );
  assert.equal(
    fs.readFileSync(path.join(target, 'README.md'), 'utf8'),
    fs.readFileSync(path.resolve(__dirname, '../lib/README.main.md'), 'utf8')
  );
  assert.equal(
    fs.readFileSync(path.join(target, 'CNAME'), 'utf8').trim(),
    'blog.adenxie.com.cn'
  );

  execFileSync('git', ['add', '-A'], { cwd: target, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'chore: sync main branch storefront'], { cwd: target, stdio: 'ignore' });

  // Second run must produce zero git changes.
  syncMainBranch(target);
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: target, encoding: 'utf8' }).trim();
  assert.equal(status, '');
});

test('syncMainBranch preserves existing main workflow bytes when source workflow diverges', (t) => {
  const source = makeTempDir('aden-source-fixture-');
  const target = makeTempDir('aden-main-fixture-');
  t.after(() => {
    fs.rmSync(source, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
  });

  fs.mkdirSync(path.join(source, 'lib'), { recursive: true });
  fs.mkdirSync(path.join(source, 'LICENSES'), { recursive: true });
  fs.mkdirSync(path.join(source, 'source'), { recursive: true });
  fs.mkdirSync(path.join(source, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(source, 'lib/README.main.md'), '# Storefront\n');
  fs.writeFileSync(path.join(source, 'lib/readme-banner.svg'), '<svg/>\n');
  fs.writeFileSync(path.join(source, 'LICENSE'), 'GPL-3.0\n');
  fs.writeFileSync(path.join(source, 'LICENSE-CONTENT.md'), 'CC BY-NC-SA 4.0\n');
  fs.writeFileSync(path.join(source, 'LICENSES/CC-BY-NC-SA-4.0.txt'), 'Legal code\n');
  fs.writeFileSync(path.join(source, 'source/CNAME'), 'blog.adenxie.com.cn\n');
  fs.writeFileSync(path.join(source, '.github/workflows/exchange-rates.yml'), 'name: Updated on source\n');

  fs.mkdirSync(path.join(target, '.git'), { recursive: true });
  fs.mkdirSync(path.join(target, '.github/workflows'), { recursive: true });
  fs.writeFileSync(path.join(target, '.github/workflows/exchange-rates.yml'), 'name: Existing on main\n');

  const warnings = [];
  syncMainBranch(target, { sourceRoot: source, logger: { warn: msg => warnings.push(msg) } });

  assert.equal(
    fs.readFileSync(path.join(target, '.github/workflows/exchange-rates.yml'), 'utf8'),
    'name: Existing on main\n'
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /preserved main copy/);

  // Explicit --sync-workflows updates the workflow when authorized.
  syncMainBranch(target, { sourceRoot: source, syncWorkflows: true });
  assert.equal(
    fs.readFileSync(path.join(target, '.github/workflows/exchange-rates.yml'), 'utf8'),
    'name: Updated on source\n'
  );
});

test('syncMainBranch refuses non-git directories and the source working tree itself', (t) => {
  const plain = makeTempDir('aden-non-git-');
  t.after(() => fs.rmSync(plain, { recursive: true, force: true }));

  assert.throws(() => syncMainBranch(plain), /not a Git checkout/);
  const repoRoot = path.resolve(__dirname, '..');
  assert.throws(() => syncMainBranch(repoRoot, { sourceRoot: repoRoot }), /Refusing to sync main storefront/);
});
