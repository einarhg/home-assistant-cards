// Review candidates from the same source inventory and dependency rules as the test suite.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { importsOf, problems, sources } from './structure.mts';

function review(path: string, text: string) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const moduleState: { line: number; declaration: string }[] = [];
  const functions: { line: number; name: string; decisions: number }[] = [];
  const line = (node: ts.Node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  const decisions = new Set([
    ts.SyntaxKind.IfStatement, ts.SyntaxKind.ConditionalExpression, ts.SyntaxKind.CaseClause,
    ts.SyntaxKind.CatchClause, ts.SyntaxKind.ForStatement, ts.SyntaxKind.ForInStatement,
    ts.SyntaxKind.ForOfStatement, ts.SyntaxKind.WhileStatement, ts.SyntaxKind.DoStatement,
    ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken,
  ]);
  function count(node: ts.Node): number {
    if (ts.isFunctionLike(node)) return 0;
    let total = Number(decisions.has(node.kind))
      + Number(ts.isBinaryExpression(node) && decisions.has(node.operatorToken.kind));
    ts.forEachChild(node, (child) => { total += count(child); });
    return total;
  }
  function visit(node: ts.Node) {
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isFunctionExpression(node)
      || ts.isArrowFunction(node) || ts.isConstructorDeclaration(node)
      || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) && node.body) {
      const score = count(node.body);
      if (score >= 12) {
        const name = node.name?.getText(file)
          ?? (ts.isVariableDeclaration(node.parent) ? node.parent.name.getText(file) : node.kind === ts.SyntaxKind.Constructor ? 'constructor' : '(callback)');
        functions.push({ line: line(node), name, decisions: score });
      }
    }
    ts.forEachChild(node, visit);
  }
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      const value = declaration.initializer;
      if (!(statement.declarationList.flags & ts.NodeFlags.Const)
        || value && (ts.isNewExpression(value) || ts.isObjectLiteralExpression(value)
          || ts.isArrayLiteralExpression(value) || ts.isCallExpression(value))) {
        moduleState.push({ line: line(declaration), declaration: declaration.name.getText(file) });
      }
    }
  }
  visit(file);
  return { moduleState, functions };
}

const files = sources().sort((a, b) => a.path < b.path ? -1 : a.path === b.path ? 0 : 1);
const findings = problems(files);
const report = {
  schemaVersion: 1,
  revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  dirtySource: !!execFileSync('git', ['status', '--porcelain', '--', 'src'], { encoding: 'utf8' }).trim(),
  sourceFiles: files.length,
  sourceLines: files.reduce((sum, { text }) => sum + text.trimEnd().split('\n').length, 0),
  violations: findings.filter((item) => !item.startsWith('runtime import cycle:')),
  runtimeCycles: findings.filter((item) => item.startsWith('runtime import cycle:')),
  files: files.map((file) => ({ path: file.path, dependencies: importsOf(file), ...review(file.path, file.text) })),
};
mkdirSync('test/out', { recursive: true });
writeFileSync('test/out/architecture.json', JSON.stringify(report, null, 2) + '\n');
console.log(`Architecture report for ${report.revision}: ${report.sourceFiles} files, ${findings.length} findings`);
process.exitCode = findings.length ? 1 : 0;
