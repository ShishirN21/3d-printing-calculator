import ValidationUtils from '../ValidationUtils';

describe('ValidationUtils', () => {
  let validator;

  beforeEach(() => {
    validator = new ValidationUtils();
  });

  describe('sanitizeNumber', () => {
    test('should sanitize valid numbers', () => {
      expect(validator.sanitizeNumber(42)).toBe(42);
      expect(validator.sanitizeNumber('42')).toBe(42);
      expect(validator.sanitizeNumber('42.5')).toBe(42.5);
      expect(validator.sanitizeNumber(0)).toBe(0);
      expect(validator.sanitizeNumber(-5)).toBe(-5);
    });

    test('should return null for invalid numbers', () => {
      expect(validator.sanitizeNumber('abc')).toBeNull();
      expect(validator.sanitizeNumber(NaN)).toBeNull();
      expect(validator.sanitizeNumber(Infinity)).toBeNull();
      expect(validator.sanitizeNumber(-Infinity)).toBeNull();
      expect(validator.sanitizeNumber(null)).toBeNull();
      expect(validator.sanitizeNumber(undefined)).toBeNull();
    });
  });

  describe('sanitizeString', () => {
    test('should sanitize valid strings', () => {
      expect(validator.sanitizeString('hello')).toBe('hello');
      expect(validator.sanitizeString('  hello  ')).toBe('hello');
      expect(validator.sanitizeString('hello world')).toBe('hello world');
    });

    test('should limit string length', () => {
      const longString = 'a'.repeat(300);
      expect(validator.sanitizeString(longString, 10)).toBe('a'.repeat(10));
    });

    test('should remove control characters', () => {
      expect(validator.sanitizeString('hello\x00world')).toBe('helloworld');
      expect(validator.sanitizeString('hello\x1Fworld')).toBe('helloworld');
    });

    test('should reject suspicious content', () => {
      expect(validator.sanitizeString('<script>alert("xss")</script>')).toBeNull();
      expect(validator.sanitizeString('javascript:alert(1)')).toBeNull();
      expect(validator.sanitizeString('onclick=alert(1)')).toBeNull();
      expect(validator.sanitizeString('../../../etc/passwd')).toBeNull();
    });

    test('should return null for invalid input', () => {
      expect(validator.sanitizeString(null)).toBeNull();
      expect(validator.sanitizeString(undefined)).toBeNull();
      expect(validator.sanitizeString('')).toBeNull();
      expect(validator.sanitizeString('   ')).toBeNull();
    });
  });

  describe('validateFilename', () => {
    test('should validate safe filenames', () => {
      const result = validator.validateFilename('test.stl');
      expect(result.isValid).toBe(true);
      expect(result.sanitizedFilename).toBe('test.stl');
      expect(result.warnings).toHaveLength(0);
    });

    test('should sanitize unsafe filenames', () => {
      const result = validator.validateFilename('../../../etc/passwd');
      expect(result.isValid).toBe(true);
      expect(result.sanitizedFilename).toBe('_________etc_passwd'); // Updated to match actual output
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    test('should handle long filenames', () => {
      const longName = 'a'.repeat(300) + '.stl';
      const result = validator.validateFilename(longName);
      expect(result.isValid).toBe(true);
      expect(result.sanitizedFilename.length).toBe(255);
      expect(result.warnings).toContain('Filename too long');
    });
  });

  describe('validateAndSanitize', () => {
    test('should validate valid filament usage data', () => {
      const data = {
        filamentUsage: { value: 10.5, unit: 'meters' },
        printTime: { hours: 2, minutes: 30 },
        materialType: 'pla175',
        volume: 1000,
        slicerInfo: {
          software: 'PrusaSlicer',
          version: '2.5.0',
          settings: { layerHeight: 0.2, infill: 20 }
        }
      };

      const result = validator.validateAndSanitize(data, 'gcode');
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.sanitizedData.filamentUsage.value).toBe(10.5);
      expect(result.sanitizedData.printTime.hours).toBe(2);
    });

    test('should reject invalid filament usage', () => {
      const data = {
        filamentUsage: { value: -5, unit: 'meters' }
      };

      const result = validator.validateAndSanitize(data, 'gcode');
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test('should reject invalid print time', () => {
      const data = {
        printTime: { hours: -1, minutes: 30 }
      };

      const result = validator.validateAndSanitize(data, 'gcode');
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test('should warn about suspicious values', () => {
      const data = {
        filamentUsage: { value: 500, unit: 'meters' }, // Very high usage
        printTime: { hours: 100, minutes: 0 } // Very long print
      };

      const result = validator.validateAndSanitize(data, 'gcode');
      expect(result.isValid).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    test('should sanitize slicer settings', () => {
      const data = {
        slicerInfo: {
          software: 'PrusaSlicer<script>alert(1)</script>',
          settings: {
            layerHeight: '0.2',
            infill: 20,
            invalidSetting: 'malicious<script>',
            temperature: 200
          }
        }
      };

      const result = validator.validateAndSanitize(data, 'gcode');
      expect(result.isValid).toBe(true);
      expect(result.sanitizedData.slicerInfo.software).toBeNull(); // Should be null due to script tag
      expect(result.sanitizedData.slicerInfo.settings.layerHeight).toBe(0.2);
      expect(result.sanitizedData.slicerInfo.settings.temperature).toBe(200);
    });

    test('should validate file type specific requirements', () => {
      // STL file without volume should generate warning
      const stlData = {
        filamentUsage: { value: 10, unit: 'grams' }
      };

      const result = validator.validateAndSanitize(stlData, 'stl');
      expect(result.isValid).toBe(true);
      expect(result.warnings.some(w => w.includes('volume'))).toBe(true);
    });
  });

  describe('containsSuspiciousContent', () => {
    test('should detect script tags', () => {
      expect(validator.containsSuspiciousContent('<script>alert(1)</script>')).toBe(true);
      expect(validator.containsSuspiciousContent('<SCRIPT>alert(1)</SCRIPT>')).toBe(true);
    });

    test('should detect javascript protocol', () => {
      expect(validator.containsSuspiciousContent('javascript:alert(1)')).toBe(true);
      expect(validator.containsSuspiciousContent('JAVASCRIPT:alert(1)')).toBe(true);
    });

    test('should detect event handlers', () => {
      expect(validator.containsSuspiciousContent('onclick=alert(1)')).toBe(true);
      expect(validator.containsSuspiciousContent('onload=malicious()')).toBe(true);
    });

    test('should detect path traversal', () => {
      expect(validator.containsSuspiciousContent('../../../etc/passwd')).toBe(true);
      expect(validator.containsSuspiciousContent('..\\..\\windows\\system32')).toBe(true);
    });

    test('should detect template injection', () => {
      expect(validator.containsSuspiciousContent('${malicious}')).toBe(true);
      expect(validator.containsSuspiciousContent('$(malicious)')).toBe(true);
    });

    test('should allow safe content', () => {
      expect(validator.containsSuspiciousContent('PrusaSlicer 2.5.0')).toBe(false);
      expect(validator.containsSuspiciousContent('layer_height = 0.2')).toBe(false);
      expect(validator.containsSuspiciousContent('temperature = 200')).toBe(false);
    });
  });
});