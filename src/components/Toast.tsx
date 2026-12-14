import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'error' | 'success' | 'info';
}

interface ToastProps {
  toast: ToastMessage | null;
}

export const Toast: React.FC<ToastProps> = ({ toast }) => {
  return (
    <div className="min-h-[34px] flex items-center justify-center w-full pointer-events-none">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border shadow-sm max-w-full ${
              toast.tone === 'error'
                ? 'bg-red-500/12 dark:bg-red-500/20 text-red-600 dark:text-red-300 border-red-500/30'
                : toast.tone === 'success'
                  ? 'bg-emerald-500/15 dark:bg-emerald-400/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                  : 'bg-surface text-ink border-border'
            }`}
          >
            {toast.tone === 'error' && (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            {toast.tone === 'success' && (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            )}
            {toast.tone === 'info' && <Info className="w-3.5 h-3.5 shrink-0" />}
            <span className="text-center leading-snug">{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
