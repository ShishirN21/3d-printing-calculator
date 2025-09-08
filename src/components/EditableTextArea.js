import React, { useState, useRef, useEffect } from 'react';
import './EditableTextArea.css';

const EditableTextArea = ({ 
  value, 
  originalValue, 
  onSave, 
  placeholder = '', 
  className = '',
  disabled = false,
  required = false,
  maxLength = 500,
  minRows = 3,
  maxRows = 8
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value || '');
  const [hasChanges, setHasChanges] = useState(false);
  const [error, setError] = useState('');
  const textareaRef = useRef(null);

  // Update editValue when value prop changes
  useEffect(() => {
    setEditValue(value || '');
    setHasChanges(value !== originalValue && value !== '');
  }, [value, originalValue]);

  // Focus and auto-resize when entering edit mode
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
      autoResize();
    }
  }, [isEditing]);

  const autoResize = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    // Reset height to auto to get the correct scrollHeight
    textarea.style.height = 'auto';
    
    // Calculate the number of lines
    const lineHeight = parseInt(window.getComputedStyle(textarea).lineHeight);
    const lines = Math.ceil(textarea.scrollHeight / lineHeight);
    
    // Constrain between minRows and maxRows
    const constrainedLines = Math.max(minRows, Math.min(maxRows, lines));
    
    // Set the height
    textarea.style.height = `${constrainedLines * lineHeight}px`;
  };

  const validateInput = (inputValue) => {
    if (required && !inputValue.trim()) {
      return 'This field is required';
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
    if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
    // Allow Ctrl+Enter or Cmd+Enter to save
    else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  };

  const handleChange = (e) => {
    setEditValue(e.target.value);
    autoResize();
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
  const characterCount = editValue.length;

  if (isEditing) {
    return (
      <div className={`editable-textarea editing ${className}`}>
        <textarea
          ref={textareaRef}
          value={editValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          className="editable-textarea-input"
          maxLength={maxLength}
          placeholder={placeholder}
        />
        {maxLength && (
          <div className="character-count">
            <span className={characterCount > maxLength * 0.9 ? 'warning' : ''}>
              {characterCount}/{maxLength}
            </span>
          </div>
        )}
        {error && <div className="field-error">{error}</div>}
        <div className="edit-controls">
          <button 
            type="button" 
            onClick={handleSave}
            className="save-btn"
            title="Save (Ctrl+Enter)"
          >
            ✓ Save
          </button>
          <button 
            type="button" 
            onClick={handleCancel}
            className="cancel-btn"
            title="Cancel (Escape)"
          >
            ✕ Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className={`editable-textarea ${hasChanges ? 'modified' : ''} ${isEmpty ? 'empty' : ''} ${disabled ? 'disabled' : ''} ${className}`}
      onClick={handleStartEdit}
      title={disabled ? '' : 'Click to edit'}
    >
      <div className="textarea-content">
        {isEmpty ? (
          <span className="placeholder-text">{placeholder}</span>
        ) : (
          <pre className="formatted-text">{displayValue}</pre>
        )}
      </div>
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

export default EditableTextArea;