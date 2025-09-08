import React, { useState, useRef, useEffect } from 'react';
import './EditableField.css';

const EditableField = ({ 
  value, 
  originalValue, 
  onSave, 
  type = 'text', 
  placeholder = '', 
  className = '',
  disabled = false,
  required = false,
  maxLength = null
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value || '');
  const [hasChanges, setHasChanges] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  // Update editValue when value prop changes
  useEffect(() => {
    setEditValue(value || '');
    setHasChanges(value !== originalValue && value !== '');
  }, [value, originalValue]);

  // Focus input when entering edit mode
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const validateInput = (inputValue) => {
    if (required && !inputValue.trim()) {
      return 'This field is required';
    }
    
    if (type === 'email' && inputValue.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(inputValue)) {
        return 'Please enter a valid email address';
      }
    }
    
    if (maxLength && inputValue.length > maxLength) {
      return `Maximum ${maxLength} characters allowed`;
    }
    
    return '';
  };

  const handleStartEdit = () => {
    if (disabled) return;
    setIsEditing(true);
    setError('');
  };

  const handleSave = () => {
    const validationError = validateInput(editValue);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setIsEditing(false);
    
    if (editValue !== value) {
      onSave(editValue);
      setHasChanges(editValue !== originalValue && editValue !== '');
    }
  };

  const handleCancel = () => {
    setEditValue(value || '');
    setError('');
    setIsEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
  };

  const handleReset = (e) => {
    e.stopPropagation();
    onSave(originalValue || '');
    setEditValue(originalValue || '');
    setHasChanges(false);
    setError('');
  };

  const displayValue = value || placeholder;
  const isEmpty = !displayValue;

  if (isEditing) {
    return (
      <div className={`editable-field editing ${className}`}>
        <input
          ref={inputRef}
          type={type}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          className="editable-input"
          maxLength={maxLength}
        />
        {error && <div className="field-error">{error}</div>}
        <div className="edit-controls">
          <button 
            type="button" 
            onClick={handleSave}
            className="save-btn"
            title="Save (Enter)"
          >
            ✓
          </button>
          <button 
            type="button" 
            onClick={handleCancel}
            className="cancel-btn"
            title="Cancel (Escape)"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className={`editable-field ${hasChanges ? 'modified' : ''} ${isEmpty ? 'empty' : ''} ${disabled ? 'disabled' : ''} ${className}`}
      onClick={handleStartEdit}
      title={disabled ? '' : 'Click to edit'}
    >
      <span className="field-content">
        {isEmpty ? (
          <span className="placeholder-text">{placeholder}</span>
        ) : (
          displayValue
        )}
      </span>
      {!disabled && (
        <div className="field-controls">
          <span className="edit-icon" title="Click to edit">✏️</span>
          {hasChanges && (
            <button 
              type="button"
              onClick={handleReset}
              className="reset-btn"
              title="Reset to original value"
            >
              ↺
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default EditableField;