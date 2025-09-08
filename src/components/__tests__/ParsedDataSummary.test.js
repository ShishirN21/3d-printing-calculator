import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import ParsedDataSummary from '../ParsedDataSummary';

describe('ParsedDataSummary', () => {
  const mockParsedFileData = {
    filename: 'test.gcode',
    fileType: 'gcode',
    size: 1024,
    confidence: 0.85,
    parseResult: {
      success: true,
      data: {
        filamentUsage: {
          value: 100,
          unit: 'meters',
          confidence: 0.9,
          source: 'G-code comments'
        },
        printTime: {
          hours: 2,
          minutes: 30,
          confidence: 0.8,
          source: 'Slicer estimate'
        },
        materialType: 'pla175',
        slicerInfo: {
          software: 'PrusaSlicer',
          version: '2.6.0',
          settings: {
            layerHeight: 0.2,
            nozzleDiameter: 0.4,
            materialDensity: 1.24
          }
        }
      },
      warnings: ['Test warning'],
      errors: []
    }
  };

  test('renders file information correctly', () => {
    render(<ParsedDataSummary parsedFileData={mockParsedFileData} />);
    
    expect(screen.getByText('test.gcode')).toBeInTheDocument();
    expect(screen.getByText('GCODE')).toBeInTheDocument();
    expect(screen.getByText('1.0 KB')).toBeInTheDocument();
    expect(screen.getAllByText('85%')).toHaveLength(2); // Appears in confidence circle and badge
    expect(screen.getByText('High Confidence')).toBeInTheDocument();
  });

  test('displays extracted data correctly', () => {
    render(<ParsedDataSummary parsedFileData={mockParsedFileData} />);
    
    expect(screen.getByText('Filament Usage')).toBeInTheDocument();
    expect(screen.getByText('100.00 meters')).toBeInTheDocument();
    expect(screen.getByText('Print Time')).toBeInTheDocument();
    expect(screen.getByText('2h 30m')).toBeInTheDocument();
  });

  test('shows slicer information when available', () => {
    render(<ParsedDataSummary parsedFileData={mockParsedFileData} />);
    
    // Click to expand slicer section
    fireEvent.click(screen.getByText('Slicer Information'));
    
    expect(screen.getByText('PrusaSlicer v2.6.0')).toBeInTheDocument();
    expect(screen.getByText('Layer Height')).toBeInTheDocument();
    expect(screen.getByText('0.20')).toBeInTheDocument();
  });

  test('displays warnings when present', () => {
    render(<ParsedDataSummary parsedFileData={mockParsedFileData} />);
    
    expect(screen.getByText('Warnings (1)')).toBeInTheDocument();
    expect(screen.getByText('Test warning')).toBeInTheDocument();
  });

  test('shows raw data when expanded', () => {
    render(<ParsedDataSummary parsedFileData={mockParsedFileData} />);
    
    // Click to expand raw data section
    fireEvent.click(screen.getByText('Raw Parsing Results'));
    
    expect(screen.getByText('📋 Copy to Clipboard')).toBeInTheDocument();
  });

  test('returns null when no parsed data provided', () => {
    const { container } = render(<ParsedDataSummary parsedFileData={null} />);
    expect(container.firstChild).toBeNull();
  });
});