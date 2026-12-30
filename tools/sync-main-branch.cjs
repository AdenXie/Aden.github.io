'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_ROOT = path.resolve(__dirname, '..');
const WORKFLOW_REL = path.join('.github', 'workflows', 'exchange-rates.yml');

function normalizeLf(buffer) {
  return buffer.toString('utf8').replace(/\r\n/g, '\n');
}

function syncMainBranch(targetDir, options = {}) {
  if (!targetDir) throw new Error('Target directory for main branch checkout is required');
  const sourceRoot = path.resolve(options.sourceRoot || DEFAULT_ROOT);
  const targetRoot = path.resolve(targetDir);
  const logger = options.logger || console;
  const syncWorkflows = Boolean(options.syncWorkflows || process.env.SYNC_MAIN_WORKFLOWS === '1');

  if (targetRoot === sourceRoot) {
    throw new Error('Refusing to sync main storefront into the source working tree');
  }
  if (!fs.existsSync(path.join(targetRoot, '.git'))) {
    throw new Error(`Target directory is not a Git checkout: ${targetRoot}`);
  }

  const targetWorkflowPath = path.join(targetRoot, WORKFLOW_REL);
  const sourceWorkflowPath = path.join(sourceRoot, WORKFLOW_REL);
  const existingWorkflow = fs.existsSync(targetWorkflowPath) ? fs.readFileSync(targetWorkflowPath) : null;
  const sourceWorkflow = fs.existsSync(sourceWorkflowPath) ? fs.readFileSync(sourceWorkflowPath) : null;

  for (const entry of fs.readdirSync(targetRoot)) {
    if (entry === '.git') continue;
    fs.rmSync(path.join(targetRoot, entry), { recursive: true, force: true });
  }

  fs.copyFileSync(path.join(sourceRoot, 'lib/README.main.md'), path.join(targetRoot, 'README.md'));
  fs.mkdirSync(path.join(targetRoot, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(sourceRoot, 'lib/readme-banner.svg'), path.join(targetRoot, 'assets/banner.svg'));
  for (const file of ['LICENSE', 'LICENSE-CONTENT.md']) {
    fs.copyFileSync(path.join(sourceRoot, file), path.join(targetRoot, file));
  }
  fs.cpSync(path.join(sourceRoot, 'LICENSES'), path.join(targetRoot, 'LICENSES'), { recursive: true });
  fs.copyFileSync(path.join(sourceRoot, 'source/CNAME'), path.join(targetRoot, 'CNAME'));

  if (syncWorkflows && sourceWorkflow) {
    fs.mkdirSync(path.dirname(targetWorkflowPath), { recursive: true });
    fs.writeFileSync(targetWorkflowPath, sourceWorkflow);
  } else if (existingWorkflow) {
    // Preserve main's workflow bytes under GITHUB_TOKEN, which lacks `workflows` write scope.
    fs.mkdirSync(path.dirname(targetWorkflowPath), { recursive: true });
    fs.writeFileSync(targetWorkflowPath, existingWorkflow);
    if (sourceWorkflow && normalizeLf(existingWorkflow) !== normalizeLf(sourceWorkflow)) {
      logger.warn(
        '[sync-main-branch] Notice: .github/workflows/exchange-rates.yml on main differs from source; ' +
        'preserved main copy because GITHUB_TOKEN cannot modify workflow files.'
      );
    }
  } else if (sourceWorkflow) {
    logger.warn(
      '[sync-main-branch] Notice: .github/workflows/exchange-rates.yml is absent on main; ' +
      'run with SYNC_MAIN_WORKFLOWS=1 and a workflow-authorized token to initialize it.'
    );
  }
}

if (require.main === module) {
  const target = process.argv[2];
  const syncWorkflows = process.argv.includes('--sync-workflows');
  syncMainBranch(target, { syncWorkflows });
}

module.exports = { syncMainBranch };
