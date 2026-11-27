import React, { useRef, useState } from 'react';
import { TableData } from '../types';
import { ExtractorService } from '../services/extractor';
import DataTipsTooltip from './DataTipsTooltip';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileSpreadsheet, Plus, AlertCircle, BookmarkCheck, Zap } from 'lucide-react';

interface Props {
  onUploadSuccess: (data: TableData, fileSize: number, saveToWorkspace: boolean) => void;
  isLoading: boolean;
  setIsLoading: (val: boolean) => void;
}

const FileUploader: React.FC<Props> = ({ onUploadSuccess, isLoading, setIsLoading }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Detecting columns...');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saveToWorkspace, setSaveToWorkspace] = useState(true);
  const [pendingMode, setPendingMode] = useState<'default' | 'direct'>('default');

  const validateAndProcessFile = async (file: File, shouldSave: boolean) => {
    setUploadError(null);

    if (file.size > 15 * 1024 * 1024) {
      setUploadError('File is too large. Please upload a file smaller than 15MB.');
      return;
    }

    setIsLoading(true);
    setStatusMessage('Reading file structure...');

    try {
      const tableData = await ExtractorService.extractFromFile(file, (msg) => {
        setStatusMessage(msg);
      });
      setStatusMessage('Finalizing...');
      onUploadSuccess(tableData, file.size, shouldSave);
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to parse this document.');
    } finally {
      setIsLoading(false);
      setPendingMode('default');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const shouldSave = pendingMode === 'direct' ? false : saveToWorkspace;
      validateAndProcessFile(file, shouldSave);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLoading) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (isLoading) return;

    const file = e.dataTransfer.files?.[0];
    if (file) validateAndProcessFile(file, saveToWorkspace);
  };

  const triggerPick = (mode: 'default' | 'direct') => {
    setPendingMode(mode);
    fileInputRef.current?.click();
  };

  return (
    <motion.div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      whileHover={!isLoading ? { scale: 1.005 } : {}}
      transition={{ duration: 0.18 }}
      className={`bg-[#11111B] p-8 sm:p-10 rounded-3xl border transition-all duration-200 relative overflow-visible group
        ${isDragging
          ? 'border-[#6D5BFF] bg-[#1B1B2E]'
          : 'border-[#24243A] hover:border-[#3A3A5C]'
        }`}
    >
      <div className="absolute top-5 right-5 z-20">
        <DataTipsTooltip />
      </div>

      <AnimatePresence mode="wait">
        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 rounded-3xl bg-[#09090F]/90 backdrop-blur-md z-50 flex flex-col items-center justify-center space-y-5"
          >
            <div className="relative">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                className="w-16 h-16 border-4 border-[#1B1B2E] border-t-[#6D5BFF] rounded-full"
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <Upload className="w-6 h-6 text-[#6D5BFF]" />
              </div>
            </div>
            <div className="text-center space-y-1">
              <p className="text-sm font-semibold text-[#E6E5F0]">
                {statusMessage}
              </p>
              <p className="text-xs text-[#9C9BB8]">
                Preparing your document
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col items-center justify-center space-y-6">
        <div
          className={`p-6 rounded-2xl border transition-colors duration-200 ${
            isDragging
              ? 'bg-[#6D5BFF] border-[#6D5BFF] text-white'
              : 'bg-[#1B1B2E] border-[#2C2C4A] text-[#6D5BFF]'
          }`}
        >
          <FileSpreadsheet className="w-12 h-12" />
        </div>

        <div className="text-center space-y-2">
          <h3 className="text-2xl font-bold text-[#E6E5F0] tracking-tight">
            {isDragging ? 'Drop document to connect' : 'Import Document'}
          </h3>
          <p className="text-[#9C9BB8] font-medium max-w-sm text-sm">
            Drag and drop <span className="text-[#E6E5F0] font-semibold">CSV, Excel, PDF, or DOCX</span> files up to 15MB.
          </p>
        </div>

        <AnimatePresence>
          {uploadError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="w-full p-4 bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl text-xs flex items-center space-x-3"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400" />
              <p className="font-medium text-left">{uploadError}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="w-full space-y-3">
          <input
            type="file"
            className="hidden"
            ref={fileInputRef}
            accept=".csv,.xlsx,.xls,.ods,.pdf,.docx"
            onChange={handleFileChange}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => triggerPick('default')}
              disabled={isLoading}
              className={`group/btn flex items-center justify-center space-x-2 px-5 py-3.5 rounded-xl bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white transition-colors font-semibold text-xs whitespace-nowrap disabled:opacity-50`}
            >
              <Plus className="w-4 h-4 transition-transform group-hover/btn:rotate-90 duration-200" />
              <span>{saveToWorkspace ? 'Save & Connect' : 'Select Document'}</span>
            </button>

            <button
              onClick={() => triggerPick('direct')}
              disabled={isLoading}
              className="flex items-center justify-center space-x-2 px-5 py-3.5 rounded-xl bg-[#1B1B2E] hover:bg-[#24243D] border border-[#2C2C4A] text-[#E6E5F0] transition-colors font-semibold text-xs whitespace-nowrap disabled:opacity-50"
            >
              <Zap className="w-4 h-4 text-[#6D5BFF]" />
              <span>Direct Connect</span>
            </button>
          </div>

          <label className="flex items-center justify-center space-x-2 pt-1 cursor-pointer select-none text-xs text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors">
            <input
              type="checkbox"
              checked={saveToWorkspace}
              onChange={(e) => setSaveToWorkspace(e.target.checked)}
              className="accent-[#6D5BFF] w-3.5 h-3.5 rounded"
            />
            <BookmarkCheck className="w-3.5 h-3.5 text-[#6D5BFF]" />
            <span>Store uploaded files in Workspace automatically</span>
          </label>
        </div>

        <div className="flex items-center justify-center gap-3 text-xs font-mono text-[#9C9BB8]">
          <span>.csv</span>
          <span aria-hidden="true">·</span>
          <span>.xlsx</span>
          <span aria-hidden="true">·</span>
          <span>.pdf</span>
          <span aria-hidden="true">·</span>
          <span>.docx</span>
        </div>
      </div>
    </motion.div>
  );
};

export default FileUploader;
