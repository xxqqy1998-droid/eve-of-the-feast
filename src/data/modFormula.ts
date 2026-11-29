const MAX_EXPRESSION_LENGTH = 256;
const MAX_NESTING_DEPTH = 32;

const mathFunctions = new Map<string, { arity: number; apply: (...args: number[]) => number }>([
  ['min', { arity: 0, apply: Math.min }],
  ['max', { arity: 0, apply: Math.max }],
  ['floor', { arity: 1, apply: Math.floor }],
  ['ceil', { arity: 1, apply: Math.ceil }],
  ['round', { arity: 1, apply: Math.round }],
  ['abs', { arity: 1, apply: Math.abs }],
  ['clamp', { arity: 3, apply: (value, lo, hi) => Math.min(Math.max(value, lo), hi) }],
]);
const reservedNames = new Set(['__proto__', 'constructor', 'prototype']);

export class ModFormulaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModFormulaError';
  }
}

function tokenize(expr: string): string[] {
  if (expr.length > MAX_EXPRESSION_LENGTH) {
    throw new ModFormulaError('Formula exceeds 256 characters');
  }

  const tokens: string[] = [];
  const pattern = /\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z_]\w*|[+*/(),-]/y;
  let offset = 0;
  while (offset < expr.length) {
    const match = pattern.exec(expr);
    if (!match) throw new ModFormulaError('Unexpected character at position ' + (offset + 1));
    if (match[0].trim()) tokens.push(match[0]);
    offset = pattern.lastIndex;
  }
