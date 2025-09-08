import React, { useState } from 'react';
import './ParsedDataSummary.css';

const ParsedDataSummary = ({ parsedFileData, onDataOverride }) => {
  const [showRawData, setShowRawData] = useState(false);
  const [expandedSections, setExpandedSections] = useState({
    extracted: true,
    slicer: false,
    raw: false
  });

  if (!parsedFileData || !parsedFileData.parseResult) {
    return null;
  }

  const { parseResult, filename, fileType, confidence } = parsedFileData;
  const { data, warnings, errors } = parseResult;

  const toggleSection = (section) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const getConfidenceColor = (confidence) => {
    if (confidence >= 0.8) return '#28a745'; // Green
    if (confidence >= 0.6) return '#ffc107'; // Yellow
    return '#dc3545'; // Red
  };

  const getConfidenceLabel = (confidence) => {
    if (confidence >= 0.8) return 'High';
    if (confidence >= 0.6) return 'Medium';
    return 'Low';
  };

  const formatValue = (value, unit) => {
    if (typeof value === 'number') {
      return `${value.toFixed(2)} ${unit || ''}`.trim();
    }
    return value;
  };

  const formatTime = (timeData) => {
    if (!timeData) return null;
    const { hours, minutes } = timeData;
    return `${hours}h ${minutes}m`;
  };

  return (
    <div className="parsed-data-summary">
      <div className="summary-header">
        <div className="file-info">
          <span className="file-icon">📄</span>
          <div className="file-details">
            <h4>{filename}</h4>
            <div className="file-meta">
              <span className="file-type">{fileType.toUpperCase()}</span>
              <span className="file-size">{(parsedFileData.size / 1024).toFixed(1)} KB</span>
            </div>
          </div>
        </div>
        
        <div className="confidence-display">
          <div className="confidence-indicator">
            <div 
              className="confidence-circle"
              style={{ 
                backgroundColor: getConfidenceColor(confidence),
                color: 'white'
              }}
            >
              {Math.round(confidence * 100)}%
            </div>
            <span className="confidence-label">
              {getConfidenceLabel(confidence)} Confidence
            </span>
          </div>
        </div>
      </div>

      {/* Extracted Data Section */}
      <div className="summary-section">
        <div 
          className="section-header"
          onClick={() => toggleSection('extracted')}
        >
          <h5>
            <span className="section-icon">📊</span>
            Extracted Data
          </h5>
          <span className={`expand-icon ${expandedSections.extracted ? 'expanded' : ''}`}>
            ▼
          </span>
        </div>
        
        {expandedSections.extracted && (
          <div className="section-content">
            {data.filamentUsage && (
              <div className="data-item">
                <div className="data-header">
                  <span className="data-label">Filament Usage</span>
                  <div className="confidence-badge" style={{ backgroundColor: getConfidenceColor(data.filamentUsage.confidence || confidence) }}>
                    {Math.round((data.filamentUsage.confidence || confidence) * 100)}%
                  </div>
                </div>
                <div className="data-value">
                  {formatValue(data.filamentUsage.value, data.filamentUsage.unit)}
                </div>
                {data.filamentUsage.source && (
                  <div className="data-source">Source: {data.filamentUsage.source}</div>
                )}
              </div>
            )}

            {data.printTime && (
              <div className="data-item">
                <div className="data-header">
                  <span className="data-label">Print Time</span>
                  <div className="confidence-badge" style={{ backgroundColor: getConfidenceColor(data.printTime.confidence || confidence) }}>
                    {Math.round((data.printTime.confidence || confidence) * 100)}%
                  </div>
                </div>
                <div className="data-value">
                  {formatTime(data.printTime)}
                </div>
                {data.printTime.source && (
                  <div className="data-source">Source: {data.printTime.source}</div>
                )}
              </div>
            )}

            {data.materialType && (
              <div className="data-item">
                <div className="data-header">
                  <span className="data-label">Material Type</span>
                  <div className="confidence-badge" style={{ backgroundColor: getConfidenceColor(data.materialType.confidence || confidence) }}>
                    {Math.round((data.materialType.confidence || confidence) * 100)}%
                  </div>
                </div>
                <div className="data-value">
                  {data.materialType}
                </div>
              </div>
            )}

            {data.volume && (
              <div className="data-item">
                <div className="data-header">
                  <span className="data-label">Model Volume</span>
                  <div className="confidence-badge" style={{ backgroundColor: getConfidenceColor(data.volume.confidence || confidence) }}>
                    {Math.round((data.volume.confidence || confidence) * 100)}%
                  </div>
                </div>
                <div className="data-value">
                  {formatValue(data.volume, 'cm³')}
                </div>
              </div>
            )}

            {(!data.filamentUsage && !data.printTime && !data.materialType && !data.volume) && (
              <div className="no-data">
                <span className="no-data-icon">ℹ️</span>
                No extractable data found in this file
              </div>
            )}
          </div>
        )}
      </div>

      {/* Slicer Information Section */}
      {data.slicerInfo && (
        <div className="summary-section">
          <div 
            className="section-header"
            onClick={() => toggleSection('slicer')}
          >
            <h5>
              <span className="section-icon">⚙️</span>
              Slicer Information
            </h5>
            <span className={`expand-icon ${expandedSections.slicer ? 'expanded' : ''}`}>
              ▼
            </span>
          </div>
          
          {expandedSections.slicer && (
            <div className="section-content">
              {data.slicerInfo.software && (
                <div className="data-item">
                  <span className="data-label">Software</span>
                  <div className="data-value">
                    {data.slicerInfo.software}
                    {data.slicerInfo.version && ` v${data.slicerInfo.version}`}
                  </div>
                </div>
              )}

              {data.slicerInfo.settings && Object.keys(data.slicerInfo.settings).length > 0 && (
                <div className="settings-grid">
                  {Object.entries(data.slicerInfo.settings).map(([key, value]) => (
                    <div key={key} className="setting-item">
                      <span className="setting-label">{key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}</span>
                      <span className="setting-value">
                        {typeof value === 'number' ? value.toFixed(2) : value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Warnings Section */}
      {warnings && warnings.length > 0 && (
        <div className="summary-section warnings-section">
          <div className="section-header">
            <h5>
              <span className="section-icon">⚠️</span>
              Warnings ({warnings.length})
            </h5>
          </div>
          <div className="section-content">
            {warnings.map((warning, index) => (
              <div key={index} className="warning-item">
                <span className="warning-icon">⚠️</span>
                <span className="warning-text">{warning}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Raw Data Section */}
      <div className="summary-section">
        <div 
          className="section-header"
          onClick={() => toggleSection('raw')}
        >
          <h5>
            <span className="section-icon">🔍</span>
            Raw Parsing Results
          </h5>
          <span className={`expand-icon ${expandedSections.raw ? 'expanded' : ''}`}>
            ▼
          </span>
        </div>
        
        {expandedSections.raw && (
          <div className="section-content">
            <div className="raw-data-container">
              <pre className="raw-data">
                {JSON.stringify(parseResult, null, 2)}
              </pre>
            </div>
            <div className="raw-data-actions">
              <button 
                className="copy-button"
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(parseResult, null, 2));
                }}
              >
                📋 Copy to Clipboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ParsedDataSummary;