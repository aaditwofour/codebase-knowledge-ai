import React from 'react';
import { Code, Box, Terminal } from 'lucide-react';
import { motion } from 'framer-motion';

const EntityCard = ({ name, type, summary, relativePath }) => {
  const Icon = type === 'function' ? Code : type === 'class' ? Box : Terminal;
  
  return (
    <motion.div 
      whileHover={{ scale: 1.02 }}
      className="min-w-[300px] p-5 monolith glass glow-on-hover border-l-4 border-l-transparent hover:border-l-accent-cyan transition-all"
    >
      <div className="flex items-center gap-2 mb-3">
        <Icon size={16} className="text-secondary" />
        <span className="text-[10px] text-accent-cyan tracking-widest font-display truncate">
          {type.toUpperCase()}
        </span>
      </div>
      <h3 className="text-lg font-bold mb-1 truncate text-white">{name}</h3>
      <p className="text-xs text-secondary/70 mb-4 line-clamp-2 leading-relaxed">
        {summary || 'Analyzing entity purposes and abstractions…'}
      </p>
      <div className="flex justify-between items-center mt-auto pt-2 border-t border-outline">
        <span className="text-[9px] text-secondary font-mono truncate">{relativePath}</span>
      </div>
    </motion.div>
  );
};

const EntityPulse = ({ entities = [] }) => {
  return (
    <div className="py-8 bg-surface-elevated/20 border-y border-outline">
      <div className="px-8 mb-4 flex justify-between items-center">
        <h2 className="text-sm font-display text-text-primary flex items-center gap-2">
          <div className="w-1 h-3 bg-accent-cyan" />
          ENTITY_STREAM
        </h2>
        <span className="text-[10px] text-secondary">SCROLL // HORIZONTAL</span>
      </div>
      <div className="overflow-x-auto flex gap-6 px-8 pb-4 no-scrollbar">
        {entities.length > 0 ? (
          entities.map((e, i) => <EntityCard key={i} {...e} />)
        ) : (
          [1, 2, 3, 4].map(i => (
            <div key={i} className="min-w-[300px] p-5 monolith glass opacity-30 animate-pulse bg-outline/10">
              <div className="h-4 w-20 bg-outline mb-4" />
              <div className="h-6 w-40 bg-outline mb-2" />
              <div className="h-12 w-full bg-outline" />
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default EntityPulse;
