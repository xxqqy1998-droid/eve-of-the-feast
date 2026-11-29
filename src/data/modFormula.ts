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
  return tokens;
}

function finite(value: number): number {
  if (!Number.isFinite(value)) throw new ModFormulaError('Formula produced a non-finite number');
  return value;
}

class FormulaParser {
  readonly referencedVars = new Set<string>();
  private position = 0;
  private readonly tokens: string[];
  private readonly vars?: Record<string, number>;

  constructor(expr: string, vars?: Record<string, number>) {
    this.tokens = tokenize(expr);
    this.vars = vars;
  }

  parse(): number {
    const value = this.sum(0);
    if (this.position < this.tokens.length) {
      throw new ModFormulaError('Unexpected token "' + this.tokens[this.position] + '"');
    }
    return value;
  }

  private take(token: string): boolean {
    if (this.tokens[this.position] !== token) return false;
    this.position++;
    return true;
  }

  private expect(token: string): void {
    if (!this.take(token)) throw new ModFormulaError('Expected "' + token + '"');
  }

  private sum(depth: number): number {
    let value = this.product(depth);
    while (true) {
      if (this.take('+')) value = finite(value + this.product(depth));
      else if (this.take('-')) value = finite(value - this.product(depth));
      else return value;
    }
  }

  private product(depth: number): number {
    let value = this.unary(depth);
    while (true) {
      if (this.take('*')) value = finite(value * this.unary(depth));
      else if (this.take('/')) {
        const divisor = this.unary(depth);
        if (this.vars) {
          if (divisor === 0) throw new ModFormulaError('Division by zero');
          value = finite(value / divisor);
        }
      } else return value;
    }
  }

  private unary(depth: number): number {
    if (depth > MAX_NESTING_DEPTH) throw new ModFormulaError('Formula is nested too deeply');
    if (this.take('-')) return -this.unary(depth + 1);
    if (this.take('+')) return this.unary(depth + 1);
    if (this.take('(')) {
      const value = this.sum(depth + 1);
      this.expect(')');
      return value;
    }

    const token = this.tokens[this.position++];
    if (token && /^[\d.]/.test(token)) {
      const value = finite(Number(token));
      return this.vars ? value : 0;
    }
    if (!token || !/^[a-zA-Z_]/.test(token)) {
      throw new ModFormulaError('Expected a number, variable, function call, or parenthesized expression');
    }
    if (this.take('(')) return this.call(token, depth);

    if (reservedNames.has(token)) throw new ModFormulaError('Reserved variable name "' + token + '"');
    this.referencedVars.add(token);
    return this.vars && Object.hasOwn(this.vars, token) ? finite(this.vars[token]) : 0;
  }

  private call(name: string, depth: number): number {
    const fn = mathFunctions.get(name);
    if (!fn) throw new ModFormulaError('Unknown function "' + name + '"');

    const args: number[] = [];
    if (!this.take(')')) {
      do {
        args.push(this.sum(depth + 1));
      } while (this.take(','));
      this.expect(')');
    }
    if (fn.arity === 0 ? args.length === 0 : args.length !== fn.arity) {
      const expected = fn.arity === 0 ? 'at least 1 argument' : fn.arity + ' argument(s)';
      throw new ModFormulaError(name + ' expects ' + expected);
    }
    return this.vars ? finite(fn.apply(...args)) : 0;
  }
}

export function validateModFormula(
  expr: string,
  allowedVars?: readonly string[],
): { valid: boolean; error?: string; referencedVars: string[] } {
  let parser: FormulaParser | undefined;
  try {
    parser = new FormulaParser(expr);
    parser.parse();
    const referencedVars = [...parser.referencedVars];
    const unknown = allowedVars ? referencedVars.find((name) => !allowedVars.includes(name)) : undefined;
    if (unknown !== undefined) throw new ModFormulaError('Unknown variable "' + unknown + '"');
    return { valid: true, referencedVars };
  } catch (error) {
    if (!(error instanceof ModFormulaError)) throw error;
    return { valid: false, error: error.message, referencedVars: [...(parser?.referencedVars ?? [])] };
  }
}

/** Missing variables are zero. Invalid or non-finite calculations return the finite fallback. */
export function evaluateModFormula(expr: string, vars: Record<string, number>, fallback = 0): number {
  try {
    return new FormulaParser(expr, vars).parse();
  } catch (error) {
    if (!(error instanceof ModFormulaError)) throw error;
    return Number.isFinite(fallback) ? fallback : 0;
  }
}
