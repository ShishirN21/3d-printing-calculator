/**
 * Quantity validation utility for print quantity multiplier feature
 * Handles integer conversion, range checking (1-999), and error cases
 */

class QuantityValidator {
  constructor() {
    this.MIN_QUANTITY = 1;
    this.MAX_QUANTITY = 999;
  }

  /**
   * Validate and sanitize quantity input
   * @param {any} value - Input value to validate
   * @returns {Object} - Validation result with sanitized value and error info
   */
  validateQuantity(value) {
    const result = {
      isValid: true,
      sanitizedValue: 1,
      errorMessage: null,
      warningMessage: null
    };

    // Handle null, undefined, or empty string
    if (value === null || value === undefined || value === '') {
      result.warningMessage = 'Quantity field is empty, using default value of 1';
      return result;
    }

    // Check for non-string, non-number types first
    if (typeof value === 'boolean' || Array.isArray(value) || 
        (typeof value === 'object' && value !== null)) {
      result.isValid = false;
      result.errorMessage = 'Quantity must be a valid number';
      result.sanitizedValue = 1;
      return result;
    }

    // Check for whitespace-only strings
    if (typeof value === 'string' && value.trim() === '') {
      result.isValid = false;
      result.errorMessage = 'Quantity must be a valid number';
      result.sanitizedValue = 1;
      return result;
    }

    // Convert to number and check if it's numeric
    const numericValue = Number(value);
    
    // Check for non-numeric input
    if (isNaN(numericValue) || !isFinite(numericValue)) {
      result.isValid = false;
      result.errorMessage = 'Quantity must be a valid number';
      result.sanitizedValue = 1; // Revert to default
      return result;
    }

    // Handle decimal values - round down to nearest integer
    let integerValue = Math.floor(numericValue);
    if (numericValue !== integerValue && numericValue > 0) {
      result.warningMessage = `Decimal value rounded down from ${numericValue} to ${integerValue}`;
    }

    // Check minimum value (less than 1)
    if (integerValue < this.MIN_QUANTITY) {
      result.isValid = false;
      result.errorMessage = `Quantity must be at least ${this.MIN_QUANTITY}`;
      result.sanitizedValue = this.MIN_QUANTITY;
      return result;
    }

    // Check maximum value (greater than 999)
    if (integerValue > this.MAX_QUANTITY) {
      result.isValid = false;
      result.errorMessage = `Quantity cannot exceed ${this.MAX_QUANTITY}`;
      result.sanitizedValue = this.MAX_QUANTITY;
      return result;
    }

    // Valid quantity
    result.sanitizedValue = integerValue;
    return result;
  }

  /**
   * Quick validation that returns just the sanitized value
   * @param {any} value - Input value to validate
   * @returns {number} - Sanitized quantity value (1-999)
   */
  sanitizeQuantity(value) {
    const result = this.validateQuantity(value);
    return result.sanitizedValue;
  }

  /**
   * Check if a quantity value is valid without sanitization
   * @param {any} value - Input value to check
   * @returns {boolean} - True if valid, false otherwise
   */
  isValidQuantity(value) {
    const result = this.validateQuantity(value);
    return result.isValid && !result.warningMessage;
  }

  /**
   * Get the valid range for quantity values
   * @returns {Object} - Object with min and max values
   */
  getValidRange() {
    return {
      min: this.MIN_QUANTITY,
      max: this.MAX_QUANTITY
    };
  }
}

export default QuantityValidator;