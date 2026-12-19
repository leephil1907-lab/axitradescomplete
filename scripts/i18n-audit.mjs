#!/usr/bin/env node
/**
 * Inventory user-visible static strings in the React application.
 *
 * This is deliberately an extraction/audit tool, not a translator. It never
 * reads runtime customer data and never sends source text to a third party.
 * Run with: npm run i18n:audit
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';

const ROOT = process.cwd();
const SOURCE_ROOT = path.join(ROOT, 'src');
const IGNORE_DIRS = new Set(['test', '__tests__', 'node_modules']);
const LANGUAGE_CODES = ['fr', 'es', 'de', 'it', 'pt', 'ar', 'zh-CN', 'ja'];

function walk(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) result.push(...walk(path.join(dir, entry.name)));
    } else if (/\\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      result.push(path.join(dir, entry.name));
    }
  }
  return result;
}

function normalize(value) {
  return value.replace(/\\s+/g, ' ').trim();
}

function isUiText(value) {
  const text = normalize(value);
  if (text.length < 2 || text.length > 500 || !/[A-Za-z]{2}/.test(text)) return false;
  if (/^(https?:\\/\\/|www\\.)/i.test(text)) return false;
  if (/^[A-Z0-9_./:-]+$/.test(text) && !/\\s/.test(text)) return false;
  if (/^(?:true|false|null|undefined|none)$/i.test(text)) return false;
  return true;
}

function collectStrings(node, sourceFile, found) {
  const add = (value, node) => {
    const text = normalize(value);
    if (!isUiText(text)) return;
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    found.push({ text, line });
  };

  function visit(current) {
    if (ts.isJsxText(current)) {
      add(current.getText(sourceFile), current);
      return;
    }
    if (ts.isJsxAttribute(current)) {
      if (current.initializer && (ts.isStringLiteral(current.initializer) || ts.isNoSubstitutionTemplateLiteral(current.initializer))) {
        add(current.initializer.text, current.initializer);
      } else if (current.initializer && ts.isJsxExpression(current.initializer) && current.initializer.expression) {
        visitExpression(current.initializer.expression);
      }
      return;
    }
    if (ts.isJsxExpression(current)) {
      if (current.expression) visitExpression(current.expression);
      return;
    }
    ts.forEachChild(current, visit);
  }

  function visitExpression(expression) {
    const inspect = node => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) add(node.text, node);
      ts.forEachChild(node, inspect);
    };
    inspect(expression);
  }
  visit(node);
}

const files = walk(SOURCE_ROOT).sort();
const inventory = {};
const totals = new Map();
let occurrenceCount = 0;

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  collectStrings(sourceFile, sourceFile, found);
  const unique = new Map();
  for (const item of found) {
    occurrenceCount += 1;
    totals.set(item.text, (totals.get(item.text) || 0) + 1);
    if (!unique.has(item.text)) unique.set(item.text, item.line);
  }
  if (unique.size) {
    inventory[path.relative(ROOT, file)] = [...unique].map(([text, line]) => ({ text, line }));
  }
}

const dictionarySource = fs.readFileSync(path.join(SOURCE_ROOT, 'i18n', 'languages.ts'), 'utf8');
const dictionaryFile = ts.createSourceFile('languages.ts', dictionarySource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const dictionaryKeys = new Set();
function findDictionary(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(dictionaryFile) === 'CURATED_TRANSLATIONS' && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
    for (const language of node.initializer.properties) {
      if (!ts.isPropertyAssignment(language) || !ts.isObjectLiteralExpression(language.initializer)) continue;
      for (const entry of language.initializer.properties) {
        if (ts.isPropertyAssignment(entry)) {
          const key = ts.isStringLiteral(entry.name) || ts.isIdentifier(entry.name) ? entry.name.text : null;
          if (key) dictionaryKeys.add(normalize(key));
        }
      }
    }
  }
  ts.forEachChild(node, findDictionary);
}
findDictionary(dictionaryFile);

const allStrings = [...totals.keys()].sort((a, b) => a.localeCompare(b));
const covered = allStrings.filter(text => dictionaryKeys.has(text));
const missing = allStrings.filter(text => !dictionaryKeys.has(text));
const report = {
  generatedAt: new Date().toISOString(),
  method: 'TypeScript AST extraction of JSX text, JSX string attributes, and string literals inside JSX expressions',
  note: 'Static-source inventory only. Runtime-generated/API content and non-literal computed labels require explicit review. Dictionary coverage is exact-key coverage against CURATED_TRANSLATIONS; phrase substitutions are intentionally not counted as complete translations.',
  sourceFilesScanned: files.length,
  filesWithUiText: Object.keys(inventory).length,
  visibleTextOccurrences: occurrenceCount,
  uniqueVisibleStrings: allStrings.length,
  exactDictionaryKeys: dictionaryKeys.size,
  exactKeyCoverage: allStrings.length ? Number((covered.length / allStrings.length * 100).toFixed(1)) : 100,
  missingExactKeys: missing.length,
  missing,
  files: inventory,
  languages: LANGUAGE_CODES,
};

const outDir = path.join(ROOT, 'reports');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'i18n-source-inventory.json');
fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + '\\n');
console.log([
  'AxiTrades UI translation inventory',
  '-----------------------------------',
  `Source files scanned: ${report.sourceFilesScanned}`,
  `Files containing visible UI strings: ${report.filesWithUiText}`,
  `Visible string occurrences: ${report.visibleTextOccurrences}`,
  `Unique visible strings: ${report.uniqueVisibleStrings}`,
  `Exact dictionary coverage: ${report.exactKeyCoverage}% (${covered.length}/${allStrings.length})`,
  `Unmatched exact keys: ${report.missingExactKeys}`,
  `Report: ${path.relative(ROOT, outFile)}`,
].join('\\n'));

if (process.argv.includes('--strict') && missing.length) {
  console.error('Strict translation audit failed: add explicit translations for every extracted UI string.');
  process.exitCode = 1;
}
