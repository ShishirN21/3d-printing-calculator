# Design Document

## Overview

The print quantity multiplier feature extends the existing 3D printing cost calculator to support batch printing calculations. Users can specify how many copies of a part they want to print, and the system will automatically multiply all relevant values (filament usage, cost, and print time) by the specified quantity.

This feature integrates seamlessly with the existing application architecture, adding a new input field and modifying the calculation and display logic to handle quantity multiplication.

## Architecture

### Component Integration

The print quantity feature will integrate with the existing React component structure:

- **App.js**: Main state management and calculation orchestration
- **DataOverrideControls.js**: Enhanced to handle quantity in override calculations
- **ParsedDataSummary.js**: Updated to show per-unit vs total calculations
- **calculator.js**: Modified to accept and apply quantity multipliers

### State Management

The quantity value will be managed in the main App component's `inputs` state object as `printQuantity` with a default value of 1. This ensures consistency with other input fields and enables proper state persistence during the user session.

### Calculation Flow

```mermaid
graph TD
    A[User Input: Quantity] --> B[Validate Quantity]
    B --> C[Store in App State]
    C --> D[Pass to Calculator]
    D --> E[Calculate Base Values]
    E --> F[Apply Quantity Multiplier]
    F --> G[Return Multiplied Results]
    G --> H[Display Total Values]
    H --> I[Show Per-Unit Breakdown]
```

## Components and Interfaces

### Input Component Enhancement

The quantity input will be added to the existing "Slicer Info" section in App.js:

```javascript
<div className="input-row">
  <label>Print Quantity</label>
  <input 
    type="number" 
    min="1"
    max="999"
    value={inputs.printQuantity || 1}
    onChange={(e) => updateInput('printQuantity', validateQuantity(e.target.value))}
    placeholder="1"
  />
</div>
```

### Calculator Interface

The `estimate()` function in calculator.js will be enhanced to accept a quantity parameter:

```javascript
export function estimate(inputs, quantity = 1) {
  // Existing calculation logic
  const baseResults = calculateBase(inputs);
  
  // Apply quantity multiplier
  return applyQuantityMultiplier(baseResults, quantity);
}
```

### Results Display Enhancement

Results will show both per-unit and total values when quantity > 1:

- **Quantity = 1**: Standard display (no change)
- **Quantity > 1**: Enhanced display with "Total for X copies" labels and per-unit tooltips

## Data Models

### Quantity Validation

```javascript
const validateQuantity = (value) => {
  const parsed = parseInt(value);
  if (isNaN(parsed) || parsed < 1) return 1;
  if (parsed > 999) return 999;
  return parsed;
};
```

### Enhanced Results Structure

```javascript
const results = {
  // Existing structure
  units: { feetUsed, hours },
  lineItems: { pricePerFoot, filamentCharge, labor },
  total: totalCost,
  
  // New quantity-aware structure
  quantity: printQuantity,
  perUnit: {
    feetUsed: baseFeetUsed,
    hours: baseHours,
    filamentCharge: baseFilamentCharge,
    labor: baseLabor,
    total: baseTotal
  },
  totals: {
    feetUsed: baseFeetUsed * quantity,
    hours: baseHours * quantity,
    filamentCharge: baseFilamentCharge * quantity,
    labor: baseLabor * quantity,
    total: baseTotal * quantity
  }
};
```

## Error Handling

### Input Validation

1. **Non-numeric input**: Display error message and revert to last valid value
2. **Out of range values**: Clamp to valid range (1-999) and show warning
3. **Decimal values**: Round down to nearest integer
4. **Empty field**: Default to quantity 1

### Calculation Safety

1. **Division by zero protection**: Ensure quantity is never 0
2. **Overflow protection**: Validate that multiplied values don't exceed reasonable limits
3. **Precision handling**: Maintain appropriate decimal precision in multiplied results

## Testing Strategy

### Unit Tests

1. **Quantity validation function**
   - Test valid inputs (1-999)
   - Test invalid inputs (0, negative, > 999, non-numeric)
   - Test edge cases (empty string, decimal values)

2. **Calculator multiplication logic**
   - Test quantity = 1 (no change in behavior)
   - Test quantity > 1 (proper multiplication)
   - Test precision preservation

3. **Results formatting**
   - Test display logic for quantity = 1
   - Test display logic for quantity > 1
   - Test tooltip content generation

### Integration Tests

1. **End-to-end quantity workflow**
   - Upload file → Set quantity → Verify calculations
   - Change quantity → Verify recalculation
   - Apply overrides with quantity → Verify combined logic

2. **State persistence**
   - Set quantity → Upload new file → Verify quantity retained
   - Refresh page → Verify quantity reset to 1

### User Experience Tests

1. **Input validation feedback**
   - Test error messages for invalid inputs
   - Test visual feedback for validation states

2. **Display clarity**
   - Test readability of per-unit vs total displays
   - Test tooltip functionality and content

## Implementation Phases

### Phase 1: Core Functionality
- Add quantity input field to UI
- Implement quantity validation
- Modify calculator to accept quantity parameter
- Update results display for basic multiplication

### Phase 2: Enhanced Display
- Add per-unit vs total value displays
- Implement conditional labeling based on quantity
- Add tooltips for quantity-multiplied values

### Phase 3: Integration & Polish
- Integrate with DataOverrideControls component
- Add session persistence for quantity value
- Implement comprehensive error handling
- Add user feedback and validation messages

### Phase 4: Testing & Validation
- Comprehensive unit test coverage
- Integration testing with existing features
- User experience validation
- Performance testing with edge cases