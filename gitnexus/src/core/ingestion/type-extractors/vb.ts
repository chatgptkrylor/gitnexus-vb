import type { SyntaxNode } from '../utils.js';
import type { ConstructorBindingScanner, ForLoopExtractor, LanguageTypeConfig, ParameterExtractor, TypeBindingExtractor, PendingAssignmentExtractor, PatternBindingExtractor } from './types.js';
import { extractSimpleTypeName, extractVarName, findChildByType, unwrapAwait, extractGenericTypeArgs, resolveIterableElementType, methodToTypeArgPosition, extractElementTypeFromString, type TypeArgPosition } from './shared.js';

/** Known container property accessors that operate on the container itself (e.g., dict.Keys, dict.Values) */
const KNOWN_CONTAINER_PROPS: ReadonlySet<string> = new Set(['Keys', 'Values']);

const DECLARATION_NODE_TYPES: ReadonlySet<string> = new Set([
  'field_declaration',
  'variable_declaration',
  'const_declaration',
]);

/** VB.NET: Dim x As Type = ...; or Dim x = ... (with Option Infer) */
const extractDeclaration: TypeBindingExtractor = (node: SyntaxNode, env: Map<string, string>): void => {
  // VB.NET tree-sitter: field_declaration > variable_declarator
  // or local variable declarations within methods
  for (let i = 0; i < node.namedChildCount; i++) {
    const child = node.namedChild(i);
    if (!child) continue;
    if (child.type === 'variable_declarator') {
      extractVBVariableDeclarator(child, env);
    }
  }
};

/** Extract type binding from a VB variable_declarator node */
function extractVBVariableDeclarator(node: SyntaxNode, env: Map<string, string>): void {
  // variable_declarator: name + optional as_clause + optional initializer
  const nameNode = node.childForFieldName('name');
  if (!nameNode) return;
  const varName = extractVarName(nameNode);
  if (!varName) return;

  // Check for explicit type (As Type)
  let typeNode: SyntaxNode | null = null;
  for (let i = 0; i < node.namedChildCount; i++) {
    const child = node.namedChild(i);
    if (child?.type === 'as_clause') {
      typeNode = child.childForFieldName('type');
      break;
    }
  }

  let typeName: string | undefined;
  if (typeNode) {
    typeName = extractSimpleTypeName(typeNode);
  } else {
    // Try to infer from initializer (e.g., Dim x = New List(Of String))
    const initializer = node.childForFieldName('initializer');
    if (initializer?.type === 'new_expression') {
      const newType = initializer.childForFieldName('type');
      if (newType) typeName = extractSimpleTypeName(newType);
    }
  }

  if (typeName) {
    env.set(varName, typeName);
  }
}

/** VB.NET: parameter in method/function signature */
const extractParameter: ParameterExtractor = (node: SyntaxNode, env: Map<string, string>): void => {
  // VB parameter: identifier + optional as_clause
  const nameNode = node.childForFieldName('name');
  if (!nameNode) return;
  const varName = extractVarName(nameNode);
  if (!varName) return;

  let typeNode: SyntaxNode | null = null;
  for (let i = 0; i < node.namedChildCount; i++) {
    const child = node.namedChild(i);
    if (child?.type === 'as_clause') {
      typeNode = child.childForFieldName('type');
      break;
    }
  }

  if (typeNode) {
    const typeName = extractSimpleTypeName(typeNode);
    if (typeName) env.set(varName, typeName);
  }
};

/** VB.NET: Dim x = Factory(...) → bind x to Factory */
const scanConstructorBinding: ConstructorBindingScanner = (node) => {
  if (node.type !== 'variable_declarator') return undefined;
  const nameNode = node.childForFieldName('name');
  if (!nameNode || nameNode.type !== 'identifier') return undefined;
  const varName = nameNode.text;

  // Check if we have an initializer that's an invocation (not a New expression)
  const initializer = node.childForFieldName('initializer');
  if (!initializer) return undefined;

  // Skip New expressions - handled by extractDeclaration
  if (initializer.type === 'new_expression') return undefined;

  // Handle invocation: Factory(...)
  if (initializer.type === 'invocation') {
    const func = initializer.childForFieldName('target');
    if (func) {
      const calleeName = extractSimpleTypeName(func);
      if (calleeName) return { varName, calleeName };
    }
  }

  return undefined;
};

const FOR_LOOP_NODE_TYPES: ReadonlySet<string> = new Set([
  'for_statement',
  'for_each_statement',
]);

/** Extract element type from a VB type annotation AST node.
 *  Handles generic_type (List(Of T)), array_type (T()), nullable_type.
 *  `pos` selects which type arg: 'first' for keys, 'last' for values (default). */
const extractVBElementTypeFromTypeNode = (typeNode: SyntaxNode, pos: TypeArgPosition = 'last', depth = 0): string | undefined => {
  if (depth > 50) return undefined;

  // generic_type: List(Of User), IEnumerable(Of User), Dictionary(Of String, User)
  if (typeNode.type === 'generic_type') {
    const argList = findChildByType(typeNode, 'type_argument_list');
    if (argList && argList.namedChildCount >= 1) {
      if (pos === 'first') {
        const firstArg = argList.namedChild(0);
        if (firstArg) return extractSimpleTypeName(firstArg);
      } else {
        const lastArg = argList.namedChild(argList.namedChildCount - 1);
        if (lastArg) return extractSimpleTypeName(lastArg);
      }
    }
  }

  // array_type: User() - VB uses () for arrays
  if (typeNode.type === 'array_type') {
    const elemNode = typeNode.firstNamedChild;
    if (elemNode) return extractSimpleTypeName(elemNode);
  }

  // nullable_type: User? → unwrap and recurse
  if (typeNode.type === 'nullable_type') {
    const inner = typeNode.firstNamedChild;
    if (inner) return extractVBElementTypeFromTypeNode(inner, pos, depth + 1);
  }

  return undefined;
};

/** Walk up from a For Each to the enclosing method and search parameters. */
const findVBParamElementType = (iterableName: string, startNode: SyntaxNode, pos: TypeArgPosition = 'last'): string | undefined => {
  let current: SyntaxNode | null = startNode.parent;
  while (current) {
    if (current.type === 'method_declaration' || current.type === 'constructor_declaration') {
      const paramsNode = current.childForFieldName('parameters');
      if (paramsNode) {
        for (let i = 0; i < paramsNode.namedChildCount; i++) {
          const param = paramsNode.namedChild(i);
          if (!param) continue;
          const nameNode = param.childForFieldName('name');
          if (nameNode?.text !== iterableName) continue;

          // Find type in as_clause
          for (let j = 0; j < param.namedChildCount; j++) {
            const child = param.namedChild(j);
            if (child?.type === 'as_clause') {
              const typeNode = child.childForFieldName('type');
              if (typeNode) return extractVBElementTypeFromTypeNode(typeNode, pos);
            }
          }
        }
      }
      break;
    }
    current = current.parent;
  }
  return undefined;
};

/** VB.NET: For Each item In items — extract loop variable binding.
 *  For `For Each item In items`, resolves element type from iterable. */
const extractForLoopBinding: ForLoopExtractor = (node, { scopeEnv, declarationTypeNodes, scope, returnTypeLookup }): void => {
  // for_each_statement has 'identifier' (loop var) and 'collection' (iterable)
  const varNode = node.childForFieldName('identifier');
  const collectionNode = node.childForFieldName('collection');
  if (!varNode || !collectionNode) return;

  const varName = extractVarName(varNode);
  if (!varName) return;

  // Get iterable name/type
  let iterableName: string | undefined;
  let methodName: string | undefined;
  let callExprElementType: string | undefined;

  if (collectionNode.type === 'identifier') {
    iterableName = collectionNode.text;
  } else if (collectionNode.type === 'member_access') {
    // member_access: obj.Property or obj.Method()
    const obj = collectionNode.childForFieldName('expression');
    const prop = collectionNode.childForFieldName('name');
    const propText = prop?.type === 'identifier' ? prop.text : undefined;

    if (propText && KNOWN_CONTAINER_PROPS.has(propText)) {
      if (obj?.type === 'identifier') {
        iterableName = obj.text;
      }
      methodName = propText;
    } else if (propText) {
      iterableName = propText;
    }
  } else if (collectionNode.type === 'invocation') {
    // Method call: items.GetRange(...) or GetItems()
    const fn = collectionNode.childForFieldName('target');
    if (fn?.type === 'member_access') {
      const obj = fn.childForFieldName('expression');
      const prop = fn.childForFieldName('name');
      if (obj?.type === 'identifier') iterableName = obj.text;
      if (prop?.type === 'identifier') methodName = prop.text;
    } else if (fn?.type === 'identifier') {
      // Direct function call: For Each item In GetItems()
      const rawReturn = returnTypeLookup.lookupRawReturnType(fn.text);
      if (rawReturn) callExprElementType = extractElementTypeFromString(rawReturn);
    }
  }

  if (!iterableName && !callExprElementType) return;

  let elementType: string | undefined;
  if (callExprElementType) {
    elementType = callExprElementType;
  } else {
    const containerTypeName = scopeEnv.get(iterableName!);
    const typeArgPos = methodToTypeArgPosition(methodName, containerTypeName);
    elementType = resolveIterableElementType(
      iterableName!, node, scopeEnv, declarationTypeNodes, scope,
      extractVBElementTypeFromTypeNode, findVBParamElementType,
      typeArgPos,
    );
  }

  if (elementType) scopeEnv.set(varName, elementType);
};

/**
 * VB pattern binding extractor for TypeOf ... Is ... variable patterns.
 * VB uses TypeOf operator for type testing.
 */
const extractPatternBinding: PatternBindingExtractor = (node) => {
  // TypeOf expression: TypeOf obj Is User
  if (node.type === 'type_of_expression') {
    const typeNode = node.childForFieldName('type');
    // The variable is typically the left side of a comparison or assignment
    // For simplicity, look at parent context
    const parent = node.parent;
    if (parent?.type === 'binary_expression' || parent?.type === 'if_statement') {
      // Extract from surrounding context - may need additional logic
      // depending on specific VB AST structure
      return undefined;
    }
  }
  return undefined;
};

/** VB: variable assignment detection for pending resolution */
const extractPendingAssignment: PendingAssignmentExtractor = (node, scopeEnv) => {
  // In VB, assignments use = but context distinguishes from equality
  // Look for assignment_statement nodes
  if (node.type !== 'assignment_statement') return undefined;

  const left = node.childForFieldName('left');
  const right = node.childForFieldName('right');
  if (!left || !right) return undefined;

  // Get the variable name from left side
  let lhs: string | undefined;
  if (left.type === 'identifier' || left.type === 'simple_identifier') {
    lhs = left.text;
  } else if (left.type === 'member_access') {
    const nameNode = left.childForFieldName('name');
    if (nameNode) lhs = nameNode.text;
  }

  if (!lhs || scopeEnv.has(lhs)) return undefined;

  // Check if right side is a simple variable reference
  if (right.type === 'identifier' || right.type === 'simple_identifier') {
    return { kind: 'copy', lhs, rhs: right.text };
  }

  return undefined;
};

export const typeConfig: LanguageTypeConfig = {
  declarationNodeTypes: DECLARATION_NODE_TYPES,
  forLoopNodeTypes: FOR_LOOP_NODE_TYPES,
  patternBindingNodeTypes: new Set(['type_of_expression']),
  extractDeclaration,
  extractParameter,
  scanConstructorBinding,
  extractForLoopBinding,
  extractPendingAssignment,
  extractPatternBinding,
};
