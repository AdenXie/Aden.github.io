'use strict';

const acorn = require('acorn');

const SITE_CONFIG_KEYS = Object.freeze(['config', 'theme', 'lang_ago', 'i18n', 'data']);
const SITE_CONFIG_ID = 'aden-site-config';
const LEGACY_CONFIG_ID = 'hexo-configurations';
const SITE_CONFIG_BOOTSTRAP = `Object.assign(window,JSON.parse(document.getElementById("${SITE_CONFIG_ID}").textContent));`;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function pickSiteConfig(payload) {
  if (!isPlainObject(payload)) {
    throw new TypeError('Site configuration payload must be a plain object');
  }
  const clean = {};
  for (const key of SITE_CONFIG_KEYS) {
    if (Object.prototype.hasOwnProperty.call(payload, key) && payload[key] !== undefined) {
      if (!isPlainObject(payload[key])) {
        throw new TypeError(`Site configuration field "${key}" must be a plain object`);
      }
      clean[key] = payload[key];
    }
  }
  return clean;
}

function serializeSiteConfig(payload) {
  return JSON.stringify(pickSiteConfig(payload)).replace(/</g, '\\u003c');
}

function renderSiteConfigScripts(payload) {
  return `<script id="${SITE_CONFIG_ID}" type="application/json">${serializeSiteConfig(payload)}</script>\n<script id="${LEGACY_CONFIG_ID}">${SITE_CONFIG_BOOTSTRAP}</script>`;
}

function parseLegacyConfigScript(source) {
  if (typeof source !== 'string' || !source.trim()) return null;
  let ast;
  try {
    ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'script' });
  } catch {
    return null;
  }
  const extracted = {};
  for (const stmt of ast.body) {
    if (stmt.type !== 'ExpressionStatement' || stmt.expression.type !== 'AssignmentExpression' || stmt.expression.operator !== '=') {
      continue;
    }
    const { left, right } = stmt.expression;
    if (
      left.type === 'MemberExpression' &&
      !left.computed &&
      left.object.type === 'Identifier' &&
      left.object.name === 'window' &&
      left.property.type === 'Identifier' &&
      SITE_CONFIG_KEYS.includes(left.property.name)
    ) {
      extracted[left.property.name] = JSON.parse(source.slice(right.start, right.end));
    }
  }
  return Object.keys(extracted).length > 0 ? pickSiteConfig(extracted) : null;
}

function readSiteConfig($) {
  const jsonScript = $(`script#${SITE_CONFIG_ID}[type="application/json"]`).first();
  if (jsonScript.length) {
    const raw = jsonScript.text();
    if (!raw.trim()) throw new Error(`Empty #${SITE_CONFIG_ID} block`);
    return pickSiteConfig(JSON.parse(raw));
  }
  const legacyScript = $(`script#${LEGACY_CONFIG_ID}`).first();
  if (legacyScript.length) {
    return parseLegacyConfigScript(legacyScript.text());
  }
  return null;
}

function writeSiteConfig($, payload) {
  const serialized = serializeSiteConfig(payload);
  let jsonScripts = $(`script#${SITE_CONFIG_ID}`);
  let bootScripts = $(`script#${LEGACY_CONFIG_ID}`);

  if (jsonScripts.length) {
    const primaryJson = jsonScripts.first();
    primaryJson.attr('type', 'application/json').text(serialized);
    jsonScripts.slice(1).remove();
    if (bootScripts.length) {
      bootScripts.first().removeAttr('type').text(SITE_CONFIG_BOOTSTRAP);
      bootScripts.slice(1).remove();
    } else {
      const bootEl = $(`<script id="${LEGACY_CONFIG_ID}"></script>`).text(SITE_CONFIG_BOOTSTRAP);
      primaryJson.after('\n', bootEl);
    }
    return;
  }

  if (bootScripts.length) {
    const primaryBoot = bootScripts.first();
    const jsonEl = $(`<script id="${SITE_CONFIG_ID}" type="application/json"></script>`).text(serialized);
    primaryBoot.before(jsonEl, '\n');
    primaryBoot.removeAttr('type').text(SITE_CONFIG_BOOTSTRAP);
    bootScripts.slice(1).remove();
    return;
  }

  const jsonEl = $(`<script id="${SITE_CONFIG_ID}" type="application/json"></script>`).text(serialized);
  const bootEl = $(`<script id="${LEGACY_CONFIG_ID}"></script>`).text(SITE_CONFIG_BOOTSTRAP);
  const head = $('head').first();
  if (head.length) {
    head.append(jsonEl, '\n', bootEl);
  } else {
    $.root().prepend(jsonEl, '\n', bootEl);
  }
}

module.exports = {
  SITE_CONFIG_KEYS,
  SITE_CONFIG_ID,
  LEGACY_CONFIG_ID,
  SITE_CONFIG_BOOTSTRAP,
  serializeSiteConfig,
  renderSiteConfigScripts,
  readSiteConfig,
  writeSiteConfig,
};
