import React, { useState, useEffect } from 'react';
import './DataOverrideControls.css';

const DataOverrideControls = ({ 
  parsedFileData, 
  currentInputs, 
  filamentUnit,
  selectedMaterial,
  materials,
  onApplyOverrides,
  onRejectOverrides 
}) => {
  const [overrideSettings, setOverrideSettings] = useState({});
  const [userPreferences, setUserPreferences] = useState({});
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Load user preferences from localStorage on component mount
  useEffect(() => {
    const savedPreferences = localStorage.getItem('fileParserPreferences');
    if (savedPreferences) {
      try {
        setUserPreferences(JSON.parse(savedPreferences));
      } catch (error) {
        console.warn('Failed to load user preferences:', error);
      }
    }
  }, []);

  // Initialize override settings when parsed data changes
  useEffect(() => {
    if (parsedFileData?.parseResult?.data) {
      const data = parsedFileData.parseResult.data;
      const initialSettings = {};

      // Initialize settings for each available data field
      if (data.filamentUsage) {
        initialSettings.filamentUsage = {
          enabled: userPreferences.autoAcceptFilament !== false,
          value: data.filamentUsage.value,
          unit: data.filamentUsage.unit,
          confidence: data.filamentUsage.confidence || parsedFileData.confidence,
          source: data.filamentUsage.source || 'File parsing'
        };
      }

      if (data.printTime) {
        initialSettings.printTime = {
          enabled: userPreferences.autoAcceptTime !== false,
          hours: data.printTime.hours,
          minutes: data.printTime.minutes,
          confidence: data.printTime.confidence || parsedFileData.confidence,
          source: data.printTime.source || 'File parsing'
        };
      }

      if (data.materialType) {
        initialSettings.materialType = {
          enabled: userPreferences.autoAcceptMaterial !== false,
          value: data.materialType,
          confidence: data.materialType.confidence || parsedFileData.confidence,
          source: 'File parsing'
        };
      }

      if (data.slicerInfo?.settings) {
        const settings = data.slicerInfo.settings;
        
        if (settings.nozzleDiameter) {
          initialSettings.nozzleDiameter = {
            enabled: userPreferences.autoAcceptDiameter !== false,
            value: settings.nozzleDiameter,
            confidence: parsedFileData.confidence,
            source: 'Slicer settings'
          };
        }

        if (settings.materialDensity) {
          initialSettings.materialDensity = {
            enabled: userPreferences.autoAcceptDensity !== false,
            value: settings.materialDensity,
            confidence: parsedFileData.confidence,
            source: 'Slicer settings'
          };
        }

        if (settings.layerHeight) {
          initialSettings.layerHeight = {
            enabled: userPreferences.autoAcceptLayerHeight !== false,
            value: settings.layerHeight,
            confidence: parsedFileData.confidence,
            source: 'Slicer settings'
          };
        }
      }

      setOverrideSettings(initialSettings);
    }
  }, [parsedFileData, userPreferences]);

  const updateOverrideSetting = (field, property, value) => {
    setOverrideSettings(prev => ({
      ...prev,
      [field]: {
        ...prev[field],
        [property]: value
      }
    }));
  };

  const saveUserPreferences = (preferences) => {
    const newPreferences = { ...userPreferences, ...preferences };
    setUserPreferences(newPreferences);
    localStorage.setItem('fileParserPreferences', JSON.stringify(newPreferences));
  };

  const handleApplyOverrides = () => {
    const overridesToApply = {};
    
    // Collect enabled overrides
    Object.entries(overrideSettings).forEach(([field, settings]) => {
      if (settings.enabled) {
        overridesToApply[field] = settings;
      }
    });

    // Save user preferences for future uploads
    const preferences = {};
    Object.entries(overrideSettings).forEach(([field, settings]) => {
      const prefKey = `autoAccept${field.charAt(0).toUpperCase() + field.slice(1)}`;
      preferences[prefKey] = settings.enabled;
    });
    saveUserPreferences(preferences);

    onApplyOverrides(overridesToApply);
  };

  const handleRejectAll = () => {
    // Save rejection preferences
    const preferences = {};
    Object.keys(overrideSettings).forEach(field => {
      const prefKey = `autoAccept${field.charAt(0).toUpperCase() + field.slice(1)}`;
      preferences[prefKey] = false;
    });
    saveUserPreferences(preferences);

    onRejectOverrides();
  };

  const getCurrentValue = (field) => {
    switch (field) {
      case 'filamentUsage':
        const currentFilamentValue = getCurrentFilamentValue();
        return currentFilamentValue > 0 ? `${currentFilamentValue} ${filamentUnit}` : 'Not set';
      
      case 'printTime':
        return currentInputs.timeHHMM || 'Not set';
      
      case 'materialType':
        const material = materials.find(m => m.id === selectedMaterial);
        return material ? material.name : 'Not set';
      
      case 'nozzleDiameter':
        return `${currentInputs.diameterMm}mm`;
      
      case 'materialDensity':
        return `${currentInputs.density_g_cm3} g/cm³`;
      
      default:
        return 'Not set';
    }
  };

  const getCurrentFilamentValue = () => {
    if (filamentUnit === 'meters') return parseFloat(currentInputs.usedMeters) || 0;
    if (filamentUnit === 'inches') return parseFloat(currentInputs.usedInches) || 0;
    if (filamentUnit === 'grams') return parseFloat(currentInputs.usedGrams) || 0;
    return 0;
  };

  const formatParsedValue = (field, settings) => {
    switch (field) {
      case 'filamentUsage':
        return `${settings.value} ${settings.unit}`;
      
      case 'printTime':
        return `${settings.hours}h ${settings.minutes}m`;
      
      case 'materialType':
        const material = materials.find(m => m.id === settings.value);
        return material ? material.name : settings.value;
      
      case 'nozzleDiameter':
        return `${settings.value}mm`;
      
      case 'materialDensity':
        return `${settings.value} g/cm³`;
      
      case 'layerHeight':
        return `${settings.value}mm`;
      
      default:
        return settings.value;
    }
  };

  const getFieldDisplayName = (field) => {
    const names = {
      filamentUsage: 'Filament Usage',
      printTime: 'Print Time',
      materialType: 'Material Type',
      nozzleDiameter: 'Nozzle Diameter',
      materialDensity: 'Material Density',
      layerHeight: 'Layer Height'
    };
    return names[field] || field;
  };

  const getConfidenceColor = (confidence) => {
    if (confidence >= 0.8) return '#28a745';
    if (confidence >= 0.6) return '#ffc107';
    return '#dc3545';
  };

  if (!parsedFileData?.parseResult?.data || Object.keys(overrideSettings).length === 0) {
    return null;
  }

  const enabledCount = Object.values(overrideSettings).filter(s => s.enabled).length;
  const totalCount = Object.keys(overrideSettings).length;

  return (
    <div className="data-override-controls">
      <div className="override-header">
        <h4>
          <span className="override-icon">⚙️</span>
          Data Override Controls
        </h4>
        <div className="override-summary">
          <span className="enabled-count">{enabledCount}/{totalCount} enabled</span>
          <button 
            className="advanced-toggle"
            onClick={() => setShowAdvanced(!showAdvanced)}
          >
            {showAdvanced ? 'Simple' : 'Advanced'}
          </button>
        </div>
      </div>

      <div className="override-content">
        <div className="override-description">
          <p>Choose which parsed values to apply to your calculator inputs. Disabled items will keep their current values.</p>
        </div>

        <div className="override-fields">
          {Object.entries(overrideSettings).map(([field, settings]) => (
            <div key={field} className={`override-field ${settings.enabled ? 'enabled' : 'disabled'}`}>
              <div className="field-header">
                <div className="field-info">
                  <label className="field-checkbox">
                    <input
                      type="checkbox"
                      checked={settings.enabled}
                      onChange={(e) => updateOverrideSetting(field, 'enabled', e.target.checked)}
                    />
                    <span className="field-name">{getFieldDisplayName(field)}</span>
                  </label>
                  <div className="confidence-indicator">
                    <div 
                      className="confidence-dot"
                      style={{ backgroundColor: getConfidenceColor(settings.confidence) }}
                    ></div>
                    <span className="confidence-text">{Math.round(settings.confidence * 100)}%</span>
                  </div>
                </div>
              </div>

              <div className="field-comparison">
                <div className="current-value">
                  <span className="value-label">Current:</span>
                  <span className="value-text">{getCurrentValue(field)}</span>
                </div>
                <div className="arrow">→</div>
                <div className="parsed-value">
                  <span className="value-label">Parsed:</span>
                  <span className="value-text">{formatParsedValue(field, settings)}</span>
                </div>
              </div>

              {showAdvanced && (
                <div className="field-advanced">
                  <div className="field-source">
                    <span className="source-label">Source:</span>
                    <span className="source-text">{settings.source}</span>
                  </div>
                  
                  {field === 'filamentUsage' && (
                    <div className="manual-override">
                      <label>Manual override:</label>
                      <div className="manual-input-group">
                        <input
                          type="number"
                          step="0.01"
                          value={settings.value}
                          onChange={(e) => updateOverrideSetting(field, 'value', parseFloat(e.target.value))}
                          disabled={!settings.enabled}
                        />
                        <select
                          value={settings.unit}
                          onChange={(e) => updateOverrideSetting(field, 'unit', e.target.value)}
                          disabled={!settings.enabled}
                        >
                          <option value="meters">meters</option>
                          <option value="inches">inches</option>
                          <option value="grams">grams</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {field === 'printTime' && (
                    <div className="manual-override">
                      <label>Manual override:</label>
                      <div className="manual-input-group">
                        <input
                          type="number"
                          min="0"
                          value={settings.hours}
                          onChange={(e) => updateOverrideSetting(field, 'hours', parseInt(e.target.value))}
                          disabled={!settings.enabled}
                          placeholder="Hours"
                        />
                        <span>h</span>
                        <input
                          type="number"
                          min="0"
                          max="59"
                          value={settings.minutes}
                          onChange={(e) => updateOverrideSetting(field, 'minutes', parseInt(e.target.value))}
                          disabled={!settings.enabled}
                          placeholder="Minutes"
                        />
                        <span>m</span>
                      </div>
                    </div>
                  )}

                  {(field === 'nozzleDiameter' || field === 'materialDensity') && (
                    <div className="manual-override">
                      <label>Manual override:</label>
                      <input
                        type="number"
                        step="0.01"
                        value={settings.value}
                        onChange={(e) => updateOverrideSetting(field, 'value', parseFloat(e.target.value))}
                        disabled={!settings.enabled}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="override-actions">
          <div className="action-buttons">
            <button 
              className="apply-button"
              onClick={handleApplyOverrides}
              disabled={enabledCount === 0}
            >
              Apply Selected ({enabledCount})
            </button>
            <button 
              className="reject-button"
              onClick={handleRejectAll}
            >
              Keep Current Values
            </button>
          </div>
          
          <div className="preference-note">
            <span className="note-icon">💡</span>
            <span className="note-text">
              Your choices will be remembered for future file uploads
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DataOverrideControls;