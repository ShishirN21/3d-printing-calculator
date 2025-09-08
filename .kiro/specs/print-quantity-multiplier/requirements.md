# Requirements Document

## Introduction

This feature adds print quantity functionality to the 3D printing cost calculator, allowing users to specify how many copies of a part they want to print. The system will automatically multiply all calculated values (filament usage, cost, and print time) by the specified quantity to provide accurate totals for batch printing jobs.

## Requirements

### Requirement 1

**User Story:** As a 3D printing enthusiast, I want to specify how many copies of a part I need to print, so that I can see the total filament usage, cost, and time for my entire batch job.

#### Acceptance Criteria

1. WHEN the user uploads a 3D printing file THEN the system SHALL display a print quantity input field with a default value of 1
2. WHEN the user enters a quantity value THEN the system SHALL validate that it is a positive integer between 1 and 999
3. WHEN the user changes the quantity THEN the system SHALL immediately recalculate and update all displayed totals
4. WHEN quantity is greater than 1 THEN the system SHALL multiply filament usage, total cost, and print time by the quantity value
5. WHEN quantity is 1 THEN the system SHALL display original calculated values without modification

### Requirement 2

**User Story:** As a user, I want clear visual indication of quantity calculations, so that I can easily understand whether I'm seeing per-unit or total values.

#### Acceptance Criteria

1. WHEN quantity is greater than 1 THEN the system SHALL display labels indicating "Total for X copies" where X is the quantity
2. WHEN quantity is 1 THEN the system SHALL display standard labels without quantity references
3. WHEN displaying calculated results THEN the system SHALL show both per-unit and total values when quantity > 1
4. WHEN the user hovers over quantity-multiplied values THEN the system SHALL show a tooltip with the per-unit calculation

### Requirement 3

**User Story:** As a user, I want the quantity setting to persist during my session, so that I don't have to re-enter it when uploading multiple files for the same batch job.

#### Acceptance Criteria

1. WHEN the user sets a quantity value THEN the system SHALL remember this value for subsequent file uploads in the same session
2. WHEN the user refreshes the page THEN the system SHALL reset quantity to default value of 1
3. WHEN the user uploads a new file THEN the system SHALL apply the current quantity setting to the new calculations
4. WHEN the user manually changes override values THEN the system SHALL apply quantity multiplication to the final totals

### Requirement 4

**User Story:** As a user, I want input validation and error handling for quantity values, so that I can't accidentally enter invalid data that breaks the calculations.

#### Acceptance Criteria

1. WHEN the user enters a non-numeric value THEN the system SHALL display an error message and revert to the last valid value
2. WHEN the user enters a value less than 1 THEN the system SHALL display an error message and set the minimum value to 1
3. WHEN the user enters a value greater than 999 THEN the system SHALL display an error message and set the maximum value to 999
4. WHEN the user enters a decimal value THEN the system SHALL round down to the nearest integer
5. WHEN the quantity field is empty THEN the system SHALL treat it as quantity 1 and show a validation message