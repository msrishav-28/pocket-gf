import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader } from 'lucide-react';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import Settings from './components/Settings';
import useStore from './store';
import * as api from './services/api';
import './App.css';

function App() {
  const [apiHealthy, setApiHealthy] = useState(null);
  const [checking, setChecking] = useState(true);
  const { ageVerified, setAgeVerified } = useStore();

  useEffect(() => {
    checkHealth();
    // Check health every 30 seconds
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const checkHealth = async () => {
    try {
      const health = await api.checkHealth();
      setApiHealthy(health.ollama === 'connected');
      setChecking(false);
    } catch (error) {
      console.error('Health check failed:', error);
      setApiHealthy(false);
      setChecking(false);
    }
  };

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Health check banner */}
        {!checking && !apiHealthy && (
          <div className="bg-red-100 border-b border-red-400 text-red-700 px-4 py-3 flex items-center gap-2">
            <AlertCircle size={18} />
            <span className="text-sm">
              Backend service unavailable. Please check your connection.
            </span>
          </div>
        )}

        {/* Age verification gate */}
        {!ageVerified && (
          <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-red-50 to-red-100">
            <div className="bg-white rounded-lg shadow-lg p-8 max-w-md text-center">
              <AlertCircle size={48} className="mx-auto text-red-600 mb-4" />
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Age Verification Required</h2>
              <p className="text-gray-600 mb-6">
                This application contains adult content and is intended for users 18 years or older only.
              </p>
              <button
                onClick={() => {
                  if (window.confirm('Are you 18 or older?')) {
                    setAgeVerified(true);
                  }
                }}
                className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium"
              >
                I Confirm I'm 18+
              </button>
              <p className="text-xs text-gray-500 mt-4">
                By clicking, you confirm that you are 18 years or older and accept our terms.
              </p>
            </div>
          </div>
        )}

        {/* Chat window */}
        {ageVerified && (
          <>
            {checking ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader className="animate-spin text-primary-600" size={32} />
              </div>
            ) : (
              <ChatWindow />
            )}
          </>
        )}
      </main>

      {/* Settings modal */}
      <Settings />
    </div>
  );
}

export default App;
