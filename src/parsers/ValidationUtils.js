/**
 * Validation and sanitization utilities for file parser data
 * Provides comprehensive validation and security sanitization for parsed file data
 */

class ValidationUtils {
  constructor() {
    // Define reasonable limits for various data types
    this.limits = {
      filament: {
        meters: { min: 0.001, max: 1000 },
        inches: { min: 0.001, max: 39370 }, // ~1000 meters in inches
        grams: { min: 0.1, max: 10000 }
      },
      printTime: {
        hours: { min: 0, max: 168 }, // Max 1 week
        minutes: { min: 0, max: 59 }
      },
      volume: {
        min: 0.001, // 0.001 mm³
        max: 1000000000 // 1 m³ in mm³
      },
      temperature: {
        min: 0,
        max: 500 // Celsius
      },
      settings: {
        layerHeight: { min: 0.05, max: 2.0 },
        infill: { min: 0, max: 100 },
        speed: { min: 1, max: 1000 },
        nozzleDiameter: { min: 0.1, max: 5.0 },
        density: { min: 0.5, max: 10.0 }
      }
    };

    // Valid material types
    this.validMaterials = ['pla175', 'petg175', 'abs175', 'tpu175', 'wood175', 'metal175'];
    
    // Valid filament units
    this.validUnits = ['meters', 'inches', 'grams'];
  }

  /**
   * Validate and sanitize parsed file data
   * @param {Object} data - Parsed data to validate
   * @param {string} fileType - Type of file (stl, gcode, bgcode)
   * @returns {Object} - Validation result with sanitized data
   */
  validateAndSanitize(data, fileType) {
    const result = {
      isValid: true,
      sanitizedData: {},
      errors: [],
      warnings: [],
      securityIssues: []
    };

    if (!data || typeof data !== 'object') {
      result.isValid = false;
      result.errors.push('Invalid data structure provided');
      return result;
    }

    // Validate and sanitize each data field
    this.validateFilamentUsage(data.filamentUsage, result);
    this.validatePrintTime(data.printTime, result);
    this.validateMaterialType(data.materialType, result);
    this.validateVolume(data.volume, result);
    this.validateSlicerInfo(data.slicerInfo, result);

    // File type specific validation
    this.validateFileTypeSpecific(data, fileType, result);

    return result;
  }

  /**
   * Validate filament usage data
   * @param {Object} filamentUsage - Filament usage data
   * @param {Object} result - Result object to populate
   */
  validateFilamentUsage(filamentUsage, result) {
    if (!filamentUsage) {
      result.sanitizedData.filamentUsage = null;
      return;
    }

    if (typeof filamentUsage !== 'object') {
      result.errors.push('Filament usage must be an object');
      result.sanitizedData.filamentUsage = null;
      return;
    }

    const { value, unit } = filamentUsage;

    // Validate unit
    if (!unit || !this.validUnits.includes(unit)) {
      result.errors.push(`Invalid filament unit: ${unit}. Must be one of: ${this.validUnits.join(', ')}`);
      result.sanitizedData.filamentUsage = null;
      return;
    }

    // Validate and sanitize value
    const sanitizedValue = this.sanitizeNumber(value);
    if (sanitizedValue === null) {
      result.errors.push('Filament usage value must be a valid number');
      result.sanitizedData.filamentUsage = null;
      return;
    }

    // Check reasonable limits
    const limits = this.limits.filament[unit];
    if (sanitizedValue < limits.min) {
      result.isValid = false;
      result.errors.push(`Filament usage too low: ${sanitizedValue} ${unit} (minimum: ${limits.min})`);
      result.sanitizedData.filamentUsage = null;
      return;
    }

    if (sanitizedValue > limits.max) {
      result.warnings.push(`Unusually high filament usage: ${sanitizedValue} ${unit}. Please verify this is correct.`);
    }

    // Check for suspicious values that might indicate parsing errors
    if (unit === 'meters' && sanitizedValue > 100) {
      result.warnings.push(`Very high filament usage in meters: ${sanitizedValue}m. This may indicate a unit conversion error.`);
    }

    if (unit === 'grams' && sanitizedValue < 1) {
      result.warnings.push(`Very low filament weight: ${sanitizedValue}g. This may indicate incomplete data.`);
    }

    result.sanitizedData.filamentUsage = {
      value: Math.round(sanitizedValue * 1000) / 1000, // Round to 3 decimal places
      unit: unit
    };
  }

  /**
   * Validate print time data
   * @param {Object} printTime - Print time data
   * @param {Object} result - Result object to populate
   */
  validatePrintTime(printTime, result) {
    if (!printTime) {
      result.sanitizedData.printTime = null;
      return;
    }

    if (typeof printTime !== 'object') {
      result.errors.push('Print time must be an object');
      result.sanitizedData.printTime = null;
      return;
    }

    const { hours, minutes } = printTime;

    // Validate and sanitize hours
    const sanitizedHours = this.sanitizeInteger(hours);
    if (sanitizedHours === null) {
      result.errors.push('Print time hours must be a valid integer');
      result.sanitizedData.printTime = null;
      return;
    }

    // Validate and sanitize minutes
    const sanitizedMinutes = this.sanitizeInteger(minutes);
    if (sanitizedMinutes === null) {
      result.errors.push('Print time minutes must be a valid integer');
      result.sanitizedData.printTime = null;
      return;
    }

    // Check ranges
    if (sanitizedHours < this.limits.printTime.hours.min || sanitizedHours > this.limits.printTime.hours.max) {
      result.isValid = false;
      result.errors.push(`Print time hours out of range: ${sanitizedHours} (must be 0-${this.limits.printTime.hours.max})`);
      result.sanitizedData.printTime = null;
      return;
    }

    if (sanitizedMinutes < this.limits.printTime.minutes.min || sanitizedMinutes > this.limits.printTime.minutes.max) {
      result.isValid = false;
      result.errors.push(`Print time minutes out of range: ${sanitizedMinutes} (must be 0-59)`);
      result.sanitizedData.printTime = null;
      return;
    }

    // Check for suspicious values
    if (sanitizedHours > 48) {
      result.warnings.push(`Very long print time: ${sanitizedHours}h ${sanitizedMinutes}m. Please verify this is correct.`);
    }

    if (sanitizedHours === 0 && sanitizedMinutes < 5) {
      result.warnings.push(`Very short print time: ${sanitizedMinutes}m. This may indicate incomplete data.`);
    }

    result.sanitizedData.printTime = {
      hours: sanitizedHours,
      minutes: sanitizedMinutes
    };
  }

  /**
   * Validate material type
   * @param {string} materialType - Material type
   * @param {Object} result - Result object to populate
   */
  validateMaterialType(materialType, result) {
    if (!materialType) {
      result.sanitizedData.materialType = null;
      return;
    }

    // Sanitize string input
    const sanitizedMaterial = this.sanitizeString(materialType);
    if (!sanitizedMaterial) {
      result.errors.push('Material type must be a valid string');
      result.sanitizedData.materialType = null;
      return;
    }

    // Check if it's a valid material
    if (!this.validMaterials.includes(sanitizedMaterial)) {
      result.warnings.push(`Unknown material type: ${sanitizedMaterial}. Using default material settings.`);
      // Still allow it but with a warning
    }

    result.sanitizedData.materialType = sanitizedMaterial;
  }

  /**
   * Validate volume data
   * @param {number} volume - Volume in mm³
   * @param {Object} result - Result object to populate
   */
  validateVolume(volume, result) {
    if (volume === null || volume === undefined) {
      result.sanitizedData.volume = null;
      return;
    }

    const sanitizedVolume = this.sanitizeNumber(volume);
    if (sanitizedVolume === null) {
      result.errors.push('Volume must be a valid number');
      result.sanitizedData.volume = null;
      return;
    }

    if (sanitizedVolume <= 0) {
      result.errors.push('Volume must be greater than zero');
      result.sanitizedData.volume = null;
      return;
    }

    if (sanitizedVolume < this.limits.volume.min) {
      result.warnings.push(`Very small volume: ${sanitizedVolume} mm³. This may indicate a parsing error.`);
    }

    if (sanitizedVolume > this.limits.volume.max) {
      result.warnings.push(`Very large volume: ${(sanitizedVolume / 1000000).toFixed(1)} cm³. Please verify this is correct.`);
    }

    result.sanitizedData.volume = Math.round(sanitizedVolume * 1000) / 1000; // Round to 3 decimal places
  }

  /**
   * Validate slicer info data
   * @param {Object} slicerInfo - Slicer information
   * @param {Object} result - Result object to populate
   */
  validateSlicerInfo(slicerInfo, result) {
    if (!slicerInfo) {
      result.sanitizedData.slicerInfo = {
        software: null,
        version: null,
        settings: {}
      };
      return;
    }

    const sanitizedSlicerInfo = {
      software: null,
      version: null,
      settings: {}
    };

    // Validate software name
    if (slicerInfo.software) {
      sanitizedSlicerInfo.software = this.sanitizeString(slicerInfo.software, 50);
      if (!sanitizedSlicerInfo.software) {
        result.warnings.push('Invalid slicer software name');
      }
    }

    // Validate version
    if (slicerInfo.version) {
      sanitizedSlicerInfo.version = this.sanitizeString(slicerInfo.version, 20);
      if (!sanitizedSlicerInfo.version) {
        result.warnings.push('Invalid slicer version');
      }
    }

    // Validate settings
    if (slicerInfo.settings && typeof slicerInfo.settings === 'object') {
      sanitizedSlicerInfo.settings = this.validateSlicerSettings(slicerInfo.settings, result);
    }

    result.sanitizedData.slicerInfo = sanitizedSlicerInfo;
  }

  /**
   * Validate slicer settings
   * @param {Object} settings - Slicer settings
   * @param {Object} result - Result object to populate
   * @returns {Object} - Sanitized settings
   */
  validateSlicerSettings(settings, result) {
    const sanitizedSettings = {};

    for (const [key, value] of Object.entries(settings)) {
      // Sanitize key name
      const sanitizedKey = this.sanitizeString(key, 50);
      if (!sanitizedKey) {
        result.warnings.push(`Invalid setting key: ${key}`);
        continue;
      }

      // Validate specific known settings
      if (this.limits.settings[sanitizedKey]) {
        const sanitizedValue = this.sanitizeNumber(value);
        if (sanitizedValue !== null) {
          const limits = this.limits.settings[sanitizedKey];
          if (sanitizedValue >= limits.min && sanitizedValue <= limits.max) {
            sanitizedSettings[sanitizedKey] = sanitizedValue;
          } else {
            result.warnings.push(`Setting ${sanitizedKey} out of range: ${sanitizedValue} (expected ${limits.min}-${limits.max})`);
          }
        }
      } else if (sanitizedKey.includes('temperature') || sanitizedKey.includes('temp')) {
        // Temperature validation
        const sanitizedValue = this.sanitizeNumber(value);
        if (sanitizedValue !== null) {
          if (sanitizedValue >= this.limits.temperature.min && sanitizedValue <= this.limits.temperature.max) {
            sanitizedSettings[sanitizedKey] = sanitizedValue;
          } else {
            result.warnings.push(`Temperature ${sanitizedKey} out of range: ${sanitizedValue}°C`);
          }
        }
      } else {
        // Generic validation for other settings
        if (typeof value === 'number') {
          const sanitizedValue = this.sanitizeNumber(value);
          if (sanitizedValue !== null && isFinite(sanitizedValue)) {
            sanitizedSettings[sanitizedKey] = sanitizedValue;
          }
        } else if (typeof value === 'string') {
          const sanitizedValue = this.sanitizeString(value, 100);
          if (sanitizedValue) {
            sanitizedSettings[sanitizedKey] = sanitizedValue;
          }
        }
      }
    }

    return sanitizedSettings;
  }

  /**
   * File type specific validation
   * @param {Object} data - Original data
   * @param {string} fileType - File type
   * @param {Object} result - Result object to populate
   */
  validateFileTypeSpecific(data, fileType, result) {
    switch (fileType) {
      case 'stl':
        if (!result.sanitizedData.volume) {
          result.warnings.push('STL file should contain volume data for accurate material estimation');
        }
        if (result.sanitizedData.filamentUsage && !result.sanitizedData.volume) {
          result.warnings.push('Filament usage without volume data may be inaccurate for STL files');
        }
        break;

      case 'gcode':
        if (!result.sanitizedData.filamentUsage && !result.sanitizedData.printTime) {
          result.warnings.push('G-code file should contain filament usage or print time data');
        }
        break;

      case 'bgcode':
        if (!result.sanitizedData.filamentUsage) {
          result.warnings.push('BGcode file should contain filament usage data');
        }
        break;

      default:
        // Unknown file type, no specific validation
        break;
    }
  }

  /**
   * Sanitize numeric input
   * @param {any} value - Value to sanitize
   * @returns {number|null} - Sanitized number or null if invalid
   */
  sanitizeNumber(value) {
    if (value === null || value === undefined) {
      return null;
    }

    // Convert to number
    const num = Number(value);
    
    // Check if it's a valid number
    if (isNaN(num) || !isFinite(num)) {
      return null;
    }

    return num;
  }

  /**
   * Sanitize integer input
   * @param {any} value - Value to sanitize
   * @returns {number|null} - Sanitized integer or null if invalid
   */
  sanitizeInteger(value) {
    const num = this.sanitizeNumber(value);
    if (num === null) {
      return null;
    }

    return Math.floor(num);
  }

  /**
   * Sanitize string input
   * @param {any} value - Value to sanitize
   * @param {number} maxLength - Maximum allowed length
   * @returns {string|null} - Sanitized string or null if invalid
   */
  sanitizeString(value, maxLength = 255) {
    if (value === null || value === undefined) {
      return null;
    }

    // Convert to string
    let str = String(value).trim();

    // Remove control characters and non-printable characters first
    str = str.replace(/[\x00-\x1F\x7F-\x9F]/g, '');

    // Check for security issues after cleaning
    if (this.containsSuspiciousContent(str)) {
      return null;
    }

    // Limit length
    if (str.length > maxLength) {
      str = str.substring(0, maxLength);
    }

    return str.length > 0 ? str : null;
  }

  /**
   * Check for suspicious content that might indicate security issues
   * @param {string} str - String to check
   * @returns {boolean} - True if suspicious content found
   */
  containsSuspiciousContent(str) {
    // Check for common injection patterns
    const suspiciousPatterns = [
      /<script/i,
      /javascript:/i,
      /on\w+\s*=/i,
      /\.\.\//,
      /\.\.\\/,
      /\0/,
      /\x00/,
      /%00/,
      /\${/,
      /\$\(/,
      /`/,
      /eval\s*\(/i,
      /exec\s*\(/i,
      /system\s*\(/i
    ];

    return suspiciousPatterns.some(pattern => pattern.test(str));
  }

  /**
   * Validate filename for security
   * @param {string} filename - Filename to validate
   * @returns {Object} - Validation result
   */
  validateFilename(filename) {
    const result = {
      isValid: true,
      sanitizedFilename: filename,
      warnings: []
    };

    if (!filename || typeof filename !== 'string') {
      result.isValid = false;
      return result;
    }

    // Check for path traversal attempts
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      result.warnings.push('Filename contains path characters');
      result.sanitizedFilename = filename.replace(/[\/\\\.]/g, '_');
    }

    // Check for suspicious characters
    if (/[<>:"|?*\x00-\x1F]/.test(filename)) {
      result.warnings.push('Filename contains invalid characters');
      result.sanitizedFilename = filename.replace(/[<>:"|?*\x00-\x1F]/g, '_');
    }

    // Limit length
    if (filename.length > 255) {
      result.warnings.push('Filename too long');
      result.sanitizedFilename = filename.substring(0, 255);
    }

    return result;
  }
}

export default ValidationUtils;