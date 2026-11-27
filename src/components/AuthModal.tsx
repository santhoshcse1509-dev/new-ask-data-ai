import React, { useState } from 'react';
import { AuthService } from '../services/auth';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, User as UserIcon, Loader2, ArrowRight } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const AuthModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      if (isLogin) {
        await AuthService.login(email);
      } else {
        await AuthService.signup(email, name);
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#09090F]/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-[#11111B] border border-[#24243A] w-full max-w-md rounded-3xl shadow-2xl shadow-black/60 overflow-hidden relative"
      >
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-[#9C9BB8] hover:text-[#E6E5F0] transition-colors p-2 z-10 rounded-lg hover:bg-[#1B1B2E]"
          disabled={isLoading}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-8 sm:p-10">
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-[#E6E5F0] tracking-tight mb-1.5">
              {isLogin ? 'Welcome Back' : 'Create Account'}
            </h2>
            <p className="text-[#9C9BB8] text-sm">
              {isLogin ? 'Enter your details to access your saved workspace.' : 'Create a local profile to save your query history.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <AnimatePresence mode="popLayout">
              {!isLogin && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <label className="block text-xs font-medium text-[#9C9BB8] mb-2">Full Name</label>
                  <div className="relative group">
                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#706F8E] group-focus-within:text-[#6D5BFF] transition-colors" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                      disabled={isLoading}
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-[#09090F] border border-[#26263E] focus:border-[#6D5BFF] text-[#E6E5F0] placeholder:text-[#565572] outline-none transition-colors disabled:opacity-50 text-sm font-medium"
                      placeholder="John Doe"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label className="block text-xs font-medium text-[#9C9BB8] mb-2">Email Address</label>
              <div className="relative group">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#706F8E] group-focus-within:text-[#6D5BFF] transition-colors" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  disabled={isLoading}
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-[#09090F] border border-[#26263E] focus:border-[#6D5BFF] text-[#E6E5F0] placeholder:text-[#565572] outline-none transition-colors disabled:opacity-50 text-sm font-medium"
                  placeholder="name@email.com"
                />
              </div>
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-red-400 text-xs font-medium text-center"
              >
                {error}
              </motion.p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 bg-[#6D5BFF] hover:bg-[#5E4AE8] text-white rounded-xl font-semibold text-sm transition-colors active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <span>{isLogin ? 'Sign In' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 pt-6 border-t border-[#1D1D30] text-center">
            <button
              onClick={() => setIsLogin(!isLogin)}
              disabled={isLoading}
              className="text-xs font-medium text-[#9C9BB8] hover:text-[#6D5BFF] transition-colors disabled:opacity-50"
            >
              {isLogin ? 'New here? Create account' : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default AuthModal;
