import ts from 'typescript';

function wrapper(node: ts.Node) {
  return (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isSatisfiesExpression(node)
  );
}

// Follow only expressions which can return this actual value. Conditions,
// discarded comma operands, and computed index expressions do not alias it.
function forwardsValue(parent: ts.Node, value: ts.Node) {
  if (wrapper(parent) || ts.isAwaitExpression(parent)) return true;
  if (ts.isConditionalExpression(parent)) return parent.condition !== value;
  if (!ts.isBinaryExpression(parent)) return false;
  switch (parent.operatorToken.kind) {
    case ts.SyntaxKind.BarBarToken:
    case ts.SyntaxKind.QuestionQuestionToken:
      return true;
    case ts.SyntaxKind.AmpersandAmpersandToken:
    case ts.SyntaxKind.CommaToken:
      return parent.right === value;
    default:
      return false;
  }
}

function readOnlyCheck(target: ts.Expression, checker: ts.TypeChecker) {
  // These intrinsic checks do not call conversion hooks on their arguments.
  if (ts.isIdentifier(target))
    return target.text === 'Boolean' && !checker.getSymbolAtLocation(target);
  if (!ts.isPropertyAccessExpression(target) || !ts.isIdentifier(target.expression)) return false;
  const name = target.expression;
  return (
    ((name.text === 'Array' && target.name.text === 'isArray') ||
      (name.text === 'Object' && target.name.text === 'is')) &&
    !checker.getSymbolAtLocation(name)
  );
}

/** Walk outward only along the receiver and destructuring target, never through an index. */
export function valueUse(id: ts.Identifier, checker: ts.TypeChecker) {
  let receiver: ts.Node = id;
  let depth = 0;
  while (true) {
    const parent: ts.Node = receiver.parent;
    if (
      (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) &&
      parent.expression === receiver
    )
      depth++;
    else if (!forwardsValue(parent, receiver)) break;
    receiver = parent;
  }

  let target = receiver;
  while (true) {
    const parent: ts.Node = target.parent;
    if (
      !wrapper(parent) &&
      !ts.isArrayLiteralExpression(parent) &&
      !ts.isObjectLiteralExpression(parent) &&
      !ts.isShorthandPropertyAssignment(parent) &&
      !ts.isSpreadAssignment(parent) &&
      !ts.isSpreadElement(parent) &&
      !(ts.isPropertyAssignment(parent) && parent.initializer === target)
    )
      break;
    target = parent;
  }
  const action = target.parent;
  const write =
    (ts.isBinaryExpression(action) &&
      action.left === target &&
      action.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      action.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
    ((ts.isForOfStatement(action) || ts.isForInStatement(action)) &&
      action.initializer === target) ||
    ts.isDeleteExpression(action) ||
    ts.isPostfixUnaryExpression(action) ||
    (ts.isPrefixUnaryExpression(action) &&
      (action.operator === ts.SyntaxKind.PlusPlusToken ||
        action.operator === ts.SyntaxKind.MinusMinusToken));
  const owner = receiver.parent;
  // Copying a function does not hand its parent object to the recipient.
  // Descendants of a copied member can still be mutated through that alias.
  const escape =
    ((ts.isCallExpression(owner) || ts.isNewExpression(owner)) &&
      owner.expression !== receiver &&
      !readOnlyCheck(owner.expression, checker)) ||
    (ts.isVariableDeclaration(owner) &&
      owner.initializer === receiver &&
      ts.isIdentifier(owner.name)) ||
    (ts.isBinaryExpression(owner) &&
      owner.right === receiver &&
      (owner.operatorToken.kind === ts.SyntaxKind.EqualsToken ||
        owner.operatorToken.kind === ts.SyntaxKind.BarBarEqualsToken ||
        owner.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandEqualsToken ||
        owner.operatorToken.kind === ts.SyntaxKind.QuestionQuestionEqualsToken)) ||
    ((ts.isBindingElement(owner) || ts.isParameter(owner) || ts.isPropertyDeclaration(owner)) &&
      owner.initializer === receiver) ||
    ts.isJsxExpression(owner) ||
    ts.isYieldExpression(owner) ||
    ts.isThrowStatement(owner) ||
    (ts.isTemplateSpan(owner) && ts.isTaggedTemplateExpression(owner.parent.parent)) ||
    (ts.isPropertyAssignment(owner) && owner.initializer === receiver) ||
    ts.isShorthandPropertyAssignment(owner) ||
    ts.isArrayLiteralExpression(owner) ||
    ts.isReturnStatement(owner) ||
    (ts.isArrowFunction(owner) && owner.body === receiver);
  const shallowCopy =
    ts.isSpreadAssignment(owner) ||
    ts.isSpreadElement(owner) ||
    (ts.isVariableDeclaration(owner) &&
      owner.initializer === receiver &&
      !ts.isIdentifier(owner.name));
  return { depth, write, escape, shallowCopy, owner };
}
