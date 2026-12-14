export interface ApiKeywordMeta {
  name: string;
  category: 'api' | 'verification';
  description: string;
  argNames: string[];
}

export const apiKeywordMetadata: ApiKeywordMeta[] = [
  {
    name: 'sendRequest',
    category: 'api',
    description: 'Send a REST or SOAP HTTP request from API Requests or inline parameters',
    argNames: ['requestId', 'method', 'url', 'headers', 'body', 'saveAs'],
  },
  {
    name: 'verifyStatusCode',
    category: 'api',
    description: 'Verify the HTTP status code of the last API response',
    argNames: ['expected'],
  },
  {
    name: 'verifyJsonPath',
    category: 'api',
    description: 'Verify a value at a JSONPath expression in the last JSON response',
    argNames: ['path', 'expected'],
  },
  {
    name: 'verifySchema',
    category: 'api',
    description: 'Validate the last JSON response against a JSON Schema',
    argNames: ['schema'],
  },
  {
    name: 'verifyXmlPath',
    category: 'api',
    description: 'Verify a value at a path in the last XML/SOAP response',
    argNames: ['path', 'expected'],
  },
  {
    name: 'verifyCheckpoint',
    category: 'verification',
    description:
      'Compare actual data (last API JSON, variable, or Test Data file) with a saved Checkpoint snapshot',
    argNames: ['checkpointId', 'source', 'variableName', 'dataFile'],
  },
  {
    name: 'extractJsonPath',
    category: 'api',
    description:
      'Extract a value via JSONPath from the last JSON response and save into a variable',
    argNames: ['path', 'saveAs'],
  },
  {
    name: 'extractHeader',
    category: 'api',
    description: 'Extract an HTTP header from the last API response and save into a variable',
    argNames: ['headerName', 'saveAs'],
  },
];
