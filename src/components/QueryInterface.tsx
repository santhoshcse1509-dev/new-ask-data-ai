import React, { useState, useEffect, useMemo } from 'react';
import { NLQueryEngine } from '../services/nlQueryEngine';
import { DataService } from '../services/db';
import { TableData, QueryResult } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, Loader2, Send, AlertCircle } from 'lucide-react';

interface Props {
  tableData: TableData;
  onQueryResult: (result: QueryResult, question: string) => void;
  externalQuery?: string;
}

const QueryInterface: React.FC<Props> = ({ tableData, onQueryResult, externalQuery }) => {
  const [query, setQuery] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processingStatus, setProcessingStatus] = useState<'parser' | 'sql' | 'idle'>('idle');

  useEffect(() => {
    if (externalQuery) {
      setQuery(externalQuery);
    }
  }, [externalQuery]);

  const handleAsk = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim() || isProcessing) return;

    setIsProcessing(true);
    setProcessingStatus('parser');
    setError(null);

    try {
      const parsedResponse = await NLQueryEngine.generateSQL(
        query,
        tableData.columns,
        tableData.rows
      );

      if (parsedResponse.isAmbiguous) {
        setError(parsedResponse.clarificationMessage || 'Could not match a query rule. Try naming a column or aggregation.');
        setIsProcessing(false);
        setProcessingStatus('idle');
        return;
      }

      setProcessingStatus('sql');
      const results = await DataService.executeQuery(parsedResponse.sql);

      onQueryResult({
        sql: parsedResponse.sql,
        explanation: parsedResponse.explanation,
        data: results
      }, query);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred while processing your question.');
    } finally {
      setIsProcessing(false);
      setProcessingStatus('idle');
    }
  };

  const suggestions = useMemo(() => {
    const numCol = tableData.columns.find(
      c => c.type === 'number' && !/^(id|row|line|index)$/i.test(c.name)
    );
    const catCol = tableData.columns.find(
      c => c.type === 'string' && !/^(content|text|description)$/i.test(c.name)
    );

    const list = ['Summarize data', 'List top 5 records', 'Total entry count'];
    if (numCol && catCol) {
      list.push(`Total ${numCol.name} by ${catCol.name}`);
    } else if (numCol) {
      list.push(`Average ${numCol.name}`);
    } else if (catCol) {
      list.push(`Count by ${catCol.name}`);
    }
    return list;
  }, [tableData]);

  return (
    <div className="bg-[#11111B] p-7 rounded-2xl border border-[#24243A] space-y-5 relative overflow-hidden">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-[#1B1B2E] border border-[#2C2C4A] rounded-xl text-[#6D5BFF]">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[#E6E5F0]">Instant Data Analysis</h3>
              <p className="text-xs text-[#9C9BB8]">Local privacy · Processed in your browser</p>
            </div>
          </div>
          <AnimatePresence>
            {isProcessing && (
              <motion.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                className="flex items-center space-x-2 text-xs font-medium text-[#6D5BFF]"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Analyzing your question...</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <form onSubmit={handleAsk} className="relative">
          <input
            type="text"
            className={`w-full pl-5 pr-36 py-4 border rounded-xl text-base font-medium outline-none transition-colors
              ${error
                ? 'border-red-500/50 focus:border-red-400 bg-red-500/5 text-red-100'
                : 'border-[#26263E] focus:border-[#6D5BFF] bg-[#09090F] text-[#E6E5F0]'
              } disabled:opacity-70 disabled:cursor-not-allowed placeholder:text-[#666585]`}
            placeholder="Ask in plain English (e.g., Total Sales by Category)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={isProcessing}
          />
          <button
            type="submit"
            disabled={isProcessing || !query.trim()}
            className="absolute right-2 top-2 bottom-2 bg-[#6D5BFF] hover:bg-[#5E4AE8] disabled:bg-[#1B1B2E] disabled:text-[#666585] text-white font-semibold text-xs px-5 rounded-lg transition-colors active:scale-95 flex items-center justify-center min-w-[110px] whitespace-nowrap"
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <div className="flex items-center space-x-2">
                <span>Analyze</span>
                <Send className="w-3.5 h-3.5" />
              </div>
            )}
          </button>
        </form>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="p-4 bg-red-500/10 border border-red-500/30 text-red-200 rounded-xl text-xs flex items-center space-x-3 overflow-hidden"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400" />
            <div className="flex-1">
              <p className="font-semibold text-red-300 mb-0.5">Try Rephrasing</p>
              <p className="font-medium">{error}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-medium text-[#706F8E] mr-1">Try:</span>
        {suggestions.map((s, i) => (
          <button
            key={i}
            onClick={() => setQuery(s)}
            disabled={isProcessing}
            className="text-xs font-medium px-3.5 py-1.5 bg-[#1B1B2E] border border-[#282842] text-[#9C9BB8] rounded-lg hover:border-[#6D5BFF] hover:text-[#E6E5F0] transition-colors active:scale-95 disabled:opacity-50 whitespace-nowrap"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
};

export default QueryInterface;
