import ValidationUtils from './ValidationUtils';

/**
 * STL file parser for calculating 3D model volume and estimating material usage
 * Supports both ASCII and binary STL formats
 */
class STLParser {
  constructor() {
    this.supportedExtensions = ['.stl'];
    this.validator = new ValidationUtils();
    // Default material densities (g/cm³)
    this.materialDensities = {
      pla175: 1.24,
      petg175: 1.27,
      abs175: 1.04,
      tpu175: 1.20,
      wood175: 1.28,
      metal175: 4.0
    };
    this.defaultInfill = 20; // 20% infill as default
    this.defaultDensity = 1.24; // PLA density as default
  }

  /**
   * Check if this parser can handle the given file
   * @param {File} file - The file to check
   * @returns {boolean} - True if this parser can handle the file
   */
  canParse(file) {
    const extension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));
    return this.supportedExtensions.includes(extension);
  }

  /**
   * Parse STL file and extract volume data
   * @param {File} file - The STL file to parse
   * @returns {Promise<Object>} - Parsed file data
   */
  async parse(file) {
    const result = {
      success: true,
      data: {
        filamentUsage: null,
        printTime: null,
        materialType: null,
        slicerInfo: {
          software: null,
          version: null,
          settings: {}
        },
        volume: null
      },
      errors: [],
      warnings: [],
      confidence: 0
    };

    try {
      const arrayBuffer = await this.readFileAsArrayBuffer(file);
      
      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        result.success = false;
        result.errors.push('STL file is empty or unreadable');
        return result;
      }

      // Validate STL file integrity
      const validation = this.validateSTLFile(arrayBuffer);
      if (!validation.isValid) {
        result.errors.push(...validation.errors);
        result.success = false;
        return result;
      }

      // Add any validation warnings
      if (validation.errors && validation.errors.length > 0) {
        result.warnings.push(...validation.errors);
      }

      // Calculate mesh volume with error handling
      let volume;
      try {
        volume = this.calculateVolume(arrayBuffer);
      } catch (error) {
        result.success = false;
        result.errors.push(`Volume calculation failed: ${error.message}`);
        return result;
      }

      if (volume === null || volume === undefined) {
        result.success = false;
        result.errors.push('Failed to calculate volume from STL mesh - file may be corrupted or contain invalid geometry');
        return result;
      }

      if (volume <= 0) {
        result.success = false;
        result.errors.push('Calculated volume is zero or negative - STL file may contain invalid geometry');
        return result;
      }

      if (!isFinite(volume)) {
        result.success = false;
        result.errors.push('Volume calculation resulted in invalid number - STL file may contain degenerate triangles');
        return result;
      }

      result.data.volume = volume;
      
      // Estimate material usage from volume with error handling
      try {
        this.estimateMaterialUsage(volume, result);
      } catch (error) {
        result.warnings.push(`Material estimation failed: ${error.message}`);
      }
      
      // Calculate confidence based on successful volume calculation
      result.confidence = this.calculateConfidence(result.data);

      // Add informational warnings about STL limitations
      result.warnings.push('STL files only provide geometry data. Print settings like infill, layer height, and speeds are estimated using defaults.');
      
      return result;
    } catch (error) {
      result.success = false;
      result.errors.push(`Failed to parse STL file: ${error.message}`);
      result.confidence = 0;
      return result;
    }
  }

  /**
   * Read file content as ArrayBuffer
   * @param {File} file - The file to read
   * @returns {Promise<ArrayBuffer>} - File content as ArrayBuffer
   */
  readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('No file provided'));
        return;
      }

      if (file.size === 0) {
        reject(new Error('STL file is empty'));
        return;
      }

      if (file.size > 100 * 1024 * 1024) { // 100MB limit for STL files
        reject(new Error('STL file too large (max 100MB)'));
        return;
      }

      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const buffer = e.target.result;
          if (!buffer || buffer.byteLength === 0) {
            reject(new Error('File appears to be empty'));
            return;
          }
          resolve(buffer);
        } catch (error) {
          reject(new Error(`Failed to process file content: ${error.message}`));
        }
      };
      
      reader.onerror = () => {
        reject(new Error('Failed to read file - file may be corrupted or in use'));
      };
      
      reader.onabort = () => {
        reject(new Error('File reading was aborted'));
      };

      try {
        reader.readAsArrayBuffer(file);
      } catch (error) {
        reject(new Error(`Failed to start reading file: ${error.message}`));
      }
    });
  }

  /**
   * Validate STL file integrity
   * @param {ArrayBuffer} buffer - STL file buffer
   * @returns {Object} - Validation result
   */
  validateSTLFile(buffer) {
    const result = {
      isValid: true,
      errors: [],
      format: null
    };

    if (buffer.byteLength < 80) {
      result.isValid = false;
      result.errors.push('File too small to be a valid STL file');
      return result;
    }

    // Check if it's binary STL
    const view = new DataView(buffer);
    const header = new Uint8Array(buffer, 0, 80);
    const headerText = this.decodeText(header);
    
    // Try to detect if this looks like text content (ASCII STL)
    const isLikelyText = this.isLikelyTextContent(new Uint8Array(buffer, 0, Math.min(200, buffer.byteLength)));
    
    if (isLikelyText) {
      // Likely ASCII STL
      result.format = 'ascii';
      return this.validateASCIISTL(buffer);
    } else {
      // Binary STL
      result.format = 'binary';
      if (buffer.byteLength >= 84) {
        const triangleCount = view.getUint32(80, true);
        return this.validateBinarySTL(buffer, triangleCount);
      } else {
        result.isValid = false;
        result.errors.push('Binary STL file too small to contain triangle count');
        return result;
      }
    }
  }

  /**
   * Validate binary STL format
   * @param {ArrayBuffer} buffer - STL file buffer
   * @param {number} triangleCount - Number of triangles from header
   * @returns {Object} - Validation result
   */
  validateBinarySTL(buffer, triangleCount) {
    const result = {
      isValid: true,
      errors: [],
      format: 'binary'
    };

    // Check file size matches expected size
    const expectedSize = 80 + 4 + (triangleCount * 50);
    if (buffer.byteLength !== expectedSize) {
      result.isValid = false;
      result.errors.push(`Binary STL file size mismatch. Expected ${expectedSize} bytes, got ${buffer.byteLength} bytes`);
      return result;
    }

    // Basic sanity check on triangle count
    if (triangleCount === 0) {
      result.isValid = false;
      result.errors.push('STL file contains no triangles');
    } else if (triangleCount > 10000000) { // 10M triangles seems excessive
      result.errors.push('STL file contains an unusually large number of triangles, processing may be slow');
    }

    return result;
  }

  /**
   * Validate ASCII STL format
   * @param {ArrayBuffer} buffer - STL file buffer
   * @returns {Object} - Validation result
   */
  validateASCIISTL(buffer) {
    const result = {
      isValid: true,
      errors: [],
      format: 'ascii'
    };

    try {
      const text = this.decodeText(new Uint8Array(buffer));
      const lines = text.split('\n').map(line => line.trim().toLowerCase());
      
      // Check for required STL structure
      if (!lines[0].startsWith('solid')) {
        result.isValid = false;
        result.errors.push('ASCII STL file must start with "solid"');
        return result;
      }

      const lastLine = lines[lines.length - 1] || lines[lines.length - 2]; // Handle empty last line
      if (!lastLine.startsWith('endsolid')) {
        result.isValid = false;
        result.errors.push('ASCII STL file must end with "endsolid"');
        return result;
      }

      // Count facets to ensure file structure is valid
      let facetCount = 0;
      let inFacet = false;
      let vertexCount = 0;

      for (const line of lines) {
        if (line.startsWith('facet normal')) {
          if (inFacet) {
            result.isValid = false;
            result.errors.push('Invalid STL structure: nested facets');
            return result;
          }
          inFacet = true;
          vertexCount = 0;
        } else if (line.startsWith('endfacet')) {
          if (!inFacet) {
            result.isValid = false;
            result.errors.push('Invalid STL structure: endfacet without facet');
            return result;
          }
          if (vertexCount !== 3) {
            result.isValid = false;
            result.errors.push(`Invalid STL structure: facet must have exactly 3 vertices, found ${vertexCount}`);
            return result;
          }
          inFacet = false;
          facetCount++;
        } else if (line.startsWith('vertex')) {
          if (!inFacet) {
            result.isValid = false;
            result.errors.push('Invalid STL structure: vertex outside facet');
            return result;
          }
          vertexCount++;
        }
      }

      if (facetCount === 0) {
        result.isValid = false;
        result.errors.push('STL file contains no facets');
      }

    } catch (error) {
      result.isValid = false;
      result.errors.push('Failed to parse ASCII STL file: invalid UTF-8 encoding');
    }

    return result;
  }

  /**
   * Calculate mesh volume using triangle integration
   * @param {ArrayBuffer} buffer - STL file buffer
   * @returns {number|null} - Volume in cubic millimeters or null if calculation fails
   */
  calculateVolume(buffer) {
    try {
      // Determine format and parse accordingly
      const view = new DataView(buffer);
      const header = new Uint8Array(buffer, 0, Math.min(80, buffer.byteLength));
      const headerText = this.decodeText(header);
      
      // Try to detect if this looks like text content (ASCII STL)
      const isLikelyText = this.isLikelyTextContent(new Uint8Array(buffer, 0, Math.min(200, buffer.byteLength)));
      
      if (isLikelyText) {
        // ASCII STL
        return this.calculateVolumeASCII(buffer);
      } else {
        // Binary STL
        if (buffer.byteLength >= 84) {
          return this.calculateVolumeBinary(buffer);
        } else {
          return null; // File too small
        }
      }
    } catch (error) {
      console.error('Volume calculation error:', error);
      return null;
    }
  }

  /**
   * Calculate volume from binary STL using signed volume of tetrahedra
   * @param {ArrayBuffer} buffer - Binary STL buffer
   * @returns {number} - Volume in cubic millimeters
   */
  calculateVolumeBinary(buffer) {
    const view = new DataView(buffer);
    const triangleCount = view.getUint32(80, true);
    let volume = 0;
    
    // Process each triangle
    for (let i = 0; i < triangleCount; i++) {
      const offset = 84 + (i * 50); // 80 byte header + 4 byte count + i * 50 bytes per triangle
      
      // Skip normal vector (12 bytes)
      const normalOffset = offset;
      
      // Read vertices (3 vertices * 3 coordinates * 4 bytes each = 36 bytes)
      const v1 = {
        x: view.getFloat32(offset + 12, true),
        y: view.getFloat32(offset + 16, true),
        z: view.getFloat32(offset + 20, true)
      };
      
      const v2 = {
        x: view.getFloat32(offset + 24, true),
        y: view.getFloat32(offset + 28, true),
        z: view.getFloat32(offset + 32, true)
      };
      
      const v3 = {
        x: view.getFloat32(offset + 36, true),
        y: view.getFloat32(offset + 40, true),
        z: view.getFloat32(offset + 44, true)
      };
      
      // Calculate signed volume of tetrahedron formed by origin and triangle
      // Volume = (1/6) * dot(v1, cross(v2, v3))
      const cross = this.crossProduct(v2, v3);
      const signedVolume = this.dotProduct(v1, cross) / 6.0;
      volume += signedVolume;
    }
    
    return Math.abs(volume); // Return absolute volume
  }

  /**
   * Calculate volume from ASCII STL
   * @param {ArrayBuffer} buffer - ASCII STL buffer
   * @returns {number} - Volume in cubic millimeters
   */
  calculateVolumeASCII(buffer) {
    const text = this.decodeText(new Uint8Array(buffer));
    const lines = text.split('\n').map(line => line.trim());
    
    let volume = 0;
    let currentVertices = [];
    
    for (const line of lines) {
      const lowerLine = line.toLowerCase();
      
      if (lowerLine.startsWith('vertex')) {
        const coords = line.split(/\s+/).slice(1); // Skip "vertex" keyword
        if (coords.length >= 3) {
          const x = this.validator.sanitizeNumber(coords[0]);
          const y = this.validator.sanitizeNumber(coords[1]);
          const z = this.validator.sanitizeNumber(coords[2]);
          
          // Validate coordinates are finite numbers within reasonable bounds
          if (x !== null && y !== null && z !== null && 
              isFinite(x) && isFinite(y) && isFinite(z) &&
              Math.abs(x) < 1000000 && Math.abs(y) < 1000000 && Math.abs(z) < 1000000) {
            currentVertices.push({ x, y, z });
          }
        }
      } else if (lowerLine.startsWith('endfacet')) {
        // Process completed triangle
        if (currentVertices.length === 3) {
          const [v1, v2, v3] = currentVertices;
          
          // Calculate signed volume of tetrahedron
          const cross = this.crossProduct(v2, v3);
          const signedVolume = this.dotProduct(v1, cross) / 6.0;
          volume += signedVolume;
        }
        
        currentVertices = []; // Reset for next triangle
      }
    }
    
    return Math.abs(volume); // Return absolute volume
  }

  /**
   * Calculate cross product of two 3D vectors
   * @param {Object} a - First vector {x, y, z}
   * @param {Object} b - Second vector {x, y, z}
   * @returns {Object} - Cross product vector {x, y, z}
   */
  crossProduct(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }

  /**
   * Calculate dot product of two 3D vectors
   * @param {Object} a - First vector {x, y, z}
   * @param {Object} b - Second vector {x, y, z}
   * @returns {number} - Dot product
   */
  dotProduct(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  /**
   * Estimate material usage from volume with configurable parameters
   * @param {number} volume - Volume in cubic millimeters
   * @param {Object} result - Result object to populate
   * @param {Object} options - Optional parameters
   * @param {number} options.infillPercentage - Infill percentage (default: 20)
   * @param {string} options.materialType - Material type key (default: 'pla175')
   * @param {number} options.customDensity - Custom density override (g/cm³)
   */
  estimateMaterialUsage(volume, result, options = {}) {
    // Convert volume from mm³ to cm³
    const volumeCm3 = volume / 1000;
    
    // Get parameters with defaults
    const infillPercentage = options.infillPercentage || this.defaultInfill;
    const materialType = options.materialType || 'pla175';
    const density = options.customDensity || this.materialDensities[materialType] || this.defaultDensity;
    
    // Apply infill percentage to get solid volume
    const solidVolume = volumeCm3 * (infillPercentage / 100);
    
    // Calculate weight using material density
    const weightGrams = solidVolume * density;
    
    // Store the estimated material usage
    result.data.filamentUsage = {
      value: Math.round(weightGrams * 100) / 100, // Round to 2 decimal places
      unit: 'grams'
    };
    
    // Set material type if provided
    if (options.materialType) {
      result.data.materialType = materialType;
    }
    
    // Store additional volume information in slicer settings
    result.data.slicerInfo.settings = {
      modelVolume: Math.round(volumeCm3 * 100) / 100, // Volume in cm³
      infillPercentage: infillPercentage,
      materialType: materialType,
      materialDensity: density,
      estimatedWeight: Math.round(weightGrams * 100) / 100,
      solidVolume: Math.round(solidVolume * 100) / 100 // Solid volume after infill
    };
    
    // Add informative warnings about assumptions
    const materialName = this.getMaterialDisplayName(materialType);
    result.warnings.push(`Volume-based estimate assumes ${infillPercentage}% infill and ${materialName} density (${density} g/cm³)`);
    result.warnings.push('For more accurate estimates, use G-code files from your slicer with actual print settings');
    
    // Add suggestion for different infill percentages
    if (infillPercentage === this.defaultInfill) {
      result.warnings.push('Infill percentage can significantly affect material usage. Common values: 10-15% (draft), 20% (standard), 50-100% (strong parts)');
    }
  }

  /**
   * Get display name for material type
   * @param {string} materialType - Material type key
   * @returns {string} - Display name
   */
  getMaterialDisplayName(materialType) {
    const displayNames = {
      'pla175': 'PLA (1.75mm)',
      'petg175': 'PETG (1.75mm)',
      'abs175': 'ABS (1.75mm)',
      'tpu175': 'TPU (1.75mm)',
      'wood175': 'Wood-filled PLA',
      'metal175': 'Metal-filled PLA'
    };
    return displayNames[materialType] || materialType;
  }

  /**
   * Calculate material usage for different infill percentages
   * @param {number} volume - Volume in cubic millimeters
   * @param {string} materialType - Material type key
   * @returns {Array} - Array of usage estimates for different infill percentages
   */
  calculateInfillVariations(volume, materialType = 'pla175') {
    const infillOptions = [10, 15, 20, 25, 50, 75, 100];
    const density = this.materialDensities[materialType] || this.defaultDensity;
    const volumeCm3 = volume / 1000;
    
    return infillOptions.map(infill => {
      const solidVolume = volumeCm3 * (infill / 100);
      const weight = solidVolume * density;
      
      return {
        infillPercentage: infill,
        weight: Math.round(weight * 100) / 100,
        description: this.getInfillDescription(infill)
      };
    });
  }

  /**
   * Get description for infill percentage
   * @param {number} infill - Infill percentage
   * @returns {string} - Description
   */
  getInfillDescription(infill) {
    if (infill <= 15) return 'Draft quality, lightweight';
    if (infill <= 25) return 'Standard quality, good strength';
    if (infill <= 50) return 'High quality, strong';
    if (infill < 100) return 'Very strong, heavy';
    return 'Solid, maximum strength';
  }

  /**
   * Check if content looks like text (for ASCII STL detection)
   * @param {Uint8Array} bytes - Bytes to check
   * @returns {boolean} - True if content looks like text
   */
  isLikelyTextContent(bytes) {
    let textChars = 0;
    let totalChars = 0;
    
    for (let i = 0; i < bytes.length && i < 200; i++) {
      const byte = bytes[i];
      totalChars++;
      
      // Count printable ASCII characters, newlines, and tabs
      if ((byte >= 32 && byte <= 126) || byte === 10 || byte === 13 || byte === 9) {
        textChars++;
      }
    }
    
    // If more than 80% of characters are text-like, consider it text
    return totalChars > 0 && (textChars / totalChars) > 0.8;
  }

  /**
   * Decode text from Uint8Array, compatible with both browser and Node.js environments
   * @param {Uint8Array} bytes - Bytes to decode
   * @returns {string} - Decoded text
   */
  decodeText(bytes) {
    // Try to use TextDecoder if available (browser environment)
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
    
    // Fallback for Node.js/Jest environment
    let result = '';
    for (let i = 0; i < bytes.length; i++) {
      const byte = bytes[i];
      if (byte === 0) break; // Stop at null terminator
      if (byte < 128) {
        result += String.fromCharCode(byte);
      } else {
        // Simple UTF-8 handling for ASCII-like content
        result += '?'; // Replace non-ASCII with placeholder
      }
    }
    return result;
  }

  /**
   * Encode text to Uint8Array, compatible with both browser and Node.js environments
   * @param {string} text - Text to encode
   * @returns {Uint8Array} - Encoded bytes
   */
  encodeText(text) {
    // Try to use TextEncoder if available (browser environment)
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text);
    }
    
    // Fallback for Node.js/Jest environment
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
      bytes[i] = text.charCodeAt(i) & 0xFF; // Keep only lower 8 bits
    }
    return bytes;
  }

  /**
   * Calculate confidence score based on extracted data
   * @param {Object} data - Extracted data
   * @returns {number} - Confidence score between 0 and 1
   */
  calculateConfidence(data) {
    let score = 0;
    let maxScore = 100;

    // Volume calculation (most important for STL)
    if (data.volume !== null && data.volume > 0) {
      score += 60; // High score for successful volume calculation
    }

    // Material usage estimation
    if (data.filamentUsage) {
      score += 30; // Good score for material estimation
    }

    // Additional settings provide some confidence
    const settingsCount = Object.keys(data.slicerInfo.settings).length;
    score += Math.min(settingsCount * 2, 10); // Up to 10 points for settings

    return score / maxScore;
  }
}

export default STLParser;