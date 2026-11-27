import React from 'react';
import { X } from 'lucide-react';

interface Props {
  type: 'privacy' | 'terms' | 'refund' | 'contact';
  onClose: () => void;
}

const LegalPages: React.FC<Props> = ({ type, onClose }) => {
  const content = {
    privacy: {
      title: 'Privacy Policy',
      text: 'At AskData, your privacy comes first. Uploaded CSV, Excel, PDF, and DOCX files are processed entirely inside your browser and are never sent to external servers. Local storage is used solely to preserve your recent query history.'
    },
    terms: {
      title: 'Terms & Conditions',
      text: 'By using AskData, you agree to our terms. This utility tool is provided as-is for local data inspection and querying. You remain solely responsible for the documents you process.'
    },
    refund: {
      title: 'Refund Policy',
      text: 'AskData is a free local utility. No subscriptions or payments are required.'
    },
    contact: {
      title: 'Contact Us',
      text: 'Need help? Email us at hello@askdata.ai. Our team typically responds within 24–48 hours.'
    }
  }[type];

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#09090F]/85 backdrop-blur-md">
      <div className="bg-[#11111B] border border-[#24243A] w-full max-w-2xl rounded-3xl p-8 sm:p-10 shadow-2xl shadow-black/60 space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-bold text-[#E6E5F0] tracking-tight">{content.title}</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[#1B1B2E] rounded-lg text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[#C8C7DB] text-sm leading-relaxed">
          {content.text}
        </p>
        <button
          onClick={onClose}
          className="w-full py-3 bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white font-semibold rounded-xl transition-colors text-xs"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default LegalPages;
