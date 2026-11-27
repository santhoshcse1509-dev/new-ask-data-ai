import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const DataTipsTooltip: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  const tips = [
    { label: 'Clear headers', detail: 'Put short, descriptive column names in the first row.' },
    { label: 'Consistent columns', detail: 'Keep one data type per column (numbers, dates, or text).' },
    { label: 'No merged cells', detail: 'Avoid blank header rows, merged cells, or inline subtotals.' },
    { label: 'PDF & DOCX', detail: 'Use structured tables or Label: Value pairs for best results.' }
  ];

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onClick={() => setIsOpen(prev => !prev)}
        aria-label="How to structure data for best analysis results"
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#9C9BB8] hover:text-[#E6E5F0] hover:bg-[#1B1B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D5BFF] transition-colors"
      >
        <Info className="w-3.5 h-3.5 text-[#6D5BFF]" />
        <span>Data structure tips</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 bottom-full mb-2.5 w-72 sm:w-80 p-4 rounded-2xl bg-[#1B1B2E] border border-[#2E2E4E] shadow-2xl shadow-black/70 text-left z-50 pointer-events-none"
          >
            <p className="text-xs font-semibold text-[#E6E5F0] mb-2.5">
              Best practices for accurate results
            </p>
            <ul className="space-y-2">
              {tips.map((tip) => (
                <li key={tip.label} className="text-xs leading-relaxed text-[#9C9BB8]">
                  <span className="text-[#E6E5F0] font-medium">{tip.label}:</span> {tip.detail}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DataTipsTooltip;
