# Requirements Document

## Introduction

This feature adds file parsing capabilities to the 3D printing cost calculator, allowing users to upload STL, G-code, or BGcode files to automatically extract printing parameters and material usage data. This eliminates manual data entry errors and provides more accurate cost calculations based on actual slicer output.

## Requirements

### Requirement 1

**User Story:** As a makerspace operator, I want to upload G-code files so that filament usage and print time are automatically extracted and populated in the calculator.

#### Acceptance Criteria

1. WHEN a user uploads a G-code file THEN the system SHALL parse the file and extract filament length/weight and estimated print time
2. WHEN filament usage is found in the G-code THEN the system SHALL automatically populate the appropriate input field (meters/grams/inches)
3. WHEN print time is found in the G-code THEN the system SHALL convert it to h:mm format and populate the time field
4. WHEN material type is detected in G-code comments THEN the system SHALL select the appropriate material preset

### Requirement 2

**User Story:** As a makerspace operator, I want to upload STL files so that I can get volume-based material estimates for cost calculation.

#### Acceptance Criteria

1. WHEN a user uploads an STL file THEN the system SHALL calculate the volume of the 3D model
2. WHEN volume is calculated THEN the system SHALL estimate material usage based on infill percentage and selected material density
3. WHEN infill percentage is not specified THEN the system SHALL use a default of 20% infill
4. WHEN material density is not specified THEN the system SHALL use PLA density (1.24 g/cm³) as default

### Requirement 3

**User Story:** As a makerspace operator, I want to upload BGcode files so that I can extract Bambu Lab slicer data for accurate cost calculations.

#### Acceptance Criteria

1. WHEN a user uploads a BGcode file THEN the system SHALL parse the embedded metadata
2. WHEN BGcode contains filament usage data THEN the system SHALL extract and populate the usage fields
3. WHEN BGcode contains print time estimates THEN the system SHALL extract and populate the time field
4. WHEN BGcode contains material settings THEN the system SHALL select the appropriate material type

### Requirement 4

**User Story:** As a makerspace operator, I want the file parser to handle multiple file formats so that I can work with files from different slicers.

#### Acceptance Criteria

1. WHEN a user attempts to upload an unsupported file type THEN the system SHALL display an error message
2. WHEN file parsing fails THEN the system SHALL display a clear error message and allow manual input
3. WHEN multiple files are uploaded THEN the system SHALL process the most recent file
4. WHEN parsed data conflicts with manual input THEN the system SHALL ask user which values to use

### Requirement 5

**User Story:** As a makerspace operator, I want the parser to extract slicer settings so that calculations are based on actual print parameters.

#### Acceptance Criteria

1. WHEN G-code contains layer height information THEN the system SHALL display this in the results
2. WHEN G-code contains nozzle temperature settings THEN the system SHALL use this to validate material type
3. WHEN G-code contains speed settings THEN the system SHALL use this to refine time estimates
4. WHEN slicer brand is detected THEN the system SHALL display this information in the results