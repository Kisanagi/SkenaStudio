export interface DbKeywordMeta {
  name: string;
  category: 'database';
  description: string;
  argNames: string[];
}

export const dbKeywordMetadata: DbKeywordMeta[] = [
  {
    name: 'dbConnect',
    category: 'database',
    description: 'Connect to a SQLite, PostgreSQL, MySQL, or SQL Server database',
    argNames: [
      'engine',
      'connectionString',
      'filePath',
      'host',
      'port',
      'user',
      'password',
      'database',
      'alias',
    ],
  },
  {
    name: 'dbQuery',
    category: 'database',
    description: 'Execute a parameterized SQL query and optionally store rows into a variable',
    argNames: ['sql', 'params', 'alias', 'saveAs'],
  },
  {
    name: 'dbVerifyRowCount',
    category: 'database',
    description: 'Verify the number of rows returned by the last database query',
    argNames: ['expected', 'operator', 'alias'],
  },
  {
    name: 'dbVerifyCellValue',
    category: 'database',
    description: 'Verify a specific cell value (rowIndex + column) from the last database query',
    argNames: ['column', 'expected', 'rowIndex', 'alias'],
  },
  {
    name: 'dbDisconnect',
    category: 'database',
    description: 'Close an active database connection (persisting SQLite file if configured)',
    argNames: ['alias'],
  },
];
