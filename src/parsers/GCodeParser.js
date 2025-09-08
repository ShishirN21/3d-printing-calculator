import ValidationUtils from './ValidationUtils';

/**
 * G-code file parser for extracting filament usage, print time, and slicer settings
 * Supports common slicer formats including PrusaSlicer, Cura, and others
 */
class GCodeParser {
  constructor() {
    this.supportedExtensions = ['.gcode', '.g'];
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
   * Parse G-code file and extract relevant data
   * @param {File} file - The G-code file to parse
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
      const content = await this.readFileContent(file);
      
      if (!content || content.trim().length === 0) {
        result.success = false;
        result.errors.push('G-code file is empty or contains no readable content');
        return result;
      }

      const lines = content.split('\n');
      
      if (lines.length === 0) {
        result.success = false;
        result.errors.push('G-code file contains no lines');
        return result;
      }

      // Validate that this looks like a G-code file
      const validationResult = this.validateGCodeContent(lines);
      if (!validationResult.isValid) {
        result.success = false;
        result.errors.push(...validationResult.errors);
        return result;
      }

      if (validationResult.warnings.length > 0) {
        result.warnings.push(...validationResult.warnings);
      }

      // Parse the G-code content with error handling
      try {
        this.parseFilamentUsage(lines, result);
      } catch (error) {
        result.warnings.push(`Failed to parse filament usage: ${error.message}`);
      }

      try {
        this.parsePrintTime(lines, result);
      } catch (error) {
        result.warnings.push(`Failed to parse print time: ${error.message}`);
      }

      try {
        this.parseMaterialType(lines, result);
      } catch (error) {
        result.warnings.push(`Failed to parse material type: ${error.message}`);
      }

      try {
        this.parseSlicerInfo(lines, result);
      } catch (error) {
        result.warnings.push(`Failed to parse slicer info: ${error.message}`);
      }
      
      // Calculate confidence based on what we found
      result.confidence = this.calculateConfidence(result.data);

      // Check if we extracted any useful data
      const hasUsefulData = result.data.filamentUsage || result.data.printTime || 
                           result.data.materialType || result.data.slicerInfo.software;

      if (!hasUsefulData) {
        result.warnings.push('No useful data could be extracted from this G-code file. It may be from an unsupported slicer or missing metadata comments.');
      }
      
      return result;
    } catch (error) {
      result.success = false;
      result.errors.push(`Failed to parse G-code file: ${error.message}`);
      result.confidence = 0;
      return result;
    }
  }

  /**
   * Validate G-code content structure
   * @param {string[]} lines - G-code lines
   * @returns {Object} - Validation result
   */
  validateGCodeContent(lines) {
    const result = {
      isValid: true,
      errors: [],
      warnings: []
    };

    if (lines.length < 10) {
      result.warnings.push('G-code file is very short and may not contain complete print data');
    }

    // Check for basic G-code structure
    let hasGCommands = false;
    let hasMCommands = false;
    let hasComments = false;
    let suspiciousLines = 0;

    for (let i = 0; i < Math.min(lines.length, 100); i++) {
      const line = lines[i].trim();
      
      if (line.length === 0) continue;

      if (line.startsWith(';')) {
        hasComments = true;
      } else if (/^G\d+/i.test(line)) {
        hasGCommands = true;
      } else if (/^M\d+/i.test(line)) {
        hasMCommands = true;
      } else if (line.length > 0 && !/^[GMT]\d+|^;|^N\d+/i.test(line)) {
        suspiciousLines++;
      }
    }

    if (!hasGCommands && !hasMCommands) {
      result.isValid = false;
      result.errors.push('File does not contain recognizable G-code commands');
    }

    if (suspiciousLines > 10) {
      result.warnings.push('File contains many non-standard lines - may not be a standard G-code file');
    }

    if (!hasComments) {
      result.warnings.push('G-code file has no comment lines - metadata extraction may be limited');
    }

    return result;
  }

  /**
   * Read file content as text
   * @param {File} file - The file to read
   * @returns {Promise<string>} - File content as string
   */
  readFileContent(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('No file provided'));
        return;
      }

      if (file.size === 0) {
        reject(new Error('File is empty'));
        return;
      }

      if (file.size > 50 * 1024 * 1024) { // 50MB limit for G-code files
        reject(new Error('G-code file too large (max 50MB)'));
        return;
      }

      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const content = e.target.result;
          if (typeof content !== 'string') {
            reject(new Error('File content is not text'));
            return;
          }
          
          if (content.length === 0) {
            reject(new Error('File appears to be empty'));
            return;
          }

          // Basic G-code validation - should contain some G-code commands
          const hasGCodeCommands = /^[GM]\d+/m.test(content);
          const hasGCodeComments = /^;/m.test(content);
          
          if (!hasGCodeCommands && !hasGCodeComments) {
            reject(new Error('File does not appear to contain valid G-code'));
            return;
          }

          resolve(content);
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
        reader.readAsText(file);
      } catch (error) {
        reject(new Error(`Failed to start reading file: ${error.message}`));
      }
    });
  }

  /**
   * Parse filament usage from G-code comments
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  parseFilamentUsage(lines, result) {
    const filamentPatterns = [
      // PrusaSlicer patterns
      /; filament used \[mm\] = ([\d.]+)/i,
      /; filament used = ([\d.]+)mm/i,
      /; total filament used \[mm\] = ([\d.]+)/i,
      
      // Cura patterns
      /;MATERIAL_AMOUNT:([\d.]+)/i,
      /;Filament used: ([\d.]+)m/i,
      /;Material#\d+ Used: ([\d.]+)/i,
      
      // Generic patterns
      /; filament_used_mm = ([\d.]+)/i,
      /; filament length = ([\d.]+) ?mm/i,
      /; total filament = ([\d.]+)/i,
    ];

    const weightPatterns = [
      // Weight-based patterns
      /; filament used \[g\] = ([\d.]+)/i,
      /; filament weight = ([\d.]+) ?g/i,
      /; total filament weight = ([\d.]+)/i,
      /;MATERIAL_WEIGHT:([\d.]+)/i,
    ];

    // Try to find filament length in mm
    for (const line of lines) {
      for (const pattern of filamentPatterns) {
        const match = line.match(pattern);
        if (match) {
          const lengthMm = this.validator.sanitizeNumber(match[1]);
          if (lengthMm && lengthMm > 0 && lengthMm < 1000000) { // Reasonable upper limit in mm
            result.data.filamentUsage = {
              value: lengthMm / 1000, // Convert mm to meters
              unit: 'meters'
            };
            return; // Use first match found
          }
        }
      }
    }

    // If no length found, try weight
    for (const line of lines) {
      for (const pattern of weightPatterns) {
        const match = line.match(pattern);
        if (match) {
          const weightG = this.validator.sanitizeNumber(match[1]);
          if (weightG && weightG > 0 && weightG < 50000) { // Reasonable upper limit in grams
            result.data.filamentUsage = {
              value: weightG,
              unit: 'grams'
            };
            return; // Use first match found
          }
        }
      }
    }
  }

  /**
   * Parse print time from G-code comments
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  parsePrintTime(lines, result) {
    const timePatterns = [
      // PrusaSlicer patterns
      /; estimated printing time \(normal mode\) = (.+)/i,
      /; printing time \(normal mode\) = (.+)/i,
      /; printing time = (.+)/i,
      /; print time = (.+)/i,
      
      // Cura patterns
      /;TIME:([\d.]+)/i, // Time in seconds
      /;Print time: (.+)/i,
      
      // Generic patterns
      /; time = (.+)/i,
      /; estimated time = (.+)/i,
      /; total print time = (.+)/i,
    ];

    for (const line of lines) {
      for (const pattern of timePatterns) {
        const match = line.match(pattern);
        if (match) {
          const timeStr = match[1].trim();
          const parsedTime = this.parseTimeString(timeStr);
          if (parsedTime) {
            result.data.printTime = parsedTime;
            return; // Use first match found
          }
        }
      }
    }
  }

  /**
   * Parse time string into hours and minutes
   * @param {string} timeStr - Time string to parse
   * @returns {Object|null} - Parsed time object or null
   */
  parseTimeString(timeStr) {
    // Handle different time formats
    
    // Format: "1h 23m 45s" or "1h 23m"
    let match = timeStr.match(/(\d+)h\s*(\d+)m/i);
    if (match) {
      const hours = this.validator.sanitizeInteger(match[1]);
      const minutes = this.validator.sanitizeInteger(match[2]);
      if (hours !== null && minutes !== null && hours >= 0 && hours <= 168 && minutes >= 0 && minutes < 60) {
        return { hours, minutes };
      }
    }

    // Format: "1:23:45" or "1:23"
    match = timeStr.match(/(\d+):(\d+)(?::\d+)?/);
    if (match) {
      const hours = this.validator.sanitizeInteger(match[1]);
      const minutes = this.validator.sanitizeInteger(match[2]);
      if (hours !== null && minutes !== null && hours >= 0 && hours <= 168 && minutes >= 0 && minutes < 60) {
        return { hours, minutes };
      }
    }

    // Format: "83m" (minutes only)
    match = timeStr.match(/(\d+)m/i);
    if (match) {
      const totalMinutes = this.validator.sanitizeInteger(match[1]);
      if (totalMinutes !== null && totalMinutes >= 0 && totalMinutes <= 10080) { // Max 1 week in minutes
        return {
          hours: Math.floor(totalMinutes / 60),
          minutes: totalMinutes % 60
        };
      }
    }

    // Format: "5400" (seconds only, from Cura TIME field)
    if (/^\d+$/.test(timeStr)) {
      const totalSeconds = this.validator.sanitizeInteger(timeStr);
      if (totalSeconds !== null && totalSeconds >= 0 && totalSeconds <= 604800) { // Max 1 week in seconds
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
   * Parse material type from G-code comments and temperature settings
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  parseMaterialType(lines, result) {
    // First try to find explicit material names in comments
    const materialNamePatterns = [
      // PrusaSlicer patterns
      /; filament_type = (.+)/i,
      /; material = (.+)/i,
      /; filament = (.+)/i,
      
      // Cura patterns
      /;MATERIAL.NAME:(.+)/i,
      /;Material: (.+)/i,
      
      // Generic patterns
      /; material_type = (.+)/i,
      /; plastic_type = (.+)/i,
    ];

    for (const line of lines) {
      for (const pattern of materialNamePatterns) {
        const match = line.match(pattern);
        if (match) {
          const materialName = this.validator.sanitizeString(match[1].trim().replace(/['"]/g, ''), 50);
          if (materialName) {
            const mappedMaterial = this.mapMaterialName(materialName);
            if (mappedMaterial) {
              result.data.materialType = mappedMaterial;
              return; // Use first match found
            }
          }
        }
      }
    }

    // If no explicit material name found, try to infer from temperature settings
    const temperatures = this.extractTemperatures(lines);
    if (temperatures.nozzle) {
      const inferredMaterial = this.inferMaterialFromTemperature(temperatures.nozzle);
      if (inferredMaterial) {
        result.data.materialType = inferredMaterial;
      }
    }
  }

  /**
   * Map material name from G-code to calculator preset
   * @param {string} materialName - Material name from G-code
   * @returns {string|null} - Mapped material type or null
   */
  mapMaterialName(materialName) {
    const name = materialName.toLowerCase();
    
    // PLA variants
    if (name.includes('pla') || name.includes('pla+')) {
      return 'pla175';
    }
    
    // PETG variants
    if (name.includes('petg')) {
      return 'petg175';
    }
    
    // ABS variants
    if (name.includes('abs')) {
      return 'abs175';
    }
    
    // TPU/Flexible
    if (name.includes('tpu') || name.includes('flex')) {
      return 'pla175'; // Default to PLA if no TPU preset available
    }
    
    // HIPS
    if (name.includes('hips')) {
      return 'abs175'; // Similar properties to ABS
    }
    
    // Wood-filled (usually PLA-based)
    if (name.includes('wood')) {
      return 'pla175';
    }
    
    // Metal-filled (usually PLA-based)
    if (name.includes('metal') || name.includes('steel') || name.includes('copper')) {
      return 'pla175';
    }
    
    return null; // Unknown material
  }

  /**
   * Extract temperature settings from G-code
   * @param {string[]} lines - G-code lines
   * @returns {Object} - Temperature settings
   */
  extractTemperatures(lines) {
    const temperatures = {
      nozzle: null,
      bed: null
    };

    const tempPatterns = [
      // Comment-based temperatures
      { key: 'nozzle', pattern: /; temperature = ([\d.]+)/i },
      { key: 'nozzle', pattern: /; nozzle_temperature = ([\d.]+)/i },
      { key: 'nozzle', pattern: /; extruder_temperature = ([\d.]+)/i },
      { key: 'bed', pattern: /; bed_temperature = ([\d.]+)/i },
      
      // Cura patterns
      { key: 'nozzle', pattern: /;MATERIAL.PRINT_TEMPERATURE:([\d.]+)/i },
      { key: 'bed', pattern: /;MATERIAL.BED_TEMPERATURE:([\d.]+)/i },
    ];

    // Parse from comments first
    for (const line of lines) {
      for (const { key, pattern } of tempPatterns) {
        const match = line.match(pattern);
        if (match && !temperatures[key]) {
          const temp = this.validator.sanitizeNumber(match[1]);
          if (temp !== null && temp >= 0 && temp <= 500) { // Reasonable temperature range
            temperatures[key] = temp;
          }
        }
      }
    }

    // If not found in comments, look for M104/M109 (nozzle) and M140/M190 (bed) commands
    if (!temperatures.nozzle || !temperatures.bed) {
      for (const line of lines) {
        // Nozzle temperature commands
        if (!temperatures.nozzle) {
          const nozzleMatch = line.match(/M(?:104|109)\s+S([\d.]+)/i);
          if (nozzleMatch) {
            const temp = parseFloat(nozzleMatch[1]);
            if (temp > 100) { // Ignore cooling commands
              temperatures.nozzle = temp;
            }
          }
        }

        // Bed temperature commands
        if (!temperatures.bed) {
          const bedMatch = line.match(/M(?:140|190)\s+S([\d.]+)/i);
          if (bedMatch) {
            const temp = parseFloat(bedMatch[1]);
            if (temp > 30) { // Ignore cooling commands
              temperatures.bed = temp;
            }
          }
        }
      }
    }

    return temperatures;
  }

  /**
   * Infer material type from nozzle temperature
   * @param {number} temperature - Nozzle temperature in Celsius
   * @returns {string|null} - Inferred material type or null
   */
  inferMaterialFromTemperature(temperature) {
    // Temperature ranges for common materials (prioritize higher temp materials first)
    if (temperature >= 260 && temperature <= 280) {
      return 'abs175'; // ABS typically prints at 260-270°C
    } else if (temperature >= 230 && temperature <= 259) {
      return 'petg175'; // PETG typically prints at 230-250°C
    } else if (temperature >= 180 && temperature <= 229) {
      return 'pla175'; // PLA typically prints at 190-210°C
    }
    
    // If temperature is outside common ranges, default to PLA
    if (temperature >= 160 && temperature <= 300) {
      return 'pla175';
    }
    
    return null; // Temperature seems invalid
  }

  /**
   * Parse slicer information and settings
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  parseSlicerInfo(lines, result) {
    const slicerPatterns = [
      // PrusaSlicer
      { pattern: /; generated by PrusaSlicer ([\d.]+)/i, name: 'PrusaSlicer' },
      { pattern: /; PrusaSlicer ([\d.]+)/i, name: 'PrusaSlicer' },
      
      // Cura
      { pattern: /;Generated with Cura_SteamEngine ([\d.]+)/i, name: 'Cura' },
      { pattern: /;GENERATOR.NAME:Cura_SteamEngine/i, name: 'Cura' },
      { pattern: /;GENERATOR.VERSION:([\d.]+)/i, name: 'Cura' },
      
      // Slic3r
      { pattern: /; generated by Slic3r ([\d.]+)/i, name: 'Slic3r' },
      
      // SuperSlicer
      { pattern: /; generated by SuperSlicer ([\d.]+)/i, name: 'SuperSlicer' },
      
      // Generic
      { pattern: /; Sliced by (.+)/i, name: null }, // Extract name from match
    ];

    // Find slicer info
    for (const line of lines) {
      for (const { pattern, name } of slicerPatterns) {
        const match = line.match(pattern);
        if (match) {
          result.data.slicerInfo.software = name || match[1];
          if (match[1] && name) {
            result.data.slicerInfo.version = match[1];
          }
          break;
        }
      }
      if (result.data.slicerInfo.software) break;
    }

    // Parse additional settings based on slicer type
    if (result.data.slicerInfo.software) {
      this.parseSlicerSpecificSettings(lines, result);
    }
  }

  /**
   * Parse slicer-specific settings
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  parseSlicerSpecificSettings(lines, result) {
    const settings = result.data.slicerInfo.settings;
    
    // Common settings patterns
    const settingsPatterns = [
      // Layer settings
      { key: 'layerHeight', pattern: /; layer_height = ([\d.]+)/i },
      { key: 'firstLayerHeight', pattern: /; first_layer_height = ([\d.]+)/i },
      { key: 'layerCount', pattern: /; total layers count = (\d+)/i },
      
      // Infill settings
      { key: 'infill', pattern: /; fill_density = ([\d.]+)%?/i },
      { key: 'infillPattern', pattern: /; fill_pattern = (.+)/i },
      
      // Speed settings
      { key: 'printSpeed', pattern: /; perimeter_speed = ([\d.]+)/i },
      { key: 'infillSpeed', pattern: /; infill_speed = ([\d.]+)/i },
      { key: 'travelSpeed', pattern: /; travel_speed = ([\d.]+)/i },
      { key: 'firstLayerSpeed', pattern: /; first_layer_speed = ([\d.]+)/i },
      
      // Temperature settings
      { key: 'nozzleTemperature', pattern: /; temperature = ([\d.]+)/i },
      { key: 'bedTemperature', pattern: /; bed_temperature = ([\d.]+)/i },
      { key: 'firstLayerBedTemp', pattern: /; first_layer_bed_temperature = ([\d.]+)/i },
      
      // Hardware settings
      { key: 'nozzleDiameter', pattern: /; nozzle_diameter = ([\d.]+)/i },
      { key: 'filamentDiameter', pattern: /; filament_diameter = ([\d.]+)/i },
      
      // Support settings
      { key: 'supportMaterial', pattern: /; support_material = (\d+)/i },
      { key: 'supportAngle', pattern: /; support_material_angle = ([\d.]+)/i },
      
      // Perimeter settings
      { key: 'perimeters', pattern: /; perimeters = (\d+)/i },
      { key: 'topSolidLayers', pattern: /; top_solid_layers = (\d+)/i },
      { key: 'bottomSolidLayers', pattern: /; bottom_solid_layers = (\d+)/i },
      
      // Cura specific patterns
      { key: 'layerHeight', pattern: /;LAYER_HEIGHT:([\d.]+)/i },
      { key: 'infill', pattern: /;FILL_DENSITY:([\d.]+)/i },
      { key: 'printSpeed', pattern: /;SPEED_PRINT:([\d.]+)/i },
      { key: 'travelSpeed', pattern: /;SPEED_TRAVEL:([\d.]+)/i },
      { key: 'nozzleTemperature', pattern: /;MATERIAL\.PRINT_TEMPERATURE:([\d.]+)/i },
      { key: 'bedTemperature', pattern: /;MATERIAL\.BED_TEMPERATURE:([\d.]+)/i },
      { key: 'nozzleDiameter', pattern: /;MACHINE\.NOZZLE_SIZE:([\d.]+)/i },
      
      // Additional Cura settings
      { key: 'wallThickness', pattern: /;WALL_THICKNESS:([\d.]+)/i },
      { key: 'topThickness', pattern: /;TOP_THICKNESS:([\d.]+)/i },
      { key: 'bottomThickness', pattern: /;BOTTOM_THICKNESS:([\d.]+)/i },
    ];

    for (const line of lines) {
      for (const { key, pattern } of settingsPatterns) {
        const match = line.match(pattern);
        if (match && !settings[key]) { // Don't overwrite existing values
          const value = match[1];
          // Convert numeric values, keep strings as-is
          settings[key] = /^[\d.]+$/.test(value) ? parseFloat(value) : value.trim();
        }
      }
    }

    // Parse additional metadata and settings
    this.parseAdditionalMetadata(lines, result);
  }

  /**
   * Parse additional metadata from G-code comments
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  parseAdditionalMetadata(lines, result) {
    const settings = result.data.slicerInfo.settings;
    
    // Additional metadata patterns
    const metadataPatterns = [
      // Print statistics
      { key: 'totalFilamentCost', pattern: /; total filament cost = ([\d.]+)/i },
      { key: 'estimatedPrintTime', pattern: /; estimated printing time = (.+)/i },
      
      // Printer information
      { key: 'printerModel', pattern: /; printer_model = (.+)/i },
      { key: 'printerVariant', pattern: /; printer_variant = (.+)/i },
      { key: 'printerNotes', pattern: /; printer_notes = (.+)/i },
      
      // File information
      { key: 'outputFilename', pattern: /; output_filename_format = (.+)/i },
      { key: 'thumbnails', pattern: /; thumbnails = (.+)/i },
      
      // Advanced settings
      { key: 'retraction', pattern: /; retract_length = ([\d.]+)/i },
      { key: 'retractionSpeed', pattern: /; retract_speed = ([\d.]+)/i },
      { key: 'zhop', pattern: /; retract_lift = ([\d.]+)/i },
      
      // Cooling settings
      { key: 'fanSpeed', pattern: /; fan_always_on = (\d+)/i },
      { key: 'bridgeFanSpeed', pattern: /; bridge_fan_speed = (\d+)/i },
      
      // Quality settings
      { key: 'resolution', pattern: /; resolution = ([\d.]+)/i },
      { key: 'xySize', pattern: /; xy_size_compensation = ([\d.-]+)/i },
    ];

    for (const line of lines) {
      for (const { key, pattern } of metadataPatterns) {
        const match = line.match(pattern);
        if (match && !settings[key]) {
          const value = match[1];
          settings[key] = /^[\d.-]+$/.test(value) ? parseFloat(value) : value.trim();
        }
      }
    }

    // Extract build plate information if available
    this.extractBuildPlateInfo(lines, result);
  }

  /**
   * Extract build plate and print area information
   * @param {string[]} lines - G-code lines
   * @param {Object} result - Result object to populate
   */
  extractBuildPlateInfo(lines, result) {
    const settings = result.data.slicerInfo.settings;
    
    // Look for print area bounds
    let minX = null, maxX = null, minY = null, maxY = null;
    
    for (const line of lines) {
      // Extract coordinates from G1 commands to determine print area
      const coordMatch = line.match(/G1.*X([\d.-]+).*Y([\d.-]+)/i);
      if (coordMatch) {
        const x = parseFloat(coordMatch[1]);
        const y = parseFloat(coordMatch[2]);
        
        if (minX === null || x < minX) minX = x;
        if (maxX === null || x > maxX) maxX = x;
        if (minY === null || y < minY) minY = y;
        if (maxY === null || y > maxY) maxY = y;
      }
    }
    
    // Calculate print dimensions if we found coordinates
    if (minX !== null && maxX !== null && minY !== null && maxY !== null) {
      settings.printWidth = Math.round((maxX - minX) * 10) / 10; // Round to 1 decimal
      settings.printLength = Math.round((maxY - minY) * 10) / 10;
      settings.printArea = Math.round(settings.printWidth * settings.printLength * 10) / 10;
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
    maxScore += 35;
    if (data.filamentUsage) {
      score += 35;
    }

    // Print time (important)
    maxScore += 25;
    if (data.printTime) {
      score += 25;
    }

    // Material type (important for accurate calculations)
    maxScore += 20;
    if (data.materialType) {
      score += 20;
    }

    // Slicer info (moderately important)
    maxScore += 15;
    if (data.slicerInfo.software) {
      score += 10;
      if (data.slicerInfo.version) {
        score += 5;
      }
    }

    // Additional settings (nice to have)
    maxScore += 5;
    const settingsCount = Object.keys(data.slicerInfo.settings).length;
    score += Math.min(settingsCount, 5);

    return maxScore > 0 ? score / maxScore : 0;
  }
}

export default GCodeParser;