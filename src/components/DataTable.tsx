import React from 'react';
import { SearchX } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  data: any[];
  columns: string[];
  title?: string;
  maxRows?: number;
}

const DataTable: React.FC<Props> = ({ data, columns, title, maxRows = 100 }) => {
  const displayData = data.slice(0, maxRows);

  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-16 bg-[#09090F] border border-dashed border-[#26263E] rounded-2xl text-center">
        <div className="p-5 bg-[#1B1B2E] rounded-2xl border border-[#2C2C4A] mb-4">
          <SearchX className="w-10 h-10 text-[#6D5BFF]" />
        </div>
        <p className="text-[#E6E5F0] font-semibold text-sm">No Results Found</p>
        <p className="text-xs text-[#9C9BB8] mt-1.5 max-w-xs">
          Try adjusting your query phrasing or check the column names in your document.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {title && (
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-[#E6E5F0]">{title}</h4>
          <span className="text-xs font-mono tabular-nums text-[#9C9BB8]">
            {data.length} rows
          </span>
        </div>
      )}
      <div className="relative overflow-hidden border border-[#24243A] rounded-xl bg-[#09090F]">
        <div className="overflow-x-auto max-h-[600px] custom-scrollbar">
          <table className="min-w-full divide-y divide-[#1D1D30] border-separate border-spacing-0">
            <thead className="bg-[#1B1B2E] sticky top-0 z-10">
              <tr>
                {columns.map((col, idx) => (
                  <th
                    key={idx}
                    className="px-5 py-3.5 text-left text-xs font-semibold text-[#E6E5F0] whitespace-nowrap border-b border-[#26263E] bg-[#1B1B2E]"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-[#09090F] divide-y divide-[#181828]">
              {displayData.map((row, rowIdx) => (
                <motion.tr
                  key={rowIdx}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: Math.min(rowIdx * 0.01, 0.2) }}
                  className="hover:bg-[#1B1B2E]/60 transition-colors group"
                >
                  {columns.map((col, colIdx) => {
                    const value = row[col];
                    const isNumeric = typeof value === 'number';

                    return (
                      <td
                        key={colIdx}
                        className={`px-5 py-3 whitespace-nowrap text-sm text-[#C8C7DB] group-hover:text-[#E6E5F0] transition-colors ${
                          isNumeric ? 'font-mono text-right tabular-nums text-[#E6E5F0]' : ''
                        }`}
                      >
                        {value !== undefined && value !== null && value !== '' ? (
                          value.toString()
                        ) : (
                          <span className="text-[#565572] italic font-normal">—</span>
                        )}
                      </td>
                    );
                  })}
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.length > maxRows && (
          <div className="px-5 py-3 bg-[#11111B] text-xs font-medium text-[#9C9BB8] border-t border-[#24243A] flex justify-between items-center">
            <span>
              Displaying initial <b className="text-[#E6E5F0] font-mono tabular-nums">{maxRows}</b> results
            </span>
            <span className="font-mono tabular-nums text-[#E6E5F0]">
              Total: {data.length} records
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default DataTable;
