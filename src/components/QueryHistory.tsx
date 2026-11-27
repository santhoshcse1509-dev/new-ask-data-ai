import React from 'react';
import { QueryHistoryItem } from '../types';
import { History, Clock, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  history: QueryHistoryItem[];
  onSelect: (item: QueryHistoryItem) => void;
  onClear: () => void;
}

const QueryHistory: React.FC<Props> = ({ history, onSelect, onClear }) => {
  if (history.length === 0) return null;

  return (
    <div className="bg-[#11111B] rounded-2xl border border-[#24243A] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#1D1D30] flex justify-between items-center bg-[#151524]">
        <h3 className="text-xs font-semibold text-[#E6E5F0] flex items-center">
          <History className="w-3.5 h-3.5 mr-2 text-[#6D5BFF]" />
          Recent Queries
        </h3>
        <button
          onClick={onClear}
          className="text-xs font-medium text-[#9C9BB8] hover:text-red-400 transition-colors"
        >
          Clear
        </button>
      </div>
      <div className="divide-y divide-[#1D1D30] max-h-[400px] overflow-y-auto custom-scrollbar">
        <AnimatePresence initial={false}>
          {history.map((item, i) => (
            <motion.button
              key={item.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(i * 0.04, 0.16) }}
              onClick={() => onSelect(item)}
              className="w-full px-5 py-3.5 text-left hover:bg-[#1B1B2E] transition-colors group flex justify-between items-center"
            >
              <div className="flex-1 min-w-0 mr-3">
                <p className="text-xs font-medium text-[#E6E5F0] truncate group-hover:text-white transition-colors">
                  {item.question}
                </p>
                <div className="flex items-center space-x-1.5 mt-1">
                  <Clock className="w-3 h-3 text-[#706F8E]" />
                  <p className="text-[11px] font-mono tabular-nums text-[#9C9BB8]">
                    {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#565572] group-hover:text-[#6D5BFF] transform group-hover:translate-x-0.5 transition-all" />
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default QueryHistory;
