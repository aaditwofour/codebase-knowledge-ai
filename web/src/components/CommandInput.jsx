import React, { useState } from 'react';
import { Send, Zap } from 'lucide-react';
import { motion } from 'framer-motion';

const CommandInput = ({ onQuery }) => {
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      onQuery(query);
      setQuery('');
    }
  };

  return (
    <div className="fixed bottom-12 left-1/2 -translate-x-1/2 w-full max-w-2xl px-6">
      <motion.form 
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        onSubmit={handleSubmit}
        className="monolith glass flex items-center p-1 focus-within:border-accent-cyan transition-colors"
      >
        <div className="p-3 text-secondary">
          <Zap size={18} className="text-accent-cyan" />
        </div>
        <input 
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ASK CODEBASE..."
          className="flex-1 bg-transparent border-none outline-none text-text-primary placeholder:text-secondary/30 font-display text-sm tracking-widest py-4"
        />
        <button 
          type="submit"
          className="bg-accent-cyan text-bg-deep px-6 py-4 font-bold font-display text-xs tracking-tighter hover:bg-white transition-colors"
        >
          QUERY_CORE
        </button>
      </motion.form>
      <div className="mt-4 flex justify-center gap-6 text-[10px] text-secondary/40 font-display tracking-widest">
        <span>MODE: SEMANTIC_RELATIONAL</span>
        <span>ENGINE: OLLAMA_LLAMA3</span>
      </div>
    </div>
  );
};

export default CommandInput;
