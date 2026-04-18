import React from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';

const Hero = ({ projectName = 'VOID-PROJECT', fileCount = '2,492' }) => {
  return (
    <div className="p-8 monolith glass scanline relative border-b-0">
      <div className="flex justify-between items-start">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
        >
          <span className="text-xs text-secondary mb-2 block font-display">SYSTEM://ROOT</span>
          <h1 className="text-5xl font-bold tracking-tighter text-accent-cyan mb-2">
            {projectName}
          </h1>
          <div className="flex gap-4 items-center">
            <span className="flex items-center gap-1 text-xs text-secondary">
              <ShieldCheck size={14} className="text-accent-cyan" /> 
              {fileCount} FILES INDEXED
            </span>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-end"
        >
          <div className="flex items-center gap-2 bg-accent-cyan/10 px-3 py-1 border border-accent-cyan/20">
            <Activity size={14} className="text-accent-cyan animate-pulse" />
            <span className="text-[10px] font-display text-accent-cyan tracking-widest">SYNCING_PULSE</span>
          </div>
          <span className="text-[8px] mt-2 text-secondary/50 font-mono">LATENCY: 14ms</span>
        </motion.div>
      </div>
    </div>
  );
};

export default Hero;
