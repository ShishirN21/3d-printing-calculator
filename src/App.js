import React, { useState, useMemo } from 'react';
import { estimate } from './calculator';
import html2pdf from 'html2pdf.js';
import FileUploadZone from './components/FileUploadZone';
import ParsedDataSummary from './components/ParsedDataSummary';
import DataOverrideControls from './components/DataOverrideControls';
import SlicerSelector from './components/SlicerSelector';
import EditableField from './components/EditableField';
import EditableTextArea from './components/EditableTextArea';
import QuantityValidator from './utils/QuantityValidator';
import './App.css';

const materials = [
  { id: 'pla175', name: 'PLA 1.75mm', density: 1.24, diameter: 1.75 },
  { id: 'petg175', name: 'PETG 1.75mm', density: 1.27, diameter: 1.75 },
  { id: 'abs175', name: 'ABS 1.75mm', density: 1.04, diameter: 1.75 },
];

function App() {
  const [inputs, setInputs] = useState({
    customerType: 'internal',
    spoolPrice: 25,
    spoolLengthFt: 1100,
    pricePerFootOverride: '',
    usedInches: '',
    usedMeters: '',
    usedGrams: '',
    timeHHMM: '',
    diameterMm: 1.75,
    density_g_cm3: 1.24,
    printQuantity: 1,
    projectName: '',
    customerName: '',
    customerEmail: '',
    notes: ''
  });

  const [filamentUnit, setFilamentUnit] = useState('inches');
  const [selectedMaterial, setSelectedMaterial] = useState('pla175');
  const [uploadError, setUploadError] = useState('');
  const [parsedFileData, setParsedFileData] = useState(null);
  const [showOverrideControls, setShowOverrideControls] = useState(false);
  const [selectedSlicer, setSelectedSlicer] = useState('auto');

  // State for edited proposal content
  const [editedProposalContent, setEditedProposalContent] = useState({
    projectName: '',
    customerName: '',
    customerEmail: '',
    serviceDescription: '',
    materialDescription: '',
    printTimeDescription: '',
    additionalNotes: ''
  });

  const quantityValidator = useMemo(() => new QuantityValidator(), []);

  // Helper functions for edited proposal content
  const updateEditedContent = (field, value) => {
    setEditedProposalContent(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const getDisplayValue = (field, originalValue) => {
    return editedProposalContent[field] || originalValue || '';
  };

  const getOriginalValue = (field, results) => {
    switch (field) {
      case 'projectName':
        return inputs.projectName;
      case 'customerName':
        return inputs.customerName;
      case 'customerEmail':
        return inputs.customerEmail;
      case 'serviceDescription':
        return inputs.printQuantity > 1 
          ? `${inputs.printQuantity} copies of 3D printed part` 
          : '3D printed part';
      case 'materialDescription':
        return results && results.hasResults 
          ? `${results.units.feetUsed.toFixed(1)} ft of filament${inputs.printQuantity > 1 ? ` (${(results.units.feetUsed / inputs.printQuantity).toFixed(1)} ft per unit)` : ''}`
          : '';
      case 'printTimeDescription':
        return results && results.hasResults 
          ? `${results.units.hours.toFixed(2)} hours${inputs.printQuantity > 1 ? ` (${(results.units.hours / inputs.printQuantity).toFixed(2)} hours per unit)` : ''}`
          : '';
      case 'additionalNotes':
        return inputs.notes;
      default:
        return '';
    }
  };

  const resetEditedContent = (field = null) => {
    if (field) {
      setEditedProposalContent(prev => ({
        ...prev,
        [field]: ''
      }));
    } else {
      setEditedProposalContent({
        projectName: '',
        customerName: '',
        customerEmail: '',
        serviceDescription: '',
        materialDescription: '',
        printTimeDescription: '',
        additionalNotes: ''
      });
    }
  };

  const hasEditedContent = () => {
    return Object.values(editedProposalContent).some(value => value !== '');
  };

  const hasAnyEdits = () => {
    return Object.values(editedProposalContent).some(value => value && value.trim() !== '');
  };

  const getEditableFieldsData = () => {
    if (!results || !results.hasResults) return {};
    
    return {
      projectName: {
        original: inputs.projectName,
        edited: editedProposalContent.projectName,
        type: 'text',
        label: 'Project Name',
        placeholder: 'Enter project name'
      },
      customerName: {
        original: inputs.customerName,
        edited: editedProposalContent.customerName,
        type: 'text',
        label: 'Customer Name',
        placeholder: 'Enter customer name'
      },
      customerEmail: {
        original: inputs.customerEmail,
        edited: editedProposalContent.customerEmail,
        type: 'email',
        label: 'Customer Email',
        placeholder: 'Enter customer email'
      },
      serviceDescription: {
        original: `${inputs.printQuantity > 1 ? `${inputs.printQuantity} copies of 3D printed part` : '3D printed part'}`,
        edited: editedProposalContent.serviceDescription,
        type: 'text',
        label: 'Service Description',
        placeholder: 'Describe the service provided'
      },
      materialDescription: {
        original: `${results.units.feetUsed.toFixed(1)} ft of filament`,
        edited: editedProposalContent.materialDescription,
        type: 'text',
        label: 'Material Description',
        placeholder: 'Describe materials used'
      },
      additionalNotes: {
        original: inputs.notes,
        edited: editedProposalContent.additionalNotes,
        type: 'textarea',
        label: 'Additional Notes',
        placeholder: 'Add any additional notes or special instructions'
      }
    };
  };

  const handleSlicerChange = (newSlicer) => {
    console.log('🔄 App: Changing slicer from', selectedSlicer, 'to', newSlicer);
    setSelectedSlicer(newSlicer);
  };

  // Real-time calculation results that update whenever inputs change
  const results = useMemo(() => {
    try {
      const calcInputs = {
        ...inputs,
        usedMeters: filamentUnit === 'meters' ? parseFloat(inputs.usedMeters) || 0 : null,
        usedInches: filamentUnit === 'inches' ? parseFloat(inputs.usedInches) || 0 : null,
        usedGrams: filamentUnit === 'grams' ? parseFloat(inputs.usedGrams) || 0 : null,
        spoolPrice: parseFloat(inputs.spoolPrice) || 0,
        spoolLengthFt: parseFloat(inputs.spoolLengthFt) || 1,
        pricePerFootOverride: inputs.pricePerFootOverride ? parseFloat(inputs.pricePerFootOverride) : null
      };
      
      // Pass quantity to the calculator for real-time updates
      return estimate(calcInputs, inputs.printQuantity);
    } catch (error) {
      console.error('Calculation error:', error);
      return null;
    }
  }, [inputs, filamentUnit]); // This ensures real-time updates when any input changes

  const updateInput = (key, value) => {
    setInputs(prev => ({ ...prev, [key]: value }));
  };

  const handleMaterialChange = (materialId) => {
    const material = materials.find(m => m.id === materialId);
    if (material) {
      setSelectedMaterial(materialId);
      updateInput('diameterMm', material.diameter);
      updateInput('density_g_cm3', material.density);
    }
  };

  const handleFileProcessed = (fileData) => {
    setParsedFileData(fileData);
    setUploadError('');
    setShowOverrideControls(true);
    
    if (fileData.parseResult && fileData.parseResult.success) {
      const preferences = getStoredPreferences();
      if (preferences.autoApplyData !== false) {
        populateFromParsedData(fileData.parseResult.data);
      }
    }
  };

  const handleFileError = (error) => {
    setUploadError(error);
    setParsedFileData(null);
  };

  const handleFileCleared = () => {
    setInputs({
      customerType: 'internal',
      spoolPrice: 25,
      spoolLengthFt: 1100,
      pricePerFootOverride: '',
      usedInches: '',
      usedMeters: '',
      usedGrams: '',
      timeHHMM: '',
      diameterMm: 1.75,
      density_g_cm3: 1.24,
      printQuantity: 1,
      projectName: '',
      customerName: '',
      customerEmail: '',
      notes: ''
    });
    
    setFilamentUnit('inches');
    setSelectedMaterial('pla175');
    setParsedFileData(null);
    setUploadError('');
    setShowOverrideControls(false);
  };

  const populateFromParsedData = (parsedData) => {
    const newInputs = { ...inputs };
    let hasChanges = false;

    if (parsedData.filamentUsage) {
      const { value, unit } = parsedData.filamentUsage;
      
      if (unit === 'meters') {
        newInputs.usedMeters = value.toString();
        newInputs.usedInches = '';
        newInputs.usedGrams = '';
        setFilamentUnit('meters');
      } else if (unit === 'inches') {
        newInputs.usedInches = value.toString();
        newInputs.usedMeters = '';
        newInputs.usedGrams = '';
        setFilamentUnit('inches');
      } else if (unit === 'grams') {
        newInputs.usedGrams = value.toString();
        newInputs.usedMeters = '';
        newInputs.usedInches = '';
        setFilamentUnit('grams');
      }
      hasChanges = true;
    }

    if (parsedData.printTime) {
      const { hours, minutes } = parsedData.printTime;
      const timeString = `${hours}:${minutes.toString().padStart(2, '0')}`;
      newInputs.timeHHMM = timeString;
      hasChanges = true;
    }

    if (parsedData.materialType) {
      handleMaterialChange(parsedData.materialType);
      hasChanges = true;
    }

    if (parsedData.slicerInfo?.settings) {
      const settings = parsedData.slicerInfo.settings;
      
      if (settings.nozzleDiameter && settings.nozzleDiameter !== inputs.diameterMm) {
        newInputs.diameterMm = settings.nozzleDiameter;
        hasChanges = true;
      }
      
      if (settings.materialDensity && settings.materialDensity !== inputs.density_g_cm3) {
        newInputs.density_g_cm3 = settings.materialDensity;
        hasChanges = true;
      }
    }

    if (hasChanges) {
      console.log('Parsed data available for override controls:', parsedData);
    }
  };

  const getCurrentFilamentValue = () => {
    if (filamentUnit === 'meters') return parseFloat(inputs.usedMeters) || 0;
    if (filamentUnit === 'inches') return parseFloat(inputs.usedInches) || 0;
    if (filamentUnit === 'grams') return parseFloat(inputs.usedGrams) || 0;
    return 0;
  };

  const getStoredPreferences = () => {
    try {
      const stored = localStorage.getItem('fileParserPreferences');
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.warn('Failed to load user preferences:', error);
      return {};
    }
  };

  const handleApplyOverrides = (overridesToApply) => {
    const newInputs = { ...inputs };
    let materialToSet = selectedMaterial;

    Object.entries(overridesToApply).forEach(([field, settings]) => {
      switch (field) {
        case 'filamentUsage':
          if (settings.unit === 'meters') {
            newInputs.usedMeters = settings.value.toString();
            newInputs.usedInches = '';
            newInputs.usedGrams = '';
            setFilamentUnit('meters');
          } else if (settings.unit === 'inches') {
            newInputs.usedInches = settings.value.toString();
            newInputs.usedMeters = '';
            newInputs.usedGrams = '';
            setFilamentUnit('inches');
          } else if (settings.unit === 'grams') {
            newInputs.usedGrams = settings.value.toString();
            newInputs.usedMeters = '';
            newInputs.usedInches = '';
            setFilamentUnit('grams');
          }
          break;

        case 'printTime':
          const timeString = `${settings.hours}:${settings.minutes.toString().padStart(2, '0')}`;
          newInputs.timeHHMM = timeString;
          break;

        case 'materialType':
          materialToSet = settings.value;
          break;

        case 'nozzleDiameter':
          newInputs.diameterMm = settings.value;
          break;

        case 'materialDensity':
          newInputs.density_g_cm3 = settings.value;
          break;
      }
    });

    setInputs(newInputs);
    if (materialToSet !== selectedMaterial) {
      handleMaterialChange(materialToSet);
    }

    setShowOverrideControls(false);
  };

  const handleRejectOverrides = () => {
    setShowOverrideControls(false);
  };

  const generateProposal = () => {
    if (!results || !results.hasResults) return;

    const currentDate = new Date().toLocaleDateString();
    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const isExternal = inputs.customerType === 'external';
    const quantity = inputs.printQuantity || 1;
    
    const quantityDescription = quantity > 1 
      ? `${quantity} copies of 3D printed part` 
      : '3D printed part';
    
    const template = `# USCB MAKERSPACE
## 3D Printing Service ${isExternal ? 'Proposal & Invoice' : 'Internal Cost Estimate'}

---

**Invoice #:** ${invoiceNumber}
**Date:** ${currentDate}
**Project:** ${inputs.projectName}
**${isExternal ? 'Customer' : 'Requester'}:** ${inputs.customerName}
**Email:** ${inputs.customerEmail}
**Service Type:** ${isExternal ? 'External Client' : 'Internal (Chargeback)'}

---

## SERVICE DETAILS

**3D Printing Service**
- Service: ${quantityDescription}
- Material Used: ${results.units.feetUsed.toFixed(1)} ft of filament${quantity > 1 ? ` (${(results.units.feetUsed / quantity).toFixed(1)} ft per unit)` : ''}
- Print Time: ${results.units.hours.toFixed(2)} hours${quantity > 1 ? ` (${(results.units.hours / quantity).toFixed(2)} hours per unit)` : ''}
- Material Type: PLA/PETG/ABS (as specified)

## COST BREAKDOWN

| Item | Description | Amount |
|------|-------------|--------|
| Materials | Filament cost${quantity > 1 ? ` for ${quantity} units` : ''} | $${results.lineItems.filamentCharge.toFixed(2)} |
| Labor | Print time and setup${quantity > 1 ? ` for ${quantity} units` : ''} | $${results.lineItems.labor.toFixed(2)} |
| **TOTAL** | | **$${results.total.toFixed(2)}** |

${quantity > 1 ? `**Per Unit Breakdown:**
- Material cost per unit: $${(results.lineItems.filamentCharge / quantity).toFixed(2)}
- Labor cost per unit: $${(results.lineItems.labor / quantity).toFixed(2)}
- Total cost per unit: $${(results.total / quantity).toFixed(2)}
` : ''}

${isExternal ? `## PAYMENT TERMS
- Payment due within 30 days of invoice date
- Quote valid for 14 days from date issued
- All prices in USD

## TERMS & CONDITIONS
- Final cost may vary based on actual print time and material usage
- Customer responsible for pickup within 7 days of completion
- USCB Makerspace not liable for design flaws in customer-provided files
` : `## INTERNAL PROCESSING
- Budget Code: _______________
- Department: _______________
- Cost Center: _______________
- Validity: 14 days from date issued
`}

${inputs.notes ? `**Additional Notes:** ${inputs.notes}` : ''}

---

## AUTHORIZATION SIGNATURES

**USCB Makerspace Supervisor:**

Signature: ___________________________ Date: ___________

Print Name: _________________________

Title: Makerspace Supervisor


**${isExternal ? 'Customer' : 'Department Representative'} Approval:**

Signature: ___________________________ Date: ___________

Print Name: _________________________

${isExternal ? 'Company/Organization: _________________________' : 'Department: _________________________'}

---

**USCB MAKERSPACE**
University of South Carolina Beaufort
1 University Blvd, Bluffton, SC 29909
Email: makerspace@uscb.edu
Phone: (843) 208-8000

*Thank you for using USCB Makerspace services!*`;

    return template;
  };

  // Sanitize content for PDF generation
  const sanitizeForPDF = (content) => {
    if (!content || typeof content !== 'string') return '';
    
    // Remove potentially dangerous HTML tags and scripts
    return content
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
      .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
      .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '')
      // Escape HTML entities
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      // Preserve line breaks for display
      .replace(/\n/g, '<br>');
  };

  // Validate content before PDF generation
  const validateContentForPDF = (content) => {
    if (!content) return '';
    
    // Trim whitespace
    const trimmed = content.trim();
    
    // Check for reasonable length limits
    if (trimmed.length > 2000) {
      console.warn('Content truncated for PDF generation (too long)');
      return trimmed.substring(0, 2000) + '...';
    }
    
    return trimmed;
  };

  // Helper function to merge edited and original content for PDF
  const getMergedContentForPDF = () => {
    if (!results || !results.hasResults) return null;
    
    const fieldsData = getEditableFieldsData();
    
    // Get values with fallback to original, then sanitize and validate
    const getValue = (field, fallback) => {
      const rawValue = getDisplayValue(field, fallback);
      const validated = validateContentForPDF(rawValue);
      return sanitizeForPDF(validated);
    };
    
    return {
      projectName: getValue('projectName', inputs.projectName || 'Untitled Project'),
      customerName: getValue('customerName', inputs.customerName || 'Not specified'),
      customerEmail: getValue('customerEmail', inputs.customerEmail || 'Not specified'),
      serviceDescription: getValue('serviceDescription', 
        `${inputs.printQuantity > 1 ? `${inputs.printQuantity} copies of 3D printed part` : '3D printed part'}`
      ),
      materialDescription: getValue('materialDescription', 
        `${results.units.feetUsed.toFixed(1)} ft of filament`
      ),
      additionalNotes: getValue('additionalNotes', inputs.notes || '')
    };
  };

  // Generate proposal HTML with merged content for PDF
  const generateProposalForPDF = () => {
    const mergedContent = getMergedContentForPDF();
    if (!mergedContent) {
      return '<p>Please upload a file and calculate costs to generate a proposal.</p>';
    }

    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const currentDate = new Date().toLocaleDateString();
    
    // Calculate totals with quantity multiplier
    const totalMaterialCost = results.costs.material * inputs.printQuantity;
    const totalLaborCost = results.costs.labor * inputs.printQuantity;
    const totalMachineCost = results.costs.machine * inputs.printQuantity;
    const subtotal = totalMaterialCost + totalLaborCost + totalMachineCost;
    const tax = subtotal * 0.0875; // 8.75% tax
    const total = subtotal + tax;

    return `
      <div style="text-align: center; margin-bottom: 30px;">
        <div style="border: 3px solid #003366; padding: 20px; background-color: #f8f9ff;">
          <h1 style="color: #003366; margin: 0 0 10px 0; font-size: 28px;">MAKERSPACE</h1>
          <h2 style="color: #666; margin: 0 0 20px 0; font-size: 18px;">3D Printing Service Proposal</h2>
          
          <div style="text-align: left; margin: 20px 0;">
            <p><strong>Invoice #:</strong> ${invoiceNumber}</p>
            <p><strong>Date:</strong> ${currentDate}</p>
            <p><strong>Project Name:</strong> ${mergedContent.projectName}</p>
            <p><strong>Customer:</strong> ${mergedContent.customerName}</p>
            <p><strong>Email:</strong> ${mergedContent.customerEmail}</p>
            <p><strong>Customer Type:</strong> ${inputs.customerType.charAt(0).toUpperCase() + inputs.customerType.slice(1)}</p>
          </div>

          <div style="margin: 20px 0; padding: 15px; background-color: white; border-radius: 5px;">
            <h3 style="color: #003366; margin: 0 0 15px 0;">Service Details</h3>
            <p><strong>Service:</strong> ${mergedContent.serviceDescription}</p>
            <p><strong>Material:</strong> ${mergedContent.materialDescription}</p>
            <p><strong>Print Time:</strong> ${results.units.hoursUsed.toFixed(1)} hours</p>
            ${inputs.printQuantity > 1 ? `<p><strong>Quantity:</strong> ${inputs.printQuantity} copies</p>` : ''}
          </div>

          <div style="margin: 20px 0;">
            <h3 style="color: #003366; margin: 0 0 15px 0;">Cost Breakdown</h3>
            <table style="width: 100%; border-collapse: collapse; margin: 10px 0;">
              <tr style="background-color: #f0f0f0;">
                <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">Item</th>
                <th style="border: 1px solid #ddd; padding: 8px; text-align: right;">Unit Cost</th>
                ${inputs.printQuantity > 1 ? '<th style="border: 1px solid #ddd; padding: 8px; text-align: center;">Quantity</th>' : ''}
                <th style="border: 1px solid #ddd; padding: 8px; text-align: right;">Total</th>
              </tr>
              <tr>
                <td style="border: 1px solid #ddd; padding: 8px;">Material Cost</td>
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${results.costs.material.toFixed(2)}</td>
                ${inputs.printQuantity > 1 ? `<td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${inputs.printQuantity}</td>` : ''}
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${totalMaterialCost.toFixed(2)}</td>
              </tr>
              <tr>
                <td style="border: 1px solid #ddd; padding: 8px;">Labor Cost</td>
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${results.costs.labor.toFixed(2)}</td>
                ${inputs.printQuantity > 1 ? `<td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${inputs.printQuantity}</td>` : ''}
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${totalLaborCost.toFixed(2)}</td>
              </tr>
              <tr>
                <td style="border: 1px solid #ddd; padding: 8px;">Machine Cost</td>
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${results.costs.machine.toFixed(2)}</td>
                ${inputs.printQuantity > 1 ? `<td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${inputs.printQuantity}</td>` : ''}
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${totalMachineCost.toFixed(2)}</td>
              </tr>
              <tr style="background-color: #f0f0f0; font-weight: bold;">
                <td style="border: 1px solid #ddd; padding: 8px;">Subtotal</td>
                <td style="border: 1px solid #ddd; padding: 8px;"></td>
                ${inputs.printQuantity > 1 ? '<td style="border: 1px solid #ddd; padding: 8px;"></td>' : ''}
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${subtotal.toFixed(2)}</td>
              </tr>
              <tr>
                <td style="border: 1px solid #ddd; padding: 8px;">Tax (8.75%)</td>
                <td style="border: 1px solid #ddd; padding: 8px;"></td>
                ${inputs.printQuantity > 1 ? '<td style="border: 1px solid #ddd; padding: 8px;"></td>' : ''}
                <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">$${tax.toFixed(2)}</td>
              </tr>
              <tr style="background-color: #003366; color: white; font-weight: bold; font-size: 18px;">
                <td style="border: 1px solid #ddd; padding: 12px;">TOTAL</td>
                <td style="border: 1px solid #ddd; padding: 12px;"></td>
                ${inputs.printQuantity > 1 ? '<td style="border: 1px solid #ddd; padding: 12px;"></td>' : ''}
                <td style="border: 1px solid #ddd; padding: 12px; text-align: right;">$${total.toFixed(2)}</td>
              </tr>
            </table>
          </div>

          ${mergedContent.additionalNotes ? `
          <div style="margin: 20px 0; padding: 15px; background-color: white; border-radius: 5px; text-align: left;">
            <h3 style="color: #003366; margin: 0 0 10px 0;">Additional Notes</h3>
            <p style="margin: 0; white-space: pre-wrap;">${mergedContent.additionalNotes}</p>
          </div>
          ` : ''}

          <div style="margin-top: 30px; padding-top: 20px; border-top: 2px solid #003366; text-align: center;">
            <p style="margin: 5px 0; color: #666;">Thank you for choosing USCB Makerspace!</p>
            <p style="margin: 5px 0; color: #666; font-size: 14px;">Questions? Contact us at makerspace@uscb.edu</p>
          </div>
        </div>
      </div>
    `;
  };

  // Logo embedding utility function
  const embedLogo = () => {
    try {
      console.log('Embedding USCB Makerspace logo in PDF');
      return `
        <div style="text-align: center; margin-bottom: 25px; padding-bottom: 15px; border-bottom: 1px solid #e0e0e0;">
          <img src="./assets/uscb-makerspace-logo.jpg" 
               alt="USCB Makerspace Logo" 
               style="max-width: 350px; width: 100%; height: auto; display: block; margin: 0 auto;" 
               onerror="console.warn('Logo image failed to load, showing fallback text'); this.style.display='none'; this.nextElementSibling.style.display='block';" />
          <div style="display: none; font-size: 28px; font-weight: bold; color: #003366; margin: 10px 0; letter-spacing: 2px;">
            USCB MAKERSPACE
          </div>
        </div>
      `;
    } catch (error) {
      console.warn('Logo embedding function failed, using text fallback:', error);
      return `
        <div style="text-align: center; margin-bottom: 25px; padding-bottom: 15px; border-bottom: 1px solid #e0e0e0;">
          <div style="font-size: 28px; font-weight: bold; color: #003366; margin: 10px 0; letter-spacing: 2px;">
            USCB MAKERSPACE
          </div>
        </div>
      `;
    }
  };

  const downloadPDF = () => {
    try {
      // Try to generate proposal with edited content first
      let proposal;
      try {
        proposal = generateProposalForPDF();
      } catch (editedContentError) {
        console.warn('Error generating PDF with edited content, falling back to original:', editedContentError);
        // Fallback to original generateProposal function
        proposal = generateProposal();
      }
      
      const element = document.createElement('div');
    
    let htmlContent = proposal
      .replace(/^# (.*$)/gm, '<h1 style="text-align: center; color: #003366; margin-bottom: 5px;">$1</h1>')
      .replace(/^## (.*$)/gm, '<h2 style="color: #003366; border-bottom: 2px solid #003366; padding-bottom: 5px;">$1</h2>')
      .replace(/^\*\*(.*?)\*\*/gm, '<strong>$1</strong>')
      .replace(/^---$/gm, '<hr style="border: 1px solid #ccc; margin: 20px 0;">')
      .replace(/^\| (.*) \|$/gm, (match, content) => {
        const cells = content.split(' | ');
        if (cells[0] === 'Item') {
          return `<table style="width: 100%; border-collapse: collapse; margin: 10px 0;"><thead><tr style="background-color: #f0f0f0;">${cells.map(cell => `<th style="border: 1px solid #ddd; padding: 8px; text-align: left;">${cell}</th>`).join('')}</tr></thead><tbody>`;
        } else if (cells[0] === '------') {
          return '';
        } else {
          const isTotal = cells[0].includes('TOTAL');
          return `<tr${isTotal ? ' style="font-weight: bold; background-color: #f9f9f9;"' : ''}>${cells.map(cell => `<td style="border: 1px solid #ddd; padding: 8px;">${cell}</td>`).join('')}</tr>`;
        }
      })
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>');
    
    if (htmlContent.includes('<tbody>')) {
      htmlContent = htmlContent.replace(/(<tr.*<\/tr>)(?!.*<tr)/, '$1</tbody></table>');
    }

    element.innerHTML = `
      <div style="font-family: 'Times New Roman', serif; padding: 30px; max-width: 800px; line-height: 1.4; color: #333;">
        ${embedLogo()}
        <div style="text-align: center; margin-top: 20px;">
          <div style="border: 3px solid #003366; padding: 20px; background-color: #f8f9ff;">
            ${htmlContent}
          </div>
        </div>
      </div>
    `;

    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const opt = {
      margin: 0.5,
      filename: `USCB-Makerspace-${inputs.customerType}-${invoiceNumber}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

      html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error('PDF generation failed:', error);
      alert('There was an error generating the PDF. Please try again.');
    }
  };

  return (

    <div className="app">
      <h1>3D Printing Cost Calculator</h1>
      
      <div className="main-content">
        <div className="inputs-section">
          <h2>Inputs</h2>
          
          <SlicerSelector
            selectedSlicer={selectedSlicer}
            onSlicerChange={handleSlicerChange}
          />
          
          <div className="input-group">
            <h3>File Upload</h3>
            <FileUploadZone
              onFileProcessed={handleFileProcessed}
              onError={handleFileError}
              onFileCleared={handleFileCleared}
              acceptedTypes={['.stl', '.gcode', '.bgcode']}
              selectedSlicer={selectedSlicer}
            />
            {uploadError && (
              <div className="error-message">
                <span className="error-icon">⚠️</span>
                {uploadError}
              </div>
            )}
            {parsedFileData && (
              <ParsedDataSummary 
                parsedFileData={parsedFileData}
              />
            )}

            {showOverrideControls && parsedFileData && (
              <DataOverrideControls
                parsedFileData={parsedFileData}
                currentInputs={inputs}
                filamentUnit={filamentUnit}
                selectedMaterial={selectedMaterial}
                materials={materials}
                onApplyOverrides={handleApplyOverrides}
                onRejectOverrides={handleRejectOverrides}
              />
            )}
          </div>
          
          <div className="input-group">
            <h3>Slicer Info</h3>
            <div className="input-row">
              <label>Filament Used</label>
              <div className="unit-input">
                <input 
                  type="number" 
                  step="0.01"
                  value={
                    filamentUnit === 'meters' ? inputs.usedMeters :
                    filamentUnit === 'inches' ? inputs.usedInches :
                    inputs.usedGrams
                  }
                  onChange={(e) => {
                    const key = filamentUnit === 'meters' ? 'usedMeters' :
                               filamentUnit === 'inches' ? 'usedInches' : 'usedGrams';
                    updateInput(key, e.target.value);
                  }}
                />
                <select value={filamentUnit} onChange={(e) => setFilamentUnit(e.target.value)}>
                  <option value="meters">meters</option>
                  <option value="inches">inches</option>
                  <option value="grams">grams</option>
                </select>
              </div>
            </div>
            
            {filamentUnit === 'grams' && (
              <>
                <div className="input-row">
                  <label>Material</label>
                  <select value={selectedMaterial} onChange={(e) => handleMaterialChange(e.target.value)}>
                    {materials.map(m => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="input-row">
                  <label>Diameter (mm)</label>
                  <input 
                    type="number" 
                    step="0.1"
                    value={inputs.diameterMm}
                    onChange={(e) => updateInput('diameterMm', e.target.value)}
                  />
                </div>
                <div className="input-row">
                  <label>Density (g/cm³)</label>
                  <input 
                    type="number" 
                    step="0.01"
                    value={inputs.density_g_cm3}
                    onChange={(e) => updateInput('density_g_cm3', e.target.value)}
                  />
                </div>
              </>
            )}
            
            <div className="input-row">
              <label>Print Time</label>
              <input 
                type="text" 
                value={inputs.timeHHMM}
                onChange={(e) => updateInput('timeHHMM', e.target.value)}
                placeholder="14:53"
              />
              <small style={{ color: '#666', fontSize: '0.8em' }}>
                Format: HH:MM (e.g., 14:53 for 14 hours 53 minutes)
              </small>
            </div>
            
            <div className="input-row">
              <label>Print Quantity</label>
              <input 
                type="number" 
                min="1"
                max="999"
                value={inputs.printQuantity || 1}
                onChange={(e) => {
                  const validatedQuantity = quantityValidator.sanitizeQuantity(e.target.value);
                  updateInput('printQuantity', validatedQuantity);
                }}
                placeholder="1"
              />
              <small style={{ color: '#666', fontSize: '0.8em' }}>
                Enter quantity (1-999)
              </small>
            </div>
          </div>
          
          <div className="input-group">
            <label>Customer Type</label>
            <div className="toggle-group">
              <button 
                className={inputs.customerType === 'internal' ? 'active' : ''}
                onClick={() => updateInput('customerType', 'internal')}
              >
                Internal ($5/hr)
              </button>
              <button 
                className={inputs.customerType === 'external' ? 'active' : ''}
                onClick={() => updateInput('customerType', 'external')}
              >
                External ($10/hr)
              </button>
            </div>
          </div>

          <div className="input-group">
            <h3>Filament Pricing</h3>
            <div className="input-row">
              <label>Spool Price ($)</label>
              <input 
                type="number" 
                value={inputs.spoolPrice}
                onChange={(e) => updateInput('spoolPrice', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Spool Length (ft)</label>
              <input 
                type="number" 
                value={inputs.spoolLengthFt}
                onChange={(e) => updateInput('spoolLengthFt', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Override Price/ft (optional)</label>
              <input 
                type="number" 
                step="0.001"
                value={inputs.pricePerFootOverride}
                onChange={(e) => updateInput('pricePerFootOverride', e.target.value)}
                placeholder="Auto-calculated"
              />
            </div>
          </div>

          <div className="input-group">
            <h3>Project Details</h3>
            <div className="input-row">
              <label>Project Name</label>
              <input 
                type="text" 
                value={inputs.projectName}
                onChange={(e) => updateInput('projectName', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Customer Name</label>
              <input 
                type="text" 
                value={inputs.customerName}
                onChange={(e) => updateInput('customerName', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Customer Email</label>
              <input 
                type="email" 
                value={inputs.customerEmail}
                onChange={(e) => updateInput('customerEmail', e.target.value)}
              />
            </div>
            <div className="input-row">
              <label>Notes</label>
              <textarea 
                value={inputs.notes}
                onChange={(e) => updateInput('notes', e.target.value)}
                rows="3"
              />
            </div>
          </div>
        </div>        <
div className="results-section">
          <h2>Results</h2>
          
          {!results || !results.hasResults ? (
            <div className="no-results">
              <p>Enter both filament usage and print time to see cost calculations.</p>
              {results && (
                <div className="debug-info" style={{ fontSize: '0.8em', color: '#666', marginTop: '10px' }}>
                  <p>Debug: Filament = {getCurrentFilamentValue().toFixed(2)}, Time = {results.units?.hours?.toFixed(2) || 0} hrs</p>
                </div>
              )}
            </div>
          ) : (
            <div className="results-content">
              {/* Detailed Results Block */}
              <div className="detailed-results-block">
                <h3>📊 Detailed Calculation Breakdown</h3>
                
                {/* Summary Stats */}
                <div className="summary-stats">
                  <div className="stat-card">
                    <div className="stat-icon">📏</div>
                    <div className="stat-content">
                      <div className="stat-label">Filament Usage</div>
                      <div className="stat-value">{results.units.feetUsed.toFixed(1)} ft</div>
                      {inputs.printQuantity > 1 && (
                        <div className="stat-per-unit">{(results.units.feetUsed / inputs.printQuantity).toFixed(1)} ft per unit</div>
                      )}
                    </div>
                  </div>
                  
                  <div className="stat-card">
                    <div className="stat-icon">⏱️</div>
                    <div className="stat-content">
                      <div className="stat-label">Print Time</div>
                      <div className="stat-value">{results.units.hours.toFixed(2)} hrs</div>
                      {inputs.printQuantity > 1 && (
                        <div className="stat-per-unit">{(results.units.hours / inputs.printQuantity).toFixed(2)} hrs per unit</div>
                      )}
                    </div>
                  </div>
                  
                  <div className="stat-card">
                    <div className="stat-icon">📦</div>
                    <div className="stat-content">
                      <div className="stat-label">Quantity</div>
                      <div className="stat-value">{inputs.printQuantity}</div>
                      <div className="stat-per-unit">{inputs.printQuantity === 1 ? 'Single print' : 'Multiple copies'}</div>
                    </div>
                  </div>
                  
                  <div className="stat-card total-card">
                    <div className="stat-icon">💰</div>
                    <div className="stat-content">
                      <div className="stat-label">Total Cost</div>
                      <div className="stat-value">${results.total.toFixed(2)}</div>
                      {inputs.printQuantity > 1 && (
                        <div className="stat-per-unit">${(results.total / inputs.printQuantity).toFixed(2)} per unit</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Detailed Cost Breakdown */}
                <div className="cost-breakdown-detailed">
                  <h4>💵 Cost Calculation Details</h4>
                  
                  <div className="calculation-section">
                    <h5>Material Costs</h5>
                    <div className="calc-row">
                      <span className="calc-label">Base filament cost:</span>
                      <span className="calc-formula">{results.units.feetUsed.toFixed(1)} ft × ${results.lineItems.pricePerFoot.toFixed(3)}/ft</span>
                      <span className="calc-value">${results.lineItems.filamentBase.toFixed(2)}</span>
                    </div>
                    <div className="calc-row">
                      <span className="calc-label">Setup fee:</span>
                      <span className="calc-formula">+$1.00</span>
                      <span className="calc-value">$1.00</span>
                    </div>
                    <div className="calc-row">
                      <span className="calc-label">Markup (15%):</span>
                      <span className="calc-formula">(${results.lineItems.filamentAfterPlusOne.toFixed(2)}) × 15%</span>
                      <span className="calc-value">$${results.lineItems.filamentMarkup15pct.toFixed(2)}</span>
                    </div>
                    <div className="calc-row subtotal">
                      <span className="calc-label">Material subtotal:</span>
                      <span className="calc-formula"></span>
                      <span className="calc-value">${results.lineItems.filamentCharge.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="calculation-section">
                    <h5>Labor Costs</h5>
                    <div className="calc-row">
                      <span className="calc-label">Print time:</span>
                      <span className="calc-formula">{results.units.hours.toFixed(2)} hrs × ${results.lineItems.laborRate}/hr</span>
                      <span className="calc-value">${results.lineItems.labor.toFixed(2)}</span>
                    </div>
                    <div className="calc-row">
                      <span className="calc-label">Rate type:</span>
                      <span className="calc-formula">{inputs.customerType === 'internal' ? 'Internal' : 'External'} customer</span>
                      <span className="calc-value">${results.lineItems.laborRate}/hr</span>
                    </div>
                  </div>

                  <div className="calculation-section total-section">
                    <div className="calc-row grand-total">
                      <span className="calc-label">Grand Total:</span>
                      <span className="calc-formula">Material + Labor</span>
                      <span className="calc-value">${results.total.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Proposal Preview Block */}
              <div className="proposal-preview-block">
                <div className="proposal-preview-header">
                  <h3>📄 Proposal Preview</h3>
                  {hasEditedContent() && (
                    <div className="reset-controls">
                      <button 
                        type="button"
                        onClick={() => resetEditedContent()}
                        className="reset-all-btn"
                        title="Reset all modifications"
                      >
                        ↺ Reset All Changes
                      </button>
                    </div>
                  )}
                </div>
                
                <div className="proposal-header">
                  <div className="company-info">
                    <h4>USCB MAKERSPACE</h4>
                    <p>3D Printing Service {inputs.customerType === 'external' ? 'Proposal & Invoice' : 'Internal Cost Estimate'}</p>
                  </div>
                  <div className="invoice-info">
                    <div className="invoice-number">Invoice #: INV-{Date.now().toString().slice(-6)}</div>
                    <div className="invoice-date">Date: {new Date().toLocaleDateString()}</div>
                  </div>
                </div>

                <div className="proposal-details">
                  <div className="detail-row">
                    <span className="detail-label">Project:</span>
                    <span className="detail-value">
                      <EditableField
                        value={getDisplayValue('projectName', inputs.projectName)}
                        originalValue={getOriginalValue('projectName')}
                        onSave={(value) => updateEditedContent('projectName', value)}
                        placeholder="Untitled Project"
                        className="project-name-field"
                      />
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">{inputs.customerType === 'external' ? 'Customer' : 'Requester'}:</span>
                    <span className="detail-value">
                      <EditableField
                        value={getDisplayValue('customerName', inputs.customerName)}
                        originalValue={getOriginalValue('customerName')}
                        onSave={(value) => updateEditedContent('customerName', value)}
                        placeholder="Not specified"
                        className="customer-name-field"
                      />
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Email:</span>
                    <span className="detail-value">
                      <EditableField
                        value={getDisplayValue('customerEmail', inputs.customerEmail)}
                        originalValue={getOriginalValue('customerEmail')}
                        onSave={(value) => updateEditedContent('customerEmail', value)}
                        type="email"
                        placeholder="Not specified"
                        className="customer-email-field"
                      />
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Service Type:</span>
                    <span className="detail-value">{inputs.customerType === 'external' ? 'External Client' : 'Internal (Chargeback)'}</span>
                  </div>
                </div>

                <div className="service-summary">
                  <h5>Service Details</h5>
                  <div className="service-item">
                    <span>Service: </span>
                    <EditableField
                      value={getDisplayValue('serviceDescription', getOriginalValue('serviceDescription', results))}
                      originalValue={getOriginalValue('serviceDescription', results)}
                      onSave={(value) => updateEditedContent('serviceDescription', value)}
                      placeholder="3D printed part"
                      className="service-description-field"
                    />
                  </div>
                  <div className="service-item">
                    <span>Material Used: </span>
                    <EditableField
                      value={getDisplayValue('materialDescription', getOriginalValue('materialDescription', results))}
                      originalValue={getOriginalValue('materialDescription', results)}
                      onSave={(value) => updateEditedContent('materialDescription', value)}
                      placeholder="Filament usage"
                      className="material-description-field"
                    />
                  </div>
                  <div className="service-item">
                    <span>Print Time: </span>
                    <EditableField
                      value={getDisplayValue('printTimeDescription', getOriginalValue('printTimeDescription', results))}
                      originalValue={getOriginalValue('printTimeDescription', results)}
                      onSave={(value) => updateEditedContent('printTimeDescription', value)}
                      placeholder="Print time"
                      className="print-time-description-field"
                    />
                  </div>
                </div>

                <div className="cost-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Description</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Materials</td>
                        <td>Filament cost{inputs.printQuantity > 1 ? ` for ${inputs.printQuantity} units` : ''}</td>
                        <td>${results.lineItems.filamentCharge.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td>Labor</td>
                        <td>Print time and setup{inputs.printQuantity > 1 ? ` for ${inputs.printQuantity} units` : ''}</td>
                        <td>${results.lineItems.labor.toFixed(2)}</td>
                      </tr>
                      <tr className="total-row">
                        <td><strong>TOTAL</strong></td>
                        <td></td>
                        <td><strong>${results.total.toFixed(2)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {inputs.printQuantity > 1 && (
                  <div className="per-unit-breakdown">
                    <h5>Per Unit Breakdown</h5>
                    <div className="breakdown-item">Material cost per unit: ${(results.lineItems.filamentCharge / inputs.printQuantity).toFixed(2)}</div>
                    <div className="breakdown-item">Labor cost per unit: ${(results.lineItems.labor / inputs.printQuantity).toFixed(2)}</div>
                    <div className="breakdown-item"><strong>Total cost per unit: ${(results.total / inputs.printQuantity).toFixed(2)}</strong></div>
                  </div>
                )}

                <div className="additional-notes">
                  <h5>Additional Notes</h5>
                  <EditableTextArea
                    value={getDisplayValue('additionalNotes', inputs.notes)}
                    originalValue={getOriginalValue('additionalNotes')}
                    onSave={(value) => updateEditedContent('additionalNotes', value)}
                    placeholder="Click to add additional notes..."
                    className="additional-notes-field"
                    maxLength={500}
                  />
                </div>

                {/* Signature Section */}
                <div className="signature-section">
                  <h5>✍️ Authorization Signatures</h5>
                  
                  <div className="signatures-container">
                    <div className="signature-block">
                      <h6>USCB Makerspace Supervisor</h6>
                      <div className="signature-line">
                        <div className="signature-field">
                          <label>Signature:</label>
                          <div className="signature-box"></div>
                        </div>
                        <div className="date-field">
                          <label>Date:</label>
                          <div className="date-box"></div>
                        </div>
                      </div>
                      <div className="name-title-fields">
                        <div className="field">
                          <label>Print Name:</label>
                          <div className="field-line"></div>
                        </div>
                        <div className="field">
                          <label>Title:</label>
                          <div className="field-line">Makerspace Supervisor</div>
                        </div>
                      </div>
                    </div>

                    <div className="signature-block">
                      <h6>{inputs.customerType === 'external' ? 'Customer' : 'Department Representative'} Approval</h6>
                      <div className="signature-line">
                        <div className="signature-field">
                          <label>Signature:</label>
                          <div className="signature-box"></div>
                        </div>
                        <div className="date-field">
                          <label>Date:</label>
                          <div className="date-box"></div>
                        </div>
                      </div>
                      <div className="name-title-fields">
                        <div className="field">
                          <label>Print Name:</label>
                          <div className="field-line"></div>
                        </div>
                        <div className="field">
                          <label>{inputs.customerType === 'external' ? 'Company/Organization' : 'Department'}:</label>
                          <div className="field-line"></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="contact-info">
                    <div className="makerspace-contact">
                      <strong>USCB Makerspace</strong><br/>
                      University of South Carolina Beaufort<br/>
                      1 University Blvd, Bluffton, SC 29909<br/>
                      Email: makerspace@uscb.edu | Phone: (843) 208-8000
                    </div>
                    <div className="thank-you">
                      <em>Thank you for using USCB Makerspace services!</em>
                    </div>
                  </div>
                </div>
              </div>

              <div className="actions">
                <button 
                  className="download-btn primary"
                  onClick={downloadPDF}
                  disabled={!results || !results.hasResults}
                >
                  📄 Download PDF Proposal
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;