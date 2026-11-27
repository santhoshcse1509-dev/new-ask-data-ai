import { DocumentFormat, TableData, WorkspaceFile } from '../types';

const DB_NAME = 'askdata_workspace_db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace_files';
const FALLBACK_KEY = 'askdata_workspace_fallback';

export class WorkspaceService {
  static detectFormat(fileName: string): DocumentFormat {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    if (ext === 'csv') return 'csv';
    if (['xlsx', 'xls', 'ods'].includes(ext)) return 'excel';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'docx') return 'docx';
    return 'csv';
  }

  static formatLabel(format: DocumentFormat): string {
    switch (format) {
      case 'csv': return 'CSV';
      case 'excel': return 'Excel';
      case 'pdf': return 'PDF';
      case 'docx': return 'DOCX';
    }
  }

  static formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return '1 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private static openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('ownerId', 'ownerId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open workspace storage'));
    });
  }

  static async listFiles(ownerId: string): Promise<WorkspaceFile[]> {
    try {
      const db = await this.openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('ownerId');
        const req = index.getAll(ownerId);
        req.onsuccess = () => {
          const items = (req.result || []) as WorkspaceFile[];
          items.sort((a, b) => (b.lastConnectedAt || b.createdAt) - (a.lastConnectedAt || a.createdAt));
          resolve(items);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      const all = this.readFallback();
      return all
        .filter(f => f.ownerId === ownerId)
        .sort((a, b) => (b.lastConnectedAt || b.createdAt) - (a.lastConnectedAt || a.createdAt));
    }
  }

  static async saveFile(
    ownerId: string,
    fileName: string,
    fileSize: number,
    tableData: TableData
  ): Promise<WorkspaceFile> {
    const existingFiles = await this.listFiles(ownerId);
    const existing = existingFiles.find(
      f => f.fileName.toLowerCase() === fileName.toLowerCase()
    );

    const now = Date.now();
    const record: WorkspaceFile = {
      id: existing ? existing.id : `ws_${now}_${Math.random().toString(36).slice(2, 8)}`,
      ownerId,
      fileName,
      format: this.detectFormat(fileName),
      fileSize,
      tableData,
      createdAt: existing ? existing.createdAt : now,
      lastConnectedAt: now
    };

    try {
      const db = await this.openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      const all = this.readFallback().filter(f => f.id !== record.id);
      all.push(record);
      this.writeFallback(all);
    }

    return record;
  }

  static async markConnected(id: string): Promise<void> {
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const item = getReq.result as WorkspaceFile | undefined;
          if (item) {
            item.lastConnectedAt = Date.now();
            store.put(item);
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      const all = this.readFallback();
      const idx = all.findIndex(f => f.id === id);
      if (idx !== -1) {
        all[idx].lastConnectedAt = Date.now();
        this.writeFallback(all);
      }
    }
  }

  static async deleteFile(id: string): Promise<void> {
    try {
      const db = await this.openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      const all = this.readFallback().filter(f => f.id !== id);
      this.writeFallback(all);
    }
  }

  private static readFallback(): WorkspaceFile[] {
    try {
      return JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
    } catch {
      return [];
    }
  }

  private static writeFallback(files: WorkspaceFile[]) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(files));
    } catch {
      // Ignore quota errors in fallback mode
    }
  }
}
