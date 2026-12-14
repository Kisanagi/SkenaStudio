export interface CoreControlKeywordMeta {
  name: string;
  category: 'utility';
  description: string;
  argNames: string[];
}

export const controlFlowKeywordMetadata: CoreControlKeywordMeta[] = [
  {
    name: 'setVariable',
    category: 'utility',
    description: 'Set or update a runtime variable value in execution context',
    argNames: ['name', 'value'],
  },
  {
    name: 'if',
    category: 'utility',
    description: 'Execute nested steps conditionally (supports elseSteps)',
    argNames: ['condition'],
  },
  {
    name: 'for',
    category: 'utility',
    description: 'Loop nested steps over a numeric range (start..end) or items list',
    argNames: ['variable', 'start', 'end', 'step', 'items'],
  },
  {
    name: 'while',
    category: 'utility',
    description: 'Repeat nested steps while condition evaluates to true',
    argNames: ['condition', 'maxIterations'],
  },
  {
    name: 'try',
    category: 'utility',
    description: 'Handle errors in nested steps with catchSteps and finallySteps',
    argNames: ['errorVar'],
  },
  {
    name: 'callTestCase',
    category: 'utility',
    description: 'Call another Test Case modularly with input params and output variable mapping',
    argNames: ['testCase', 'params', 'outputs'],
  },
];

export const CONTROL_FLOW_KEYWORDS = new Set(controlFlowKeywordMetadata.map((k) => k.name));
