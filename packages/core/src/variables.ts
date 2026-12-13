const VAR_PATTERN = /\$\{([^}]+)\}/g;
const EXACT_VAR_PATTERN = /^\$\{([^}]+)\}$/;

function lookupVariable(key: string, variables: Record<string, unknown>): unknown {
  const normalized = key.startsWith('GlobalVariable.') ? key.slice('GlobalVariable.'.length) : key;
  if (Object.prototype.hasOwnProperty.call(variables, normalized)) {
    return variables[normalized];
  }
  return undefined;
}

export function resolveString(input: string, variables: Record<string, unknown>): unknown {
  const exactMatch = EXACT_VAR_PATTERN.exec(input);
  if (exactMatch?.[1]) {
    const val = lookupVariable(exactMatch[1].trim(), variables);
    if (val !== undefined) {
      return val;
    }
  }

  return input.replace(VAR_PATTERN, (match, rawKey: string) => {
    const val = lookupVariable(rawKey.trim(), variables);
    return val === undefined ? match : String(val);
  });
}

export function resolveVariables<T>(value: T, variables: Record<string, unknown>): T {
  if (typeof value === 'string') {
    return resolveString(value, variables) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveVariables(item, variables)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = resolveVariables(v, variables);
    }
    return out as T;
  }
  return value;
}
