import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import DataOverrideControls from '../DataOverrideControls';

describe('DataOverrideControls', () => {
  const mockMaterials = [
    { id: 'pla175', name: 'PLA 1.75mm', density: 1.24, diameter: 1.75 },
    { id: 'petg175', name: 'PETG 1.75mm', density: 1.27, diameter: 1.75 }
  ];

  const mockCurrentInputs = {
    usedMeters: '50',
    usedInches: '',
    usedGrams: '',
    timeHHMM: '1:30',
    diameterMm: 1.75,
    density_g_cm3: 1.24
  };

  const mockParsedFileData = {
    filename: 'test.gcode',
    fileType: 'gcode',
    confidence: 0.85,
    parseResult: {
      success: true,
      data: {
        filamentUsage: {
          value: 100,
          unit: 'meters',
          confidence: 0.9
        },
        printTime: {
          hours: 2,
          minutes: 30,
          confidence: 0.8
        },
        materialType: 'petg175'
      }
    }
  };

  const mockProps = {
    parsedFileData: mockParsedFileData,
    currentInputs: mockCurrentInputs,
    filamentUnit: 'meters',
    selectedMaterial: 'pla175',
    materials: mockMaterials,
    onApplyOverrides: jest.fn(),
    onRejectOverrides: jest.fn()
  };

  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    jest.clearAllMocks();
  });

  test('renders override controls with parsed data', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    expect(screen.getByText('Data Override Controls')).toBeInTheDocument();
    expect(screen.getByText('Filament Usage')).toBeInTheDocument();
    expect(screen.getByText('Print Time')).toBeInTheDocument();
    expect(screen.getByText('Material Type')).toBeInTheDocument();
  });

  test('shows current vs parsed values comparison', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    expect(screen.getAllByText('Current:')).toHaveLength(3);
    expect(screen.getAllByText('Parsed:')).toHaveLength(3);
    expect(screen.getByText('50 meters')).toBeInTheDocument();
    expect(screen.getByText('100 meters')).toBeInTheDocument();
  });

  test('allows toggling individual overrides', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    const filamentCheckbox = screen.getByRole('checkbox', { name: /filament usage/i });
    expect(filamentCheckbox).toBeChecked();
    
    fireEvent.click(filamentCheckbox);
    expect(filamentCheckbox).not.toBeChecked();
  });

  test('calls onApplyOverrides when apply button clicked', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    const applyButton = screen.getByText(/Apply Selected/);
    fireEvent.click(applyButton);
    
    expect(mockProps.onApplyOverrides).toHaveBeenCalled();
  });

  test('calls onRejectOverrides when reject button clicked', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    const rejectButton = screen.getByText('Keep Current Values');
    fireEvent.click(rejectButton);
    
    expect(mockProps.onRejectOverrides).toHaveBeenCalled();
  });

  test('shows advanced controls when toggled', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    const advancedToggle = screen.getByText('Advanced');
    fireEvent.click(advancedToggle);
    
    expect(screen.getAllByText('Manual override:')).toHaveLength(2);
    expect(screen.getAllByText('Source:')).toHaveLength(3);
  });

  test('saves user preferences to localStorage', () => {
    render(<DataOverrideControls {...mockProps} />);
    
    // Disable filament usage
    const filamentCheckbox = screen.getByRole('checkbox', { name: /filament usage/i });
    fireEvent.click(filamentCheckbox);
    
    // Apply overrides
    const applyButton = screen.getByText(/Apply Selected/);
    fireEvent.click(applyButton);
    
    // Check that preferences were saved
    const savedPrefs = JSON.parse(localStorage.getItem('fileParserPreferences'));
    expect(savedPrefs.autoAcceptFilamentUsage).toBe(false);
  });

  test('returns null when no parsed data provided', () => {
    const { container } = render(
      <DataOverrideControls {...mockProps} parsedFileData={null} />
    );
    expect(container.firstChild).toBeNull();
  });
});