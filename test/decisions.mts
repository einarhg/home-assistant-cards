// How many decisions are in a function, for the list of functions to look at (test/quality.mts). Those of a function in it are its own.
import ts from 'typescript';

/** Goes up when the same code gets another number, so that nobody compares the two. 2: each &&, || and ?? counts once, where it was twice before. */
export const COUNTING = 2;

const decisions = new Set([
  ts.SyntaxKind.IfStatement, ts.SyntaxKind.ConditionalExpression, ts.SyntaxKind.CaseClause,
  ts.SyntaxKind.CatchClause, ts.SyntaxKind.ForStatement, ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement, ts.SyntaxKind.WhileStatement, ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken,
]);
export function count(node: ts.Node): number {
  if (ts.isFunctionLike(node)) return 0;
  let total = Number(decisions.has(node.kind));
  ts.forEachChild(node, (child) => { total += count(child); });
  return total;
}
