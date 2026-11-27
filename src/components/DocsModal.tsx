import React from 'react';
import { X, Zap } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const DocsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const sections = [
    {
      title: '1. Workspace & Direct Connect',
      content: 'Store .csv, .xlsx, .xls, .pdf, or .docx files (up to 15MB) in your Workspace to revisit them anytime, or use Direct Connect for instant data analysis right away.'
    },
    {
      title: '2. Instant Data Analysis',
      content: "Ask questions in plain English:\n• 'Total Sales by Category'\n• 'Top 5 records sorted by Sales'\n• 'Average Sales where Region is North'\n• 'Count by Region'\n• 'Search invoice' (for PDF or DOCX text)"
    },
    {
      title: '3. Exporting Results',
      content: 'Once you have your filtered results, use the Download Results menu to export your data as CSV, Excel, or PDF.'
    },
    {
      title: '4. Local Privacy',
      content: 'Everything runs with complete local privacy inside your browser. Your documents never leave your device.'
    }
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#09090F]/80 backdrop-blur-md">
      <div className="bg-[#11111B] border border-[#24243A] w-full max-w-2xl rounded-3xl shadow-2xl shadow-black/60 overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-8 py-6 border-b border-[#1D1D30] flex justify-between items-center bg-[#151524]">
          <div>
            <h2 className="text-xl font-bold text-[#E6E5F0] tracking-tight">Documentation</h2>
            <p className="text-xs text-[#9C9BB8] mt-0.5">Quick guide to exploring your documents</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[#1B1B2E] rounded-lg transition-colors text-[#9C9BB8] hover:text-[#E6E5F0]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-8 space-y-7 custom-scrollbar">
          {sections.map((section, idx) => (
            <div key={idx} className="space-y-2">
              <h3 className="text-base font-semibold text-[#6D5BFF]">{section.title}</h3>
              <p className="text-sm text-[#C8C7DB] leading-relaxed whitespace-pre-wrap">
                {section.content}
              </p>
            </div>
          ))}

          <div className="bg-[#1B1B2E] p-5 rounded-2xl border border-[#2C2C4A]">
            <h4 className="text-[#E6E5F0] font-semibold mb-1.5 flex items-center text-sm">
              <Zap className="w-4 h-4 mr-2 text-[#6D5BFF]" />
              Pro Tip
            </h4>
            <p className="text-sm text-[#9C9BB8]">
              You can combine filters, groupings, and limits in one question, such as &quot;Total Sales by Category where Sales &gt; 500&quot;.
            </p>
          </div>
        </div>

        <div className="px-8 py-4 bg-[#151524] border-t border-[#1D1D30] flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-[#6D5BFF] text-white font-semibold rounded-xl hover:bg-[#5E4AE8] transition-colors text-xs"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

export default DocsModal;
