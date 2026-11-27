import React from 'react';
import { User } from '../types';
import { AuthService } from '../services/auth';
import { Database, LogOut } from 'lucide-react';

interface Props {
  user: User | null;
  activeView: 'home' | 'workspace' | 'dashboard';
  workspaceCount: number;
  onHomeClick: () => void;
  onWorkspaceClick: () => void;
  onLoginClick: () => void;
  onDocsClick: () => void;
}

const Header: React.FC<Props> = ({
  user,
  activeView,
  workspaceCount,
  onHomeClick,
  onWorkspaceClick,
  onLoginClick,
  onDocsClick
}) => {
  return (
    <header className="sticky top-0 z-[60] py-4 bg-[#09090F]/85 backdrop-blur-xl border-b border-[#1D1D30] mb-8">
      <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-8">
        <button
          onClick={onHomeClick}
          className="flex items-center space-x-3 cursor-pointer group shrink-0 text-left"
        >
          <div className="bg-[#6D5BFF] w-9 h-9 rounded-xl flex items-center justify-center text-white transition-transform group-hover:scale-105">
            <Database className="w-5 h-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-[#E6E5F0] whitespace-nowrap">
            AskData<span className="text-[#6D5BFF]">AI</span>
          </span>
        </button>

        <nav className="flex items-center gap-6 sm:gap-8">
          <button
            onClick={onWorkspaceClick}
            className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 hover:underline underline-offset-4 ${
              activeView === 'workspace'
                ? 'text-[#6D5BFF]'
                : 'text-[#9C9BB8] hover:text-[#E6E5F0]'
            }`}
          >
            Workspace{workspaceCount > 0 ? ` (${workspaceCount})` : ''}
          </button>

          <button
            onClick={onDocsClick}
            className="text-sm font-medium text-[#9C9BB8] hover:text-[#E6E5F0] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Documentation
          </button>

          {user ? (
            <div className="flex items-center space-x-4 pl-6 border-l border-[#24243A] shrink-0">
              <div className="flex flex-col items-end">
                <span className="text-xs font-semibold text-[#E6E5F0] whitespace-nowrap">{user.name}</span>
                <button
                  onClick={() => AuthService.logout()}
                  className="flex items-center space-x-1 text-[11px] font-medium text-red-400 hover:text-red-300 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Logout</span>
                </button>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#1B1B2E] flex items-center justify-center font-bold text-[#6D5BFF] border border-[#2C2C4A]">
                {user.name[0]}
              </div>
            </div>
          ) : (
            <button
              onClick={onLoginClick}
              className="bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white px-5 py-2 rounded-xl font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </nav>
      </div>
    </header>
  );
};

export default Header;
