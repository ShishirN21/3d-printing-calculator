import QuantityValidator from '../QuantityValidator';

describe('QuantityValidator', () => {
  let validator;

  beforeEach(() => {
    validator = new QuantityValidator();
  });

  describe('validateQuantity', () => {
    describe('valid inputs', () => {
      test('should accept valid integer within range', () => {
        const result = validator.validateQuantity(5);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(5);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBeNull();
      });

      test('should accept minimum valid value (1)', () => {
        const result = validator.validateQuantity(1);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBeNull();
      });

      test('should accept maximum valid value (999)', () => {
        const result = validator.validateQuantity(999);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(999);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBeNull();
      });

      test('should accept string numbers within range', () => {
        const result = validator.validateQuantity('42');
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(42);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBeNull();
      });

      test('should accept large valid numbers', () => {
        const result = validator.validateQuantity(500);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(500);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBeNull();
      });
    });

    describe('decimal value handling', () => {
      test('should round down decimal values and show warning', () => {
        const result = validator.validateQuantity(5.7);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(5);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBe('Decimal value rounded down from 5.7 to 5');
      });

      test('should round down string decimal values', () => {
        const result = validator.validateQuantity('3.9');
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(3);
        expect(result.warningMessage).toBe('Decimal value rounded down from 3.9 to 3');
      });

      test('should handle decimal values at boundaries', () => {
        const result = validator.validateQuantity(999.9);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(999);
        expect(result.warningMessage).toBe('Decimal value rounded down from 999.9 to 999');
      });

      test('should not show warning for whole numbers as decimals', () => {
        const result = validator.validateQuantity(5.0);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(5);
        expect(result.warningMessage).toBeNull();
      });
    });

    describe('invalid inputs - non-numeric', () => {
      test('should reject non-numeric strings', () => {
        const result = validator.validateQuantity('abc');
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
        expect(result.warningMessage).toBeNull();
      });

      test('should reject mixed alphanumeric strings', () => {
        const result = validator.validateQuantity('5abc');
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should reject special characters', () => {
        const result = validator.validateQuantity('!@#$');
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should reject boolean values', () => {
        const result = validator.validateQuantity(true);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should reject objects', () => {
        const result = validator.validateQuantity({});
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should reject arrays', () => {
        const result = validator.validateQuantity([5]);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });
    });

    describe('invalid inputs - out of range', () => {
      test('should reject values less than 1', () => {
        const result = validator.validateQuantity(0);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be at least 1');
        expect(result.warningMessage).toBeNull();
      });

      test('should reject negative values', () => {
        const result = validator.validateQuantity(-5);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be at least 1');
      });

      test('should reject values greater than 999', () => {
        const result = validator.validateQuantity(1000);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(999);
        expect(result.errorMessage).toBe('Quantity cannot exceed 999');
        expect(result.warningMessage).toBeNull();
      });

      test('should reject very large values', () => {
        const result = validator.validateQuantity(9999);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(999);
        expect(result.errorMessage).toBe('Quantity cannot exceed 999');
      });

      test('should reject string values out of range', () => {
        const result = validator.validateQuantity('1500');
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(999);
        expect(result.errorMessage).toBe('Quantity cannot exceed 999');
      });
    });

    describe('edge cases', () => {
      test('should handle null input with warning', () => {
        const result = validator.validateQuantity(null);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBe('Quantity field is empty, using default value of 1');
      });

      test('should handle undefined input with warning', () => {
        const result = validator.validateQuantity(undefined);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBe('Quantity field is empty, using default value of 1');
      });

      test('should handle empty string with warning', () => {
        const result = validator.validateQuantity('');
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBeNull();
        expect(result.warningMessage).toBe('Quantity field is empty, using default value of 1');
      });

      test('should reject Infinity', () => {
        const result = validator.validateQuantity(Infinity);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should reject -Infinity', () => {
        const result = validator.validateQuantity(-Infinity);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should reject NaN', () => {
        const result = validator.validateQuantity(NaN);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should handle whitespace strings', () => {
        const result = validator.validateQuantity('   ');
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be a valid number');
      });

      test('should handle string with leading/trailing whitespace', () => {
        const result = validator.validateQuantity('  5  ');
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(5);
        expect(result.errorMessage).toBeNull();
      });
    });

    describe('boundary conditions', () => {
      test('should handle boundary value 1 correctly', () => {
        const result = validator.validateQuantity(1);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(1);
      });

      test('should handle boundary value 999 correctly', () => {
        const result = validator.validateQuantity(999);
        expect(result.isValid).toBe(true);
        expect(result.sanitizedValue).toBe(999);
      });

      test('should reject boundary value 0', () => {
        const result = validator.validateQuantity(0);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
      });

      test('should reject boundary value 1000', () => {
        const result = validator.validateQuantity(1000);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(999);
      });

      test('should handle decimal at lower boundary', () => {
        const result = validator.validateQuantity(0.9);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(1);
        expect(result.errorMessage).toBe('Quantity must be at least 1');
      });

      test('should handle decimal at upper boundary', () => {
        const result = validator.validateQuantity(1000.1);
        expect(result.isValid).toBe(false);
        expect(result.sanitizedValue).toBe(999);
        expect(result.errorMessage).toBe('Quantity cannot exceed 999');
      });
    });
  });

  describe('sanitizeQuantity', () => {
    test('should return sanitized value for valid input', () => {
      expect(validator.sanitizeQuantity(5)).toBe(5);
      expect(validator.sanitizeQuantity('10')).toBe(10);
      expect(validator.sanitizeQuantity(999)).toBe(999);
    });

    test('should return default value for invalid input', () => {
      expect(validator.sanitizeQuantity('abc')).toBe(1);
      expect(validator.sanitizeQuantity(-5)).toBe(1);
      expect(validator.sanitizeQuantity(null)).toBe(1);
    });

    test('should return clamped value for out-of-range input', () => {
      expect(validator.sanitizeQuantity(0)).toBe(1);
      expect(validator.sanitizeQuantity(1000)).toBe(999);
      expect(validator.sanitizeQuantity(9999)).toBe(999);
    });

    test('should handle decimal values', () => {
      expect(validator.sanitizeQuantity(5.7)).toBe(5);
      expect(validator.sanitizeQuantity(999.9)).toBe(999);
    });
  });

  describe('isValidQuantity', () => {
    test('should return true for valid quantities', () => {
      expect(validator.isValidQuantity(1)).toBe(true);
      expect(validator.isValidQuantity(5)).toBe(true);
      expect(validator.isValidQuantity(999)).toBe(true);
      expect(validator.isValidQuantity('42')).toBe(true);
    });

    test('should return false for invalid quantities', () => {
      expect(validator.isValidQuantity('abc')).toBe(false);
      expect(validator.isValidQuantity(-1)).toBe(false);
      expect(validator.isValidQuantity(0)).toBe(false);
      expect(validator.isValidQuantity(1000)).toBe(false);
      expect(validator.isValidQuantity(null)).toBe(false);
    });

    test('should return false for decimal values (due to warning)', () => {
      expect(validator.isValidQuantity(5.5)).toBe(false);
      expect(validator.isValidQuantity('3.7')).toBe(false);
    });

    test('should return true for whole numbers as decimals', () => {
      expect(validator.isValidQuantity(5.0)).toBe(true);
    });
  });

  describe('getValidRange', () => {
    test('should return correct range', () => {
      const range = validator.getValidRange();
      expect(range.min).toBe(1);
      expect(range.max).toBe(999);
    });

    test('should return object with min and max properties', () => {
      const range = validator.getValidRange();
      expect(range).toHaveProperty('min');
      expect(range).toHaveProperty('max');
      expect(typeof range.min).toBe('number');
      expect(typeof range.max).toBe('number');
    });
  });
});