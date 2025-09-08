import ValidationUtils from './ValidationUtils';

/**
 * BGcode file parser for extracting Bambu Lab slicer data
 * Handles compressed BGcode format and embedded JSON configuration
 */
class BGCodeParser {
  constructor() {
    this.supportedExtensions = ['.bgcode', '.3mf'];
    this.validator = new ValidationUtils();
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
   * Parse BGcode file and extract relevant data
   * @param {File} file - The BGcode file to parse
   * @param {Object} options - Parse options including slicer hint
   * @returns {Promise<Object>} - Parsed file data
   */
  async parse(file, options = {}) {
    // Debug logging
    console.log('BGCodeParser.parse called with options:', options);
    console.log('🎯 Slicer hint received:', options.slicerHint);
    
    // Determine expected slicer based on hint
    const expectedSlicer = this.getExpectedSlicerFromHint(options.slicerHint);
    console.log('🏷️ Expected slicer set to:', expectedSlicer);
    
    const result = {
      success: true,
      data: {
        filamentUsage: null,
        printTime: null,
        materialType: null,
        slicerInfo: {
          software: expectedSlicer,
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
        result.errors.push('BGcode file is empty or unreadable');
        return result;
      }

      // Basic BGcode file validation
      const validation = this.validateBGCodeFile(arrayBuffer);
      if (!validation.isValid) {
        result.errors.push(...validation.errors);
        result.success = false;
        return result;
      }

      if (validation.warnings && validation.warnings.length > 0) {
        result.warnings.push(...validation.warnings);
      }

      // Parse BGcode file structure and metadata with error handling
      let metadata;
      try {
        metadata = await this.extractMetadata(arrayBuffer, options.slicerHint);
      } catch (error) {
        result.success = false;
        result.errors.push(`Metadata extraction failed: ${error.message}`);
        return result;
      }

      if (!metadata || Object.keys(metadata).length === 0) {
        result.success = false;
        result.errors.push('No metadata could be extracted from BGcode file. File may be corrupted or use an unsupported format.');
        return result;
      }

      // Extract slicer-specific data with error handling
      try {
        this.extractSlicerData(metadata, result, options.slicerHint);
      } catch (error) {
        result.warnings.push(`Data extraction failed: ${error.message}`);
      }
      
      // Calculate confidence based on extracted data
      result.confidence = this.calculateConfidence(result.data);

      // Check if we extracted any useful data
      const hasUsefulData = result.data.filamentUsage || result.data.printTime || 
                           result.data.materialType || Object.keys(result.data.slicerInfo.settings).length > 0;

      if (!hasUsefulData) {
        result.warnings.push('No useful print data could be extracted from this BGcode file. It may be from an unsupported version or missing metadata.');
      }
      
      return result;
    } catch (error) {
      result.success = false;
      result.errors.push(`Failed to parse BGcode file: ${error.message}`);
      result.confidence = 0;
      return result;
    }
  }

  /**
   * Validate BGcode file structure
   * @param {ArrayBuffer} buffer - BGcode file buffer
   * @returns {Object} - Validation result
   */
  validateBGCodeFile(buffer) {
    const result = {
      isValid: true,
      errors: [],
      warnings: []
    };

    if (buffer.byteLength < 100) {
      result.isValid = false;
      result.errors.push('BGcode file too small to contain valid data');
      return result;
    }

    // Check for common BGcode/3MF signatures or patterns
    const uint8Array = new Uint8Array(buffer);
    const header = uint8Array.slice(0, 100);
    
    // Check for ZIP signature (many BGcode files are ZIP-based)
    const hasZipSignature = header[0] === 0x50 && header[1] === 0x4B;
    
    // Check for text content that might indicate metadata
    const headerText = this.decodeText(header);
    const hasTextContent = /[a-zA-Z]/.test(headerText);
    
    // Check for binary patterns that might indicate compressed data
    const hasBinaryContent = uint8Array.some((byte, index) => 
      index < 50 && (byte < 32 || byte > 126) && byte !== 0
    );

    if (!hasZipSignature && !hasTextContent && !hasBinaryContent) {
      result.isValid = false;
      result.errors.push('File does not appear to be a valid BGcode file');
      return result;
    }

    if (buffer.byteLength > 100 * 1024 * 1024) { // 100MB
      result.warnings.push('BGcode file is very large and may take longer to process');
    }

    return result;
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
        reject(new Error('BGcode file is empty'));
        return;
      }

      if (file.size > 200 * 1024 * 1024) { // 200MB limit for BGcode files
        reject(new Error('BGcode file too large (max 200MB)'));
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
   * Extract metadata from BGcode file structure
   * BGcode files contain embedded JSON configuration and metadata
   * @param {ArrayBuffer} buffer - BGcode file buffer
   * @returns {Promise<Object|null>} - Extracted metadata or null if failed
   */
  async extractMetadata(buffer, slicerHint = null) {
    try {
      // BGcode files are typically compressed archives containing metadata
      // We'll look for JSON configuration data within the file structure
      
      const uint8Array = new Uint8Array(buffer);
      
      // Use slicer-specific extraction if hint is provided
      if (slicerHint && slicerHint !== 'auto') {
        console.log('Using slicer-specific extraction for:', slicerHint);
        const slicerSpecificMetadata = await this.extractSlicerSpecificMetadata(uint8Array, slicerHint);
        if (slicerSpecificMetadata) {
          console.log('Slicer-specific metadata found:', slicerSpecificMetadata);
          return slicerSpecificMetadata;
        } else {
          console.log('No slicer-specific metadata found, falling back to auto-detection');
        }
      }

      // Look for JSON patterns in the file
      const jsonMetadata = this.findJSONMetadata(uint8Array);
      if (jsonMetadata) {
        return jsonMetadata;
      }

      // Try to extract from compressed format
      const compressedMetadata = await this.extractFromCompressed(uint8Array);
      if (compressedMetadata) {
        return compressedMetadata;
      }

      // Look for embedded configuration blocks
      const embeddedConfig = this.findEmbeddedConfig(uint8Array);
      if (embeddedConfig) {
        return embeddedConfig;
      }

      return null;
    } catch (error) {
      console.error('Metadata extraction error:', error);
      return null;
    }
  }

  /**
   * Find JSON metadata within the file buffer
   * @param {Uint8Array} buffer - File buffer
   * @returns {Object|null} - Parsed JSON metadata or null
   */
  findJSONMetadata(buffer) {
    try {
      // Convert buffer to string to search for JSON patterns
      const text = this.decodeText(buffer);
      
      // Look for JSON objects that might contain print settings
      const jsonPatterns = [
        // Look for configuration blocks
        /"print_settings":\s*{[^}]+}/g,
        /"filament_settings":\s*{[^}]+}/g,
        /"printer_settings":\s*{[^}]+}/g,
        /"metadata":\s*{[^}]+}/g,
        
        // Look for complete JSON objects
        /{[^{}]*"filament_used_mm"[^{}]*}/g,
        /{[^{}]*"estimated_printing_time"[^{}]*}/g,
        /{[^{}]*"material_type"[^{}]*}/g,
      ];

      let combinedMetadata = {};

      for (const pattern of jsonPatterns) {
        const matches = text.match(pattern);
        if (matches) {
          for (const match of matches) {
            try {
              // Try to parse as complete JSON
              const parsed = JSON.parse(match);
              combinedMetadata = { ...combinedMetadata, ...parsed };
            } catch (e) {
              // If not complete JSON, try to extract key-value pairs
              const keyValuePairs = this.extractKeyValuePairs(match);
              combinedMetadata = { ...combinedMetadata, ...keyValuePairs };
            }
          }
        }
      }

      // Also look for individual key-value patterns
      const individualPatterns = [
        /"filament_used_mm":\s*"?([^",\s]+)"?/g,
        /"estimated_printing_time":\s*"?([^",\s]+)"?/g,
        /"material_type":\s*"?([^",\s]+)"?/g,
        /"nozzle_temperature":\s*"?([^",\s]+)"?/g,
        /"bed_temperature":\s*"?([^",\s]+)"?/g,
        /"layer_height":\s*"?([^",\s]+)"?/g,
        /"infill_sparse_density":\s*"?([^",\s]+)"?/g,
        /"print_speed":\s*"?([^",\s]+)"?/g,
      ];

      for (const pattern of individualPatterns) {
        let match;
        while ((match = pattern.exec(text)) !== null) {
          const key = pattern.source.match(/"([^"]+)"/)[1];
          combinedMetadata[key] = this.parseValue(match[1]);
        }
      }

      return Object.keys(combinedMetadata).length > 0 ? combinedMetadata : null;
    } catch (error) {
      console.error('JSON metadata extraction error:', error);
      return null;
    }
  }

  /**
   * Extract key-value pairs from partial JSON strings
   * @param {string} jsonString - Partial JSON string
   * @returns {Object} - Extracted key-value pairs
   */
  extractKeyValuePairs(jsonString) {
    const pairs = {};
    
    // Match key-value patterns with both double and single quotes
    const keyValuePattern = /["']([^"']+)["']:\s*["']?([^"',}]+)["']?/g;
    let match;
    
    while ((match = keyValuePattern.exec(jsonString)) !== null) {
      const key = match[1];
      const value = this.parseValue(match[2]);
      pairs[key] = value;
    }
    
    return pairs;
  }

  /**
   * Parse string value to appropriate type
   * @param {string} value - String value to parse
   * @returns {any} - Parsed value
   */
  parseValue(value) {
    // Remove quotes if present
    value = value.replace(/^["']|["']$/g, '');
    
    // Try to parse as number
    if (/^-?\d+\.?\d*$/.test(value)) {
      return parseFloat(value);
    }
    
    // Try to parse as boolean
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
    
    // Return as string
    return value;
  }

  /**
   * Extract metadata from compressed BGcode format
   * @param {Uint8Array} buffer - File buffer
   * @returns {Promise<Object|null>} - Extracted metadata or null
   */
  async extractFromCompressed(buffer) {
    try {
      // BGcode files may use compression (like ZIP or custom format)
      // Look for common compression signatures
      
      // Check for ZIP signature (PK)
      if (buffer[0] === 0x50 && buffer[1] === 0x4B) {
        return await this.extractFromZip(buffer);
      }
      
      // Check for other compression formats or custom BGcode headers
      const header = buffer.slice(0, 16);
      const headerText = this.decodeText(header);
      
      // Look for BGcode-specific headers
      if (headerText.includes('BGCODE') || headerText.includes('BAMBU')) {
        return this.extractFromBGCodeFormat(buffer);
      }
      
      return null;
    } catch (error) {
      console.error('Compressed extraction error:', error);
      return null;
    }
  }

  /**
   * Extract metadata from ZIP-compressed BGcode
   * @param {Uint8Array} buffer - ZIP file buffer
   * @returns {Promise<Object|null>} - Extracted metadata or null
   */
  async extractFromZip(buffer) {
    try {
      // Simple ZIP parsing to find configuration files
      // Look for central directory and file entries
      
      // Find end of central directory record
      let eocdOffset = -1;
      for (let i = buffer.length - 22; i >= 0; i--) {
        if (buffer[i] === 0x50 && buffer[i + 1] === 0x4B && 
            buffer[i + 2] === 0x05 && buffer[i + 3] === 0x06) {
          eocdOffset = i;
          break;
        }
      }
      
      if (eocdOffset === -1) {
        return null; // Not a valid ZIP file
      }
      
      // Read central directory information
      const view = new DataView(buffer.buffer, buffer.byteOffset);
      const centralDirOffset = view.getUint32(eocdOffset + 16, true);
      const centralDirEntries = view.getUint16(eocdOffset + 10, true);
      
      // Look through central directory entries for configuration files
      let currentOffset = centralDirOffset;
      for (let i = 0; i < centralDirEntries; i++) {
        if (currentOffset + 46 > buffer.length) break;
        
        const filenameLength = view.getUint16(currentOffset + 28, true);
        const extraFieldLength = view.getUint16(currentOffset + 30, true);
        const commentLength = view.getUint16(currentOffset + 32, true);
        
        if (currentOffset + 46 + filenameLength > buffer.length) break;
        
        const filename = this.decodeText(buffer.slice(currentOffset + 46, currentOffset + 46 + filenameLength));
        
        // Look for configuration files
        if (filename.includes('.json') || filename.includes('config') || filename.includes('metadata')) {
          const fileOffset = view.getUint32(currentOffset + 42, true);
          const fileData = this.extractZipFile(buffer, fileOffset);
          if (fileData) {
            const metadata = this.parseConfigFile(fileData, filename);
            if (metadata) {
              return metadata;
            }
          }
        }
        
        currentOffset += 46 + filenameLength + extraFieldLength + commentLength;
      }
      
      return null;
    } catch (error) {
      console.error('ZIP extraction error:', error);
      return null;
    }
  }  /**

   * Extract file from ZIP archive
   * @param {Uint8Array} buffer - ZIP buffer
   * @param {number} fileOffset - Offset to file header
   * @returns {Uint8Array|null} - File data or null
   */
  extractZipFile(buffer, fileOffset) {
    try {
      const view = new DataView(buffer.buffer, buffer.byteOffset);
      
      // Check local file header signature
      if (view.getUint32(fileOffset, true) !== 0x04034b50) {
        return null;
      }
      
      const filenameLength = view.getUint16(fileOffset + 26, true);
      const extraFieldLength = view.getUint16(fileOffset + 28, true);
      const compressedSize = view.getUint32(fileOffset + 18, true);
      const compressionMethod = view.getUint16(fileOffset + 8, true);
      
      const dataOffset = fileOffset + 30 + filenameLength + extraFieldLength;
      
      if (dataOffset + compressedSize > buffer.length) {
        return null;
      }
      
      const fileData = buffer.slice(dataOffset, dataOffset + compressedSize);
      
      // Handle uncompressed files (compression method 0)
      if (compressionMethod === 0) {
        return fileData;
      }
      
      // For compressed files, we'd need to implement decompression
      // For now, return null for compressed files
      return null;
    } catch (error) {
      console.error('ZIP file extraction error:', error);
      return null;
    }
  }

  /**
   * Parse configuration file data
   * @param {Uint8Array} fileData - File data
   * @param {string} filename - Filename for context
   * @returns {Object|null} - Parsed configuration or null
   */
  parseConfigFile(fileData, filename) {
    try {
      const text = this.decodeText(fileData);
      
      // Try to parse as JSON
      if (filename.endsWith('.json')) {
        return JSON.parse(text);
      }
      
      // Try to parse as key-value pairs
      const config = {};
      const lines = text.split('\n');
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && !trimmed.startsWith('//')) {
          const equalIndex = trimmed.indexOf('=');
          if (equalIndex > 0) {
            const key = trimmed.substring(0, equalIndex).trim();
            const value = trimmed.substring(equalIndex + 1).trim();
            config[key] = this.parseValue(value);
          }
        }
      }
      
      return Object.keys(config).length > 0 ? config : null;
    } catch (error) {
      console.error('Config file parsing error:', error);
      return null;
    }
  }

  /**
   * Extract metadata from custom BGcode format
   * @param {Uint8Array} buffer - BGcode buffer
   * @returns {Object|null} - Extracted metadata or null
   */
  extractFromBGCodeFormat(buffer) {
    try {
      // Look for metadata blocks in custom BGcode format
      const text = this.decodeText(buffer);
      
      // BGcode files may have metadata in specific sections
      const metadataPatterns = [
        // Look for metadata blocks
        /\[metadata\](.*?)\[\/metadata\]/gs,
        /\[config\](.*?)\[\/config\]/gs,
        /\[settings\](.*?)\[\/settings\]/gs,
        
        // Look for key-value sections
        /filament_used_mm\s*[:=]\s*([^\r\n]+)/gi,
        /estimated_printing_time\s*[:=]\s*([^\r\n]+)/gi,
        /material_type\s*[:=]\s*([^\r\n]+)/gi,
      ];

      const metadata = {};

      for (const pattern of metadataPatterns) {
        const matches = text.match(pattern);
        if (matches) {
          for (const match of matches) {
            // Parse the matched content
            const parsed = this.parseMetadataBlock(match);
            Object.assign(metadata, parsed);
          }
        }
      }

      return Object.keys(metadata).length > 0 ? metadata : null;
    } catch (error) {
      console.error('BGcode format extraction error:', error);
      return null;
    }
  }

  /**
   * Parse metadata block content
   * @param {string} block - Metadata block content
   * @returns {Object} - Parsed metadata
   */
  parseMetadataBlock(block) {
    const metadata = {};
    const lines = block.split('\n');
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('[') && !trimmed.startsWith('#')) {
        // Look for key-value pairs
        const colonIndex = trimmed.indexOf(':');
        const equalIndex = trimmed.indexOf('=');
        const separatorIndex = colonIndex > 0 ? colonIndex : equalIndex;
        
        if (separatorIndex > 0) {
          const key = trimmed.substring(0, separatorIndex).trim();
          const value = trimmed.substring(separatorIndex + 1).trim();
          metadata[key] = this.parseValue(value);
        }
      }
    }
    
    return metadata;
  }

  /**
   * Find embedded configuration blocks in the file
   * @param {Uint8Array} buffer - File buffer
   * @returns {Object|null} - Found configuration or null
   */
  findEmbeddedConfig(buffer) {
    try {
      // Look for embedded configuration in binary data
      // BGcode files might have configuration data at specific offsets
      
      const text = this.decodeText(buffer);
      
      // Look for Bambu Lab specific markers
      const bambuPatterns = [
        /BAMBU_CONFIG_START(.*?)BAMBU_CONFIG_END/gs,
        /PRINT_CONFIG_START(.*?)PRINT_CONFIG_END/gs,
        /FILAMENT_CONFIG_START(.*?)FILAMENT_CONFIG_END/gs,
      ];

      for (const pattern of bambuPatterns) {
        const match = text.match(pattern);
        if (match && match[1]) {
          const configData = this.parseConfigData(match[1]);
          if (configData) {
            return configData;
          }
        }
      }

      return null;
    } catch (error) {
      console.error('Embedded config extraction error:', error);
      return null;
    }
  }

  /**
   * Parse configuration data from embedded blocks
   * @param {string} configText - Configuration text
   * @returns {Object|null} - Parsed configuration or null
   */
  parseConfigData(configText) {
    try {
      // Try JSON first
      if (configText.trim().startsWith('{')) {
        return JSON.parse(configText);
      }
      
      // Parse as key-value pairs
      const config = {};
      const lines = configText.split('\n');
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
          const separatorIndex = Math.max(trimmed.indexOf('='), trimmed.indexOf(':'));
          if (separatorIndex > 0) {
            const key = trimmed.substring(0, separatorIndex).trim();
            const value = trimmed.substring(separatorIndex + 1).trim();
            config[key] = this.parseValue(value);
          }
        }
      }
      
      return Object.keys(config).length > 0 ? config : null;
    } catch (error) {
      console.error('Config data parsing error:', error);
      return null;
    }
  }

  /**
   * Decode text from Uint8Array, handling various encodings
   * @param {Uint8Array} bytes - Bytes to decode
   * @returns {string} - Decoded text
   */
  decodeText(bytes) {
    // Try to use TextDecoder if available (browser environment)
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      } catch (e) {
        // Fallback if UTF-8 decoding fails
      }
    }
    
    // Fallback for Node.js/Jest environment or if TextDecoder fails
    let result = '';
    for (let i = 0; i < bytes.length; i++) {
      const byte = bytes[i];
      if (byte === 0) break; // Stop at null terminator
      if (byte < 128) {
        result += String.fromCharCode(byte);
      } else {
        // Simple handling for non-ASCII bytes
        result += '?'; // Replace with placeholder
      }
    }
    return result;
  }  /*
*
   * Extract Bambu Lab specific data from metadata
   * @param {Object} metadata - Extracted metadata
   * @param {Object} result - Result object to populate
   */
  extractBambuLabData(metadata, result) {
    // Extract filament usage
    this.extractFilamentUsage(metadata, result);
    
    // Extract print time estimates
    this.extractPrintTime(metadata, result);
    
    // Extract material settings and types
    this.extractMaterialSettings(metadata, result);
    
    // Extract additional slicer settings
    this.extractSlicerSettings(metadata, result);
  }

  /**
   * Extract filament usage from BGcode metadata
   * @param {Object} metadata - Metadata object
   * @param {Object} result - Result object to populate
   */
  extractFilamentUsage(metadata, result) {
    // Look for various filament usage keys
    const filamentKeys = [
      'filament_used_mm',
      'filament_used_m',
      'filament_length',
      'total_filament_used',
      'filament_usage',
      'material_used_mm',
      'material_length'
    ];

    const weightKeys = [
      'filament_used_g',
      'filament_weight',
      'material_weight',
      'filament_mass',
      'total_filament_weight'
    ];

    // First check for array of filament usage (multi-material prints)
    const arrayKeys = ['filament_used_mm', 'filament_used_g'];
    for (const key of arrayKeys) {
      if (Array.isArray(metadata[key])) {
        const total = metadata[key].reduce((sum, val) => {
          const num = parseFloat(val);
          return sum + (isNaN(num) ? 0 : num);
        }, 0);
        
        if (total > 0) {
          if (key.includes('_mm')) {
            result.data.filamentUsage = {
              value: Math.round((total / 1000) * 1000) / 1000,
              unit: 'meters'
            };
          } else {
            result.data.filamentUsage = {
              value: Math.round(total * 100) / 100,
              unit: 'grams'
            };
          }
          return;
        }
      }
    }

    // Try to find filament length (preferred)
    for (const key of filamentKeys) {
      if (metadata[key] !== undefined && !Array.isArray(metadata[key])) {
        const value = parseFloat(metadata[key]);
        if (!isNaN(value) && value > 0) {
          // Convert to meters if needed
          let lengthMeters = value;
          if (key.includes('_mm')) {
            lengthMeters = value / 1000; // Convert mm to meters
          }
          
          result.data.filamentUsage = {
            value: Math.round(lengthMeters * 1000) / 1000, // Round to 3 decimal places
            unit: 'meters'
          };
          return; // Use first valid value found
        }
      }
    }

    // If no length found, try weight
    for (const key of weightKeys) {
      if (metadata[key] !== undefined && !Array.isArray(metadata[key])) {
        const value = parseFloat(metadata[key]);
        if (!isNaN(value) && value > 0) {
          result.data.filamentUsage = {
            value: Math.round(value * 100) / 100, // Round to 2 decimal places
            unit: 'grams'
          };
          return; // Use first valid value found
        }
      }
    }
  }

  /**
   * Extract print time estimates from BGcode metadata
   * @param {Object} metadata - Metadata object
   * @param {Object} result - Result object to populate
   */
  extractPrintTime(metadata, result) {
    console.log('🕒 extractPrintTime called with metadata keys:', Object.keys(metadata));
    
    const timeKeys = [
      'estimated_printing_time',
      'print_time',
      'printing_time',
      'total_print_time',
      'estimated_time',
      'duration',
      'print_duration'
    ];

    for (const key of timeKeys) {
      if (metadata[key] !== undefined) {
        const timeValue = metadata[key];
        console.log(`🕒 Found time key "${key}" with value:`, timeValue);
        const parsedTime = this.parseTimeValue(timeValue);
        if (parsedTime) {
          console.log('🕒 Successfully parsed time:', parsedTime);
          result.data.printTime = parsedTime;
          return; // Use first valid time found
        } else {
          console.log('🕒 Failed to parse time value:', timeValue);
        }
      }
    }
    
    console.log('🕒 No valid print time found in metadata');

    // Look for separate hour/minute fields
    if (metadata.print_time_hours !== undefined && metadata.print_time_minutes !== undefined) {
      const hours = parseInt(metadata.print_time_hours);
      const minutes = parseInt(metadata.print_time_minutes);
      if (!isNaN(hours) && !isNaN(minutes)) {
        result.data.printTime = { hours, minutes };
        return;
      }
    }
  }

  /**
   * Parse time value from various formats
   * @param {any} timeValue - Time value to parse
   * @returns {Object|null} - Parsed time object or null
   */
  parseTimeValue(timeValue) {
    if (typeof timeValue === 'number') {
      // Assume seconds
      const totalMinutes = Math.floor(timeValue / 60);
      return {
        hours: Math.floor(totalMinutes / 60),
        minutes: totalMinutes % 60
      };
    }

    if (typeof timeValue === 'string') {
      // Handle various string formats
      const timeStr = timeValue.trim();

      // Format: "1h 23m" or "1h23m"
      let match = timeStr.match(/(\d+)h\s*(\d+)m/i);
      if (match) {
        return {
          hours: parseInt(match[1]),
          minutes: parseInt(match[2])
        };
      }

      // Format: "1:23:45" or "1:23"
      match = timeStr.match(/(\d+):(\d+)(?::(\d+))?/);
      if (match) {
        const result = {
          hours: parseInt(match[1]),
          minutes: parseInt(match[2]),
          seconds: match[3] ? parseInt(match[3]) : 0
        };
        console.log(`🕒 Parsed time "${timeStr}" to:`, result);
        return result;
      }

      // Format: "14m 57s" or "83m"
      match = timeStr.match(/(\d+)m(?:\s*(\d+)s)?/i);
      if (match) {
        const minutes = parseInt(match[1]);
        const seconds = match[2] ? parseInt(match[2]) : 0;
        const totalMinutes = minutes + Math.round(seconds / 60);
        const result = {
          hours: Math.floor(totalMinutes / 60),
          minutes: totalMinutes % 60,
          seconds: seconds % 60
        };
        console.log(`🕒 Parsed time "${timeStr}" to:`, result);
        return result;
      }

      // Format: "5400" (seconds as string)
      if (/^\d+$/.test(timeStr)) {
        const totalSeconds = parseInt(timeStr);
        const totalMinutes = Math.floor(totalSeconds / 60);
        return {
          hours: Math.floor(totalMinutes / 60),
          minutes: totalMinutes % 60
        };
      }
    }

    return null;
  }

  /**
   * Extract material settings and types from BGcode metadata
   * @param {Object} metadata - Metadata object
   * @param {Object} result - Result object to populate
   */
  extractMaterialSettings(metadata, result) {
    // Extract material type
    const materialKeys = [
      'material_type',
      'filament_type',
      'material',
      'filament_material',
      'plastic_type',
      'material_name'
    ];

    for (const key of materialKeys) {
      if (metadata[key] !== undefined) {
        const materialName = String(metadata[key]).trim();
        const mappedMaterial = this.mapBambuMaterialType(materialName);
        if (mappedMaterial) {
          result.data.materialType = mappedMaterial;
          break; // Use first valid material found
        }
      }
    }

    // If no explicit material type, try to infer from temperature settings
    if (!result.data.materialType) {
      const nozzleTemp = this.extractTemperature(metadata, [
        'nozzle_temperature',
        'extruder_temperature',
        'hot_end_temp',
        'print_temperature'
      ]);

      if (nozzleTemp) {
        const inferredMaterial = this.inferMaterialFromTemperature(nozzleTemp);
        if (inferredMaterial) {
          result.data.materialType = inferredMaterial;
        }
      }
    }

    // Store temperature settings in slicer info
    const nozzleTemp = this.extractTemperature(metadata, [
      'nozzle_temperature', 'extruder_temperature', 'hot_end_temp', 'print_temperature'
    ]);
    const bedTemp = this.extractTemperature(metadata, [
      'bed_temperature', 'heated_bed_temp', 'bed_temp'
    ]);

    if (nozzleTemp) {
      result.data.slicerInfo.settings.nozzleTemperature = nozzleTemp;
    }
    if (bedTemp) {
      result.data.slicerInfo.settings.bedTemperature = bedTemp;
    }
  }

  /**
   * Extract temperature value from metadata
   * @param {Object} metadata - Metadata object
   * @param {string[]} keys - Keys to check for temperature
   * @returns {number|null} - Temperature value or null
   */
  extractTemperature(metadata, keys) {
    for (const key of keys) {
      if (metadata[key] !== undefined) {
        const temp = parseFloat(metadata[key]);
        if (!isNaN(temp) && temp > 0 && temp < 500) { // Reasonable temperature range
          return temp;
        }
      }
    }
    return null;
  }

  /**
   * Map Bambu Lab material type to calculator preset
   * @param {string} materialName - Material name from BGcode
   * @returns {string|null} - Mapped material type or null
   */
  mapBambuMaterialType(materialName) {
    const name = materialName.toLowerCase();
    
    // PLA variants
    if (name.includes('pla') || name.includes('pla+') || name.includes('pla-cf')) {
      return 'pla175';
    }
    
    // PETG variants
    if (name.includes('petg') || name.includes('petg-cf')) {
      return 'petg175';
    }
    
    // ABS variants
    if (name.includes('abs') || name.includes('abs-cf')) {
      return 'abs175';
    }
    
    // TPU/Flexible
    if (name.includes('tpu') || name.includes('flex') || name.includes('flexible')) {
      return 'pla175'; // Default to PLA if no TPU preset available
    }
    
    // ASA (similar to ABS)
    if (name.includes('asa')) {
      return 'abs175';
    }
    
    // PC (Polycarbonate)
    if (name.includes('pc') || name.includes('polycarbonate')) {
      return 'abs175'; // Similar high-temp properties
    }
    
    // PA (Nylon)
    if (name.includes('pa') || name.includes('nylon')) {
      return 'abs175'; // High-temp material
    }
    
    // Wood-filled (usually PLA-based)
    if (name.includes('wood')) {
      return 'pla175';
    }
    
    // Metal-filled
    if (name.includes('metal') || name.includes('steel') || name.includes('copper') || name.includes('bronze')) {
      return 'pla175';
    }
    
    // Carbon fiber filled
    if (name.includes('carbon') || name.includes('cf')) {
      // Try to determine base material
      if (name.includes('pla')) return 'pla175';
      if (name.includes('petg')) return 'petg175';
      if (name.includes('abs')) return 'abs175';
      return 'pla175'; // Default to PLA
    }
    
    return null; // Unknown material
  }

  /**
   * Infer material type from nozzle temperature
   * @param {number} temperature - Nozzle temperature in Celsius
   * @returns {string|null} - Inferred material type or null
   */
  inferMaterialFromTemperature(temperature) {
    // Temperature ranges for common materials
    if (temperature >= 260 && temperature <= 280) {
      return 'abs175'; // ABS, ASA, PC typically print at 260-280°C
    } else if (temperature >= 230 && temperature <= 259) {
      return 'petg175'; // PETG typically prints at 230-250°C
    } else if (temperature >= 180 && temperature <= 229) {
      return 'pla175'; // PLA typically prints at 190-220°C
    }
    
    // If temperature is outside common ranges, default to PLA
    if (temperature >= 160 && temperature <= 350) {
      return 'pla175';
    }
    
    return null; // Temperature seems invalid
  }

  /**
   * Extract additional slicer settings from BGcode metadata
   * @param {Object} metadata - Metadata object
   * @param {Object} result - Result object to populate
   */
  extractSlicerSettings(metadata, result) {
    const settings = result.data.slicerInfo.settings;
    
    // Layer settings
    this.extractSetting(metadata, settings, 'layer_height', ['layer_height', 'layer_thickness']);
    this.extractSetting(metadata, settings, 'firstLayerHeight', ['first_layer_height', 'initial_layer_height']);
    this.extractSetting(metadata, settings, 'layerCount', ['layer_count', 'total_layers', 'layers']);
    
    // Infill settings
    this.extractSetting(metadata, settings, 'infill', ['infill_sparse_density', 'fill_density', 'infill_density']);
    this.extractSetting(metadata, settings, 'infillPattern', ['infill_pattern', 'fill_pattern']);
    
    // Speed settings
    this.extractSetting(metadata, settings, 'printSpeed', ['outer_wall_speed', 'perimeter_speed', 'print_speed']);
    this.extractSetting(metadata, settings, 'infillSpeed', ['sparse_infill_speed', 'infill_speed']);
    this.extractSetting(metadata, settings, 'travelSpeed', ['travel_speed']);
    this.extractSetting(metadata, settings, 'firstLayerSpeed', ['initial_layer_speed', 'first_layer_speed']);
    
    // Support settings
    this.extractSetting(metadata, settings, 'supportMaterial', ['enable_support', 'support_enable']);
    this.extractSetting(metadata, settings, 'supportAngle', ['support_angle', 'support_threshold_angle']);
    
    // Wall/perimeter settings
    this.extractSetting(metadata, settings, 'wallCount', ['wall_loops', 'perimeters']);
    this.extractSetting(metadata, settings, 'wallThickness', ['wall_thickness']);
    this.extractSetting(metadata, settings, 'topLayers', ['top_shell_layers', 'top_solid_layers']);
    this.extractSetting(metadata, settings, 'bottomLayers', ['bottom_shell_layers', 'bottom_solid_layers']);
    
    // Hardware settings
    this.extractSetting(metadata, settings, 'nozzleDiameter', ['nozzle_diameter']);
    this.extractSetting(metadata, settings, 'filamentDiameter', ['filament_diameter']);
    
    // Bambu Lab specific settings
    this.extractSetting(metadata, settings, 'printSequence', ['print_sequence']);
    this.extractSetting(metadata, settings, 'slicerVersion', ['slicer_version', 'bambu_studio_version']);
    this.extractSetting(metadata, settings, 'printerModel', ['printer_model', 'machine_type']);
    this.extractSetting(metadata, settings, 'plateType', ['curr_bed_type', 'bed_type']);
    
    // Quality settings
    this.extractSetting(metadata, settings, 'resolution', ['resolution']);
    this.extractSetting(metadata, settings, 'xyCompensation', ['xy_hole_compensation', 'xy_size_compensation']);
    
    // Advanced settings
    this.extractSetting(metadata, settings, 'retraction', ['retraction_length', 'retract_length']);
    this.extractSetting(metadata, settings, 'retractionSpeed', ['retraction_speed', 'retract_speed']);
    this.extractSetting(metadata, settings, 'zhop', ['z_hop', 'retract_lift']);
    
    // Extract slicer version if available
    if (metadata.slicer_version || metadata.bambu_studio_version) {
      result.data.slicerInfo.version = metadata.slicer_version || metadata.bambu_studio_version;
    }
  }

  /**
   * Extract a setting value from metadata using multiple possible keys
   * @param {Object} metadata - Metadata object
   * @param {Object} settings - Settings object to populate
   * @param {string} settingKey - Key to use in settings object
   * @param {string[]} metadataKeys - Keys to check in metadata
   */
  extractSetting(metadata, settings, settingKey, metadataKeys) {
    for (const key of metadataKeys) {
      if (metadata[key] !== undefined) {
        const value = metadata[key];
        // Convert numeric strings to numbers
        if (typeof value === 'string' && /^-?\d+\.?\d*$/.test(value)) {
          settings[settingKey] = parseFloat(value);
        } else {
          settings[settingKey] = value;
        }
        return; // Use first valid value found
      }
    }
  }

  /**
   * Calculate confidence score based on extracted data
   * @param {Object} data - Extracted data
   * @returns {number} - Confidence score between 0 and 1
   */
  calculateConfidence(data) {
    let score = 0;
    let maxScore = 0;

    // Filament usage (most important)
    maxScore += 40;
    if (data.filamentUsage) {
      score += 40;
    }

    // Print time (important)
    maxScore += 30;
    if (data.printTime) {
      score += 30;
    }

    // Material type (important for accurate calculations)
    maxScore += 20;
    if (data.materialType) {
      score += 20;
    }

    // Additional settings (nice to have)
    maxScore += 10;
    const settingsCount = Object.keys(data.slicerInfo.settings).length;
    score += Math.min(settingsCount, 10);

    return maxScore > 0 ? score / maxScore : 0;
  }

  /**
   * Get expected slicer name from hint
   * @param {string} slicerHint - Slicer hint
   * @returns {string} - Expected slicer name
   */
  getExpectedSlicerFromHint(slicerHint) {
    const slicerMap = {
      'prusaslicer': 'PrusaSlicer',
      'bambu': 'Bambu Studio',
      'orcaslicer': 'OrcaSlicer',
      'cura': 'Cura',
      'simplify3d': 'Simplify3D',
      'ideamaker': 'IdeaMaker',
      'flashprint': 'FlashPrint'
    };
    
    // Default to Bambu Studio for BGCode files when no hint is provided
    // since BGCode format was primarily developed by Bambu Lab
    return slicerMap[slicerHint] || 'Bambu Studio';
  }

  /**
   * Extract metadata using slicer-specific patterns
   * @param {Uint8Array} buffer - File buffer
   * @param {string} slicerHint - Slicer hint
   * @returns {Promise<Object|null>} - Extracted metadata or null
   */
  async extractSlicerSpecificMetadata(buffer, slicerHint) {
    console.log('🎯 Using slicer-specific extraction for:', slicerHint);
    try {
      switch (slicerHint) {
        case 'prusaslicer':
          console.log('🟠 Extracting PrusaSlicer BGcode metadata');
          return await this.extractPrusaSlicerMetadata(buffer);
        case 'bambu':
        case 'orcaslicer':
          console.log('🟢 Extracting Bambu Studio BGcode metadata');
          return await this.extractBambuMetadata(buffer);
        case 'cura':
          console.log('🔵 Extracting Cura BGcode metadata');
          return await this.extractCuraMetadata(buffer);
        default:
          console.log('❓ Unknown slicer hint, using auto-detection');
          return null;
      }
    } catch (error) {
      console.error(`Slicer-specific extraction error for ${slicerHint}:`, error);
      return null;
    }
  }

  /**
   * Extract metadata from PrusaSlicer BGCode files
   * @param {Uint8Array} buffer - File buffer
   * @returns {Promise<Object|null>} - Extracted metadata or null
   */
  async extractPrusaSlicerMetadata(buffer) {
    try {
      console.log('🔍 Extracting PrusaSlicer metadata from BGcode file');
      const text = this.decodeText(buffer);
      console.log('📄 First 500 chars of PrusaSlicer BGcode:', text.substring(0, 500));
      const metadata = {};

      // PrusaSlicer BGcode files can have metadata in different formats:
      // 1. Comments at the beginning (like regular gcode)
      // 2. JSON metadata embedded in the file
      // 3. Binary metadata sections

      // First, try to find JSON metadata (common in BGcode files)
      const jsonMatch = text.match(/\{[^{}]*"filament_used_mm"[^{}]*\}/g) || 
                       text.match(/\{[^{}]*"estimated_printing_time"[^{}]*\}/g) ||
                       text.match(/\{[^{}]*"print_time"[^{}]*\}/g);
      
      if (jsonMatch) {
        console.log('🎯 Found JSON metadata in PrusaSlicer BGcode');
        for (const match of jsonMatch) {
          try {
            const parsed = JSON.parse(match);
            Object.assign(metadata, parsed);
            console.log('✅ Parsed JSON metadata:', parsed);
          } catch (e) {
            console.log('⚠️ Failed to parse JSON, trying key-value extraction');
            const keyValuePairs = this.extractKeyValuePairs(match);
            Object.assign(metadata, keyValuePairs);
          }
        }
      }

      // Also check for comment-style metadata (like regular gcode)
      const lines = text.split('\n').slice(0, 200); // Check first 200 lines
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith(';')) {
          // Parse PrusaSlicer comment format
          const comment = trimmed.substring(1).trim();
          
          // Look for key-value pairs in comments
          if (comment.includes('=')) {
            const [key, value] = comment.split('=', 2);
            const cleanKey = key.trim().toLowerCase();
            const cleanValue = value.trim();
            
            // Map PrusaSlicer keys to our standard format
            switch (cleanKey) {
              case 'filament used [mm]':
              case 'filament_used_mm':
                metadata.filament_used_mm = parseFloat(cleanValue);
                break;
              case 'filament used [g]':
              case 'filament_used_g':
                metadata.filament_used_g = parseFloat(cleanValue);
                break;
              case 'estimated printing time (normal mode)':
              case 'estimated_printing_time':
              case 'print_time':
                metadata.estimated_printing_time = cleanValue;
                break;
              case 'filament_type':
              case 'material_type':
                metadata.material_type = cleanValue;
                break;
              case 'nozzle_temperature':
              case 'temperature':
                metadata.nozzle_temperature = parseFloat(cleanValue);
                break;
              case 'bed_temperature':
                metadata.bed_temperature = parseFloat(cleanValue);
                break;
              case 'layer_height':
                metadata.layer_height = parseFloat(cleanValue);
                break;
              case 'infill':
              case 'fill_density':
                metadata.infill_sparse_density = parseFloat(cleanValue);
                break;
            }
          }
        }
      }

      // Also try to extract key-value pairs directly from the decoded text (BGcode format)
      console.log('🔍 Looking for direct key-value pairs in BGcode text');
      
      // Extract the readable metadata section (usually at the beginning)
      // Look for the section that contains readable key-value pairs
      const readableSection = text.substring(0, 3000); // First 3KB should contain metadata
      console.log('📄 Readable section for parsing:', readableSection.substring(0, 800));
      
      // First, specifically extract print time data with a targeted regex
      const printTimeMatch = readableSection.match(/estimated printing time \(normal mode\)\s*=\s*(\d+m\s*\d+s)/i);
      if (printTimeMatch) {
        console.log('🕒 Found specific print time match:', printTimeMatch[1]);
        metadata.estimated_printing_time = printTimeMatch[1];
      }
      
      // Use a more specific regex that looks for readable key-value pairs
      // This regex handles both simple keys and PrusaSlicer format with brackets, spaces, and parentheses
      const keyValueMatches = readableSection.match(/([a-zA-Z][a-zA-Z0-9_\s\[\]\(\)]*)\s*=\s*([a-zA-Z0-9%.\/\s\-]+?)(?=\n[a-zA-Z]|$)/g);
      
      if (keyValueMatches) {
        console.log('🎯 Found key-value pairs:', keyValueMatches.slice(0, 10)); // Log first 10 matches
        
        for (const match of keyValueMatches) {
          const [key, value] = match.split('=', 2);
          if (!key || !value) continue;
          
          const cleanKey = key.trim().toLowerCase();
          const cleanValue = value.trim();
          
          // Skip if value contains binary characters
          if (/[\x00-\x08\x0E-\x1F\x7F-\xFF]/.test(cleanValue)) {
            continue;
          }
          
          console.log(`🔑 Processing: ${cleanKey} = ${cleanValue}`);
          
          // Map BGcode keys to our standard format
          switch (cleanKey) {
            case 'filament_type':
              metadata.material_type = cleanValue;
              break;
            case 'temperature':
              metadata.nozzle_temperature = parseFloat(cleanValue);
              break;
            case 'bed_temperature':
              metadata.bed_temperature = parseFloat(cleanValue);
              break;
            case 'layer_height':
              metadata.layer_height = parseFloat(cleanValue);
              break;
            case 'fill_density':
              // Handle percentage format like "15%"
              const densityValue = cleanValue.replace('%', '');
              metadata.infill_sparse_density = parseFloat(densityValue);
              break;
            case 'nozzle_diameter':
              metadata.nozzle_diameter = parseFloat(cleanValue);
              break;
            case 'printer_model':
              metadata.printer_model = cleanValue;
              break;
            case 'producer':
              // Extract slicer info from producer string like "PrusaSlicer 2.9.2"
              const slicerMatch = cleanValue.match(/(PrusaSlicer|Slic3r)\s+([\d.]+)/i);
              if (slicerMatch) {
                metadata.slicer_software = slicerMatch[1];
                metadata.slicer_version = slicerMatch[2];
              }
              break;
            case 'filament_used_g':
            case 'filament_weight':
            case 'filament used [g]':
              metadata.filament_used_g = parseFloat(cleanValue);
              break;
            case 'filament_used_mm':
            case 'filament_length':
            case 'filament used [mm]':
              metadata.filament_used_mm = parseFloat(cleanValue);
              break;
            case 'estimated_printing_time':
            case 'print_time':
            case 'printing_time':
            case 'estimated printing time (normal mode)':
            case 'estimated printing time (silent mode)':
            case 'estimated printing time':
              // Convert to hh:mm:ss format if it's in "14m 57s" format
              console.log('🕒 Processing print time value:', cleanValue);
              if (cleanValue.includes('m') && cleanValue.includes('s')) {
                const match = cleanValue.match(/(\d+)m\s*(\d+)s/);
                console.log('🕒 Regex match result:', match);
                if (match) {
                  const minutes = parseInt(match[1]);
                  const seconds = parseInt(match[2]);
                  const hours = Math.floor(minutes / 60);
                  const remainingMinutes = minutes % 60;
                  const formattedTime = `${hours.toString().padStart(2, '0')}:${remainingMinutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                  metadata.estimated_printing_time = formattedTime;
                  console.log('🕒 Converted print time from', cleanValue, 'to', formattedTime, 'parsed as:', {minutes, seconds, hours, remainingMinutes});
                } else {
                  metadata.estimated_printing_time = cleanValue;
                  console.log('🕒 No regex match, using raw value:', cleanValue);
                }
              } else {
                metadata.estimated_printing_time = cleanValue;
                console.log('🕒 No m/s format detected, using raw value:', cleanValue);
              }
              break;
            case 'filament_cost':
            case 'filament cost':
              metadata.filament_cost = parseFloat(cleanValue);
              break;
            case 'filament used [cm3]':
              metadata.filament_used_cm3 = parseFloat(cleanValue);
              break;
          }
        }
      }

      // Also try to extract from any embedded JSON or config blocks
      const jsonData = this.findJSONMetadata(buffer);
      if (jsonData) {
        Object.assign(metadata, jsonData);
      }

      console.log('🎯 PrusaSlicer metadata extracted:', metadata);
      console.log('🔢 Metadata keys count:', Object.keys(metadata).length);
      console.log('🔍 Checking for filament data:', {
        filament_used_g: metadata.filament_used_g,
        filament_used_mm: metadata.filament_used_mm,
        estimated_printing_time: metadata.estimated_printing_time
      });
      
      // Debug: Check if extractSlicerData is being called
      console.log('🔧 About to call extractSlicerData with metadata:', Object.keys(metadata));
      return Object.keys(metadata).length > 0 ? metadata : null;
    } catch (error) {
      console.error('PrusaSlicer metadata extraction error:', error);
      return null;
    }
  }

  /**
   * Extract metadata from Bambu/Orca slicer BGCode files
   * @param {Uint8Array} buffer - File buffer
   * @returns {Promise<Object|null>} - Extracted metadata or null
   */
  async extractBambuMetadata(buffer) {
    console.log('🔍 Extracting Bambu metadata from buffer of size:', buffer.length);
    
    // First, let's see what the file actually contains
    const text = this.decodeText(buffer.slice(0, 2000)); // First 2KB as text
    console.log('📄 First 500 chars of BGcode file:', text.substring(0, 500));
    
    // Look for common Bambu Studio patterns in the file
    const bambuPatterns = [
      'bambu_model_name',
      'print_time',
      'filament_used_g',
      'filament_used_mm',
      'layer_height',
      'nozzle_temperature',
      'bed_temperature'
    ];
    
    const foundPatterns = bambuPatterns.filter(pattern => text.toLowerCase().includes(pattern.toLowerCase()));
    console.log('🎯 Found Bambu patterns:', foundPatterns);
    
    // Use existing Bambu-specific extraction logic
    const jsonMetadata = this.findJSONMetadata(buffer);
    if (jsonMetadata) {
      console.log('✅ JSON metadata found:', jsonMetadata);
      return jsonMetadata;
    }

    const compressedMetadata = await this.extractFromCompressed(buffer);
    if (compressedMetadata) {
      console.log('✅ Compressed metadata found:', compressedMetadata);
      return compressedMetadata;
    }

    const embeddedConfig = this.findEmbeddedConfig(buffer);
    if (embeddedConfig) {
      console.log('✅ Embedded config found:', embeddedConfig);
      return embeddedConfig;
    }

    console.log('❌ No Bambu metadata found using standard methods');
    return null;
  }

  /**
   * Extract metadata from Cura BGCode files
   * @param {Uint8Array} buffer - File buffer
   * @returns {Promise<Object|null>} - Extracted metadata or null
   */
  async extractCuraMetadata(buffer) {
    try {
      const text = this.decodeText(buffer);
      const metadata = {};

      // Cura BGCode files have metadata in comments
      const lines = text.split('\n').slice(0, 50);
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith(';')) {
          const comment = trimmed.substring(1).trim();
          
          // Cura-specific patterns
          if (comment.includes('Generated with Cura_SteamEngine')) {
            const versionMatch = comment.match(/Cura_SteamEngine\s+([\d.]+)/);
            if (versionMatch) {
              metadata.slicer_version = versionMatch[1];
              metadata.slicer_software = 'Cura';
            }
          }
          
          // Look for Cura settings
          if (comment.includes(':')) {
            const [key, value] = comment.split(':', 2);
            const cleanKey = key.trim().toLowerCase();
            const cleanValue = value.trim();
            
            switch (cleanKey) {
              case 'filament used':
                if (cleanValue.includes('m')) {
                  metadata.filament_used_mm = parseFloat(cleanValue) * 1000;
                }
                break;
              case 'print time':
                metadata.estimated_printing_time = cleanValue;
                break;
              case 'material':
                metadata.material_type = cleanValue;
                break;
            }
          }
        }
      }

      return Object.keys(metadata).length > 0 ? metadata : null;
    } catch (error) {
      console.error('Cura metadata extraction error:', error);
      return null;
    }
  }

  /**
   * Extract slicer-specific data from metadata
   * @param {Object} metadata - Extracted metadata
   * @param {Object} result - Result object to populate
   * @param {string} slicerHint - Slicer hint
   */
  extractSlicerData(metadata, result, slicerHint) {
    // Only update slicer info from metadata if no hint was provided
    // If user selected a specific slicer, trust their selection
    if (!slicerHint || slicerHint === 'auto') {
      if (metadata.slicer_software) {
        result.data.slicerInfo.software = metadata.slicer_software;
      }
    }
    
    // Always update version if found
    if (metadata.slicer_version) {
      result.data.slicerInfo.version = metadata.slicer_version;
    }

    // Extract common data regardless of slicer
    this.extractFilamentUsage(metadata, result);
    this.extractPrintTime(metadata, result);
    this.extractMaterialSettings(metadata, result);
    this.extractSlicerSettings(metadata, result);
  }
}

export default BGCodeParser;