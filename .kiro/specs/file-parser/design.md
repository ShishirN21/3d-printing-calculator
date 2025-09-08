# Design Document

## Overview

The file parser feature adds drag-and-drop file upload capability to the 3D printing calculator, with intelligent parsing of STL, G-code, and BGcode files to automatically extract printing parameters. The system will use different parsing strategies for each file type and provide fallback mechanisms when parsing fails.

## Architecture

### File Upload Component
- React file drop zone with drag-and-drop support
- File type validation and size limits
- Progress indication during parsing
- Error handling and user feedback

### Parser Engine
- Modular parser system with separate handlers for each file type
- Asynchronous file processing to prevent UI blocking
- Caching mechanism for parsed results
- Validation of extracted data

### Data Integration
- Automatic population of calculator inputs
- Conflict resolution between parsed and manual data
- Data validation and sanitization
- User confirmation for significant changes

## Components and Interfaces

### FileUploadZone Component
```javascript
interface FileUploadZoneProps {
  onFileProcessed: (data: ParsedFileData) => void;
  onError: (error: string) => void;
  acceptedTypes: string[];
}
```

### Parser Interface
```javascript
interface FileParser {
  canParse(file: File): boolean;
  parse(file: File): Promise<ParsedFileData>;
}

interface ParsedFileData {
  filamentUsage?: {
    value: number;
    unit: 'meters' | 'grams' | 'inches';
  };
  printTime?: {
    hours: number;
    minutes: number;
  };
  materialType?: string;
  slicerInfo?: {
    software: string;
    version?: string;
    settings?: Record<string, any>;
  };
  volume?: number; // for STL files
}
```

### GCodeParser
- Parses G-code comments for filament usage and time
- Extracts slicer settings from header comments
- Supports PrusaSlicer, Cura, and other common formats
- Handles both absolute and relative positioning

### STLParser
- Uses STL geometry to calculate model volume
- Applies infill percentage for material estimation
- Handles both ASCII and binary STL formats
- Provides volume-based weight calculations

### BGCodeParser
- Extracts metadata from Bambu Lab BGcode files
- Parses embedded JSON configuration
- Handles compressed BGcode format
- Extracts Bambu-specific settings

## Data Models

### ParsedFile Model
```javascript
class ParsedFile {
  filename: string;
  fileType: 'stl' | 'gcode' | 'bgcode';
  parsedAt: Date;
  data: ParsedFileData;
  confidence: number; // 0-1 confidence in parsed data
}
```

### ParserResult Model
```javascript
class ParserResult {
  success: boolean;
  data?: ParsedFileData;
  errors: string[];
  warnings: string[];
  confidence: number;
}
```

## Error Handling

### File Validation Errors
- Unsupported file types
- File size limits exceeded
- Corrupted or invalid files
- Empty or malformed content

### Parsing Errors
- Missing required data in files
- Ambiguous or conflicting information
- Unsupported slicer formats
- Incomplete file processing

### Recovery Strategies
- Graceful degradation to manual input
- Partial data extraction when possible
- User notification of parsing limitations
- Retry mechanisms for transient failures

## Testing Strategy

### Unit Tests
- Individual parser functionality
- File format validation
- Data extraction accuracy
- Error handling scenarios

### Integration Tests
- File upload workflow
- Parser integration with calculator
- Data population and validation
- User interaction flows

### File Format Tests
- Sample files from different slicers
- Edge cases and malformed files
- Large file handling
- Performance benchmarks

### User Acceptance Tests
- End-to-end file upload scenarios
- Accuracy of extracted data
- Error message clarity
- Workflow efficiency improvements