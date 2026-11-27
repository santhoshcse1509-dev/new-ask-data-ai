import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { ColumnMetadata, TableData } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

declare var XLSX: any;
declare var Papa: any;

export class ExtractorService {
  static async extractFromFile(
    file: File,
    onProgress?: (message: string) => void
  ): Promise<TableData> {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';

    if (extension === 'csv') {
      onProgress?.('Parsing CSV rows...');
      return this.extractCSV(file);
    }

    if (['xlsx', 'xls', 'ods'].includes(extension)) {
      onProgress?.('Reading Excel sheets...');
      return this.extractExcel(file);
    }

    if (extension === 'pdf') {
      onProgress?.('Extracting PDF document...');
      return this.extractPDF(file, onProgress);
    }

    if (extension === 'docx') {
      onProgress?.('Extracting DOCX document...');
      return this.extractDOCX(file, onProgress);
    }

    throw new Error('Unsupported file format. Please upload CSV, Excel (.xlsx/.xls), PDF, or DOCX.');
  }

  private static extractCSV(file: File): Promise<TableData> {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results: any) => {
          try {
            resolve(this.buildTableData(results.data, file.name));
          } catch (err: any) {
            reject(err);
          }
        },
        error: (err: any) => {
          reject(new Error('Error parsing CSV: ' + err.message));
        }
      });
    });
  }

  private static async extractExcel(file: File): Promise<TableData> {
    const buffer = await file.arrayBuffer();
    const data = new Uint8Array(buffer);
    const workbook = XLSX.read(data, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('No worksheets found in this Excel file.');
    }
    const worksheet = workbook.Sheets[firstSheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet);
    return this.buildTableData(jsonData, file.name);
  }

  private static async extractPDF(
    file: File,
    onProgress?: (message: string) => void
  ): Promise<TableData> {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;

    interface TextChunk {
      str: string;
      x: number;
      y: number;
      width: number;
    }

    interface PageLine {
      page: number;
      y: number;
      chunks: TextChunk[];
      text: string;
      cells: string[];
    }

    const allLines: PageLine[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      onProgress?.(`Extracting PDF page ${pageNum} of ${pdf.numPages}...`);
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      const chunks: TextChunk[] = [];
      for (const item of textContent.items as any[]) {
        if (!item.str || !item.str.trim()) continue;
        chunks.push({
          str: item.str.trim(),
          x: item.transform[4],
          y: item.transform[5],
          width: item.width || 0
        });
      }

      // Group chunks by vertical Y position (within 3.5pt tolerance)
      chunks.sort((a, b) => b.y - a.y || a.x - b.x);
      const lineGroups: TextChunk[][] = [];
      for (const chunk of chunks) {
        const lastGroup = lineGroups[lineGroups.length - 1];
        if (lastGroup && Math.abs(lastGroup[0].y - chunk.y) <= 3.5) {
          lastGroup.push(chunk);
        } else {
          lineGroups.push([chunk]);
        }
      }

      for (const group of lineGroups) {
        group.sort((a, b) => a.x - b.x);
        const cells: string[] = [];
        let currentCell = '';

        for (let i = 0; i < group.length; i++) {
          const curr = group[i];
          if (i === 0) {
            currentCell = curr.str;
          } else {
            const prev = group[i - 1];
            const prevRight = prev.x + prev.width;
            const gap = curr.x - prevRight;
            if (gap > 14) {
              cells.push(currentCell.trim());
              currentCell = curr.str;
            } else {
              currentCell += (gap > 2 ? ' ' : '') + curr.str;
            }
          }
        }
        if (currentCell.trim()) {
          cells.push(currentCell.trim());
        }

        const fullLineText = group.map(g => g.str).join(' ').replace(/\s+/g, ' ').trim();
        if (fullLineText) {
          allLines.push({
            page: pageNum,
            y: group[0].y,
            chunks: group,
            text: fullLineText,
            cells: cells.length > 1 ? cells : this.splitDelimitedLine(fullLineText)
          });
        }
      }
    }

    if (allLines.length === 0) {
      throw new Error('No readable text found in this PDF. Scanned image-only PDFs are not supported.');
    }

    // Detect if the PDF contains a dominant structured table
    const colCounts = new Map<number, number>();
    for (const line of allLines) {
      if (line.cells.length >= 2) {
        colCounts.set(line.cells.length, (colCounts.get(line.cells.length) || 0) + 1);
      }
    }

    let bestColCount = 0;
    let bestFrequency = 0;
    colCounts.forEach((count, cols) => {
      if (count > bestFrequency) {
        bestFrequency = count;
        bestColCount = cols;
      }
    });

    if (bestColCount >= 2 && bestFrequency >= 3 && bestFrequency >= allLines.length * 0.35) {
      const tableLines = allLines.filter(l => l.cells.length === bestColCount);
      const headerCells = tableLines[0].cells;
      const headers = headerCells.map((h, idx) => this.sanitizeColumnName(h, idx));
      const rows = tableLines.slice(1).map(line => {
        const row: Record<string, any> = {};
        headers.forEach((header, idx) => {
          row[header] = this.coerceValue(line.cells[idx] ?? '');
        });
        return row;
      });

      if (rows.length > 0) {
        return this.buildTableData(rows, file.name);
      }
    }

    // Check for Key: Value document structure
    const kvLines = allLines
      .map(l => {
        const match = l.text.match(/^([A-Za-z][A-Za-z0-9\s/_-]{1,35}):\s+(.+)$/);
        return match ? { Page: l.page, Field: match[1].trim(), Value: this.coerceValue(match[2].trim()) } : null;
      })
      .filter(Boolean) as Record<string, any>[];

    if (kvLines.length >= 4 && kvLines.length >= allLines.length * 0.45) {
      return this.buildTableData(kvLines, file.name);
    }

    // Structured line-by-line DataFrame fallback for prose/report PDFs
    const structuredRows = allLines.map((line, index) => ({
      Page: line.page,
      Line: index + 1,
      WordCount: line.text.split(/\s+/).filter(Boolean).length,
      Content: line.text
    }));

    return this.buildTableData(structuredRows, file.name);
  }

  private static async extractDOCX(
    file: File,
    onProgress?: (message: string) => void
  ): Promise<TableData> {
    const arrayBuffer = await file.arrayBuffer();
    onProgress?.('Converting Word document...');
    const result = await mammoth.convertToHtml({ arrayBuffer });
    const html = result.value || '';

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // 1. Prefer embedded Word tables if present
    const tables = Array.from(doc.querySelectorAll('table'));
    let bestTableRows: string[][] = [];

    for (const table of tables) {
      const trs = Array.from(table.querySelectorAll('tr'));
      const parsed = trs
        .map(tr =>
          Array.from(tr.querySelectorAll('th, td')).map(cell =>
            (cell.textContent || '').replace(/\s+/g, ' ').trim()
          )
        )
        .filter(cells => cells.some(c => c.length > 0));

      if (parsed.length >= 2 && (parsed[0]?.length || 0) >= 2 && parsed.length > bestTableRows.length) {
        bestTableRows = parsed;
      }
    }

    if (bestTableRows.length >= 2) {
      const headers = bestTableRows[0].map((h, idx) => this.sanitizeColumnName(h, idx));
      const rows = bestTableRows.slice(1).map(cells => {
        const row: Record<string, any> = {};
        headers.forEach((header, idx) => {
          row[header] = this.coerceValue(cells[idx] ?? '');
        });
        return row;
      });
      return this.buildTableData(rows, file.name);
    }

    // 2. Fallback: extract headings, paragraphs, and list items into a structured DataFrame
    const blocks = Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li'));
    let currentSection = 'Document';
    const structuredRows: Record<string, any>[] = [];

    blocks.forEach((el) => {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) return;

      const tag = el.tagName.toLowerCase();
      if (tag.startsWith('h')) {
        currentSection = text.slice(0, 80);
      }

      structuredRows.push({
        Line: structuredRows.length + 1,
        Section: currentSection,
        BlockType: tag.startsWith('h') ? 'Heading' : tag === 'li' ? 'List Item' : 'Paragraph',
        WordCount: text.split(/\s+/).filter(Boolean).length,
        Content: text
      });
    });

    if (structuredRows.length === 0) {
      throw new Error('No readable tables or text found in this DOCX document.');
    }

    // Check if document is primarily Key: Value lines
    const kvRows = structuredRows
      .map(r => {
        const match = String(r.Content).match(/^([A-Za-z][A-Za-z0-9\s/_-]{1,35}):\s+(.+)$/);
        return match
          ? { Section: r.Section, Field: match[1].trim(), Value: this.coerceValue(match[2].trim()) }
          : null;
      })
      .filter(Boolean) as Record<string, any>[];

    if (kvRows.length >= 4 && kvRows.length >= structuredRows.length * 0.5) {
      return this.buildTableData(kvRows, file.name);
    }

    return this.buildTableData(structuredRows, file.name);
  }

  private static splitDelimitedLine(line: string): string[] {
    if (line.includes('|')) {
      return line.split('|').map(s => s.trim()).filter(Boolean);
    }
    if (line.includes('\t')) {
      return line.split('\t').map(s => s.trim()).filter(Boolean);
    }
    if (/\s{2,}/.test(line)) {
      return line.split(/\s{2,}/).map(s => s.trim()).filter(Boolean);
    }
    return [line];
  }

  private static sanitizeColumnName(raw: string, index: number): string {
    const cleaned = (raw || '')
      .replace(/[`\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned || `Column_${index + 1}`;
  }

  private static coerceValue(raw: string): any {
    const trimmed = (raw ?? '').trim();
    if (trimmed === '') return '';

    const lower = trimmed.toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;

    // Match plain numbers or currency/comma-formatted numbers like $1,250.50 or -42.5
    const numericCandidate = trimmed.replace(/^[$€£₹]\s*/, '').replace(/,/g, '');
    if (/^-?\d+(\.\d+)?$/.test(numericCandidate)) {
      const parsed = Number(numericCandidate);
      if (!isNaN(parsed) && isFinite(parsed)) {
        return parsed;
      }
    }

    return trimmed;
  }

  private static detectType(values: any[]): ColumnMetadata['type'] {
    const sample = values.find(v => v !== null && v !== undefined && v !== '');
    if (sample === undefined) return 'string';
    if (typeof sample === 'number') return 'number';
    if (typeof sample === 'boolean') return 'boolean';
    if (typeof sample === 'string') {
      const date = Date.parse(sample);
      if (!isNaN(date) && sample.length > 8 && (sample.includes('-') || sample.includes('/') || sample.includes(':'))) {
        return 'date';
      }
    }
    return 'string';
  }

  private static buildTableData(rawRows: any[], fileName: string): TableData {
    if (!rawRows || rawRows.length === 0) {
      throw new Error('The file appears to be empty or could not be read properly.');
    }

    // Normalize keys across all rows cleanly and uniquely
    const rawKeys = Object.keys(rawRows[0]);
    const usedNames = new Set<string>();
    const keyMap = new Map<string, string>();

    rawKeys.forEach((rawKey, idx) => {
      let clean = this.sanitizeColumnName(rawKey, idx);
      let candidate = clean;
      let suffix = 2;
      while (usedNames.has(candidate.toLowerCase())) {
        candidate = `${clean}_${suffix++}`;
      }
      usedNames.add(candidate.toLowerCase());
      keyMap.set(rawKey, candidate);
    });

    const cleanedRows = rawRows.map(row => {
      const newRow: Record<string, any> = {};
      rawKeys.forEach(rawKey => {
        const cleanKey = keyMap.get(rawKey)!;
        const val = row[rawKey];
        if (val !== null && typeof val === 'object' && !(val instanceof Date)) {
          newRow[cleanKey] = JSON.stringify(val);
        } else {
          newRow[cleanKey] = val ?? '';
        }
      });
      return newRow;
    });

    const columns: ColumnMetadata[] = Array.from(keyMap.values()).map(colName => ({
      name: colName,
      type: this.detectType(cleanedRows.slice(0, 20).map(r => r[colName]))
    }));

    return { columns, rows: cleanedRows, fileName };
  }
}
