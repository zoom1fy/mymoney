// Jest's CommonJS loader cannot parse the ESM-only orm-client package.
// Unit tests only need the combinator shapes, not SQL lowering.
export function and(...exprs: unknown[]) {
  return { kind: 'and', exprs };
}

export function or(...exprs: unknown[]) {
  return { kind: 'or', exprs };
}
