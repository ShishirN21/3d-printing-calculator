import React from 'react';
import './SlicerSelector.css';

const SUPPORTED_SLICERS = [
  {
    id: 'auto',
    name: 'Auto-detect',
    description: 'Let the system automatically detect your slicer',
    icon: '🔍',
    fileTypes: ['.gcode', '.stl', '.bgcode', '.3mf']
  },
  {
    id: 'prusaslicer',
    name: 'PrusaSlicer',
    description: 'PrusaSlicer / SuperSlicer G-code files',
    icon: '🟠',
    fileTypes: ['.gcode', '.g']
  },
  {
    id: 'cura',
    name: 'Cura',
    description: 'Ultimaker Cura G-code files',
    icon: '🔵',
    fileTypes: ['.gcode', '.g']
  },
  {
    id: 'bambu',
    name: 'Bambu Studio',
    description: 'Bambu Lab BGcode and 3MF files',
    icon: '🟢',
    fileTypes: ['.bgcode', '.3mf']
  },
  {
    id: 'slic3r',
    name: 'Slic3r',
    description: 'Original Slic3r G-code files',
    icon: '🟡',
    fileTypes: ['.gcode', '.g']
  },
  {
    id: 'stl',
    name: 'STL Model',
    description: 'Raw 3D model files (volume estimation only)',
    icon: '📐',
    fileTypes: ['.stl']
  }
];

const SlicerSelector = ({ 
  selectedSlicer = 'auto', 
  onSlicerChange, 
  disabled = false,
  showDescription = true 
}) => {
  const handleSlicerSelect = (slicerId) => {
    console.log('🎯 SlicerSelector: User clicked on:', slicerId);
    if (!disabled && onSlicerChange) {
      console.log('🔄 SlicerSelector: Calling onSlicerChange with:', slicerId);
      onSlicerChange(slicerId);
    } else {
      console.log('❌ SlicerSelector: Not calling onSlicerChange - disabled:', disabled, 'onSlicerChange:', !!onSlicerChange);
    }
  };

  const selectedSlicerInfo = SUPPORTED_SLICERS.find(s => s.id === selectedSlicer);

  return (
    <div className="slicer-selector">
      <div className="slicer-selector-header">
        <h4>Slicer Software</h4>
        <p className="slicer-help-text">
          Select your slicer software to improve parsing accuracy
        </p>
      </div>

      <div className="slicer-options">
        {SUPPORTED_SLICERS.map((slicer) => (
          <div
            key={slicer.id}
            className={`slicer-option ${selectedSlicer === slicer.id ? 'selected' : ''} ${disabled ? 'disabled' : ''}`}
            onClick={() => handleSlicerSelect(slicer.id)}
            role="button"
            tabIndex={disabled ? -1 : 0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
                e.preventDefault();
                handleSlicerSelect(slicer.id);
              }
            }}
          >
            <div className="slicer-icon">{slicer.icon}</div>
            <div className="slicer-info">
              <div className="slicer-name">{slicer.name}</div>
              {showDescription && (
                <div className="slicer-description">{slicer.description}</div>
              )}
              <div className="slicer-file-types">
                {slicer.fileTypes.join(', ')}
              </div>
            </div>
            {selectedSlicer === slicer.id && (
              <div className="slicer-selected-indicator">✓</div>
            )}
          </div>
        ))}
      </div>

      {selectedSlicerInfo && selectedSlicer !== 'auto' && (
        <div className="slicer-selection-info">
          <div className="info-icon">ℹ️</div>
          <div className="info-text">
            <strong>{selectedSlicerInfo.name}</strong> selected. 
            The parser will prioritize {selectedSlicerInfo.name}-specific patterns 
            when extracting data from your files.
          </div>
        </div>
      )}

      {selectedSlicer === 'auto' && (
        <div className="slicer-selection-info auto-detect">
          <div className="info-icon">🔍</div>
          <div className="info-text">
            <strong>Auto-detection</strong> enabled. The system will analyze your file 
            and automatically determine the best parsing approach.
          </div>
        </div>
      )}
    </div>
  );
};

export default SlicerSelector;
export { SUPPORTED_SLICERS };