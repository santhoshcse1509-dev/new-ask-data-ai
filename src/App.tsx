import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import FileUploader from './components/FileUploader';
import DataTable from './components/DataTable';
import QueryInterface from './components/QueryInterface';
import QueryHistory from './components/QueryHistory';
import WorkspaceView from './components/WorkspaceView';
import AuthModal from './components/AuthModal';
import DocsModal from './components/DocsModal';
import LegalPages from './components/LegalPages';
import { TableData, QueryResult, QueryHistoryItem, User, WorkspaceFile } from './types';
import { DataService } from './services/db';
import { AuthService } from './services/auth';
import { WorkspaceService } from './services/workspace';
import { motion, AnimatePresence } from 'motion/react';
import {
  Database,
  Trash2,
  ArrowRight,
  ChevronDown,
  Sparkles,
  FolderOpen,
  BookmarkPlus,
  Zap,
  FileSpreadsheet,
  FileText,
  Check
} from 'lucide-react';

type ActiveView = 'home' | 'workspace' | 'dashboard';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(AuthService.getCurrentUser());
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [activeFileSize, setActiveFileSize] = useState<number>(0);

  const [tableData, setTableData] = useState<TableData | null>(null);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [queryHistory, setQueryHistory] = useState<QueryHistoryItem[]>([]);
  const [selectedHistoryQuery, setSelectedHistoryQuery] = useState<string>('');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [legalType, setLegalType] = useState<'privacy' | 'terms' | 'refund' | 'contact' | null>(null);

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const ownerId = user?.id || 'guest';

  const refreshWorkspace = async (currentOwnerId: string) => {
    const files = await WorkspaceService.listFiles(currentOwnerId);
    setWorkspaceFiles(files);
  };

  useEffect(() => {
    const syncAuth = () => setUser(AuthService.getCurrentUser());
    window.addEventListener('auth-change', syncAuth);
    return () => window.removeEventListener('auth-change', syncAuth);
  }, []);

  useEffect(() => {
    refreshWorkspace(ownerId);
  }, [ownerId]);

  useEffect(() => {
    if (tableData) {
      const savedHistory = localStorage.getItem(`askdata_history_${tableData.fileName}`);
      if (savedHistory) {
        try {
          setQueryHistory(JSON.parse(savedHistory));
        } catch {
          setQueryHistory([]);
        }
      } else {
        setQueryHistory([]);
      }
    }
  }, [tableData]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const connectTableData = async (data: TableData, fileId: string | null, fileSize: number) => {
    setTableData(data);
    setActiveFileId(fileId);
    setActiveFileSize(fileSize);
    setQueryResult(null);
    setSelectedHistoryQuery('');
    setActiveView('dashboard');
    try {
      await DataService.initTable(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUploadSuccess = async (data: TableData, fileSize: number, saveToWorkspace: boolean) => {
    let savedId: string | null = null;
    if (saveToWorkspace) {
      const saved = await WorkspaceService.saveFile(ownerId, data.fileName, fileSize, data);
      savedId = saved.id;
      await refreshWorkspace(ownerId);
    }
    await connectTableData(data, savedId, fileSize);
  };

  const handleConnectWorkspaceFile = async (file: WorkspaceFile) => {
    await WorkspaceService.markConnected(file.id);
    await refreshWorkspace(ownerId);
    await connectTableData(file.tableData, file.id, file.fileSize);
  };

  const handleAddFileToWorkspace = async (data: TableData, fileSize: number) => {
    await WorkspaceService.saveFile(ownerId, data.fileName, fileSize, data);
    await refreshWorkspace(ownerId);
  };

  const handleDirectConnectFile = async (data: TableData, fileSize: number) => {
    await connectTableData(data, null, fileSize);
  };

  const handleSaveCurrentToWorkspace = async () => {
    if (!tableData) return;
    const saved = await WorkspaceService.saveFile(ownerId, tableData.fileName, activeFileSize, tableData);
    setActiveFileId(saved.id);
    await refreshWorkspace(ownerId);
  };

  const handleDeleteWorkspaceFile = async (id: string) => {
    await WorkspaceService.deleteFile(id);
    if (activeFileId === id) {
      setActiveFileId(null);
    }
    await refreshWorkspace(ownerId);
  };

  const handleQueryResult = (result: QueryResult, question: string) => {
    setQueryResult(result);
    const newItem: QueryHistoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      question,
      sql: result.sql,
      explanation: result.explanation,
      timestamp: Date.now(),
    };
    setQueryHistory(prev => {
      const next = [newItem, ...prev].slice(0, 20);
      if (tableData?.fileName) {
        localStorage.setItem(`askdata_history_${tableData.fileName}`, JSON.stringify(next));
      }
      return next;
    });
  };

  const handleClearHistory = () => {
    setQueryHistory([]);
    if (tableData?.fileName) {
      localStorage.removeItem(`askdata_history_${tableData.fileName}`);
    }
  };

  const loadSampleData = () => {
    const sampleRows = [
      { ID: 1, Product: 'Coffee Maker', Category: 'Kitchen', Sales: 1200, Region: 'North' },
      { ID: 2, Product: 'Smartphone', Category: 'Electronics', Sales: 4500, Region: 'West' },
      { ID: 3, Product: 'Headphones', Category: 'Electronics', Sales: 800, Region: 'North' },
      { ID: 4, Product: 'Desk Lamp', Category: 'Home', Sales: 300, Region: 'South' },
      { ID: 5, Product: 'Air Fryer', Category: 'Kitchen', Sales: 2100, Region: 'East' },
      { ID: 6, Product: 'Smart Watch', Category: 'Electronics', Sales: 1500, Region: 'West' },
      { ID: 7, Product: 'Toaster', Category: 'Kitchen', Sales: 450, Region: 'South' },
    ];
    const data: TableData = {
      fileName: 'Sales_Sample.csv',
      rows: sampleRows,
      columns: [
        { name: 'ID', type: 'number' },
        { name: 'Product', type: 'string' },
        { name: 'Category', type: 'string' },
        { name: 'Sales', type: 'number' },
        { name: 'Region', type: 'string' },
      ]
    };
    connectTableData(data, null, 1024);
  };

  const handleDownload = (format: 'csv' | 'xlsx' | 'pdf') => {
    if (!queryResult) return;
    const baseName = `AskData_${tableData?.fileName.split('.')[0]}_Result`;
    switch (format) {
      case 'csv': DataService.downloadResultAsCSV(queryResult.data, baseName); break;
      case 'xlsx': DataService.downloadResultAsExcel(queryResult.data, baseName); break;
      case 'pdf': DataService.downloadResultAsPDF(queryResult.data, baseName); break;
    }
    setShowExportMenu(false);
  };

  const handleClearActive = () => {
    setTableData(null);
    setActiveFileId(null);
    setQueryResult(null);
    setActiveView('home');
  };

  return (
    <div className="min-h-screen pb-28 bg-[#09090F] text-[#E6E5F0] relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 -top-40 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(109,91,255,0.16),transparent_65%)]"
      />

      <Header
        user={user}
        activeView={activeView}
        workspaceCount={workspaceFiles.length}
        onHomeClick={() => setActiveView(tableData ? 'dashboard' : 'home')}
        onWorkspaceClick={() => setActiveView('workspace')}
        onLoginClick={() => setIsAuthModalOpen(true)}
        onDocsClick={() => setIsDocsOpen(true)}
      />

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} onSuccess={() => {}} />
      <DocsModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
      {legalType && <LegalPages type={legalType} onClose={() => setLegalType(null)} />}

      <main className="max-w-7xl mx-auto px-6 pt-8 relative z-10">
        <AnimatePresence mode="wait">
          {activeView === 'workspace' ? (
            <WorkspaceView
              key="workspace"
              files={workspaceFiles}
              activeFileId={activeFileId}
              onConnectFile={handleConnectWorkspaceFile}
              onAddFileToWorkspace={handleAddFileToWorkspace}
              onDirectConnectFile={handleDirectConnectFile}
              onDeleteFile={handleDeleteWorkspaceFile}
            />
          ) : activeView === 'dashboard' && tableData ? (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 lg:grid-cols-4 gap-8"
            >
              <aside className="lg:col-span-1 space-y-6">
                {/* Active Connected File */}
                <div className="bg-[#11111B] p-6 rounded-2xl border border-[#24243A] flex flex-col space-y-4">
                  <div className="flex items-center space-x-3.5">
                    <div className="p-3 bg-[#1B1B2E] border border-[#2C2C4A] rounded-xl text-[#6D5BFF]">
                      <Database className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#E6E5F0] truncate">{tableData.fileName}</p>
                      <p className="text-xs text-[#9C9BB8] font-mono tabular-nums mt-0.5">
                        {tableData.rows.length} rows · {tableData.columns.length} cols
                      </p>
                    </div>
                  </div>

                  {!activeFileId && (
                    <button
                      onClick={handleSaveCurrentToWorkspace}
                      className="w-full py-2.5 px-4 bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center space-x-2 whitespace-nowrap"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save to Workspace</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => setActiveView('workspace')}
                      className="py-2.5 px-3 bg-[#1B1B2E] hover:bg-[#24243D] text-[#E6E5F0] font-semibold text-xs rounded-xl transition-colors border border-[#26263E] flex items-center justify-center space-x-1.5 whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#6D5BFF]" />
                      <span>Workspace</span>
                    </button>
                    <button
                      onClick={handleClearActive}
                      className="py-2.5 px-3 bg-[#1B1B2E] hover:bg-red-500/15 text-[#9C9BB8] hover:text-red-400 font-semibold text-xs rounded-xl transition-colors border border-[#26263E] hover:border-red-500/30 flex items-center justify-center space-x-1.5 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </div>

                {/* Quick Switch Workspace Files */}
                {workspaceFiles.length > 0 && (
                  <div className="bg-[#11111B] rounded-2xl border border-[#24243A] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#1D1D30] flex justify-between items-center bg-[#151524]">
                      <h3 className="text-xs font-semibold text-[#E6E5F0] flex items-center">
                        <FolderOpen className="w-3.5 h-3.5 mr-2 text-[#6D5BFF]" />
                        Workspace Files
                      </h3>
                      <button
                        onClick={() => setActiveView('workspace')}
                        className="text-xs font-medium text-[#9C9BB8] hover:text-[#6D5BFF] transition-colors"
                      >
                        Manage
                      </button>
                    </div>
                    <div className="divide-y divide-[#1D1D30] max-h-60 overflow-y-auto custom-scrollbar">
                      {workspaceFiles.map(file => {
                        const isConnected = activeFileId === file.id;
                        return (
                          <button
                            key={file.id}
                            onClick={() => handleConnectWorkspaceFile(file)}
                            className={`w-full px-5 py-3 text-left transition-colors flex items-center justify-between gap-3 ${
                              isConnected ? 'bg-[#1B1B2E]' : 'hover:bg-[#161626]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#E6E5F0] truncate">
                                {file.fileName}
                              </p>
                              <p className="text-[11px] text-[#9C9BB8] font-mono tabular-nums mt-0.5">
                                {WorkspaceService.formatLabel(file.format)} · {file.tableData.rows.length} rows
                              </p>
                            </div>
                            {isConnected ? (
                              <Check className="w-3.5 h-3.5 text-[#6D5BFF] flex-shrink-0" />
                            ) : (
                              <Zap className="w-3.5 h-3.5 text-[#706F8E] flex-shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <QueryHistory
                  history={queryHistory}
                  onSelect={(item) => setSelectedHistoryQuery(item.question)}
                  onClear={handleClearHistory}
                />
              </aside>

              <section className="lg:col-span-3 space-y-8">
                <QueryInterface
                  tableData={tableData}
                  onQueryResult={handleQueryResult}
                  externalQuery={selectedHistoryQuery}
                />

                <AnimatePresence mode="wait">
                  {queryResult ? (
                    <motion.div
                      key="result"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      <div className="bg-[#11111B] p-6 rounded-2xl border border-[#24243A] space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E1E32] pb-5">
                          <div className="space-y-1 min-w-0 flex-1">
                            <h3 className="font-semibold text-[#E6E5F0] flex items-center text-sm">
                              <Sparkles className="w-4 h-4 text-[#6D5BFF] mr-2 flex-shrink-0" />
                              Result Preview
                            </h3>
                            <p className="text-xs text-[#9C9BB8] font-medium">{queryResult.explanation}</p>
                          </div>
                          <div className="relative flex-shrink-0" ref={exportMenuRef}>
                            <button
                              onClick={() => setShowExportMenu(!showExportMenu)}
                              className="flex items-center space-x-2 bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white px-5 py-2.5 rounded-xl font-semibold text-xs transition-colors whitespace-nowrap"
                            >
                              <span>Download Results</span>
                              <ChevronDown className={`w-4 h-4 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
                            </button>
                            <AnimatePresence>
                              {showExportMenu && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.96, y: 6 }}
                                  transition={{ duration: 0.15 }}
                                  className="absolute right-0 mt-2 w-48 bg-[#1B1B2E] border border-[#2C2C4A] rounded-xl shadow-2xl shadow-black/60 z-50 overflow-hidden"
                                >
                                  {['csv', 'xlsx', 'pdf'].map(fmt => (
                                    <button
                                      key={fmt}
                                      onClick={() => handleDownload(fmt as any)}
                                      className="w-full text-left px-4 py-3 text-xs font-semibold text-[#E6E5F0] hover:bg-[#6D5BFF]/20 flex items-center justify-between transition-colors border-b border-[#24243A] last:border-0"
                                    >
                                      <span>Export as {fmt.toUpperCase()}</span>
                                      <span className="font-mono text-[11px] text-[#9C9BB8] uppercase">.{fmt}</span>
                                    </button>
                                  ))}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                        <DataTable data={queryResult.data} columns={Object.keys(queryResult.data[0] || {})} />
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="preview"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="bg-[#11111B] p-6 rounded-2xl border border-[#24243A]"
                    >
                      <DataTable
                        data={tableData.rows.slice(0, 10)}
                        columns={tableData.columns.map(c => c.name)}
                        title="Dataset Preview"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            </motion.div>
          ) : (
            <motion.div
              key="hero"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="py-10 flex flex-col items-center justify-center text-center space-y-10"
            >
              <div className="space-y-5 max-w-3xl">
                <p className="text-xs font-semibold text-[#9C9BB8]">
                  <span className="text-[#6D5BFF]">Local Privacy</span>
                  <span aria-hidden="true" className="mx-2">·</span>
                  <span>Instant Data Analysis</span>
                </p>
                <h2 className="text-5xl sm:text-6xl font-extrabold text-[#E6E5F0] tracking-tight leading-[1.05] text-balance">
                  Instant <span className="text-[#6D5BFF]">Data Analysis</span>
                </h2>
                <p className="text-base sm:text-lg text-[#9C9BB8] font-medium max-w-2xl mx-auto leading-relaxed">
                  Store CSV, Excel, PDF, and DOCX files in your Workspace or connect any file directly. Ask questions in plain English with complete local privacy.
                </p>
              </div>

              <div className="w-full max-w-xl space-y-4">
                <FileUploader
                  onUploadSuccess={handleUploadSuccess}
                  isLoading={isUploading}
                  setIsLoading={setIsUploading}
                />
                <button
                  onClick={loadSampleData}
                  className="text-xs font-semibold text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors flex items-center justify-center w-full gap-2 py-2 group whitespace-nowrap"
                >
                  <span>No file handy? Connect the sample Sales dataset</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#6D5BFF] transition-transform group-hover:translate-x-1" />
                </button>
              </div>

              {/* Direct connection to files currently available in Workspace */}
              {workspaceFiles.length > 0 && (
                <div className="w-full max-w-3xl text-left space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#E6E5F0] flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-[#6D5BFF]" />
                      <span>Available in Your Workspace</span>
                    </h3>
                    <button
                      onClick={() => setActiveView('workspace')}
                      className="text-xs font-semibold text-[#6D5BFF] hover:text-[#8677FF] transition-colors flex items-center gap-1"
                    >
                      <span>Open Workspace ({workspaceFiles.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {workspaceFiles.slice(0, 4).map(file => {
                      const isSheet = file.format === 'csv' || file.format === 'excel';
                      return (
                        <button
                          key={file.id}
                          onClick={() => handleConnectWorkspaceFile(file)}
                          className="p-4 bg-[#11111B] hover:bg-[#1B1B2E] border border-[#24243A] hover:border-[#6D5BFF]/60 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors group"
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className="p-2.5 rounded-xl bg-[#1B1B2E] border border-[#2C2C4A] text-[#6D5BFF] flex-shrink-0">
                              {isSheet ? <FileSpreadsheet className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#E6E5F0] truncate">
                                {file.fileName}
                              </p>
                              <p className="text-xs text-[#9C9BB8] font-mono tabular-nums mt-0.5">
                                {WorkspaceService.formatLabel(file.format)} · {file.tableData.rows.length} rows
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#6D5BFF] group-hover:translate-x-0.5 transition-transform flex items-center gap-1 shrink-0">
                            <span>Connect</span>
                            <Zap className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-center gap-10 sm:gap-14 pt-6 border-t border-[#1D1D30] w-full max-w-xl">
                {[
                  { label: 'Local Privacy', value: '100%' },
                  { label: 'Data Analysis', value: 'Instant' },
                  { label: 'File Formats', value: '4 Types' }
                ].map((item, i) => (
                  <React.Fragment key={i}>
                    <div className="text-center">
                      <p className="text-xl font-bold text-[#E6E5F0] font-mono tabular-nums">{item.value}</p>
                      <p className="text-xs font-medium text-[#9C9BB8] mt-0.5">{item.label}</p>
                    </div>
                    {i < 2 && <div className="w-px h-8 bg-[#24243A]" />}
                  </React.Fragment>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="fixed bottom-0 left-0 right-0 py-3.5 bg-[#09090F]/90 backdrop-blur-xl border-t border-[#1D1D30] flex items-center justify-center space-x-8 z-40">
        <span className="text-xs font-medium text-[#706F8E]">© 2026 AskData</span>
        <button onClick={() => setLegalType('privacy')} className="text-xs font-medium text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors">Privacy</button>
        <button onClick={() => setLegalType('terms')} className="text-xs font-medium text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors">Terms</button>
        <button onClick={() => setLegalType('contact')} className="text-xs font-medium text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors">Contact</button>
      </footer>
    </div>
  );
};

export default App;
