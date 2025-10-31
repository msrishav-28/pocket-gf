import React, { useState, useEffect } from 'react';
import { X, AlertCircle, Save, RotateCcw, Moon, Sun } from 'lucide-react';
import clsx from 'clsx';
import useStore from '../store';
import * as api from '../services/api';

const PERSONALITIES = [
  { id: 'girlfriend', label: 'Girlfriend', description: 'Caring and affectionate' },
  { id: 'companion', label: 'Companion', description: 'Friendly and engaging' },
  { id: 'mentor', label: 'Mentor', description: 'Wise and supportive' },
  { id: 'playful', label: 'Playful', description: 'Fun and flirty' },
  { id: 'romantic', label: 'Romantic', description: 'Passionate and intimate' },
];

export function Settings() {
  const {
    userId,
    ageVerified,
    personality,
    contentIntensity,
    showSettings,
    toggleSettings,
    setAgeVerified,
    setPersonality,
    setContentIntensity,
  } = useStore();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [nsfw, setNsfw] = useState(contentIntensity >= 4);
  const [darkMode, setDarkMode] = useState(localStorage.getItem('darkMode') === 'true');

  const handleAgeVerification = async () => {
    if (window.confirm('Are you 18 or older? This is required to use this application.')) {
      setAgeVerified(true);
      try {
        await api.updateUserPreferences(userId, { age_verified: 1 });
      } catch (err) {
        console.error('Failed to save age verification:', err);
      }
    }
  };

  const handlePersonalityChange = async (newPersonality) => {
    try {
      setSaving(true);
      setPersonality(newPersonality);
      await api.updateUserPreferences(userId, { personality_type: newPersonality });
    } catch (err) {
      setError('Failed to save personality preference');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleIntensityChange = async (newIntensity) => {
    try {
      setSaving(true);
      setContentIntensity(newIntensity);
      setNsfw(newIntensity >= 4);
      await api.updateUserPreferences(userId, { content_intensity: newIntensity });
    } catch (err) {
      setError('Failed to save content intensity preference');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleNsfwToggle = async () => {
    const newIntensity = nsfw ? 3 : 4;
    await handleIntensityChange(newIntensity);
  };

  const handleDarkModeToggle = () => {
    const newDarkMode = !darkMode;
    setDarkMode(newDarkMode);
    localStorage.setItem('darkMode', newDarkMode);
    if (newDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const handleResetPersonality = async () => {
    if (window.confirm('Reset to default girlfriend personality?')) {
      await handlePersonalityChange('girlfriend');
    }
  };

  if (!showSettings) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-md w-full max-h-96 overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-xl font-bold">Settings</h2>
          <button
            onClick={toggleSettings}
            className="p-1 hover:bg-gray-200 rounded"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-6">
          {/* Age Verification */}
          <div>
            <h3 className="font-semibold mb-2 flex items-center gap-2">
              <AlertCircle size={18} className="text-red-600" />
              Age Verification
            </h3>
            {ageVerified ? (
              <p className="text-sm text-green-600">✓ Verified (18+)</p>
            ) : (
              <button
                onClick={handleAgeVerification}
                className="text-sm px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
              >
                Verify Age
              </button>
            )}
          </div>

          {/* Personality */}
          <div>
            <h3 className="font-semibold mb-3">AI Personality</h3>
            <div className="space-y-2">
              {PERSONALITIES.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-3 p-2 hover:bg-gray-100 rounded cursor-pointer"
                >
                  <input
                    type="radio"
                    name="personality"
                    value={p.id}
                    checked={personality === p.id}
                    onChange={() => handlePersonalityChange(p.id)}
                    disabled={saving}
                    className="w-4 h-4"
                  />
                  <div>
                    <p className="font-medium text-sm">{p.label}</p>
                    <p className="text-xs text-gray-600">{p.description}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* NSFW Toggle */}
          <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
            <div>
              <p className="font-semibold text-sm">NSFW Content</p>
              <p className="text-xs text-gray-600">Enable adult content</p>
            </div>
            <button
              onClick={handleNsfwToggle}
              disabled={saving}
              className={clsx(
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                nsfw ? 'bg-purple-600' : 'bg-gray-300',
                'disabled:opacity-50'
              )}
            >
              <span
                className={clsx(
                  'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                  nsfw ? 'translate-x-6' : 'translate-x-1'
                )}
              />
            </button>
          </div>

          {/* Content Intensity */}
          <div>
            <h3 className="font-semibold mb-3">Content Intensity</h3>
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((level) => (
                <label
                  key={level}
                  className="flex items-center gap-3 p-2 hover:bg-gray-100 rounded cursor-pointer"
                >
                  <input
                    type="radio"
                    name="intensity"
                    value={level}
                    checked={contentIntensity === level}
                    onChange={() => handleIntensityChange(level)}
                    disabled={saving}
                    className="w-4 h-4"
                  />
                  <div>
                    <p className="font-medium text-sm">
                      Level {level}
                      {level === 1 && ' - Very Mild'}
                      {level === 2 && ' - Mild'}
                      {level === 3 && ' - Moderate'}
                      {level === 4 && ' - Intense'}
                      {level === 5 && ' - Extreme'}
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Dark Mode & Reset */}
          <div className="flex gap-2">
            <button
              onClick={handleDarkModeToggle}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-medium',
                'transition-colors duration-200',
                darkMode ? 'bg-gray-800 text-white' : 'bg-gray-200 text-gray-800',
                'hover:opacity-80'
              )}
            >
              {darkMode ? <Moon size={16} /> : <Sun size={16} />}
              <span className="text-sm">{darkMode ? 'Dark' : 'Light'}</span>
            </button>
            <button
              onClick={handleResetPersonality}
              disabled={saving}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-medium',
                'transition-colors duration-200',
                'bg-gray-200 text-gray-800 hover:bg-gray-300',
                'disabled:opacity-50'
              )}
            >
              <RotateCcw size={16} />
              <span className="text-sm">Reset</span>
            </button>
          </div>

          {/* Error message */}
          {error && (
            <div className="p-3 bg-red-100 text-red-700 rounded text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t bg-gray-50">
          <button
            onClick={toggleSettings}
            className="w-full px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default Settings;
