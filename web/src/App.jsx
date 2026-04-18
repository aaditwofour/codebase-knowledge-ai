import React, { useState, useEffect } from 'react';
import Hero from './components/Hero';
import EntityPulse from './components/EntityPulse';
import CommandInput from './components/CommandInput';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';

const API_BASE = 'http://localhost:3001';

function App() {
  const [entities, setEntities] = useState([]);
  const [projectInfo, setProjectInfo] = useState({ name: 'CKAI-CORE', count: '0' });
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Initial fetch of entities and project info
    const fetchData = async () => {
      try {
        const searchRes = await axios.get(`${API_BASE}/search?name=%`);
        setEntities(searchRes.data.results.slice(0, 10));
        setProjectInfo({ 
          name: 'CODEBASE_AI', 
          count: searchRes.data.results.length.toString() 
        });
      } catch (e) {
        console.error('API Error:', e);
      }
    };
    fetchData();
  }, []);

  const handleQuery = async (query) => {
    setLoading(true);
    setChatHistory(prev => [...prev, { role: 'user', content: query }]);
    
    try {
      const res = await axios.post(`${API_BASE}/ask`, { question: query });
      setChatHistory(prev => [...prev, { 
        role: 'assistant', 
        content: res.data.answer,
        citations: res.data.citations 
      }]);
    } catch (e) {
      setChatHistory(prev => [...prev, { role: 'assistant', content: 'SYSTEM_ERROR: CONNECTION_FAILED' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-deep relative pb-40">
      {/* Background Grid */}
      <div className="fixed inset-0 pointer-events-none opacity-20" 
           style={{ backgroundImage: 'radial-gradient(var(--outline) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
      
      <main className="relative z-10 max-w-7xl mx-auto border-x border-outline min-h-screen bg-deep/80">
        <Hero projectName={projectInfo.name} fileCount={projectInfo.count} />
        
        <EntityPulse entities={entities} />

        <div className="p-8">
          <AnimatePresence>
            {chatHistory.length > 0 && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-8 mb-20"
              >
                {chatHistory.map((item, i) => (
                  <motion.div 
                    key={i}
                    initial={{ x: item.role === 'user' ? 20 : -20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-2xl p-6 monolith glass ${item.role === 'user' ? 'border-r-accent-cyan border-r-4' : 'border-l-accent-cyan border-l-4'}`}>
                      <span className="text-[10px] text-accent-cyan font-display mb-2 block">
                        {item.role === 'user' ? 'QUERY_STREAM' : 'CORE_RESPONSE'}
                      </span>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{item.content}</p>
                      
                      {item.citations && item.citations.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-outline flex flex-wrap gap-2">
                          {item.citations.map((c, ci) => (
                            <span key={ci} className="text-[9px] bg-accent-cyan/10 text-accent-cyan px-2 py-1 font-mono">
                              {c.file}:{c.line}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
                {loading && (
                  <div className="flex justify-start">
                    <div className="monolith glass p-6 animate-pulse border-l-accent-cyan border-l-4">
                      <span className="text-[10px] text-secondary font-display block mb-2">PROCESSING...</span>
                      <div className="h-4 w-64 bg-outline/20" />
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <CommandInput onQuery={handleQuery} />
      </main>
    </div>
  );
}

export default App;
