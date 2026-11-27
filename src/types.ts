export type DocumentFormat = 'csv' | 'excel' | 'pdf' | 'docx';

export interface ColumnMetadata {
  name: string;
  type: 'string' | 'number' | 'date' | 'boolean';
}

export interface TableData {
  columns: ColumnMetadata[];
  rows: any[];
  fileName: string;
}

export interface WorkspaceFile {
  id: string;
  ownerId: string;
  fileName: string;
  format: DocumentFormat;
  fileSize: number;
  tableData: TableData;
  createdAt: number;
  lastConnectedAt?: number;
}

export interface QueryResult {
  sql: string;
  explanation: string;
  data: any[];
  error?: string;
}

export interface AIResponse {
  sql: string;
  explanation: string;
  isAmbiguous: boolean;
  clarificationMessage?: string;
}

export interface QueryHistoryItem {
  id: string;
  question: string;
  sql: string;
  explanation: string;
  timestamp: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  plan?: 'free' | 'pro';
  isSubscriptionActive?: boolean;
  stripeSubscriptionId?: string;
}
