import React, { useState, useCallback } from 'react';
import GCodeParser from '../parsers/GCodeParser';
import STLParser from '../parsers/STLParser';
import BGCodeParser from '../parsers/BGCodeParser';
import ValidationUtils from '../parsers/ValidationUtils';

import './FileUploadZone.css';

const FileUploadZone = ({ 
  onFileProcessed, 
  onError, 
  onFileCleared, 
  acceptedTypes = ['.stl', '.gcode', '.bgcode'], 
  selectedSlicer = 'auto' 
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [parseResult, setParseResult] = useState(null);
  const [processingStep, setProcessingStep] = useState('');
  // selectedSlicer is now passed as a prop from parent component
  
  // Initialize validation utilities
  const validator = new ValidationUtils();

  const findBestParser = (parsers, file, slicerHint) => {
    // If user selected a specific slicer, prioritize accordingly
    if (slicerHint !== 'auto') {
      const fileName = file.name.toLowerCase();
      
      // Route based on slicer selection
      switch (slicerHint) {
        case 'prusaslicer':
        case 'cura':
        case 'slic3r':
          // These can use both G-code and BGcode formats
          if (fileName.endsWith('.gcode') || fileName.endsWith('.g')) {
            const gCodeParser = parsers.find(p => p instanceof GCodeParser);
            if (gCodeParser && gCodeParser.canParse(file)) {
              // Set slicer hint on parser if it supports it
              if (gCodeParser.setSlicerHint) {
                gCodeParser.setSlicerHint(slicerHint);
              }
              return gCodeParser;
            }
          } else if (fileName.endsWith('.bgcode') || fileName.endsWith('.3mf')) {
            // PrusaSlicer can also export BGcode files for Bambu printers
            const bgCodeParser = parsers.find(p => p instanceof BGCodeParser);
            if (bgCodeParser && bgCodeParser.canParse(file)) {
              return bgCodeParser;
            }
          }
          break;
          
        case 'bambu':
          // Bambu uses BGcode format
          if (fileName.endsWith('.bgcode') || fileName.endsWith('.3mf')) {
            const bgCodeParser = parsers.find(p => p instanceof BGCodeParser);
            if (bgCodeParser && bgCodeParser.canParse(file)) {
              return bgCodeParser;
            }
          }
          break;
          
        case 'stl':
          // STL files
          if (fileName.endsWith('.stl')) {
            const stlParser = parsers.find(p => p instanceof STLParser);
            if (stlParser && stlParser.canParse(file)) {
              return stlParser;
            }
          }
          break;
      }
    }
    
    // Fall back to automatic detection
    return parsers.find(p => {
      try {
        return p.canParse(file);
      } catch (error) {
        console.warn(`Parser error during file type detection: ${error.message}`);
        return false;
      }
    });
  };

  const validateFile = (file) => {
    // Check if file exists and is valid
    if (!file) {
      return 'No file provided';
    }

    // Validate filename for security
    const filenameValidation = validator.validateFilename(file.name);
    if (!filenameValidation.isValid) {
      return 'Invalid filename';
    }
    if (filenameValidation.warnings.length > 0) {
      console.warn('Filename warnings:', filenameValidation.warnings);
    }

    // Check file size (reasonable limits)
    const maxSize = 100 * 1024 * 1024; // 100MB limit
    if (file.size === 0) {
      return 'File is empty';
    }
    if (file.size > maxSize) {
      return `File too large. Maximum size: ${Math.round(maxSize / (1024 * 1024))}MB`;
    }

    // Check file type
    const fileName = file.name.toLowerCase();
    const isValidType = acceptedTypes.some(type => 
      fileName.endsWith(type.replace('.', ''))
    );
    
    if (!isValidType) {
      return `Unsupported file type "${getFileExtension(file.name)}". Accepted types: ${acceptedTypes.join(', ')}`;
    }

    // Additional security checks
    const suspiciousExtensions = ['.exe', '.bat', '.cmd', '.scr', '.com', '.pif', '.js', '.vbs', '.jar'];
    const actualExtension = getFileExtension(file.name).toLowerCase();
    if (suspiciousExtensions.includes(actualExtension)) {
      return 'File type not allowed for security reasons';
    }

    return null;
  };

  const getFileExtension = (filename) => {
    const lastDot = filename.lastIndexOf('.');
    return lastDot >= 0 ? filename.substring(lastDot) : '';
  };

  const processFile = async (file) => {
    const validationError = validateFile(file);
    if (validationError) {
      onError(validationError);
      return;
    }

    setIsProcessing(true);
    setUploadedFile(file);
    setParseResult(null);
    setProcessingStep('Initializing...');

    try {
      // Initialize parsers with error handling
      const parsers = [
        new GCodeParser(),
        new STLParser(),
        new BGCodeParser()
      ];

      // Find appropriate parser based on slicer selection
      setProcessingStep('Detecting file type...');
      const parser = findBestParser(parsers, file, selectedSlicer);
      console.log('🔧 Selected parser:', parser?.constructor?.name, 'for file:', file.name, 'with slicer:', selectedSlicer);
      
      if (!parser) {
        const fileType = getFileType(file.name);
        const supportedTypes = acceptedTypes.join(', ');
        throw new Error(
          `No parser available for file type "${fileType}". ` +
          `Supported types: ${supportedTypes}. ` +
          `Please ensure your file is a valid ${supportedTypes} file.`
        );
      }

      // Parse the file with timeout protection
      setProcessingStep('Parsing file content...');
      
      // Pass slicer hint to parser as options
      const parseOptions = selectedSlicer !== 'auto' ? { slicerHint: selectedSlicer } : {};
      console.log('FileUploadZone: selectedSlicer =', selectedSlicer, 'parseOptions =', parseOptions);
      
      const parsePromise = parser.parse(file, parseOptions);
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('File parsing timed out after 30 seconds')), 30000)
      );
      
      const result = await Promise.race([parsePromise, timeoutPromise]);
      
      if (!result || typeof result !== 'object') {
        throw new Error('Parser returned invalid result');
      }

      if (!result.success) {
        const errorMessage = result.errors && result.errors.length > 0 
          ? result.errors.join(', ')
          : 'Unknown parsing error occurred';
        
        // Provide fallback option for parsing failures
        const fallbackMessage = `${errorMessage}. You can still enter values manually in the form below.`;
        onError(fallbackMessage);
        
        // Still show partial results if available
        if (result.data && Object.keys(result.data).some(key => result.data[key] !== null)) {
          setParseResult({
            ...result,
            success: true,
            warnings: [...(result.warnings || []), 'Partial data extracted due to parsing errors']
          });
        }
        return;
      }

      // Validate and sanitize parsed data
      setProcessingStep('Validating extracted data...');
      const fileType = getFileType(file.name);
      const validationResult = validator.validateAndSanitize(result.data, fileType);
      
      if (!validationResult.isValid) {
        result.errors = [...(result.errors || []), ...validationResult.errors];
        result.success = false;
        throw new Error(`Data validation failed: ${validationResult.errors.join(', ')}`);
      }

      // Add validation warnings
      if (validationResult.warnings.length > 0) {
        result.warnings = [...(result.warnings || []), ...validationResult.warnings];
      }

      // Report security issues if any
      if (validationResult.securityIssues.length > 0) {
        result.warnings = [...(result.warnings || []), ...validationResult.securityIssues.map(issue => `Security: ${issue}`)];
      }

      // Use sanitized data
      result.data = validationResult.sanitizedData;

      // Create enhanced parsed data
      const parsedData = {
        filename: file.name,
        fileType: getFileType(file.name),
        size: file.size,
        uploadedAt: new Date(),
        parseResult: result,
        confidence: result.confidence || 0
      };

      setParseResult(result);
      setProcessingStep('Complete');
      onFileProcessed(parsedData);
      
    } catch (error) {
      console.error('File processing error:', error);
      
      // Provide user-friendly error messages
      let userMessage = error.message;
      
      if (error.message.includes('timed out')) {
        userMessage = 'File processing timed out. The file may be too large or corrupted. Please try a smaller file or check if the file is valid.';
      } else if (error.message.includes('Failed to read file')) {
        userMessage = 'Unable to read the file. The file may be corrupted or in use by another application.';
      } else if (error.message.includes('No parser available')) {
        userMessage = error.message; // Already user-friendly
      } else if (error.message.includes('Data validation failed')) {
        userMessage = error.message; // Already user-friendly
      } else {
        userMessage = `Failed to process file: ${error.message}. Please check that your file is valid and try again.`;
      }
      
      onError(userMessage);
      setParseResult(null);
    } finally {
      setIsProcessing(false);
      setProcessingStep('');
    }
  };



  const getFileType = (filename) => {
    const name = filename.toLowerCase();
    if (name.endsWith('.stl')) return 'stl';
    if (name.endsWith('.gcode')) return 'gcode';
    if (name.endsWith('.bgcode')) return 'bgcode';
    return 'unknown';
  };

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(false);
    
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      processFile(files[0]); // Process only the first file
    }
  }, []);

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
      processFile(files[0]);
    }
  };

  const clearFile = () => {
    setUploadedFile(null);
    setIsProcessing(false);
    setParseResult(null);
    setProcessingStep('');
    // selectedSlicer is managed by parent component, no need to reset
    if (onFileCleared) {
      onFileCleared();
    }
  };



  return (
    <div className="file-upload-zone">
      <div
        className={`upload-area ${isDragOver ? 'drag-over' : ''} ${isProcessing ? 'processing' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isProcessing ? (
          <div className="processing-state">
            <div className="spinner"></div>
            <p>Processing {uploadedFile?.name}...</p>
            {processingStep && <p className="processing-step">{processingStep}</p>}
          </div>
        ) : uploadedFile ? (
          <div className="uploaded-state">
            <div className="file-info">
              <span className="file-icon">📄</span>
              <div className="file-details">
                <p className="file-name">{uploadedFile.name}</p>
                <p className="file-size">{(uploadedFile.size / 1024).toFixed(1)} KB</p>
                {parseResult && (
                  <div className="parse-results">
                    <div className="confidence-indicator">
                      <span className="confidence-label">Confidence:</span>
                      <div className="confidence-bar">
                        <div 
                          className="confidence-fill" 
                          style={{ width: `${(parseResult.confidence * 100)}%` }}
                        ></div>
                      </div>
                      <span className="confidence-value">{Math.round(parseResult.confidence * 100)}%</span>
                    </div>
                    {parseResult.data && (
                      <div className="extracted-data">
                        {parseResult.data.filamentUsage && (
                          <div className="data-item">
                            <span className="data-label">Filament:</span>
                            <span className="data-value">
                              {parseResult.data.filamentUsage.value} {parseResult.data.filamentUsage.unit}
                            </span>
                          </div>
                        )}
                        {parseResult.data.printTime && (
                          <div className="data-item">
                            <span className="data-label">Time:</span>
                            <span className="data-value">
                              {parseResult.data.printTime.hours}h {parseResult.data.printTime.minutes}m
                            </span>
                          </div>
                        )}
                        {parseResult.data.materialType && (
                          <div className="data-item">
                            <span className="data-label">Material:</span>
                            <span className="data-value">{parseResult.data.materialType}</span>
                          </div>
                        )}
                        {parseResult.data.slicerInfo?.software && (
                          <div className="data-item">
                            <span className="data-label">Slicer:</span>
                            <span className="data-value">
                              {parseResult.data.slicerInfo.software}
                              {parseResult.data.slicerInfo.version && ` v${parseResult.data.slicerInfo.version}`}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                    {parseResult.warnings && parseResult.warnings.length > 0 && (
                      <div className="parse-warnings">
                        {parseResult.warnings.slice(0, 2).map((warning, index) => (
                          <p key={index} className="warning-text">⚠️ {warning}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            <button className="clear-button" onClick={clearFile}>
              ✕
            </button>
          </div>
        ) : (
          <div className="empty-state">
            <div className="upload-icon">📁</div>
            <p className="upload-text">
              Drag & drop your 3D files here
            </p>
            <p className="upload-subtext">
              or <label className="file-input-label">
                browse files
                <input
                  type="file"
                  accept={acceptedTypes.join(',')}
                  onChange={handleFileSelect}
                  style={{ display: 'none' }}
                />
              </label>
            </p>
            <p className="supported-formats">
              Supports: {acceptedTypes.join(', ')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default FileUploadZone;