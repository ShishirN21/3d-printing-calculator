# Implementation Plan

- [x] 1. Add quantity input validation utility
  - Create quantity validation function that handles integer conversion, range checking (1-999), and error cases
  - Write unit tests for validation function covering valid inputs, invalid inputs, edge cases, and boundary conditions
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 2. Implement quantity input field in App component
  - Add printQuantity field to inputs state with default value of 1
  - Create quantity input field in the "Slicer Info" section with proper validation and error handling
  - Implement updateInput handler integration for quantity changes with immediate validation
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 3. Enhance calculator module for quantity multiplication
  - Modify estimate function to accept quantity parameter and apply multiplication to relevant values
  - Create quantity-aware results structure that includes both per-unit and total calculations
  - Implement proper decimal precision handling for multiplied values
  - Write unit tests for calculator quantity logic covering multiplication accuracy and edge cases
  - _Requirements: 1.4, 1.5_

- [x] 4. Update results display logic for quantity awareness
  - Modify results section to conditionally display "Total for X copies" labels when quantity > 1
  - Implement per-unit value display alongside totals when quantity > 1
  - Add tooltip functionality showing per-unit calculations for multiplied values
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 5. Implement session persistence for quantity value
  - Add quantity state persistence during file uploads and input changes
  - Ensure quantity resets to 1 on page refresh while maintaining session-level persistence
  - Test quantity retention across multiple file uploads in same session
  - _Requirements: 3.1, 3.2, 3.3_

- [ ] 6. Integrate quantity with DataOverrideControls component
  - Modify override application logic to respect current quantity setting
  - Ensure quantity multiplication applies to final totals after override values are applied
  - Update override preview calculations to show quantity-multiplied results
  - _Requirements: 3.4_

- [ ] 7. Add comprehensive error handling and user feedback
  - Implement error messages for invalid quantity inputs with clear user guidance
  - Add visual validation states for quantity input field (valid/invalid/warning)
  - Create user-friendly error recovery for out-of-range values
  - Test error handling for all validation scenarios defined in requirements
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [ ] 8. Update PDF generation to include quantity information
  - Modify generateProposal function to include quantity details in service description
  - Update cost breakdown table to show per-unit and total calculations when quantity > 1
  - Ensure PDF formatting properly handles quantity-multiplied values and labels
  - _Requirements: 2.1, 2.2_

- [ ] 9. Create integration tests for quantity workflow
  - Write tests for complete quantity workflow: input → validation → calculation → display
  - Test quantity interaction with file upload and data override features
  - Verify quantity persistence and reset behavior across different user scenarios
  - Test edge cases and error conditions in integrated environment
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 3.2, 3.3_

- [ ] 10. Implement accessibility and usability enhancements
  - Add proper ARIA labels and descriptions for quantity input field
  - Ensure keyboard navigation works correctly for quantity controls
  - Add screen reader support for quantity-related status messages and tooltips
  - Test usability with various input methods and assistive technologies
  - _Requirements: 2.4, 4.1, 4.2, 4.3, 4.4, 4.5_