import React, { useMemo, useRef, useState } from 'react';
import { DocumentFormat, TableData, WorkspaceFile } from '../types';
import { WorkspaceService } from '../services/workspace';
import { ExtractorService } from '../services/extractor';
import { motion, AnimatePresence } from 'motion/react';
import {
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  Zap,
  Check,
  Loader2,
  AlertCircle
} from 'lucide-react';

interface Props {
  files: WorkspaceFile[];
  activeFileId: string | null;
  onConnectFile: (file: WorkspaceFile) => void;
  onAddFileToWorkspace: (tableData: TableData, fileSize: number) => Promise<void>;
  onDirectConnectFile: (tableData: TableData, fileSize: number) => void;
  onDeleteFile: (id: string) => Promise<void>;
}

const FORMAT_FILTERS: Array<{ id: 'all' | DocumentFormat; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'csv', label: 'CSV' },
  { id: 'excel', label: 'Excel' },
  { id: 'pdf', label: 'PDF' },
  { id: 'docx', label: 'DOCX' }
];

const WorkspaceView: React.FC<Props> = ({
  files,
  activeFileId,
  onConnectFile,
  onAddFileToWorkspace,
  onDirectConnectFile,
  onDeleteFile
}) => {
  const [formatFilter, setFormatFilter] = useState<'all' | DocumentFormat>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const addFileInputRef = useRef<HTMLInputElement>(null);
  const directConnectInputRef = useRef<HTMLInputElement>(null);

  const filteredFiles = useMemo(() => {
    return files.filter(f => {
      const matchesFormat = formatFilter === 'all' || f.format === formatFilter;
      const matchesSearch = !searchQuery.trim() || f.fileName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesFormat && matchesSearch;
    });
  }, [files, formatFilter, searchQuery]);

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'save' | 'direct'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    if (file.size > 15 * 1024 * 1024) {
      setError('File is too large. Please choose a file under 15MB.');
      return;
    }

    setIsBusy(true);
    setBusyMessage(mode === 'save' ? `Storing ${file.name}...` : `Connecting ${file.name}...`);

    try {
      const tableData = await ExtractorService.extractFromFile(file, (msg) => setBusyMessage(msg));
      if (mode === 'save') {
        await onAddFileToWorkspace(tableData, file.size);
      } else {
        onDirectConnectFile(tableData, file.size);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not read this file.');
    } finally {
      setIsBusy(false);
      setBusyMessage('');
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Workspace Header */}
      <div className="bg-[#11111B] p-6 sm:p-8 rounded-2xl border border-[#24243A] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-[#1B1B2E] border border-[#2C2C4A] rounded-xl text-[#6D5BFF]">
              <FolderOpen className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-bold text-[#E6E5F0] tracking-tight">Workspace</h2>
          </div>
          <p className="text-sm text-[#9C9BB8]">
            Store CSV, Excel, PDF, and DOCX files here to connect and query anytime, or connect a local file directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <input
            ref={directConnectInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.ods,.pdf,.docx"
            className="hidden"
            onChange={(e) => handleFilePick(e, 'direct')}
          />
          <input
            ref={addFileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.ods,.pdf,.docx"
            className="hidden"
            onChange={(e) => handleFilePick(e, 'save')}
          />

          <button
            onClick={() => directConnectInputRef.current?.click()}
            disabled={isBusy}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-[#1B1B2E] hover:bg-[#24243D] border border-[#2C2C4A] text-[#E6E5F0] text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-[#6D5BFF]" />
            <span>Direct Connect</span>
          </button>

          <button
            onClick={() => addFileInputRef.current?.click()}
            disabled={isBusy}
            className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{isBusy ? busyMessage : 'Add File'}</span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="p-4 bg-red-500/10 border border-red-500/30 text-red-200 rounded-xl text-xs flex items-center space-x-3"
          >
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <span className="font-medium">{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#11111B] border border-[#24243A] rounded-xl self-start">
          {FORMAT_FILTERS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setFormatFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                formatFilter === tab.id
                  ? 'bg-[#6D5BFF] text-white'
                  : 'text-[#9C9BB8] hover:text-[#E6E5F0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#706F8E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search stored files..."
            className="w-full pl-10 pr-4 py-2.5 bg-[#11111B] border border-[#24243A] focus:border-[#6D5BFF] rounded-xl text-xs font-medium text-[#E6E5F0] placeholder:text-[#666585] outline-none transition-colors"
          />
        </div>
      </div>

      {/* Stored Files List */}
      {filteredFiles.length === 0 ? (
        <div className="bg-[#11111B] border border-dashed border-[#26263E] rounded-2xl p-14 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#1B1B2E] border border-[#2C2C4A] flex items-center justify-center text-[#6D5BFF]">
            <FolderOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#E6E5F0]">
              {files.length === 0 ? 'Your Workspace is empty' : 'No matching files'}
            </h3>
            <p className="text-xs text-[#9C9BB8] max-w-sm mx-auto">
              {files.length === 0
                ? 'Store CSV, Excel, PDF, or DOCX files here for one-click querying, or use Direct Connect to query a file immediately.'
                : 'Try clearing your search or switching the format filter.'}
            </p>
          </div>
          {files.length === 0 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => addFileInputRef.current?.click()}
                className="px-5 py-2.5 rounded-xl bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white text-xs font-semibold transition-colors"
              >
                Add First File
              </button>
              <button
                onClick={() => directConnectInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-[#1B1B2E] hover:bg-[#24243D] border border-[#2C2C4A] text-[#E6E5F0] text-xs font-semibold transition-colors"
              >
                Direct Connect
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#11111B] border border-[#24243A] rounded-2xl divide-y divide-[#1D1D30] overflow-hidden">
          {filteredFiles.map((file) => {
            const isConnected = activeFileId === file.id;
            const isSheet = file.format === 'csv' || file.format === 'excel';

            return (
              <div
                key={file.id}
                className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isConnected ? 'bg-[#1B1B2E]/65' : 'hover:bg-[#161626]'
                }`}
              >
                <div className="flex items-center space-x-4 min-w-0">
                  <div className="p-3 rounded-xl bg-[#1B1B2E] border border-[#2C2C4A] text-[#6D5BFF] flex-shrink-0">
                    {isSheet ? <FileSpreadsheet className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#E6E5F0] truncate">
                      {file.fileName}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9C9BB8] mt-0.5 font-mono tabular-nums">
                      <span className="text-[#E6E5F0] font-sans font-medium">
                        {WorkspaceService.formatLabel(file.format)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{file.tableData.rows.length} rows</span>
                      <span aria-hidden="true">·</span>
                      <span>{file.tableData.columns.length} cols</span>
                      <span aria-hidden="true">·</span>
                      <span>{WorkspaceService.formatBytes(file.fileSize)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">Saved {formatDate(file.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    onClick={() => onConnectFile(file)}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      isConnected
                        ? 'bg-[#1B1B2E] border border-[#6D5BFF] text-[#E6E5F0]'
                        : 'bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white'
                    }`}
                  >
                    {isConnected ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#6D5BFF]" />
                        <span>Connected</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5" />
                        <span>Connect &amp; Query</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => onDeleteFile(file.id)}
                    title="Remove from Workspace"
                    className="p-2 rounded-xl bg-[#1B1B2E] hover:bg-red-500/15 border border-[#26263E] hover:border-red-500/30 text-[#9C9BB8] hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};

export default WorkspaceView;
